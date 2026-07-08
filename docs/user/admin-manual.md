# Admin Operations Manual

> Task 90 — Admin operation manual. Reference for platform operators using the
> admin panel: vendor approvals, bookings/payments oversight, escrow & payouts,
> commissions, disputes/support, reviews moderation, analytics, and settings.
> Backed by the `/api/v1/admin` routes (`backend/src/routes/admin.ts`).

## Access and roles

- Sign in to the admin panel with an **admin** account.
- Actions are governed by role-based access control (RBAC). Sensitive operations
  are recorded in the **audit log** (who did what, when).

## 1. Dashboard & analytics

- The **Dashboard** summarizes platform health: bookings, revenue, active vendors,
  pending approvals, disputes.
- **Analytics** and **Reports** provide trends (bookings, GMV, commissions,
  payouts) with charts and exportable data.

## 2. Vendor approvals (KYC)

1. Go to **Vendor Approvals**.
2. Review each vendor's profile and KYC documents.
3. **Approve** to make their listings eligible, or **request changes / reject**
   with a reason. The vendor is notified automatically.
4. You can suspend or reactivate vendors from **Vendors**.

## 3. Users & vendors management

- **Users:** search, view, and manage customer/vendor/admin accounts; change
  status (active/suspended).
- **Vendors:** view details, listings, settlements, and performance; manage status.

## 4. Categories & catalog

- Manage **Categories** and sub-categories that organize all services.
- Ensure category-specific configuration (e.g. commission rules) is correct.

## 5. Bookings & payments oversight

- **Bookings:** browse and inspect any booking, its milestone schedule, and status.
- **Payments:** view gateway payments and reconcile against bookings.
- Open a **Booking detail** to see the full lifecycle and related chat/support.

## 6. Escrow, settlements & payouts

- **Escrow** holds customer funds; the escrow ledger is the source of truth for
  held money.
- **Settlements:** review amounts owed to vendors after commission; approve them.
- **Payouts:** process/track bank payouts for approved settlements.
- **Commissions:** configure platform commission rules (global or per category).

## 7. Cancellations, disputes & support

- **Cancellations:** review cancellation requests; the refund amount is computed
  from policy and timing. Approve/reject and trigger escrow refunds.
- **Disputes / Support Tickets:** respond to and resolve tickets from customers
  and vendors. Use internal notes for team-only context; mediate disputes using
  the escrow and booking records.

## 8. Reviews moderation

- **Reviews:** moderate flagged or reported reviews; approve, hide, or remove per
  policy. This keeps ratings trustworthy.

## 9. Platform settings

- **Settings:** manage platform-wide configuration (key/value settings store) —
  e.g. feature toggles, default policies, and operational parameters.

## 10. Audit logs & data exports

- **Audit Logs:** trace administrative and security-relevant actions.
- **Data exports:** generate admin exports for reporting/compliance.

## Operational good practice

- Verify vendor KYC carefully before approval — it's the platform's trust anchor.
- Resolve disputes using documented evidence (chat, booking, escrow ledger).
- Watch the dashboard for spikes in cancellations, failed payments, or disputes.
- All money movement flows through escrow; reconcile settlements/payouts against
  the escrow ledger.
- Treat the audit log as the record of truth for sensitive changes.

## Related operational docs

- Health/monitoring: `docs/deployment/monitoring.md`
- Troubleshooting: `docs/technical/troubleshooting.md`
- Backups & restore: `backend/docs/backups.md`
- Data privacy (GDPR): `backend/docs/data-privacy.md`
