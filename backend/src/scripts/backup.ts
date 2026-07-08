/**
 * ============================================================================
 * DATABASE BACKUP SCRIPT  (Task 74 — Data export and backups)
 * ============================================================================
 *
 * Creates a timestamped logical backup of the PostgreSQL database using
 * `pg_dump`, writing a gzip-compressed custom-format dump to the backups
 * directory and pruning old backups beyond the configured retention count.
 *
 * USAGE
 *   npm run db:backup            # uses DATABASE_URL from the environment
 *   BACKUP_DIR=/data/backups npm run db:backup
 *
 * REQUIREMENTS
 *   - `pg_dump` must be available on PATH (ships with the PostgreSQL client).
 *   - `DATABASE_URL` must be set.
 *
 * The script NEVER requires the application server, Redis, or Elasticsearch to
 * be running. It is safe to schedule from cron / a CI runner / a sidecar. It
 * exits non-zero on failure so schedulers can detect problems.
 *
 * NOTE: This module performs filesystem + process work only when executed
 * directly (see the `require.main === module` guard at the bottom), so it can
 * also be imported for testing without side effects.
 * ============================================================================
 */

import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";

interface BackupOptions {
  databaseUrl: string;
  backupDir: string;
  /** How many most-recent backups to keep. Older ones are pruned. */
  retain: number;
}

/** Resolve backup options from the environment. */
export function resolveBackupOptions(): BackupOptions {
  const databaseUrl = process.env.DATABASE_URL || "";
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set - cannot run backup.");
  }
  return {
    databaseUrl,
    backupDir: process.env.BACKUP_DIR || path.join(process.cwd(), "backups"),
    retain: parseInt(process.env.BACKUP_RETAIN || "7", 10),
  };
}

/** Build the timestamped output file path for a new backup. */
export function buildBackupFilePath(backupDir: string, now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  return path.join(backupDir, `backup-${stamp}.dump`);
}

/**
 * Prune old backups, keeping only the `retain` most recent `backup-*.dump`
 * files. Returns the list of deleted file paths.
 */
export function pruneOldBackups(backupDir: string, retain: number): string[] {
  if (!fs.existsSync(backupDir)) return [];
  const files = fs
    .readdirSync(backupDir)
    .filter((f) => /^backup-.*\.dump$/.test(f))
    .map((f) => ({
      name: f,
      full: path.join(backupDir, f),
      mtime: fs.statSync(path.join(backupDir, f)).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime);

  const toDelete = files.slice(Math.max(retain, 0));
  for (const file of toDelete) {
    fs.rmSync(file.full, { force: true });
  }
  return toDelete.map((f) => f.full);
}

/** Run the backup once. Returns the path of the created dump file. */
export function runBackup(options: BackupOptions, now: Date = new Date()): string {
  fs.mkdirSync(options.backupDir, { recursive: true });
  const outFile = buildBackupFilePath(options.backupDir, now);

  // Custom format (-Fc) is compressed and restorable selectively with pg_restore.
  const result = spawnSync(
    "pg_dump",
    ["--dbname", options.databaseUrl, "-Fc", "-f", outFile],
    { stdio: "inherit" }
  );

  if (result.error) {
    throw new Error(
      `Failed to execute pg_dump (is the PostgreSQL client installed and on PATH?): ${result.error.message}`
    );
  }
  if (typeof result.status === "number" && result.status !== 0) {
    throw new Error(`pg_dump exited with status ${result.status}`);
  }

  const pruned = pruneOldBackups(options.backupDir, options.retain);
  // eslint-disable-next-line no-console
  console.log(
    `Backup written: ${outFile}${pruned.length ? ` (pruned ${pruned.length} old backup(s))` : ""}`
  );
  return outFile;
}

// Execute only when run directly (not when imported).
if (require.main === module) {
  try {
    const options = resolveBackupOptions();
    runBackup(options);
    process.exit(0);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Backup failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
