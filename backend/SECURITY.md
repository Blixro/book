# Security Hardening & Compliance

This document describes the security controls implemented in the ApnaDemand
backend (Phase 29 — tasks 78 & 79) and the operational expectations for
deploying them safely.

> All controls degrade gracefully when optional keys/services are absent so the
> app boots in local/dev, but several MUST be configured in production (called
> out below).

---

## 78.1 Security headers & secure cookies

Configured in `src/index.ts` via [Helmet](https://helmetjs.github.io/):

- **Content-Security-Policy (CSP)** — restrictive `default-src 'self'`, blocks
  `object-src`, constrains scripts/styles/images.
- **HSTS** — `Strict-Transport-Security` with `includeSubDomains` + `preload`.
  Max-age is `HSTS_MAX_AGE` (default 180 days). Only effective when the response
  is served over HTTPS (see TLS expectations below).
- **Frameguard** (`X-Frame-Options: DENY`) — clickjacking protection.
- **Referrer-Policy: no-referrer**.

**Secure cookies** — all cookies are issued through
`secureCookieOptions()` (`src/utils/cookies.ts`), driven by config:

| Env var          | Default (prod / dev) | Effect                                  |
| ---------------- | -------------------- | --------------------------------------- |
| `SECURE_COOKIES` | `true` / `false`     | Adds the `Secure` flag (HTTPS-only)     |
| `COOKIE_SAMESITE`| `lax`                | `SameSite` policy (`lax`/`strict`/`none`)|

`SameSite=None` automatically forces `Secure` to remain spec-compliant. The
only cookie currently set is the CSRF double-submit token (`csrfToken`), which
is intentionally **not** `httpOnly` so the client can echo it back in the
`X-CSRF-Token` header.

---

## 78.2 Data encryption

### Field-level encryption at rest (PAN / bank details)

- Implemented in `src/utils/encryption.ts` using **AES-256-GCM** (authenticated
  encryption) from Node's built-in `crypto` — no external dependency.
- Sensitive vendor fields are encrypted on write in `src/routes/vendors.ts`
  (`panNumber`, `bankDetails.accountNumber`) and decrypted/masked on read
  (data export, admin export, settlement views).
- **Key:** `FIELD_ENCRYPTION_KEY` — accepts a 64-char hex string, a base64
  string decoding to 32 bytes, or any passphrase (normalized via SHA-256).
- **Graceful degradation:** when the key is absent the helpers pass through
  plaintext so dev still works. **Production fails fast** at startup
  (`assertEncryptionConfigured()` in `src/index.ts`) if the key is missing.
- Values are stored in a self-describing envelope (`enc:v1:<iv>:<tag>:<cipher>`)
  so encrypted and legacy-plaintext rows can coexist during rollout.

Generate a key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### S3 at-rest encryption

All objects written to S3 (`src/services/s3.service.ts`) carry server-side
encryption headers via `serverSideEncryptionParams()`:

| Env var                     | Default   | Meaning                                       |
| --------------------------- | --------- | --------------------------------------------- |
| `S3_SERVER_SIDE_ENCRYPTION` | `AES256`  | `AES256` (SSE-S3), `aws:kms` (SSE-KMS), or `""` to defer to bucket-default encryption |
| `S3_KMS_KEY_ID`             | `""`      | KMS key id/ARN, required only for `aws:kms`   |

This applies to direct uploads, generated thumbnails, and server-side copies.
For **presigned browser uploads**, the API returns `requiredHeaders` (e.g.
`x-amz-server-side-encryption`) that the browser must send on its `PUT` so the
upload matches the signed encryption parameters.

> Recommended bucket hardening (outside the app): enable **default encryption**
> and **Block Public Access**, and serve assets via CloudFront with Origin
> Access Control rather than public-read objects.

### HTTPS / TLS in transit

The application speaks plain HTTP and expects **TLS termination at the edge**
(load balancer / reverse proxy / CDN). Production expectations:

- Terminate TLS at the ALB/Nginx/CloudFront layer and forward to the app over a
  private network.
- Redirect all HTTP → HTTPS at the edge; HSTS then keeps clients on HTTPS.
- Set `SECURE_COOKIES=true` so cookies are never sent over plaintext.
- If the proxy sets `X-Forwarded-Proto`, enable Express `trust proxy` at the
  edge tier so `req.secure` / `req.ip` are accurate.

---

## 78.3 Input sanitization & upload validation

- **XSS prevention:** `sanitizeRequest` (`src/middleware/sanitize.ts`) runs
  globally after body parsing, recursively stripping script/style blocks, HTML
  tags, inline event handlers, and dangerous URI schemes from all string values
  in `body`/`query`/`params`.
- **SQL injection:** prevented by Prisma's parameterized queries — no raw string
  interpolation of user input into SQL.
- **File uploads:** Multer enforces MIME allow-lists and per-file size limits
  (`src/middleware/upload.ts`); routes additionally call
  `s3.service.validateFile`. A reusable `validateUploadedFiles({...})` factory
  (`src/middleware/sanitize.ts`) is available to enforce
  extension+MIME pairing for stricter routes.

---

## 79 GDPR & data privacy

Routes under `/api/v1/privacy` (`src/routes/privacy.ts`):

| Endpoint                       | Purpose                                              |
| ------------------------------ | ---------------------------------------------------- |
| `GET /privacy/policy`          | Privacy policy metadata (version, rights, categories)|
| `GET /privacy/terms`           | Terms of Service (versioned placeholder content)     |
| `GET /privacy/cookie-policy`   | Cookie categories + **cookie consent banner** metadata |
| `GET /privacy/retention`       | Data retention policy                                |
| `GET /privacy/data-export`     | Right to data portability (full JSON export)         |
| `DELETE /privacy/account`      | Right to be forgotten (PII anonymization)            |

- **Data export** returns all of the authenticated user's personal data; secret
  fields are stripped and PAN/bank are masked.
- **Right to be forgotten** anonymizes PII while retaining de-identified
  financial/booking records required by law (up to 8 years). Blocked while the
  user has active or disputed bookings. Both operations are written to the audit
  log.
- **Cookie consent banner:** the frontend renders `bannerNotice` and the cookie
  `categories` from `GET /privacy/cookie-policy`, lets the user accept/reject
  non-essential categories, and stores the choice for `consentMaxAgeDays`
  (re-prompting when `version` changes). The essential category (CSRF token)
  cannot be rejected.

### Data retention configuration

| Env var                      | Default | Meaning                                    |
| ---------------------------- | ------- | ------------------------------------------ |
| `ACCOUNT_RETENTION_DAYS`     | `30`    | Grace window before anonymized accounts are eligible for purge |
| `AUDIT_LOG_RETENTION_DAYS`   | `365`   | Audit log retention                         |
| `PRIVACY_POLICY_VERSION`     | `1.0`   | Privacy policy version                      |
| `TERMS_VERSION`              | `1.0`   | Terms of Service version                    |
| `COOKIE_POLICY_VERSION`      | `1.0`   | Bump to re-prompt the consent banner        |
| `COOKIE_CONSENT_MAX_AGE_DAYS`| `180`   | How long a consent choice is remembered     |
| `PRIVACY_CONTACT_EMAIL`      | `privacy@apnademand.com` | Data protection contact        |

---

## Production environment variables checklist

```bash
# Encryption at rest (REQUIRED in production)
FIELD_ENCRYPTION_KEY=<64-char hex>

# Cookies / TLS
SECURE_COOKIES=true
COOKIE_SAMESITE=lax
HSTS_MAX_AGE=15552000

# S3 at-rest encryption
S3_SERVER_SIDE_ENCRYPTION=AES256        # or aws:kms
# S3_KMS_KEY_ID=arn:aws:kms:...         # only for aws:kms

# Privacy / retention (optional — sensible defaults provided)
PRIVACY_CONTACT_EMAIL=privacy@apnademand.com
ACCOUNT_RETENTION_DAYS=30
AUDIT_LOG_RETENTION_DAYS=365
```
