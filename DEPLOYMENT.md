# Deployment Runbook — ApnaDemand Event Booking Platform

> Tasks 87 (staging) & 88 (production). **LIVE DEPLOYMENTS ARE DEFERRED** to a
> human operator with access to the target hosts/cloud account and secrets.
> Every command below is exact and runnable, but nothing is executed here.

Related docs: `docs/deployment/infrastructure.md`, `docs/deployment/domain-ssl.md`,
`docs/deployment/monitoring.md`, `docs/technical/environment-variables.md`.

## 0. Pipeline overview (already implemented)

| Workflow | File | Trigger | Action |
|----------|------|---------|--------|
| CI | `.github/workflows/ci.yml` | push / PR | lint + type-check + test (backend) and lint + type-check + build (3 frontends) |
| Build images | `.github/workflows/build.yml` | push to main/develop, tags `v*` | build + push images to GHCR |
| Deploy staging | `.github/workflows/deploy-staging.yml` | push to `develop`, manual | SSH pull-deploy + migrate + smoke test |
| Deploy production | `.github/workflows/deploy-production.yml` | tag `v*`, manual (gated) | backup + migrate + deploy + health verify |

Images: `ghcr.io/<owner>/apnademand-{backend,user,vendor,admin}`.

## 1. Pre-deployment checklist

- [ ] CI green on the commit/tag being deployed
- [ ] Target images built and pushed to GHCR (`build.yml` succeeded)
- [ ] Host has `docker` + `docker compose`, repo checked out at `DEPLOY_PATH`
- [ ] `.env` present on host (NOT committed) with all required secrets
- [ ] DNS + TLS configured (`docs/deployment/domain-ssl.md`)
- [ ] DB migration reviewed (`backend/prisma/migrations`)
- [ ] Database backup exists / will be taken (prod step does this automatically)

## 2. Environment variables on the host

Create `/opt/apnademand/.env` from `.env.example` and the per-service needs in
`docs/technical/environment-variables.md`. Minimum for prod compose:

```ini
GHCR_OWNER=<github-org-or-user>
IMAGE_TAG=v1.0.0            # the tag you are deploying
POSTGRES_USER=...
POSTGRES_PASSWORD=...
POSTGRES_DB=apnademand_db
REDIS_PASSWORD=...
ELASTIC_PASSWORD=...
DATABASE_URL=postgresql://USER:PASS@postgres:5432/apnademand_db
REDIS_URL=redis://:PASS@redis:6379
ELASTICSEARCH_NODE=http://elasticsearch:9200
JWT_SECRET=...
ENCRYPTION_KEY=...
RAZORPAY_KEY_ID=...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
SENTRY_DSN=...
# ...see docs/technical/environment-variables.md for the full list
```

## 3. Staging deploy (Task 87)

### Automated (preferred)
Push to `develop` (or run the workflow manually). `deploy-staging.yml` will SSH
to the staging host, pull images, restart the stack, run migrations, and smoke
test `https://staging-api.apnademand.com/health`.

Required GitHub **Environment `staging`** secrets: `STAGING_SSH_HOST`,
`STAGING_SSH_USER`, `STAGING_SSH_KEY`, `STAGING_DEPLOY_PATH`.

### Manual equivalent (on the staging host)
```bash
cd /opt/apnademand
git pull --ff-only
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml run --rm backend npm run db:migrate:prod
docker compose -f docker-compose.prod.yml up -d --remove-orphans
docker image prune -f
```

### Smoke tests (staging)
```bash
curl -fsS https://staging-api.apnademand.com/health
curl -fsS https://staging-api.apnademand.com/api/v1/monitoring/ready
curl -fsSI https://staging.apnademand.com           # 200
# Functional spot-checks: register a test user, list categories, run a search,
# create a test booking against Razorpay TEST keys, verify a webhook is received.
```

## 4. Production deploy (Task 88)

### Automated (gated, preferred)
Push a semver tag, e.g.:
```bash
git tag v1.0.0 && git push origin v1.0.0
```
`deploy-production.yml` runs against the GitHub **Environment `production`**
(configure **required reviewers** for manual approval). It will:
1. Take a DB backup (`npm run db:backup`).
2. Pull images, run `db:migrate:prod`, restart the stack.
3. Verify `https://api.apnademand.com/health`.
4. On failure, emit rollback guidance (see §6).

Required Environment `production` secrets: `PROD_SSH_HOST`, `PROD_SSH_USER`,
`PROD_SSH_KEY`, `PROD_DEPLOY_PATH`.

### Manual equivalent (on the production host)
```bash
cd /opt/apnademand
docker compose -f docker-compose.prod.yml exec -T backend npm run db:backup
git fetch --all --tags && git checkout v1.0.0
IMAGE_TAG=v1.0.0 docker compose -f docker-compose.prod.yml pull
IMAGE_TAG=v1.0.0 docker compose -f docker-compose.prod.yml run --rm backend npm run db:migrate:prod
IMAGE_TAG=v1.0.0 docker compose -f docker-compose.prod.yml up -d --remove-orphans
docker image prune -f
```

## 5. Post-deployment verification (Task 88)
```bash
curl -fsS https://api.apnademand.com/health                       # status: ok
curl -fsS https://api.apnademand.com/api/v1/monitoring/metrics     # deps "up"
```
- [ ] All three frontends load over HTTPS
- [ ] Auth login works; JWT issued
- [ ] Search returns results (ES up, or Postgres fallback)
- [ ] A booking + payment flow completes (verify Razorpay webhook signature OK)
- [ ] Error rate normal in Sentry; latency normal in CloudWatch (see monitoring.md)
- [ ] No error-level log spikes (`docker compose -f docker-compose.prod.yml logs -f backend`)

## 6. Rollback

```bash
# Re-deploy the previous known-good image tag:
IMAGE_TAG=<previous-tag> docker compose -f docker-compose.prod.yml up -d

# If a migration must be reverted, restore from the pre-deploy backup
# (npm run db:backup output) — see backend/docs/backups.md. Schema rollbacks
# should be rare; prefer forward-fix migrations.
```

## 7. Notes & blocked items

- **Deferred:** actual provisioning, DNS/cert issuance, and the deploy commands
  above require live infrastructure and secrets and have NOT been executed.
- Data stores in `docker-compose.prod.yml` are included for the single-VM
  option. For managed RDS/ElastiCache/OpenSearch, remove those services and
  point `DATABASE_URL`/`REDIS_URL`/`ELASTICSEARCH_NODE` at the managed endpoints.
- Always deploy to a new branch/tag; never hand-edit on the production host.
