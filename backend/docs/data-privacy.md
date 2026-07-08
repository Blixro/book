# Data Privacy, Retention & Cookie Consent (GDPR)

This document describes how the ApnaDemand platform handles personal data,
how long it is retained, and how cookie consent is obtained. It complements the
machine-readable endpoints exposed under `/api/v1/privacy/*` and the user-facing
GDPR endpoints under `/api/v1/users/me`.

_Requirements: 32.1, 32.2_

## 1. User rights & endpoints

| Right | Endpoint | Notes |
| --- | --- | --- |
| Access / portability | `GET /api/v1/users/me/data-export` | Returns all personal data for the authenticated user as a downloadable JSON document. Secrets are stripped; PAN is decrypted-then-masked; bank details are redacted. |
| Erasure / be forgotten | `DELETE /api/v1/users/me` | Anonymizes PII and deactivates the account. Blocked while active/disputed bookings exist. |
| Rectification | `PUT /api/v1/users/profile` | Update name, email, phone. |
| Withdraw consent | `PUT /api/v1/users/preferences` | Notification channel/type toggles. |
| Policy metadata | `GET /api/v1/privacy/policy`, `/terms`, `/cookie-policy`, `/retention` | Versioned policy documents consumed by the frontend. |

Admin/compliance bulk exports are available (admin-only, audit-logged) at
`GET /api/v1/admin/exports/:entity`.

All export and deletion operations are recorded in the audit log
(`PRIVACY_DATA_EXPORT`, `ACCOUNT_ANONYMIZED`, `DATA_EXPORTED`).

## 2. Data retention policy

Retention windows are configuration-driven (see `config.privacy`) and surfaced
at `GET /api/v1/privacy/retention`.

| Category | Retention | Rationale |
| --- | --- | --- |
| Account & profile | While account is active; anonymized on deletion request. Eligible for permanent purge `ACCOUNT_RETENTION_DAYS` (default 30) days after anonymization. | Service delivery. |
| Bookings & payments | Up to 8 years, de-linked from personal identity after account deletion. | Financial/tax (Indian Companies Act / IT Act) compliance. |
| Audit logs | `AUDIT_LOG_RETENTION_DAYS` (default 365 days). | Security & compliance traceability. |
| Marketing / analytics | Cleared immediately on account deletion. | No legal basis to retain after consent withdrawal. |

### Anonymization vs deletion

The right to be forgotten is implemented as **anonymization**: PII fields
(name, email, phone, profile picture, addresses, preferences, auth tokens/OTPs)
are scrubbed and replaced with non-identifying placeholders, while
financial/booking rows are retained in de-identified form to satisfy legal
retention obligations. Notifications (analytics/marketing-style data) are
deleted outright.

## 3. Data encryption

- **At rest (fields):** Sensitive vendor fields (PAN, bank account number) are
  encrypted with AES-256-GCM before storage via `utils/encryption.ts`. The key
  is read from `FIELD_ENCRYPTION_KEY`. The key is REQUIRED in production
  (startup fails fast if missing).
- **At rest (objects):** S3 uploads are written with server-side encryption
  (`S3_SERVER_SIDE_ENCRYPTION`, default `AES256`; `aws:kms` supported with
  `S3_KMS_KEY_ID`).
- **In transit:** HTTPS is enforced in production via HSTS
  (`Strict-Transport-Security`, `HSTS_MAX_AGE`, includeSubDomains + preload) and
  `Secure` cookie flags (`SECURE_COOKIES=true` in production). TLS termination
  is performed at the load balancer / reverse proxy in front of the API.

## 4. Cookie consent

The cookie consent metadata is served by `GET /api/v1/privacy/cookie-policy`
and consumed by the frontend cookie consent banner.

- **Banner behaviour:** Display `bannerNotice`, let the user accept/reject the
  non-essential categories, and remember the choice for `consentMaxAgeDays`
  (default 180) days. Re-prompt when the policy `version` changes.
- **Categories:**
  - `essential` (required, cannot be rejected): authentication & security,
    including the `csrfToken` double-submit cookie.
  - `analytics` (optional, disabled until consent).
  - `marketing` (optional, disabled until consent).
- **Essential cookies** are strictly necessary and exempt from consent under
  GDPR/ePrivacy; non-essential categories are opt-in only.

## 5. Third parties

- Razorpay — payment processing.
- Email/SMS providers — transactional notifications.

Contact: `PRIVACY_CONTACT_EMAIL` (default `privacy@apnademand.com`).
