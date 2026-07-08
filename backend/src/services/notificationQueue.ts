/**
 * ============================================================================
 * NOTIFICATION DELIVERY QUEUE  (Task 41.2 — Requirement 20.2)
 * ============================================================================
 *
 * Asynchronous, retrying job queue that decouples notification CREATION from
 * external CHANNEL DELIVERY. The dispatch service enqueues one job per
 * external channel; the queue invokes the registered processor off the request
 * path and retries transient failures with exponential backoff.
 *
 * IMPLEMENTATION: a dependency-free in-memory queue is used by default — a safe
 * fallback when Redis/Bull is not available (Req 20.2 explicitly allows an
 * in-memory fallback). The `NotificationQueue` interface is intentionally
 * minimal so a Bull/Redis-backed implementation can be substituted via
 * `setNotificationQueue` without touching the dispatch engine.
 *
 * The processor returns `{ retry: boolean }`; when true (and attempts remain)
 * the job is re-scheduled after a backoff delay. Delivery-status persistence
 * and the max-attempts decision live in the processor (see notification.service).
 * ============================================================================
 */

import type { DeliveryJob } from "./notification.service";
import { logger } from "../utils/logger";

/** A processor handles a single delivery job for a given attempt number. */
export type DeliveryProcessor = (
  job: DeliveryJob,
  attempt: number
) => Promise<{ retry: boolean }>;

export interface NotificationQueue {
  /** Add a delivery job to the queue (returns immediately). */
  enqueue(job: DeliveryJob): void;
  /** Register the function that processes each job. */
  setProcessor(processor: DeliveryProcessor): void;
  /** Configure the maximum delivery attempts before giving up. */
  setMaxAttempts(max: number): void;
  /** Number of jobs queued or in-flight. */
  size(): number;
  /** Resolve once the queue has fully drained (used by tests). */
  drain(): Promise<void>;
}

interface InternalJob {
  job: DeliveryJob;
  attempt: number;
}

/**
 * In-memory queue with bounded concurrency and exponential backoff retries.
 * Jobs survive only for the lifetime of the process — acceptable for the
 * fallback transport since the in-app record (the source of truth) is already
 * persisted and a scheduled reconciliation/retry can re-drive failed channels.
 */
class InMemoryNotificationQueue implements NotificationQueue {
  private readonly pending: InternalJob[] = [];
  private processor: DeliveryProcessor | null = null;
  private maxAttempts = 3;
  private readonly concurrency: number;
  private active = 0;
  private scheduled = 0;
  private drainWaiters: Array<() => void> = [];

  constructor(concurrency = 4) {
    this.concurrency = concurrency;
  }

  setProcessor(processor: DeliveryProcessor): void {
    this.processor = processor;
    this.pump();
  }

  setMaxAttempts(max: number): void {
    if (max > 0) this.maxAttempts = max;
  }

  enqueue(job: DeliveryJob): void {
    this.pending.push({ job, attempt: 1 });
    this.pump();
  }

  size(): number {
    return this.pending.length + this.active + this.scheduled;
  }

  drain(): Promise<void> {
    if (this.size() === 0) return Promise.resolve();
    return new Promise((resolve) => this.drainWaiters.push(resolve));
  }

  /** Backoff delay (ms) for a given attempt: 250ms, 1s, 4s, ... capped at 30s. */
  private backoffMs(attempt: number): number {
    return Math.min(250 * Math.pow(4, attempt - 1), 30_000);
  }

  /** Pull jobs off the queue up to the concurrency limit. */
  private pump(): void {
    if (!this.processor) return;
    while (this.active < this.concurrency && this.pending.length > 0) {
      const next = this.pending.shift()!;
      this.active += 1;
      void this.run(next);
    }
  }

  private async run(item: InternalJob): Promise<void> {
    try {
      const { retry } = await this.processor!(item.job, item.attempt);
      if (retry && item.attempt < this.maxAttempts) {
        this.reschedule(item);
      }
    } catch (err) {
      // A processor throwing is unexpected (it should return outcomes), but be
      // defensive: retry on a thrown error too, until attempts are exhausted.
      logger.warn("Notification delivery processor threw", {
        channel: item.job.channel,
        attempt: item.attempt,
        error: err instanceof Error ? err.message : String(err),
      });
      if (item.attempt < this.maxAttempts) {
        this.reschedule(item);
      }
    } finally {
      this.active -= 1;
      this.pump();
      this.maybeResolveDrain();
    }
  }

  private reschedule(item: InternalJob): void {
    this.scheduled += 1;
    const delay = this.backoffMs(item.attempt);
    const timer = setTimeout(() => {
      this.scheduled -= 1;
      this.pending.push({ job: item.job, attempt: item.attempt + 1 });
      this.pump();
      this.maybeResolveDrain();
    }, delay);
    // Do not keep the event loop alive solely for a retry timer.
    timer.unref?.();
  }

  private maybeResolveDrain(): void {
    if (this.size() === 0 && this.drainWaiters.length > 0) {
      const waiters = this.drainWaiters;
      this.drainWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }
}

let queueInstance: NotificationQueue | null = null;

/** Get the process-wide notification delivery queue (lazily created). */
export function getNotificationQueue(): NotificationQueue {
  if (!queueInstance) {
    queueInstance = new InMemoryNotificationQueue();
  }
  return queueInstance;
}

/**
 * Replace the queue implementation (e.g. inject a Bull/Redis-backed queue in
 * production, or a synchronous queue in tests). Mainly an extension point.
 */
export function setNotificationQueue(queue: NotificationQueue): void {
  queueInstance = queue;
}
