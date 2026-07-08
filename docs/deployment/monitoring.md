# Monitoring, Logging & Alerting

> Task 86.3 — Monitoring and alerts. **LIVE DASHBOARD/ALARM CREATION DEFERRED**
> (requires a cloud account + Sentry/uptime provider accounts). The application
> instrumentation it depends on is already implemented — this doc wires it up.

## 1. What the app already exposes (implemented)

| Capability | Where | Notes |
|------------|-------|-------|
| Error tracking | `backend/src/config/sentry.ts` | Optional, fully guarded. Activates only when `SENTRY_DSN` is set **and** `@sentry/node` is installed. No-ops otherwise. |
| Structured logging | `backend/src/utils/logger.ts` | JSON logs in production, leveled (`LOG_LEVEL`), optional rotating file output (`LOG_TO_FILE`, `LOG_DIR`, `LOG_MAX_FILE_SIZE_BYTES`, `LOG_MAX_FILES`). |
| Request correlation | `backend/src/middleware/requestLogger.ts` | Attaches/propagates `X-Request-ID`; logged on every request/response. |
| Liveness probe | `GET /monitoring/health` | Process up + uptime seconds. |
| Readiness probe | `GET /monitoring/ready` | Checks DB (required) + Redis (soft). 503 when not ready. |
| Runtime metrics | `GET /monitoring/metrics` | Memory, uptime, dependency status (DB/Redis/ES), socket count, feature flags. |
| Top-level health | `GET /health` | DB + Redis check, version, environment. |

> Note: the codebase uses a custom JSON logger (not the `winston` package). It
> emits the same structured-JSON-to-stdout pattern winston is typically used
> for, so any log aggregator (CloudWatch Logs, Loki, ELK) can ingest it directly.
> If a hard `winston` dependency is later required, swap the implementation in
> `utils/logger.ts` — the call sites (`logger.info/warn/error/debug`) stay the same.

## 2. Enable Sentry error tracking

1. Create a Sentry project (Node/Express) and copy the DSN.
2. Install the SDK in the backend image: `npm i @sentry/node`.
3. Set env vars (see `docs/technical/environment-variables.md`):
   - `SENTRY_DSN=https://...`
   - `SENTRY_ENVIRONMENT=production`
   - `SENTRY_TRACES_SAMPLE_RATE=0.1`
4. On boot you'll see `Sentry initialized` in logs. Errors flowing through the
   Express error handler are captured automatically; use `captureException()`
   from `config/sentry.ts` for manual reports. Events are flushed on shutdown.

**Recommended Sentry alerts:** new issue in production; issue frequency spike
(>N events/min); regression of a resolved issue; route a critical-tag issue to
PagerDuty/Slack.

## 3. CloudWatch (AWS) wiring

### Logs
- Send container stdout to **CloudWatch Logs** (ECS `awslogs` log driver, or the
  CloudWatch agent on EC2). Logs are JSON, so use **metric filters** to extract
  error counts, e.g. filter `{ $.level = "error" }` -> custom metric `AppErrors`.

### Metrics & alarms (create as CloudWatch Alarms)
| Alarm | Metric / source | Threshold (suggested) |
|-------|-----------------|-----------------------|
| API 5xx rate high | ALB `HTTPCode_Target_5XX_Count` | > 5 in 5 min |
| API latency high | ALB `TargetResponseTime` p95 | > 1.5 s for 5 min |
| App error spike | metric filter `AppErrors` | > 10 in 5 min |
| Backend unhealthy | ALB `UnHealthyHostCount` | >= 1 for 2 min |
| RDS CPU | `CPUUtilization` | > 80% for 10 min |
| RDS storage low | `FreeStorageSpace` | < 5 GB |
| RDS connections | `DatabaseConnections` | > 80% of max |
| Redis memory | `DatabaseMemoryUsagePercentage` | > 80% |
| Redis evictions | `Evictions` | > 0 sustained |
| OpenSearch status | `ClusterStatus.red` | >= 1 |

Route alarms to an **SNS topic** -> email / Slack / PagerDuty.

## 4. Uptime / synthetic monitoring

Use an external uptime provider (UptimeRobot, Better Stack, Pingdom, or
CloudWatch Synthetics). Probe these from outside the VPC:

| Check | URL | Expected | Interval |
|-------|-----|----------|----------|
| API health | `https://api.apnademand.com/health` | 200, body `status: ok` | 1 min |
| API readiness | `https://api.apnademand.com/api/v1/monitoring/ready` | 200 | 1 min |
| Customer web | `https://apnademand.com` | 200 | 5 min |
| Vendor panel | `https://vendor.apnademand.com` | 200 | 5 min |
| Admin panel | `https://admin.apnademand.com` | 200 | 5 min |

Alert when 2 consecutive checks fail; escalate after 5 minutes of downtime.

> The `/monitoring/metrics` endpoint is intentionally Prometheus-friendly in
> shape. To scrape with Prometheus/Grafana instead of CloudWatch, point a job at
> `/api/v1/monitoring/metrics` and build panels for memory, dependency status,
> and connected socket count.

## 5. Alert routing & on-call

- **Critical (page immediately):** site down, API 5xx spike, DB unreachable,
  payment webhook failures, OpenSearch red.
- **Warning (notify, business hours):** elevated latency, RDS CPU/storage,
  Redis memory, Sentry new-issue volume.
- Define an escalation policy (PagerDuty/Opsgenie) and a Slack `#alerts` channel.

## Deferred actions checklist (human operator)

- [ ] Create Sentry project, install `@sentry/node`, set `SENTRY_DSN`
- [ ] Ship container logs to CloudWatch Logs (or chosen aggregator)
- [ ] Create the CloudWatch alarms in §3 + SNS topic
- [ ] Configure external uptime checks in §4
- [ ] Wire alert routing (Slack/PagerDuty) and document on-call rotation
