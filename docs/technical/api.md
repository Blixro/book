# API Documentation

> Task 89 — API documentation. Source of truth: the Express routers under
> `backend/src/routes/` (mounted in `routes/index.ts`). A machine-readable
> OpenAPI stub lives alongside this file at `openapi.yaml`.

## Conventions

- **Base URL:** `https://api.apnademand.com/api/v1` (dev: `http://localhost:4000/api/v1`)
- **Legacy `/api/*`** requests 308-redirect to `/api/v1/*`.
- **Auth:** `Authorization: Bearer <accessToken>`. Tokens issued by `/auth`.
  Access tokens are short-lived (`JWT_ACCESS_EXPIRES_IN`, default 15m); refresh
  via the refresh token.
- **CSRF:** state-changing requests use CSRF protection; stateless Bearer-token
  API calls are exempt (see `middleware/csrf.ts`).
- **Rate limiting:** global `express-rate-limit`; expect `429` on abuse.
- **Correlation:** send/observe `X-Request-ID` for tracing (echoed in logs).
- **Content type:** `application/json`; body limit 10mb. Uploads via `/upload`.
- **Errors:** JSON `{ "error" | "message", ... }` with appropriate HTTP status
  (400 validation, 401 unauth, 403 forbidden, 404 not found, 409 conflict, 429,
  500). Validation uses `express-validator` / `zod`.

## Health & monitoring (unauthenticated)
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/health` (root, not under /api/v1) | DB+Redis health, version, env |
| GET | `/api/v1/monitoring/health` | Liveness + uptime |
| GET | `/api/v1/monitoring/ready` | Readiness (DB required, Redis soft) |
| GET | `/api/v1/monitoring/metrics` | Memory, deps, sockets, feature flags |

## Resource groups (mounted under `/api/v1`)

| Prefix | Router | Responsibility |
|--------|--------|----------------|
| `/auth` | auth.ts | Register, login, refresh, logout, password reset, OTP |
| `/users` | users.ts | Profile, addresses, account management |
| `/categories` | categories.ts | Service categories (banquet, salon, catering, DJ, photography, tent, etc.) |
| `/vendors` | vendors.ts | Vendor profiles, onboarding, KYC, listings; `GET /vendors/:id/reviews` |
| `/services` | services.ts | Vendor service listings; `GET /services/:id/reviews` |
| `/availability` | availability.ts | Availability calendars, conflict checks |
| `/bookings` | bookings.ts | Create/manage bookings, milestone payment schedule, status |
| `/quotes` | quotes.ts | Quote request, negotiation, accept/reject, expiry |
| `/site-visits` | siteVisits.ts | Schedule/manage physical site visits |
| `/payments` | payments.ts | Razorpay orders, capture, **`POST /payments/webhook`** (HMAC-verified) |
| `/escrow` | escrow.ts | Escrow wallet hold/release ledger |
| `/settlements` | settlements.ts | Vendor settlements; admin: `/admin/settlements` |
| `/cancellations` | cancellations.ts | Cancellation + refund calc; admin: `/admin/cancellations` |
| `/packages` | packages.ts | Service packages/bundles; admin: `/admin/packages` |
| `/promotions` | promotions.ts | Promo codes / discounts |
| `/referrals` | referrals.ts | Referral program |
| `/reviews` | reviews.ts | Reviews + ratings; admin moderation: `/admin/reviews` |
| `/search` | search.ts | Service search & ranking (ES with Postgres fallback) |
| `/upload` | upload.ts | Media upload to S3 (presigned/multipart) |
| `/notifications` | notifications.ts | In-app/email/SMS notifications, preferences |
| `/chat` | chat.ts | Real-time chat (Socket.io backed) |
| `/support` | support.ts | Support tickets, disputes |
| `/privacy` | privacy.ts | GDPR: consent, data export request, deletion |
| `/admin` | admin.ts | Admin: users, vendors approvals, payouts, commissions, audit logs, analytics |
| `/admin/exports` | dataExport.ts | Admin data exports |
| `/monitoring` | monitoring.ts | Health/ready/metrics (above) |

## Real-time (Socket.io)

Connect to the same origin as the API (`/socket.io/`). Used for live
notifications and chat. Authenticate the socket handshake with the access
token. See `backend/docs/realtime.md`.

## Webhooks

- **`POST /api/v1/payments/webhook`** — Razorpay events. The raw request body is
  preserved (`index.ts` `verify` hook) so the `X-Razorpay-Signature` HMAC-SHA256
  can be verified against the exact signed bytes using `RAZORPAY_WEBHOOK_SECRET`.
  Configure the endpoint in Razorpay Dashboard → Settings → Webhooks.

## Generating full interactive API docs

The backend does not yet bundle Swagger UI. Two supported paths to a complete,
always-accurate spec:

### Option A — Annotate + generate (recommended)
1. `npm i swagger-jsdoc swagger-ui-express` in `backend`.
2. Add JSDoc `@openapi` blocks above each route handler.
3. Mount a docs route, e.g.:
   ```ts
   import swaggerUi from "swagger-ui-express";
   import swaggerJsdoc from "swagger-jsdoc";
   const spec = swaggerJsdoc({
     definition: { openapi: "3.0.3", info: { title: "ApnaDemand API", version: "1.0.0" } },
     apis: ["./src/routes/*.ts"],
   });
   app.use("/api/v1/docs", swaggerUi.serve, swaggerUi.setup(spec));
   ```
4. Browse `http://localhost:4000/api/v1/docs`.

### Option B — Hand-maintained spec
Extend the `openapi.yaml` stub in this folder and render it with any OpenAPI
viewer (Redoc, Swagger UI, Stoplight). Keep it in sync with the routers.

> Until interactive docs are wired, this file + `openapi.yaml` + the routers are
> the authoritative API reference.
