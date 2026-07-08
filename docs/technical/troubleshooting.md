# Troubleshooting Guide

> Task 89 — Troubleshooting guide. Operational reference for diagnosing and
> resolving common issues across the backend API, the three frontends, the data
> stores, and the deploy pipeline. Pair this with `docs/deployment/monitoring.md`
> (where to look) and `docs/technical/environment-variables.md` (what to set).

## 0. First-response triage

When something is wrong, gather signal in this order:

```bash
# 1. Is the API up and are its dependencies healthy?
curl -fsS https://api.apnademand.com/health
curl -fsS https://api.apnademand.com/api/v1/monitoring/ready     # 503 => a dependency is down
curl -fsS https://api.apnademand.com/api/v1/monitoring/metrics   # memory, deps, sockets

# 2. What do the logs say? (JSON, leveled — filter by level/requestId)
docker compose -f docker-compose.prod.yml logs -f --tail=200 backend

# 3. Which container is unhealthy?
docker compose -f docker-compose.prod.yml ps
```

Every request carries an `X-Request-ID`. When a user reports an error, ask for
the request ID (surfaced in error responses / network tab) and grep logs for it.

## 1. Backend will not start / crashes on boot

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `Can't reach database server` | `DATABASE_URL` wrong, RDS/Postgres down, security group blocks port 5432 | Verify the URL, confirm the DB is up (`pg_isready`), check `sg-data` allows the app tier |
| `PrismaClientInitializationError` / migrations out of sync | Migrations not applied | Run `npm run db:migrate:prod` before the app starts (the deploy workflows do this) |
| `Environment variable X is required` | Missing secret in `.env` | Add it — see `docs/technical/environment-variables.md` |
| Exits immediately, no log | Bad `NODE_ENV` / build artifact missing | Confirm `dist/index.js` exists in the image; rebuild |
| `EADDRINUSE :4000` | Port already bound | Stop the stale process/container holding 4000 |
| Boot OK but `redis` warnings | Redis unreachable (soft dependency) | App degrades gracefully (no cache/queue); fix `REDIS_URL`/AUTH to restore |

Validate config locally without starting the full server:

```bash
cd backend
npm run db:generate      # prisma client generates => schema reachable
npm run type-check       # catches config/type drift
npm run db:verify        # validates the live schema (scripts/verify-schema.ts)
```

## 2. Database issues

| Symptom | Cause | Fix |
|---------|-------|-----|
| `too many connections` | `DATABASE_CONNECTION_LIMIT` × task count > RDS `max_connections` | Lower the per-instance limit or add RDS Proxy / PgBouncer |
| Slow queries | Missing index / N+1 | Check `EXPLAIN ANALYZE`; review indexes in `prisma/schema.prisma` and `docs/technical/database-schema.md` |
| Migration fails mid-deploy | Conflicting/partial migration | Restore from the pre-deploy backup (`backend/docs/backups.md`), fix the migration, redeploy |
| Decimal/money rounding looks wrong | Float used instead of `Decimal` | Monetary fields are `DECIMAL(12,2)` — never compute money in JS floats |

Prisma drift: `npx prisma migrate status` shows applied vs pending migrations.

## 3. Redis / cache / queue issues

- App treats Redis as a **soft** dependency: caching, sessions, rate limiting and
  the notification queue degrade rather than crash the API.
- `NOAUTH Authentication required` → `REDIS_PASSWORD` / `REDIS_URL` AUTH mismatch.
- Stale data after a write → check cache invalidation in `services/cacheService.ts`;
  flush a specific key namespace rather than the whole instance.
- Rising memory / evictions → size up ElastiCache or review TTLs (see monitoring alarms).

## 4. Search (Elasticsearch / OpenSearch) issues

- Search is **resilient**: when ES is unavailable the app falls back to Postgres
  search (`services/elasticsearch.service.ts` + `routes/search.ts`).
- Empty/stale results → reindex (`ELASTICSEARCH_ENABLED=true`, then run the
  reindex job/script); confirm `ELASTICSEARCH_NODE` and credentials.
- `ClusterStatus: red` → check cluster health/disk; results silently fall back to
  Postgres until green.

## 5. Authentication & authorization

| Symptom | Cause | Fix |
|---------|-------|-----|
| `401` right after login | Access token expired (short-lived) | Use the refresh token; client should auto-refresh |
| `401` everywhere | `JWT_SECRET` changed/rotated | Rotating the secret invalidates all tokens — expected; users re-login |
| `403` for a valid user | RBAC/permission mismatch | Check role on `User` and the route guard (`middleware/`) |
| Refresh fails | Refresh token revoked/rotated | Re-authenticate; check refresh-token rotation logic |
| CSRF `403` on a browser POST | Missing CSRF token on a cookie-auth request | Bearer-token API calls are exempt; include the CSRF token for cookie flows (`middleware/csrf.ts`) |

## 6. Payments & escrow (Razorpay)

| Symptom | Cause | Fix |
|---------|-------|-----|
| Webhook not received | Endpoint not configured / unreachable | Set `POST /api/v1/payments/webhook` in Razorpay Dashboard; ensure it is public over HTTPS |
| Webhook `400` signature failed | `RAZORPAY_WEBHOOK_SECRET` mismatch, or body altered | Secret must match the dashboard; the raw body is preserved for HMAC — do not re-stringify upstream |
| Payment captured but booking not updated | Webhook failed/missed | Re-drive from Razorpay dashboard; reconcile via `services/payment.service.ts` |
| Escrow balance looks off | Ledger vs payout mismatch | Escrow ledger (`EscrowTransaction`) is source of truth; reconcile `VendorPayout` against it |
| Test vs live keys confusion | Wrong key set per environment | Staging uses `rzp_test_*`; production uses live keys |

## 7. File upload / media (S3)

- Upload `403`/CORS errors → run `npm run s3:setup-cors` against the bucket
  (`scripts/setup-s3-cors.ts`); confirm `AWS_S3_BUCKET`, `AWS_REGION`, and IAM
  permissions (prefer an instance role over static keys).
- Files upload but won't display → bucket is private by design; serve via
  presigned URLs / CloudFront, not public ACLs.
- `413 Payload Too Large` → body cap is 10 MB (nginx allows 12 MB headroom);
  raise `client_max_body_size` and the app limit together if larger files are needed.

## 8. Real-time (Socket.io / chat / notifications)

- Client can't connect → ensure the proxy forwards `/socket.io/` with WebSocket
  upgrade headers (already configured in `deploy/nginx/prod.conf`).
- Disconnects after ~60s → raise `proxy_read_timeout` for the socket location
  (set to 3600s in prod.conf).
- Auth handshake fails → the socket must present a valid access token; see
  `services/socket.service.ts` and `backend/docs/realtime.md`.

## 9. Frontend (user / vendor / admin) issues

| Symptom | Cause | Fix |
|---------|-------|-----|
| Blank page after deploy | Stale `index.html` cached, hashed assets changed | Hard refresh; `index.html` is served `no-cache`, `/assets/*` are immutable |
| `404` on refresh of a route | SPA fallback missing | nginx `try_files ... /index.html` handles this (see each app's `nginx.conf`) |
| API calls hit the wrong host | `VITE_API_URL` baked at build time | Rebuild the image with the correct `VITE_API_URL` build arg |
| CORS errors in browser | Origin not allowed | Add the origin to `CORS_ORIGINS` on the backend |
| Mixed-content warnings | App loaded over HTTPS calling HTTP | Use HTTPS API URL; confirm `X-Forwarded-Proto` reaches the app |

## 10. CI / build / deploy pipeline

| Symptom | Cause | Fix |
|---------|-------|-----|
| CI `backend` job fails on services | ES/Postgres/Redis service container not healthy | Re-run; check the service `options` health config in `ci.yml` |
| `npm ci` fails | Lockfile out of sync | Commit an updated `package-lock.json` |
| Image build fails on Prisma | `prisma generate` needs openssl/libc | Already installed in the Dockerfile; ensure schema is copied before generate |
| Deploy job can't SSH | Missing/incorrect environment secrets | Set `*_SSH_HOST/USER/KEY/DEPLOY_PATH` under the GitHub Environment |
| Production deploy blocked | Required reviewer not approved | Approve in the `production` GitHub Environment (intentional gate) |
| Smoke test fails post-deploy | App not healthy yet / real failure | Check `backend` logs; roll back per `DEPLOYMENT.md` §6 |

## 11. Performance degradation

1. Check `/monitoring/metrics` for memory and dependency status.
2. Check CloudWatch ALB `TargetResponseTime` p95 and 5xx (see monitoring alarms).
3. Common causes: cold cache after Redis restart, missing DB index, ES red
   (Postgres fallback is slower), undersized RDS/ECS. Scale per the sizing table
   in `docs/deployment/infrastructure.md`.

## 12. Escalation

- **Page immediately:** site down, API 5xx spike, DB unreachable, payment
  webhook failures, OpenSearch red.
- Capture: request ID(s), timestamp, affected endpoint, env, recent deploy/tag.
- Roll back with `DEPLOYMENT.md` §6 if a recent deploy is implicated.
- File the incident and link the Sentry issue / CloudWatch alarm.
