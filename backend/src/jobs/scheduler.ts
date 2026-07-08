/**
 * ============================================================================
 * JOB SCHEDULER  (Task 75.1 — Job scheduler setup)
 * ============================================================================
 *
 * Central registration point for all recurring background jobs. The platform
 * uses a lightweight interval-based scheduler (Node timers) backed by Redis for
 * the data the jobs operate on — no external queue daemon is required to boot.
 * Each job module exposes a `register*Job(prisma, intervalMinutes)` function
 * that returns a `NodeJS.Timeout | null` (null when disabled). This module
 * collects every handle so they can all be cleared together on shutdown.
 *
 * DESIGN NOTES
 *   - Timers are `unref`'d inside each job module so they never keep the
 *     process alive on their own.
 *   - Intervals are sourced from `config.*` so every job can be tuned or
 *     disabled (interval <= 0) via environment variables.
 *   - Jobs only SCHEDULE future runs; none execute on startup. This keeps boot
 *     fast and avoids surprising load spikes at deploy time.
 *   - Each job is independent: a failure in one never affects the others.
 * ============================================================================
 */

import type { PrismaClient } from "@prisma/client";
import { config } from "../config";
import { logger } from "../utils/logger";
import { registerEscrowAutoReleaseJob } from "./escrowAutoRelease.job";
import { registerPaymentReminderJob } from "./paymentReminder.job";
import { registerSearchReindexJob } from "./searchReindex.job";
import { registerQuoteExpirationJob } from "./quoteExpiration.job";
import { registerBookingStatusJob } from "./bookingStatus.job";
import { registerBackupJob } from "./backup.job";

/** Handles for every scheduled job, kept so they can be cleared on shutdown. */
export interface ScheduledJobs {
  searchReindex: NodeJS.Timeout | null;
  escrowAutoRelease: NodeJS.Timeout | null;
  paymentReminder: NodeJS.Timeout | null;
  quoteExpiration: NodeJS.Timeout | null;
  bookingStatus: NodeJS.Timeout | null;
  backup: NodeJS.Timeout | null;
}

/**
 * Register all recurring jobs and return their timer handles.
 *
 * @param prisma - shared Prisma client injected into each job
 */
export function registerAllJobs(prisma: PrismaClient): ScheduledJobs {
  logger.info("Registering scheduled jobs...");

  const jobs: ScheduledJobs = {
    // Periodic Elasticsearch reconciliation (reindex drift). Disabled when ES
    // is off or the interval is non-positive.
    searchReindex: registerSearchReindexJob(
      config.elasticsearch.enabled,
      config.elasticsearch.reindexIntervalMinutes
    ),
    // Auto-release escrowed funds 48h after an event with no disputes.
    escrowAutoRelease: registerEscrowAutoReleaseJob(prisma),
    // Milestone payment reminders ~3 days before due date.
    paymentReminder: registerPaymentReminderJob(prisma),
    // Expire stale quote requests / quotes.
    quoteExpiration: registerQuoteExpirationJob(
      prisma,
      config.jobs.quoteExpirationIntervalMinutes
    ),
    // Advance booking lifecycle states based on event date.
    bookingStatus: registerBookingStatusJob(
      prisma,
      config.jobs.bookingStatusIntervalMinutes
    ),
    // Optional in-process database backups (disabled by default; prefer an
    // external scheduler invoking `npm run db:backup`).
    backup: registerBackupJob(),
  };

  logger.info("Scheduled jobs registered");
  return jobs;
}

/** Clear all scheduled job timers (called on graceful shutdown). */
export function stopAllJobs(jobs: ScheduledJobs | null): void {
  if (!jobs) return;
  for (const handle of Object.values(jobs)) {
    if (handle) clearInterval(handle);
  }
  logger.info("Scheduled jobs stopped");
}
