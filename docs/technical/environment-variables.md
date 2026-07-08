# Environment Variables Reference

> Task 89 — Document environment variables. Authoritative source:
> `backend/src/config/index.ts`. The root `.env.example` is a starting template;
> where names differ, the values consumed by `config/index.ts` (below) win.

Copy `.env.example` to `backend/.env` for local dev. In production, supply these
via the host `.env` (compose) or SSM/Secrets Manager (see
`docs/deployment/infrastructure.md`). Never commit real secrets.

Legend: **R** = required in production, O = optional (has a safe default / feature degrades).

## Core
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `NODE_ENV` | R | `development` | `production` enables JSON logs, secure cookies, HSTS, encryption checks |
| `PORT` | O | `4000` | HTTP listen port |
| `CORS_ORIGINS` | R | derived from FRONTEND/VENDOR/ADMIN URLs | Comma-separated allowed origins |
| `FRONTEND_URL` / `VENDOR_URL` / `ADMIN_URL` | O | localhost:5173/5174/5175 | SPA origins + links in emails |

## Authentication & encryption
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `JWT_ACCESS_SECRET` | **R** | `default-access-secret` (unsafe) | Signs short-lived access tokens |
| `JWT_REFRESH_SECRET` | **R** | `default-refresh-secret` (unsafe) | Signs refresh tokens |
| `JWT_ACCESS_EXPIRES_IN` | O | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | O | `7d` | Refresh token TTL |
| `FIELD_ENCRYPTION_KEY` | **R (prod)** | empty (no-op pass-through in dev) | 32-byte AES-256-GCM key for PII fields (PAN, bank acct). Boot fails in prod if required and missing |
| `HSTS_MAX_AGE` | O | 180 days | HSTS header max-age |
| `SECURE_COOKIES` | O | true in prod | Secure cookie flag |
| `COOKIE_SAMESITE` | O | `lax` | Cookie SameSite policy |

> Note: the legacy `JWT_SECRET` / `JWT_EXPIRES_IN` names in `.env.example` are
> not read by `config/index.ts`. Use the `JWT_ACCESS_*` / `JWT_REFRESH_*` names.

## Database (PostgreSQL / Prisma)
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `DATABASE_URL` | **R** | empty | Postgres connection string |
| `DATABASE_CONNECTION_LIMIT` | O | `10` | Per-instance pool size. Keep `limit * replicas` < Postgres `max_connections` |
| `DATABASE_POOL_TIMEOUT` | O | `10` | Seconds to wait for a pooled connection (P2024) |
| `DATABASE_CONNECT_TIMEOUT` | O | `10` | TCP connect/handshake timeout (s) |
| `DATABASE_USE_PGBOUNCER` | O | `false` | Set true behind PgBouncer/Accelerate |
| `DATABASE_READ_REPLICA_URL` | O | empty | Optional read-replica for heavy reads |
| `DATABASE_LOG_QUERIES` | O | true in dev | Emit Prisma query timing logs |

## Redis
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `REDIS_URL` | R | `redis://localhost:6379` | Cache, sessions, rate limiting, notification queue |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | O | localhost/6379 | Used by compose to assemble `REDIS_URL` |

App degrades gracefully (no caching/sessions) if Redis is unreachable.

## Elasticsearch / OpenSearch
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `ELASTICSEARCH_NODE` | O | `http://localhost:9200` | Search node URL |
| `ELASTICSEARCH_ENABLED` | O | `true` | `false` forces Postgres search fallback |
| `ELASTICSEARCH_USERNAME` / `PASSWORD` / `API_KEY` | O | empty | Managed cluster auth |
| `ELASTICSEARCH_SERVICES_ALIAS` | O | `services` | Search index alias |
| `ELASTICSEARCH_REQUEST_TIMEOUT_MS` | O | `5000` | Per-op timeout |
| `ELASTICSEARCH_MAX_RETRIES` | O | `3` | Retry count |
| `ELASTICSEARCH_REINDEX_INTERVAL_MINUTES` | O | `60` | Periodic reindex (0 disables) |

Search transparently falls back to PostgreSQL if ES is down/disabled.

## Payments — Razorpay & RazorpayX (payouts)
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `RAZORPAY_KEY_ID` | **R** | empty | Razorpay API key |
| `RAZORPAY_KEY_SECRET` | **R** | empty | Razorpay API secret |
| `RAZORPAY_WEBHOOK_SECRET` | **R** | empty | Verifies `X-Razorpay-Signature` on webhooks |
| `RAZORPAY_CURRENCY` | O | `INR` | Order currency (ISO 4217) |
| `RAZORPAYX_ACCOUNT_NUMBER` | O | empty | Presence enables real vendor payouts (else simulated) |
| `RAZORPAYX_KEY_ID` / `RAZORPAYX_KEY_SECRET` | O | fall back to RAZORPAY_* | Payouts API auth |
| `RAZORPAYX_MODE` | O | `IMPS` | Payout mode: IMPS/NEFT/RTGS |

## Storage — AWS S3
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `AWS_REGION` | O | `ap-south-1` | AWS region |
| `AWS_S3_BUCKET` | **R** | `apnademand-uploads` | Media uploads bucket |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | O* | empty | Prefer an IAM role over static keys |
| `S3_SERVER_SIDE_ENCRYPTION` | O | `AES256` | `AES256`, `aws:kms`, or empty |
| `S3_KMS_KEY_ID` | O | empty | KMS key when SSE = `aws:kms` |

## Email & SMS
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | R (for email) | gmail/587 | Transactional email |
| `SMS_PROVIDER` | O | `twilio` | SMS provider |
| `SMS_API_KEY` / `SMS_API_SECRET` / `SMS_SENDER_ID` | R (for SMS) | empty / `APNDEM` | SMS auth |

## Maps / location
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `GOOGLE_PLACES_API_KEY` | O | empty (local fallback) | Location autocomplete |
| `GOOGLE_PLACES_BASE_URL` | O | maps.googleapis.com | Places API base |

## Observability
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `SENTRY_DSN` | O | empty (disabled) | Enables Sentry (also requires `npm i @sentry/node`) |
| `SENTRY_ENVIRONMENT` | O | NODE_ENV | Sentry environment tag |
| `SENTRY_TRACES_SAMPLE_RATE` | O | `0` | Perf trace sampling (0..1) |
| `LOG_LEVEL` | O | debug(dev)/info(prod) | Min log level |
| `LOG_TO_FILE` | O | `false` | Enable rotating file logs |
| `LOG_DIR` / `LOG_MAX_FILE_SIZE_BYTES` / `LOG_MAX_FILES` | O | logs/5MB/5 | File log rotation |

## Scheduled jobs
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `JOB_QUOTE_EXPIRATION_INTERVAL_MINUTES` | O | `60` | Quote expiry sweep (0 disables) |
| `JOB_BOOKING_STATUS_INTERVAL_MINUTES` | O | `360` | Booking status sweep (0 disables) |

## Backups
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `BACKUP_SCHEDULE_ENABLED` | O | `false` | In-process backup timer (prefer external cron) |
| `BACKUP_INTERVAL_MINUTES` | O | daily | Scheduled backup interval |
| `BACKUP_DIR` | O | `backups` | Dump output dir |
| `BACKUP_RETAIN` | O | `7` | Dumps to retain |

## Privacy / GDPR
| Variable | R/O | Default | Purpose |
|----------|-----|---------|---------|
| `ACCOUNT_RETENTION_DAYS` | O | `30` | Purge window for deleted accounts |
| `AUDIT_LOG_RETENTION_DAYS` | O | `365` | Audit log retention |
| `PRIVACY_POLICY_VERSION` / `TERMS_VERSION` / `COOKIE_POLICY_VERSION` | O | `1.0` | Document versions |
| `PRIVACY_CONTACT_EMAIL` | O | privacy@apnademand.com | DPO/contact |
| `COOKIE_CONSENT_MAX_AGE_DAYS` | O | `180` | Re-prompt window |

## Docker Compose (host-level)
| Variable | Used by | Purpose |
|----------|---------|---------|
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | compose postgres | DB bootstrap |
| `ELASTIC_PASSWORD` | prod compose ES | ES auth (prod) |
| `GHCR_OWNER` | prod compose | Image namespace `ghcr.io/<owner>/...` |
| `IMAGE_TAG` | prod compose | Image tag to run (default `latest`) |

## Frontend build args (Vite)
Set as Docker `--build-arg` / `.env` in each frontend (`fronted`, `vendor`, `admin`):
`VITE_API_URL` (default `/api/v1`), `VITE_APP_NAME`, `VITE_ENV`.

## Minimum required for a production boot
`NODE_ENV=production`, `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`,
`JWT_REFRESH_SECRET`, `FIELD_ENCRYPTION_KEY`, `RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `AWS_S3_BUCKET`, SMTP creds.
