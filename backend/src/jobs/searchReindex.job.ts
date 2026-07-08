/**
 * ============================================================================
 * SEARCH REINDEX JOB  (Task 20.2 — Requirement 4.1)
 * ============================================================================
 *
 * Scheduled job that performs a periodic FULL reindex of the services search
 * index to reconcile any drift between PostgreSQL (source of truth) and
 * Elasticsearch. Drift happens whenever a write (service create/update/delete,
 * vendor approval, availability change, etc.) lands while the ES cluster is
 * unavailable — the per-write `indexService` sync is fire-and-forget and may be
 * skipped during an outage. This job sweeps the entire catalog on a fixed
 * cadence so the index self-heals without operator intervention.
 *
 * The heavy lifting (zero-downtime reindex into a fresh physical index +
 * atomic alias swap + retry/backoff on every ES call) lives in
 * `elasticsearch.service.ts#reindexAllServices`. This module only owns the
 * SCHEDULING concern, mirroring the escrow / payment-reminder jobs:
 *   - a pure-ish `runSearchReindex` wrapper that never throws, and
 *   - a `registerSearchReindexJob` that installs the interval timer.
 *
 * Like the other jobs, registering does NOT run immediately — the first run
 * happens after `intervalMinutes`. The initial seed at boot is handled
 * separately by `initElasticsearch`.
 * ============================================================================
 */

import { logger } from "../utils/logger";
import {
  reindexAllServices,
  isElasticsearchAvailable,
} from "../services/elasticsearch.service";

/** Default interval between full reindex passes (every 60 minutes). */
export const SEARCH_REINDEX_INTERVAL_MINUTES = 60;

export interface SearchReindexSummary {
  /** Whether a reindex was actually attempted (false when ES is disabled). */
  ran: boolean;
  /** Number of documents indexed into the new physical index. */
  indexed: number;
  /** The new physical index name the alias was swapped to ("" when skipped). */
  newIndex: string;
  /** Set when the reindex threw; the job swallows it so the timer survives. */
  error?: string;
}

/**
 * Run one full-reindex pass. Never throws: a failure is logged and reported in
 * the returned summary so a transient ES outage can never crash the scheduler
 * (or the process). `reindexAllServices` itself no-ops when the cluster is
 * unreachable, so this is safe to call unconditionally.
 *
 * @param reindex - injectable reindex implementation (defaults to the real one;
 *                  overridable for deterministic tests).
 */
export async function runSearchReindex(
  reindex: () => Promise<{ indexed: number; newIndex: string }> =
    reindexAllServices
): Promise<SearchReindexSummary> {
  try {
    const { indexed, newIndex } = await reindex();
    if (indexed > 0) {
      logger.info(
        `[search-reindex] Periodic reindex complete: ${indexed} services indexed into ${newIndex}`
      );
    } else {
      logger.debug?.(
        "[search-reindex] Periodic reindex pass made no changes (ES unavailable or empty catalog)"
      );
    }
    return { ran: true, indexed, newIndex };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn("[search-reindex] Periodic reindex failed", message);
    return { ran: false, indexed: 0, newIndex: "", error: message };
  }
}

/**
 * Register the periodic search-reindex job on a fixed interval and return the
 * timer handle (so callers can clear it on graceful shutdown).
 *
 * Returns `null` (no timer installed) when:
 *   - Elasticsearch is disabled in config (nothing to reindex), or
 *   - the interval is non-positive (explicitly disabled by ops).
 *
 * IMPORTANT: this does NOT run the job immediately — it only schedules future
 * runs. The first execution happens after `intervalMinutes`.
 *
 * @param enabled         - whether ES is enabled (from config).
 * @param intervalMinutes - cadence in minutes; <= 0 disables the scheduler.
 */
export function registerSearchReindexJob(
  enabled: boolean,
  intervalMinutes: number = SEARCH_REINDEX_INTERVAL_MINUTES
): NodeJS.Timeout | null {
  if (!enabled) {
    logger.info(
      "[search-reindex] Job disabled (Elasticsearch not enabled in config)"
    );
    return null;
  }
  if (!(intervalMinutes > 0)) {
    logger.warn("[search-reindex] Job disabled (non-positive interval)", {
      intervalMinutes,
    });
    return null;
  }

  const timer = setInterval(() => {
    // Cheap guard: skip the sweep when the cluster is known to be down so we
    // don't spin up a doomed reindex every interval. `runSearchReindex` is
    // still safe if this races, since `reindexAllServices` re-probes too.
    if (!isElasticsearchAvailable()) {
      logger.debug?.(
        "[search-reindex] Skipping pass - Elasticsearch currently unavailable"
      );
      return;
    }
    void runSearchReindex();
  }, intervalMinutes * 60 * 1000);

  // Do not keep the event loop alive solely for this timer.
  timer.unref?.();

  logger.info(
    `[search-reindex] Scheduled periodic full reindex every ${intervalMinutes} minute(s)`
  );
  return timer;
}
