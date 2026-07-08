# Performance Optimization Guide

Covers backend performance work for **Task 80 (database queries)** and
**Task 81 (API response times)**. This is operational guidance — the indexes,
pooling, pagination, and compression described here are already implemented in
the codebase; this document explains how they fit together and how to verify
and extend them.

---

## 1. Database Query Optimization (Task 80)

### 1.1 Indexing strategy

All hot query paths are indexed in `prisma/schema.prisma`. The indexing
philosophy is:

- **Single-column indexes** on every foreign key and on columns used as
  standalone filters (`status`, `serviceType`, `eventDate`, `rating`, …).
- **Composite indexes** for the common "filter + sort" and "owner + status"
  access patterns, so Postgres can satisfy both the `WHERE` predicate and the
  `ORDER BY` from a single index instead of a filter-then-sort.

Key composites already in place (non-exhaustive):

| Model               | Index                                            | Serves                                                            |
| ------------------- | ------------------------------------------------ | ----------------------------------------------------------------- |
| `Service`           | `(status, serviceType)`, `(status, featured)`    | Search/discovery filters on ACTIVE services                       |
| `Service`           | `(vendorId, status)`                             | Vendor dashboard service lists                                    |
| `Booking`           | `(userId, status)`, `(vendorId, status)`         | Role-aware booking list endpoints                                 |
| `Booking`           | `(status, eventDate)`, `(status, paymentStatus, eventDate)` | `bookingStatus.job` / `escrowAutoRelease.job` scans   |
| `Payment`           | `(userId, status)`, `(vendorId, status)`         | Role-aware payment list endpoints                                 |
| `PaymentMilestone`  | `(status, dueDate)`                              | `paymentReminder.job` due-window scan                             |
| `EscrowTransaction` | `(walletId, createdAt desc)`                     | Wallet ledger, time-ordered                                       |
| `QuoteRequest`      | `(status, expiresAt)`                            | `quoteExpiration.job`                                             |
| `Review`            | `(vendorId, status)`, `(serviceId, status)`      | Vendor/service review listings (ACTIVE only)                      |
| `Notification`      | `(userId, read)`                                 | Notification bell list + unread count                             |
| `FeaturedListing`   | `(status, endDate)`                              | Active featured-listing resolution for ranking                    |

> **Rule of thumb:** the leading column of a composite index must match the
> most selective equality predicate; the trailing column should match either a
> secondary equality or the `ORDER BY` column.

### 1.2 Finding slow queries

Enable Prisma query logging to capture timings:

```bash
DATABASE_LOG_QUERIES=true npm run dev
```

(Default-on in development via `config.database.logQueries`.) Watch for queries
that scan more rows than they return, or that appear with high frequency.

### 1.3 EXPLAIN ANALYZE workflow

For any suspect query, capture the actual SQL Prisma emits (from the query log)
and run it through Postgres:

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM bookings
WHERE user_id = '...' AND status = 'CONFIRMED'
ORDER BY created_at DESC
LIMIT 20;
```

Read the plan top-down:

- **`Seq Scan` on a large table** → a filtered column is missing an index. Add
  one to the model in `schema.prisma`.
- **`Index Scan` followed by `Sort`** → the `ORDER BY` is not covered. Promote
  the index to a composite that includes the sort column (e.g.
  `(user_id, status)` + `created_at` ordering, or an explicit
  `@@index([createdAt(sort: Desc)])`).
- **High `Rows Removed by Filter`** → the index is not selective enough; add a
  composite with the additional equality predicate.
- **`actual time` >> `estimated`** → statistics are stale. Run
  `ANALYZE <table>;` (autovacuum normally handles this).

Verify the win by re-running `EXPLAIN ANALYZE` and confirming a switch from
`Seq Scan` → `Index Scan`/`Index Only Scan` and a lower total `actual time`.

To add an index, edit `schema.prisma`, then:

```bash
npm run db:migrate        # dev: creates + applies a migration
# or for an existing DB without a migration history:
npm run db:push
```

### 1.4 Connection pooling

Prisma owns an internal connection pool. Its knobs are surfaced in
`config.database` and applied centrally in `config/database.ts`
(`buildPooledDatabaseUrl()`), which appends `connection_limit`, `pool_timeout`,
and `connect_timeout` to the connection URL. The app constructs its client via
`createPrismaClient()` so the tuned pool is always used.

| Env var                      | Default | Meaning                                              |
| ---------------------------- | ------- | ---------------------------------------------------- |
| `DATABASE_CONNECTION_LIMIT`  | `10`    | Max connections per API instance                     |
| `DATABASE_POOL_TIMEOUT`      | `10`    | Seconds to wait for a free connection (P2024 if not) |
| `DATABASE_CONNECT_TIMEOUT`   | `10`    | Seconds for the initial connect/handshake            |
| `DATABASE_USE_PGBOUNCER`     | `false` | Behind PgBouncer/Accelerate: disables prepared stmts |

**Sizing:** keep `connection_limit * number_of_instances` below the Postgres
`max_connections` ceiling (or the PgBouncer pool size). For serverless or very
high instance counts, put **PgBouncer** (transaction mode) in front and set
`DATABASE_USE_PGBOUNCER=true`.

### 1.5 Read replicas

For read-heavy workloads (analytics, admin list views, the Postgres search
fallback), set `DATABASE_READ_REPLICA_URL`. `createReadReplicaClient()` returns
a replica-bound client, or `null` when unset so callers fall back to the
primary. **Caveat:** replicas are eventually consistent — never perform
read-after-write of critical state (e.g. a just-created booking) against the
replica within the same request.

---

## 2. API Response Time Optimization (Task 81)

### 2.1 Pagination (implemented)

All list endpoints paginate with a `page`/`limit` pair and return a
`pagination: { page, limit, total, totalPages }` envelope. The default page
size is **20** and limits are validated/capped by the per-route Zod/express
validators. Examples: `GET /services`, `POST /search/services`,
`GET /support/tickets`, `GET /site-visits`, `GET /settlements`.

**When adding a new list endpoint**, always:

1. Accept `page` (default 1) and `limit` (default 20, cap at 100).
2. Compute `skip = (page - 1) * limit` and pass `skip` + `take: limit`.
3. Run the `count` and `findMany` in a single `Promise.all`.
4. Return the standard `pagination` envelope.

### 2.2 Payload trimming (field selection)

Reduce payload size by selecting only the fields a client needs rather than
returning whole rows + deep relations.

- Prefer `select` over `include` on list endpoints. Lists rarely need every
  column or full nested relations — return ids/names/thumbnails and let the
  detail endpoint return the full object.
- For relations on lists, use a nested `select` to pull just display fields,
  e.g. `user: { select: { name: true, profilePicture: true } }` (already done
  in `vendors.ts`).
- Never return sensitive columns to clients (`passwordHash`, raw `bankDetails`,
  tokens). Map rows through view builders (see `toSettlementView`).
- Cap nested collections on list responses with `take` (e.g. recent reviews).

### 2.3 GZIP compression (implemented)

`compression()` is mounted globally in `src/index.ts` before the routes, so all
responses above the compression threshold (~1KB) are gzip-encoded when the
client sends `Accept-Encoding: gzip`. No per-route work is needed.

> In production, TLS termination / the reverse proxy (nginx) may also compress.
> Compressing once is enough — keep app-level compression for direct-to-node
> deployments and disable at the proxy if double-compression is observed.

### 2.4 Image optimization (lazy loading + WebP)

Image transcoding uses `sharp` (already a dependency) at the upload path.
Guidance:

- **WebP:** transcode uploaded images to WebP (with a JPEG fallback for old
  clients) to cut payload ~25-35% vs JPEG at equivalent quality. Generate
  responsive sizes (e.g. thumb/medium/large) at upload time.
- **Lazy loading:** the API returns image URLs; frontends should render
  `<img loading="lazy" …>` and use `srcset`/`sizes` for responsive delivery.
  Carousels/grids should defer off-screen images.
- **CDN/cache headers:** serve media from S3 behind a CDN with long
  `Cache-Control: public, max-age=31536000, immutable` (content-hashed keys).

### 2.5 Caching (implemented)

Read-heavy endpoints are backed by Redis (`redisService`) with short TTLs and
tag-based invalidation:

- Search results (`POST /search/services`) — 60s TTL keyed by params hash.
- Suggestions / location autocomplete — 300s / 600s TTL.
- Service detail pages — hot-data cache with tag-based eviction on update.
- Popular searches — rolling counters + cached hot data.

All caching degrades gracefully: when Redis is unavailable, handlers compute
fresh results.

---

## 3. Verification checklist

- [ ] `EXPLAIN ANALYZE` on the top 5 slowest logged queries shows index scans.
- [ ] `connection_limit * instances` < Postgres `max_connections`.
- [ ] Every list endpoint returns a `pagination` envelope and caps `limit`.
- [ ] List endpoints `select` only needed fields; no secrets in responses.
- [ ] `compression()` present before routes in `src/index.ts`.
- [ ] Load test benchmarks met — see `loadtest/README.md`.
