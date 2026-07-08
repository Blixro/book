# Final System Verification Checklist

> Task 91 — Final system verification. Maps the platform's requirements and
> acceptance criteria to where they are implemented and how to verify them.
>
> **UAT and stakeholder sign-off are DEFERRED to a human.** This document is the
> verification artifact a human operator/QA lead uses to drive User Acceptance
> Testing and obtain sign-off. It does not by itself constitute acceptance.

## How to use this document

1. For each requirement area, confirm the implementation exists at the cited
   location (code is present in this repo).
2. Exercise the verification step (manually or via the cited automated tests).
3. Tick the **Verified by human** box during UAT.
4. Record critical bugs found, fix, re-verify.
5. Capture stakeholder sign-off in §"Sign-off" (deferred).

> **Note on source-of-truth:** the spec's `requirements.md` is currently empty in
> this workspace. The requirement areas below are reconstructed from the
> `_Requirements:_` references in `tasks.md` (numbers 1–16, 19, 20, 32 are cited)
> and the functional domains in `design.md`. The "37 requirements / 550+
> acceptance criteria" figure is the program target; the human verifier should
> reconcile this map against the canonical requirements once that document is
> restored.

## Status legend

- **Implemented** — code exists in the repo at the cited location.
- **Automated tests** — unit/integration/e2e coverage exists (`*.test.ts`, `backend/e2e/`).
- **[ ] Verified by human** — to be ticked during UAT (deferred).

---

## A. Functional requirements map

### Req 1 — Authentication & account management
- **Implemented:** `backend/src/routes/auth.ts`, `services/auth.service.ts`,
  `middleware/` (JWT verify, RBAC); frontends: login/register/OTP/reset pages.
- **Covers:** registration, email/phone (OTP) verification, login, JWT + refresh
  rotation, password reset, RBAC.
- **Tests:** `auth.service.test.ts`, `users.validators.test.ts`.
- **Verify:** register → verify → login → refresh → reset; role-gated route returns 403 for wrong role.
- [ ] Verified by human

### Req 2 — User profile & addresses
- **Implemented:** `routes/users.ts`, `users.validators.ts`.
- **Verify:** update profile, add/edit/delete address, account management.
- [ ] Verified by human

### Req 3 — Vendor onboarding & KYC
- **Implemented:** `routes/vendors.ts`; admin approval `routes/admin.ts`;
  branches/staff models; `backend/e2e/admin-approval.e2e.test.ts`.
- **Verify:** vendor registers → submits KYC → admin approves → listings unlock.
- [ ] Verified by human

### Req 4 — Categories & catalog
- **Implemented:** `routes/categories.ts` (+ `categories.test.ts`), sub-categories.
- **Verify:** category tree loads; admin can manage categories.
- [ ] Verified by human

### Req 5 — Service listings (multi-type)
- **Implemented:** `routes/services.ts`, plus category-specific:
  `roomTypes.ts`, `banquetHalls.ts`, `foodMenus.ts`, `decorationPackages.ts`,
  `salonServices.ts`, `djServices.ts`, `photographyServices.ts`,
  `tentHouseServices.ts`, `cateringServices.ts`.
- **Verify:** create/list/approve a service in each category; attributes render.
- [ ] Verified by human

### Req 6 — Availability & conflict detection
- **Implemented:** `routes/availability.ts`; conflict algorithm (design §"Availability Conflict Detection").
- **Verify:** booked dates blocked; overlapping booking is rejected.
- [ ] Verified by human

### Req 7 — Booking engine
- **Implemented:** `routes/bookings.ts`, `services/bookingValidation.service.ts`,
  `bookingPricing.service.ts`; `backend/e2e/booking-flow.e2e.test.ts` (per e2e dir).
- **Verify:** end-to-end create booking, status transitions, line items.
- [ ] Verified by human

### Req 8 — Quotes & negotiation
- **Implemented:** `routes/quotes.ts`, `services/quote.service.ts`.
- **Verify:** request quote → vendor responds → negotiate → accept/expire.
- [ ] Verified by human

### Req 9 — Site visits
- **Implemented:** `routes/siteVisits.ts`.
- **Verify:** schedule, reschedule, complete/cancel a site visit.
- [ ] Verified by human

### Req 10 — Search & ranking
- **Implemented:** `routes/search.ts`, `services/elasticsearch.service.ts`
  (+ `elasticsearch.ranking.test.ts`), Postgres fallback.
- **Verify:** search returns ranked results; with ES disabled, fallback still works.
- [ ] Verified by human

### Req 11 — Payments (Razorpay) & milestones
- **Implemented:** `routes/payments.ts`, `services/payment.service.ts`,
  `milestonePayment.service.ts` (+ `milestonePayment.service.test.ts`);
  webhook HMAC verification in `index.ts` raw-body hook.
- **Verify:** create order, capture, webhook signature accepted; milestone schedule generated.
- [ ] Verified by human

### Req 12 — Escrow wallet & ledger
- **Implemented:** `routes/escrow.ts`, `services/escrow.service.ts`.
- **Verify:** deposit on payment, hold, release on milestone/completion; ledger balances.
- [ ] Verified by human

### Req 13 — Settlements & payouts
- **Implemented:** `routes/settlements.ts`, `services/settlement.service.ts`
  (+ `settlement.service.test.ts`); admin payouts in `routes/admin.ts`.
- **Verify:** settlement computed (commission deducted), approved, payout tracked.
- [ ] Verified by human

### Req 14 — Reviews & ratings
- **Implemented:** `routes/reviews.ts`; admin moderation in `routes/admin.ts`.
- **Verify:** review only after completed booking; admin can moderate.
- [ ] Verified by human

### Req 15 — Cancellations & refunds
- **Implemented:** `routes/cancellations.ts`; design §"Cancellation & Refund Algorithm".
- **Verify:** refund amount matches policy/timing; escrow refund issued on approval.
- [ ] Verified by human

### Req 16 — Notifications (in-app/email/SMS)
- **Implemented:** `routes/notifications.ts`, `services/notification.service.ts`,
  `notificationQueue.ts`, `email.service.ts`, `sms.service.ts`, `push.service.ts`,
  `notificationTemplates.ts` (+ tests).
- **Verify:** milestone/event reminders sent; preferences respected.
- [ ] Verified by human

### Req 19 — Packages / bundles
- **Implemented:** `routes/packages.ts`, `services/packagePricing.service.ts`,
  `roomPackages.service.ts` (+ tests).
- **Verify:** build a multi-service package; pricing aggregates correctly.
- [ ] Verified by human

### Req 20 — Promotions, referrals, featured listings
- **Implemented:** `routes/promotions.ts` + `services/promotion.service.ts`,
  `routes/referrals.ts` + `referral.service.ts`; featured/lead-boost models.
- **Verify:** promo code applies; referral credited; featured listing ranks higher.
- [ ] Verified by human

### Req 32 — Admin operations & analytics
- **Implemented:** `routes/admin.ts` (+ `admin.vendors.test.ts`),
  `routes/dataExport.ts`, `services/audit.service.ts`; admin frontend pages.
- **Verify:** approvals, payouts, commissions, audit logs, analytics, exports.
- [ ] Verified by human

### Real-time (chat & live notifications)
- **Implemented:** `routes/chat.ts`, `services/chat.service.ts`,
  `socket.service.ts`, `realtime.service.ts`; `backend/docs/realtime.md`.
- **Verify:** socket connects via `/socket.io/`; chat + live notifications deliver.
- [ ] Verified by human

### Support & disputes
- **Implemented:** `routes/support.ts` (tickets, messages, attachments, disputes).
- **Verify:** create ticket, reply, internal notes, resolve.
- [ ] Verified by human

### Privacy & data rights (GDPR)
- **Implemented:** `routes/privacy.ts`; `backend/docs/data-privacy.md`.
- **Verify:** consent capture, data export request, deletion request.
- [ ] Verified by human

### Media upload (S3)
- **Implemented:** `routes/upload.ts`, `services/s3.service.ts` (+ tests),
  `scripts/setup-s3-cors.ts`.
- **Verify:** upload returns a stored reference; served via presigned URL/CDN.
- [ ] Verified by human

---

## B. Non-functional / cross-cutting verification

| Area | Implementation | Verify | Human ✓ |
|------|----------------|--------|---------|
| Health/readiness/metrics | `routes/monitoring.ts`, `/health` | endpoints return expected JSON | [ ] |
| Structured logging + request IDs | `utils/logger.ts`, `middleware/requestLogger.ts` | logs are JSON, `X-Request-ID` propagated | [ ] |
| Error tracking | `config/sentry.ts` | errors captured when `SENTRY_DSN` set | [ ] |
| Rate limiting | `express-rate-limit`, nginx `api_zone` | abusive traffic returns 429 | [ ] |
| Security headers / HSTS | Helmet in `index.ts`, `deploy/nginx/prod.conf` | HSTS + CSP/headers present over HTTPS | [ ] |
| CSRF protection | `middleware/csrf.ts` | cookie flows require CSRF token; Bearer exempt | [ ] |
| Field encryption (PII) | AES-256-GCM when `FIELD_ENCRYPTION_KEY` set | KYC/bank fields encrypted at rest | [ ] |
| Caching | `services/cacheService.ts`, `redis.service.ts` | cache hit/miss + invalidation correct | [ ] |
| Backups & restore | `npm run db:backup`, `backend/docs/backups.md` | backup produced; restore rehearsed | [ ] |
| Performance | design §"Scalability & Performance", `docs/performance.md` | p95 latency within target under load | [ ] |

---

## C. Automated test inventory (run before UAT)

> **Deferred in this environment** (do not run here). On a developer/CI machine:

```bash
# Backend unit + integration
cd backend && npm test

# Backend end-to-end (see backend/e2e/README.md)
cd backend && npm run test:e2e        # or the documented e2e command

# Frontends: type-check + build (per app)
cd fronted && npm run type-check && npm run build
cd vendor  && npm run type-check && npm run build
cd admin   && npm run type-check && npm run build
```

CI (`.github/workflows/ci.yml`) runs lint + type-check + tests (backend) and
lint + type-check + build (all three frontends) on every push/PR.

- [ ] CI green on the release commit/tag
- [ ] Backend unit + integration tests pass
- [ ] Backend e2e suite passes
- [ ] All three frontends build clean

---

## D. Pre-launch acceptance gates

- [ ] All Section A requirement areas verified by a human
- [ ] All Section B cross-cutting checks verified
- [ ] Section C test inventory green
- [ ] Reconcile this map against the canonical `requirements.md` (37 reqs / 550+
      acceptance criteria) once restored; close any gaps
- [ ] Staging deploy completed and smoke-tested (`DEPLOYMENT.md` §3)
- [ ] Production deploy + post-deploy verification (`DEPLOYMENT.md` §4–5)
- [ ] Monitoring/alerts live (`docs/deployment/monitoring.md`)
- [ ] Domain + SSL verified (`docs/deployment/domain-ssl.md`)

---

## E. Critical bugs found during UAT

| # | Area / Req | Description | Severity | Status | Fixed in |
|---|-----------|-------------|----------|--------|----------|
| _(to be filled during UAT)_ | | | | | |

---

## Sign-off — DEFERRED to human stakeholders

UAT execution and final acceptance must be performed and recorded by humans.

| Role | Name | Decision (Approve / Reject) | Date | Notes |
|------|------|-----------------------------|------|-------|
| QA Lead | _pending_ | _deferred_ | | |
| Product Owner | _pending_ | _deferred_ | | |
| Engineering Lead | _pending_ | _deferred_ | | |
| Business Stakeholder | _pending_ | _deferred_ | | |

> **Status: NOT SIGNED OFF.** Conduct UAT with real users, verify every box
> above against the canonical requirements, fix critical bugs, then collect
> sign-off here.
