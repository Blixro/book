# Database Backups & Data Export

Task 74. Covers logical PostgreSQL backups, retention, scheduling, and the
admin data-export APIs.

## 1. On-demand / scripted backup

```bash
# Uses DATABASE_URL from the environment; writes to ./backups by default.
npm run db:backup

# Custom destination + retention
BACKUP_DIR=/data/backups BACKUP_RETAIN=14 npm run db:backup
```

The script (`src/scripts/backup.ts`) shells out to `pg_dump` in custom format
(`-Fc`, compressed and selectively restorable with `pg_restore`), writes a
timestamped `backup-<ISO>.dump`, and prunes dumps beyond `BACKUP_RETAIN`
(default 7). It requires the PostgreSQL client (`pg_dump`) on `PATH` and exits
non-zero on failure so schedulers detect problems.

### Restore

```bash
pg_restore --clean --if-exists --dbname "$DATABASE_URL" backups/backup-<ISO>.dump
```

## 2. Scheduling (recommended: external)

The recommended production pattern is an **external** scheduler invoking the
script, which keeps backups independent of the API process lifecycle.

### crontab (daily at 02:30)

```cron
30 2 * * * cd /srv/apnademand/backend && DATABASE_URL=... BACKUP_DIR=/data/backups npm run db:backup >> /var/log/apnademand-backup.log 2>&1
```

### Kubernetes CronJob (sketch)

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: apnademand-db-backup
spec:
  schedule: "30 2 * * *"
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: backup
              image: apnademand-backend:latest
              command: ["npm", "run", "db:backup"]
              env:
                - name: DATABASE_URL
                  valueFrom: { secretKeyRef: { name: db, key: url } }
                - name: BACKUP_DIR
                  value: /data/backups
              volumeMounts:
                - { name: backups, mountPath: /data/backups }
          volumes:
            - name: backups
              persistentVolumeClaim: { claimName: apnademand-backups }
```

## 3. Scheduling (optional: in-process)

For single-node deployments without an external scheduler, enable the
in-process backup job (`src/jobs/backup.job.ts`). It is **off by default**.

```env
BACKUP_SCHEDULE_ENABLED=true
BACKUP_INTERVAL_MINUTES=1440   # daily
BACKUP_DIR=backups
BACKUP_RETAIN=7
```

The job runs `pg_dump` on the interval, prunes old dumps, never throws, and is
cleared on graceful shutdown along with the other scheduled jobs.

## 4. Data export APIs (admin)

Admin-only endpoints export core datasets for reporting / compliance. Sensitive
fields (PAN, bank account numbers) are masked.

```
GET /api/v1/admin/exports/:entity?format=json|csv&limit=&from=&to=
  entity ∈ users | vendors | bookings | payments
```

Every export is recorded in the audit log (`DATA_EXPORTED`). Exports are
rate-limited and capped at 5000 rows per request.
