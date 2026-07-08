# Cloud Infrastructure Provisioning Guide

> Task 86.1 — Provision cloud resources (AWS reference architecture).
>
> **Status: LIVE PROVISIONING DEFERRED.** This document and the companion
> Terraform under `docs/deployment/terraform/` describe and codify the target
> infrastructure. Running `terraform apply` (or the equivalent console steps)
> against a real cloud account must be performed by a human operator with
> billing-enabled credentials. Nothing here provisions resources on its own.

## 1. Target architecture (AWS, ap-south-1 / Mumbai)

ApnaDemand runs as a containerized modular monolith (backend API + 3 SPA
frontends) backed by managed data services.

| Layer | AWS service | Purpose | Notes |
|-------|-------------|---------|-------|
| Compute | ECS Fargate (or a single EC2 + Docker Compose) | Runs backend + frontend containers | Fargate for managed scaling; EC2+compose for low-cost single-VM |
| Database | RDS for PostgreSQL 15 | Primary relational store | Multi-AZ in prod; optional read replica (`DATABASE_READ_REPLICA_URL`) |
| Cache / sessions | ElastiCache for Redis 7 | Caching, sessions, rate limiting, notification queue | Cluster mode disabled is sufficient initially |
| Search | OpenSearch (Elasticsearch-compatible) 8.x | Service search & ranking | App falls back to Postgres search if unavailable |
| Object storage | S3 | Media uploads (images, documents) | Private bucket + presigned URLs |
| CDN | CloudFront | Edge caching for frontends + S3 media | TLS via ACM |
| DNS | Route 53 | Domain + records | See `domain-ssl.md` |
| Secrets | SSM Parameter Store / Secrets Manager | Runtime secrets (JWT, Razorpay, DB creds) | Never bake into images |
| Observability | CloudWatch + Sentry | Logs, metrics, alarms, error tracking | See `monitoring.md` |
| Registry | ECR or GHCR | Container images | CI publishes to GHCR by default (see `build.yml`) |

```
                    Route 53 (apnademand.com)
                            |
                       CloudFront (TLS via ACM)
              ┌─────────────┼───────────────┐
        user-web        vendor-web        admin-web         (S3/CloudFront or ECS+nginx)
              └─────────────┼───────────────┘
                            |  /api, /socket.io
                    ALB  ->  ECS Fargate (backend:4000)
                            |
        ┌───────────────┬───┴────┬─────────────────┐
   RDS Postgres   ElastiCache  OpenSearch        S3 (uploads)
```

## 2. Resource inventory & sizing (starting point)

| Resource | Suggested initial size | Scale path |
|----------|------------------------|-----------|
| RDS PostgreSQL | db.t4g.medium, 50 GB gp3, Multi-AZ | Vertical bump + read replica |
| ElastiCache Redis | cache.t4g.small, 1 node | Add replica / cluster mode |
| OpenSearch | t3.small.search x2, 20 GB EBS | Larger data nodes + dedicated master |
| ECS backend | 2 tasks x 0.5 vCPU / 1 GB | Increase desired count behind ALB |
| S3 | 1 private bucket | Lifecycle rules to IA/Glacier |
| CloudFront | 1 distribution | Add behaviors / multiple origins |

Keep `DATABASE_CONNECTION_LIMIT * task_count` below the RDS `max_connections`
limit (see env var docs). Use PgBouncer or RDS Proxy if you scale tasks high.

## 3. Provisioning options

### Option A — Terraform (recommended, codified)

Skeleton modules are provided under `docs/deployment/terraform/`. They are
intentionally a documented starting point, not a turnkey apply.

```bash
cd docs/deployment/terraform
terraform init
terraform plan  -var-file=prod.tfvars      # review the plan — DO NOT skip
terraform apply -var-file=prod.tfvars      # DEFERRED: human operator runs this
```

State should be stored remotely (S3 backend + DynamoDB lock) before any team
use — configure `backend.tf` (commented template included).

### Option B — Console / CLI runbook (manual)

If you prefer click-ops or `aws` CLI, provision in this order so dependencies
exist before dependents:

1. **Networking** — VPC, 2 public + 2 private subnets across AZs, IGW, NAT GW,
   route tables. Security groups: `sg-alb` (80/443 from world), `sg-app`
   (4000 from `sg-alb`), `sg-data` (5432/6379/9200 from `sg-app` only).
2. **S3 bucket** — `apnademand-uploads-prod`, Block Public Access ON, default
   encryption (SSE-S3/KMS). Configure CORS — `backend/src/scripts/setup-s3-cors.ts`
   (`npm run s3:setup-cors`) sets the required rules.
3. **RDS PostgreSQL** — engine 15, Multi-AZ, in private subnets, `sg-data`,
   automated backups (7–30 days), deletion protection ON.
4. **ElastiCache Redis** — 7.x, private subnets, `sg-data`, AUTH token + encryption in transit.
5. **OpenSearch** — 8.x compatible, private subnets, fine-grained access control.
6. **ECR/GHCR** — image repos (CI uses GHCR; switch to ECR by editing `build.yml`).
7. **ECS cluster + ALB** — Fargate service for `backend`, target group on 4000,
   health check path `/health`. Frontends via S3+CloudFront or sibling ECS services.
8. **ACM + CloudFront + Route 53** — see `domain-ssl.md`.
9. **CloudWatch + Sentry** — see `monitoring.md`.

## 4. Secrets to create before first deploy

Store these in SSM/Secrets Manager (NOT in the repo). They map to the backend
env vars documented in `docs/technical/environment-variables.md`:

- `DATABASE_URL` (RDS endpoint, app user)
- `REDIS_URL` / `REDIS_PASSWORD` (ElastiCache AUTH)
- `ELASTICSEARCH_NODE` (+ `ELASTICSEARCH_USERNAME`/`PASSWORD` or API key)
- `JWT_SECRET`, `ENCRYPTION_KEY`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `AWS_S3_BUCKET`, `AWS_REGION` (+ IAM role preferred over static keys)
- `SENDGRID_API_KEY`, SMS provider creds
- `SENTRY_DSN`

## 5. Self-hosted single-VM alternative (lowest cost)

For staging or a small launch you can skip managed services and run everything
on one VM with `docker-compose.prod.yml` (it includes postgres/redis/
elasticsearch services and an nginx proxy). See `DEPLOYMENT.md`. Trade-off: you
own backups, patching, and HA. Migrate to managed services as load grows by
pointing `DATABASE_URL` / `REDIS_URL` / `ELASTICSEARCH_NODE` at them and
removing the local data services from the compose file.

## 6. Cost & teardown notes

- Tag every resource with `project=apnademand`, `env=<staging|prod>` for cost
  attribution and clean teardown.
- `terraform destroy` (or reverse the manual order) tears everything down.
  **RDS deletion protection and final snapshots must be handled explicitly.**

## Deferred actions checklist (human operator)

- [ ] Create / select AWS account and configure billing alerts
- [ ] Configure Terraform remote state backend
- [ ] `terraform apply` (or run the manual runbook)
- [ ] Create all secrets in SSM/Secrets Manager
- [ ] Run `npm run s3:setup-cors` against the prod bucket
- [ ] Validate security groups restrict data stores to the app tier only
