# End-to-End Tests (Task 83.1)

API-level E2E suites built on [supertest](https://github.com/ladjs/supertest) +
Jest. They drive the real HTTP stack (middleware → routes → services → DB) of a
**running** server, exercising complete user journeys.

> **Execution status: DEFERRED (Task 83.2).** These suites require a live,
> seeded environment and are intentionally excluded from the default unit-test
> run (`npm test`, whose Jest roots are `src/`). Run them explicitly with
> `npm run e2e` once a target environment is available.

## Suites

| File                              | Journey                                            |
| --------------------------------- | -------------------------------------------------- |
| `user-booking-journey.e2e.test.ts`| Register → search → check availability → book      |
| `vendor-onboarding.e2e.test.ts`   | Vendor registration → profile read/update          |
| `admin-approval.e2e.test.ts`      | Admin lists pending vendors → approve / reject      |
| `payment-refund.e2e.test.ts`      | Payment order → verify (reject forged) → refund     |

Shared helpers live in `helpers/client.ts`; global setup in `setup.ts`.

## Prerequisites

1. A running API: `npm run dev` (or a deployed staging URL).
2. Postgres + Redis + Elasticsearch reachable by that API.
3. Seed data for catalog-dependent steps and admin credentials.

## Configuration (env vars)

| Var                 | Purpose                                              | Default                 |
| ------------------- | ---------------------------------------------------- | ----------------------- |
| `E2E_BASE_URL`      | Base URL of the running API                          | `http://localhost:4000` |
| `E2E_ADMIN_EMAIL`   | Admin login for the approval suite                   | — (suite skips if unset)|
| `E2E_ADMIN_PASSWORD`| Admin password                                       | —                       |
| `E2E_SERVICE_ID`    | Seeded active service id (payment/refund suite)      | —                       |
| `E2E_VENDOR_ID`     | Seeded vendor id (payment/refund suite)              | —                       |

User accounts are created on the fly with unique email/phone per run, so the
suites are safe to re-run.

## Running

```bash
# Against a locally running server
npm run e2e

# Against staging with admin + seed ids
E2E_BASE_URL=https://staging-api.apnademand.com \
E2E_ADMIN_EMAIL=admin@apnademand.com \
E2E_ADMIN_PASSWORD=... \
E2E_SERVICE_ID=svc_123 E2E_VENDOR_ID=ven_123 \
npm run e2e
```

## Design notes

- Suites degrade gracefully when seed data is absent (catalog-dependent steps
  log a warning and short-circuit) so the scaffold runs anywhere; assertions
  tighten automatically once seed data exists.
- Negative paths are always asserted (unauthenticated access is rejected,
  forged payment signatures are rejected) since they need no seed data.
- The hosted Razorpay checkout cannot be automated headlessly; the payment
  suite verifies our signature-rejection guard and drives refunds through the
  cancellation workflow.
