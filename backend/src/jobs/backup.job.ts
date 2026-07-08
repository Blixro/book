/**
 * ============================================================================
 * SCHEDULED DATABASE BACKUP JOB  (Task 74 — automated backup schedules)
 * ============================================================================
 *
 * OPTIONAL in-process scheduler that runs the same logical backup as the CLI
 * script (`src/scripts/backup.ts`) on a fixed interval. It is DISABLED by
 * default (BACKUP_SCHEDULE_ENABLED=false) because the recommended production
 * pattern is an EXTERNAL scheduler (cron / Kubernetes CronJob) invoking
 * `npm run db:backup`, which decouples backups from the API process lifecycle.
 * See `docs/backups.md` for crontab / CronJob examples.
 *
 * When enabled, this job:
 *   - shells out to `pg_dump` via the shared `runBackup` primitive,
 *   - prunes old dumps beyond the retention count,
 *   - never throws (a failed backup is logged so the timer survives), and
 *   - is `unref`'d so it never keeps the process alive on its own.
 * ============================================================================
 */

import { config } from "../config";
import { logger } from "../utils/logger";
import { runBackup } from "../scripts/backup";

export interface BackupRunSummary {
  ran: boolean;
  file?: string;
  error?: string;
}

/**
 * Run one backup pass. Never throws — returns a structured summary so the
 * scheduler (and tests) can react without risking the timer/process.
 */
export function runScheduledBackup(now: Date = new Date()): BackupRunSummary {
  if (!config.database.url) {
    logger.warn("[backup] Skipping scheduled backup - DATABASE_URL not set");
    return { ran: false, error: "DATABASE_URL not set" };
  }
  try {
    const file = runBackup(
      {
        databaseUrl: config.database.url,
        backupDir: config.backup.dir,
        retain: config.backup.retain,
      },
      now
    );
    return { ran: true, file };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error("[backup] Scheduled backup failed", message);
    return { ran: false, error: message };
  }
}

/**
 * Register the scheduled backup job. Returns the timer handle, or null when the
 * feature is disabled (the default) or the interval is non-positive. Does NOT
 * run on startup — the first backup happens after `intervalMinutes`.
 */
export function registerBackupJob(
  scheduleEnabled: boolean = config.backup.scheduleEnabled,
  intervalMinutes: number = config.backup.intervalMinutes
): NodeJS.Timeout | null {
  if (!scheduleEnabled) {
    logger.info(
      "[backup] In-process scheduled backup disabled (use an external scheduler with `npm run db:backup`)"
    );
    return null;
  }
  if (!(intervalMinutes > 0)) {
    logger.warn("[backup] Scheduled backup disabled (non-positive interval)", {
      intervalMinutes,
    });
    return null;
  }

  const timer = setInterval(() => {
    runScheduledBackup();
  }, intervalMinutes * 60 * 1000);

  timer.unref?.();
  logger.info(
    `[backup] Scheduled in-process database backup every ${intervalMinutes} minute(s)`
  );
  return timer;
}
