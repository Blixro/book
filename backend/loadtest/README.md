# Load Testing Runbook (Tasks 82.1 / 82.2 / 82.3)

Load tests for the ApnaDemand backend, written for [k6](https://k6.io/).

> **Execution status: DEFERRED.** These tests require a *live, seeded* target
> environment (running API + Postgres + Redis + Elasticsearch, and valid auth
> tokens / seeded ids). They are **not** run as part of CI or the unit-test
> suite. Run them manually against a staging environment as described below.

---

## 1. Prerequisites

1. **Install k6** (it is a standalone binary, not an npm package):
   - macOS: `brew install k6`
   - Windows: `choco install k6` or `winget install k6 --source winget`
   - Linux: see <https://grafana.com/docs/k6/latest/set-up/install-k6/>
   - Docker: `docker run --rm -i grafana/k6 run - <loadtest/search.js`

2. **A running target environment** (preferably staging, never production for
   write/payment scenarios). The API base URL is passed via `-e BASE_URL=...`.

3. **Seed data + auth** for the write scenarios:
   - `AUTH_TOKEN` — a valid bearer access token for a test USER account.
   - `SERVICE_ID`, `VENDOR_ID` — an existing active service + its vendor.
   - `BOOKING_ID` — an existing booking owned by the token's user (payments).

   Without these, the write scenarios still run but exercise the
   validation/auth-rejection paths only.

---

## 2. Scenarios & files

| File          | Scenario              | Executor                | Default target          |
| ------------- | --------------------- | ----------------------- | ----------------------- |
| `search.js`   | Search endpoint       | constant-arrival-rate   | **1000 req/s** for `1m` |
| `booking.js`  | Booking creation      | ramping-vus             | up to 100 VUs           |
| `payment.js`  | Payment order         | ramping-vus             | up to 50 VUs            |
| `all.js`      | Mixed prod-like load  | all of the above        | search 1000 rps + writes|
| `lib/common.js` | Shared config/helpers | —                     | —                       |

---

## 3. Running

From the `backend/` directory (npm scripts wrap the k6 calls):

```bash
# Search at the headline 1000 req/s benchmark
BASE_URL=https://staging-api.apnademand.com npm run loadtest:search

# Booking creation (needs auth + seeded ids)
npm run loadtest:booking   # then pass -e flags, or export and use k6 directly

# Full mixed workload
npm run loadtest
```

Or call k6 directly to pass per-run variables:

```bash
k6 run -e BASE_URL=https://staging-api.apnademand.com \
       -e AUTH_TOKEN=eyJhbGc... \
       -e SERVICE_ID=svc_123 -e VENDOR_ID=ven_123 -e BOOKING_ID=bkg_123 \
       loadtest/all.js

# Override the search rate / duration:
k6 run -e TARGET_RPS=1500 -e DURATION=3m loadtest/search.js
```

---

## 4. Performance benchmarks (thresholds)

Thresholds are encoded in each script's `options.thresholds`; a run **fails**
(non-zero exit) if any are breached.

| Workload          | p95 latency | p99 latency | Error rate | Throughput      |
| ----------------- | ----------- | ----------- | ---------- | --------------- |
| Search            | < 200 ms    | < 500 ms    | < 1%       | ≥ 1000 req/s    |
| Booking creation  | < 500 ms    | < 1000 ms   | < 2%       | surge to 100 VU |
| Payment order     | < 800 ms    | < 1500 ms   | < 2%       | surge to 50 VU  |

Search has tight latency targets because it is Redis-cached and Elasticsearch
backed; the write paths get more headroom because they do DB inserts, escrow
ledger writes, and (payments) an external gateway call.

---

## 5. Reading results

After a run, k6 prints a summary. Key metrics:

- `http_req_duration` — look at `p(95)` / `p(99)`, not `avg`.
- `http_req_failed` — error rate; should be under the threshold.
- `iterations` / `http_reqs` — confirms the achieved request rate.
- `vus_max` — how many VUs were needed to sustain the arrival rate (a sudden
  climb signals the system is slowing down under load).

For trend dashboards, stream output to Grafana/InfluxDB or k6 Cloud:

```bash
k6 run --out json=results.json loadtest/search.js
```

---

## 6. Optimization notes — likely bottlenecks & mitigations (Task 82.3)

Because the live runs are deferred, the following is a static analysis of the
hot paths and the mitigations **already in place**, plus what to scale first if
a benchmark is missed. Update this section with concrete numbers after the
first real run.

### Likely bottlenecks (in order of expected impact)

1. **Search fan-out.** At 1000 req/s the search endpoint dominates.
   - *Mitigations in place:* Redis result cache (60s TTL, keyed by params hash),
     Elasticsearch as the primary engine with a PostgreSQL fallback, and a
     popular-query hot cache. Cached hits return without touching ES/DB.
   - *If missed:* raise `SEARCH_CACHE_TTL`, scale Elasticsearch shards/replicas,
     and add more API instances behind the load balancer (search is stateless).

2. **Database connection pool exhaustion** on write surges.
   - *Mitigations in place:* centralized pooling via `config/database.ts`
     (`connection_limit`, `pool_timeout`) — see `docs/performance.md`.
   - *If missed (P2024 timeouts):* raise `DATABASE_CONNECTION_LIMIT` while
     keeping `limit * instances < max_connections`, or front Postgres with
     **PgBouncer** (`DATABASE_USE_PGBOUNCER=true`).

3. **Booking creation contention** (availability checks + escrow + inserts).
   - *Mitigations in place:* composite indexes on `(vendorId, status)`,
     `(status, eventDate)`; availability blocks indexed on `(startDate, endDate)`.
   - *If missed:* batch/serialize availability checks, move non-critical work
     (notifications, search reindex) off the request path — already
     fire-and-forget — and ensure transactions are short.

4. **Payment gateway latency** (external Razorpay call).
   - *Mitigations in place:* gateway call is isolated; escrow ledger is the
     source of truth and reconciled separately.
   - *If missed:* this is upstream latency, not ours — verify it is not holding
     a DB transaction open, and consider an async/queued confirmation model.

5. **Read-heavy admin/analytics queries** competing with transactional load.
   - *Mitigations in place:* optional **read replica**
     (`DATABASE_READ_REPLICA_URL`) to route heavy reads off the primary.

### Caching & query mitigations already implemented

- Redis caching on search, suggestions, location autocomplete, service detail
  (tag-based eviction), and popular searches — all degrade gracefully when
  Redis is down.
- Comprehensive single + composite indexes on every hot query path
  (see `docs/performance.md` §1.1).
- Connection pooling tuned centrally; read-replica routing available.
- GZIP compression on all responses; pagination on every list endpoint.

### Scaling levers (in order)

1. Horizontal-scale API instances (stateless) behind the LB.
2. Add Redis memory / increase cache TTLs for read-heavy endpoints.
3. Scale Elasticsearch (shards/replicas) for search.
4. Add PgBouncer + tune `connection_limit`; add a read replica.
5. Vertically scale Postgres only after pooling/replica options are exhausted.
