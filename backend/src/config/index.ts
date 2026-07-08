import dotenv from "dotenv";
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || "4000"),
  nodeEnv: process.env.NODE_ENV || "development",
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || "default-access-secret",
    refreshSecret: process.env.JWT_REFRESH_SECRET || "default-refresh-secret",
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  },
  database: {
    url: process.env.DATABASE_URL || "",
    // ----------------------------------------------------------------------
    // Connection pooling (Task 80). Prisma manages an internal connection pool
    // whose size and acquire-timeout are controlled through query-string
    // parameters appended to the connection URL (`connection_limit`,
    // `pool_timeout`). These knobs are surfaced here and applied centrally by
    // `config/database.ts#buildPooledDatabaseUrl()` so every PrismaClient in
    // the app shares the same, tuned pool behaviour.
    //
    // Sizing guidance: the Prisma default is (num_physical_cpus * 2 + 1). For a
    // containerised API behind a process manager set this explicitly so the
    // SUM of (connectionLimit * replicas) stays below Postgres `max_connections`
    // (or the PgBouncer pool size). 10 is a safe per-instance default.
    connectionLimit: parseInt(process.env.DATABASE_CONNECTION_LIMIT || "10"),
    // Seconds Prisma waits to acquire a connection from the pool before
    // throwing P2024. Raise it under bursty load, lower it to fail fast.
    poolTimeoutSeconds: parseInt(process.env.DATABASE_POOL_TIMEOUT || "10"),
    // Seconds to wait for the initial TCP connect / handshake.
    connectTimeoutSeconds: parseInt(
      process.env.DATABASE_CONNECT_TIMEOUT || "10"
    ),
    // Set when running behind an external pooler (e.g. PgBouncer in transaction
    // mode / Prisma Accelerate). When true we do NOT append connection_limit
    // (the external pooler owns sizing) and callers should use prepared-
    // statement-safe settings. Informational + consumed by buildPooledDatabaseUrl.
    usePgBouncer: (process.env.DATABASE_USE_PGBOUNCER || "false") === "true",
    // ----------------------------------------------------------------------
    // Read replicas (Task 80). OPTIONAL. When a replica URL is provided, heavy
    // read-only workloads (search fallback scans, analytics, admin list views)
    // can be routed to it to keep the primary free for writes. When absent, all
    // queries go to the primary. Wiring is centralised in config/database.ts.
    readReplicaUrl: process.env.DATABASE_READ_REPLICA_URL || "",
    // Emit Prisma query timing logs. Enable temporarily to find slow queries to
    // run EXPLAIN ANALYZE against (see docs/performance.md). Defaults on in dev.
    logQueries:
      (process.env.DATABASE_LOG_QUERIES ||
        (process.env.NODE_ENV === "development" ? "true" : "false")) === "true",
  },
  redis: {
    url: process.env.REDIS_URL || "redis://localhost:6379",
  },
  elasticsearch: {
    // Primary connection node, e.g. http://localhost:9200 or an ES Cloud URL.
    node: process.env.ELASTICSEARCH_NODE || "http://localhost:9200",
    // Optional basic-auth / API-key credentials (used in managed clusters).
    username: process.env.ELASTICSEARCH_USERNAME || "",
    password: process.env.ELASTICSEARCH_PASSWORD || "",
    apiKey: process.env.ELASTICSEARCH_API_KEY || "",
    // Logical name of the services index. The application always reads/writes
    // through the alias (this value); physical indices are versioned with a
    // timestamp suffix to support zero-downtime reindexing.
    servicesAlias: process.env.ELASTICSEARCH_SERVICES_ALIAS || "services",
    // Request timeout (ms) for ES operations.
    requestTimeoutMs: parseInt(
      process.env.ELASTICSEARCH_REQUEST_TIMEOUT_MS || "5000"
    ),
    // How many times to retry a failed index/bulk operation before giving up.
    maxRetries: parseInt(process.env.ELASTICSEARCH_MAX_RETRIES || "3"),
    // Whether ES is enabled at all. When false (or unreachable) the search
    // layer transparently falls back to a PostgreSQL/Prisma based search.
    enabled: (process.env.ELASTICSEARCH_ENABLED || "true") === "true",
    // Interval (minutes) for the periodic full reindex job. Set to 0 to
    // disable the scheduler (single-shot init indexing still runs at startup).
    reindexIntervalMinutes: parseInt(
      process.env.ELASTICSEARCH_REINDEX_INTERVAL_MINUTES || "60"
    ),
  },
  googlePlaces: {
    // Google Places API key for location autocomplete. When absent, the
    // location autocomplete falls back to a local stub backed by known cities
    // and indexed service locations so the feature still works in dev.
    apiKey: process.env.GOOGLE_PLACES_API_KEY || "",
    baseUrl:
      process.env.GOOGLE_PLACES_BASE_URL ||
      "https://maps.googleapis.com/maps/api/place",
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET || "",
    // Secret configured against the Razorpay webhook (Dashboard -> Settings ->
    // Webhooks). Used to verify the `X-Razorpay-Signature` header on inbound
    // webhook calls. MUST be kept private and is never exposed to clients.
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
    // Default currency (ISO 4217) used when creating orders.
    currency: process.env.RAZORPAY_CURRENCY || "INR",
  },
  // RazorpayX (payouts) is used to settle vendor net payouts to their bank
  // account. It is OPTIONAL: when the account number / credentials are absent
  // the settlement processor falls back to a documented simulated transfer so
  // the end-to-end workflow still completes in dev / staging. The escrow ledger
  // remains the source of truth; the real bank leg is reconciled separately.
  razorpayX: {
    // The RazorpayX virtual/current account number that funds are paid out FROM
    // (Dashboard -> Account & Settings). Its presence is the signal that real
    // payouts are configured.
    accountNumber: process.env.RAZORPAYX_ACCOUNT_NUMBER || "",
    // API auth for the payouts API. Falls back to the standard Razorpay keys
    // (RazorpayX shares the same key pair on most accounts).
    keyId: process.env.RAZORPAYX_KEY_ID || process.env.RAZORPAY_KEY_ID || "",
    keySecret:
      process.env.RAZORPAYX_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET || "",
    // Transfer mode for the payout: IMPS (instant), NEFT, or RTGS.
    mode: (process.env.RAZORPAYX_MODE || "IMPS") as "IMPS" | "NEFT" | "RTGS",
  },
  smtp: {
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587"),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || "noreply@apnademand.com",
  },
  sms: {
    provider: process.env.SMS_PROVIDER || "twilio", // twilio, msg91, etc.
    apiKey: process.env.SMS_API_KEY || "",
    apiSecret: process.env.SMS_API_SECRET || "",
    senderId: process.env.SMS_SENDER_ID || "APNDEM",
  },
  urls: {
    frontend: process.env.FRONTEND_URL || "http://localhost:5173",
    admin: process.env.ADMIN_URL || "http://localhost:5174",
    vendor: process.env.VENDOR_URL || "http://localhost:5175",
  },
  aws: {
    region: process.env.AWS_REGION || "ap-south-1",
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
    s3Bucket: process.env.AWS_S3_BUCKET || "apnademand-uploads",
    // Server-side encryption (at-rest) for objects written to S3 (Task 78.2).
    //   - "AES256"  : S3-managed keys (SSE-S3). Default — zero extra setup.
    //   - "aws:kms" : AWS KMS-managed keys (SSE-KMS). Set S3_KMS_KEY_ID too.
    //   - ""        : disable explicit SSE header (bucket-default encryption,
    //                 if configured, still applies). Use only when the bucket
    //                 enforces default encryption.
    s3ServerSideEncryption: (process.env.S3_SERVER_SIDE_ENCRYPTION ?? "AES256") as
      | "AES256"
      | "aws:kms"
      | "",
    // KMS key id/ARN used only when s3ServerSideEncryption === "aws:kms".
    s3KmsKeyId: process.env.S3_KMS_KEY_ID || "",
  },
  // ------------------------------------------------------------------------
  // Observability / logging
  // ------------------------------------------------------------------------
  logging: {
    // Minimum level to emit: debug < info < warn < error. Defaults to debug in
    // development and info in production.
    level: (process.env.LOG_LEVEL ||
      (process.env.NODE_ENV === "production" ? "info" : "debug")) as
      | "debug"
      | "info"
      | "warn"
      | "error",
    // When true (and a writable dir is configured) logs are also written to
    // rotating files. File logging is OPTIONAL and never required to boot.
    toFile: (process.env.LOG_TO_FILE || "false") === "true",
    dir: process.env.LOG_DIR || "logs",
    // Max size (bytes) of a single log file before it is rotated.
    maxFileSizeBytes: parseInt(
      process.env.LOG_MAX_FILE_SIZE_BYTES || `${5 * 1024 * 1024}`
    ),
    // How many rotated files to keep.
    maxFiles: parseInt(process.env.LOG_MAX_FILES || "5"),
  },
  // ------------------------------------------------------------------------
  // Error tracking (Sentry) — OPTIONAL. The integration is fully guarded: when
  // `dsn` is empty OR the `@sentry/node` package is not installed, the app
  // boots normally and all Sentry hooks become no-ops.
  // ------------------------------------------------------------------------
  sentry: {
    dsn: process.env.SENTRY_DSN || "",
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    // Fraction (0..1) of transactions to sample for performance tracing.
    tracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || "0"),
    enabled: Boolean(process.env.SENTRY_DSN),
  },
  // ------------------------------------------------------------------------
  // Security hardening (headers, cookies, encryption-at-rest)
  // ------------------------------------------------------------------------
  security: {
    // HTTP Strict Transport Security max-age (seconds). Default: 180 days.
    hstsMaxAge: parseInt(process.env.HSTS_MAX_AGE || `${180 * 24 * 60 * 60}`),
    // Whether cookies should carry the Secure flag (HTTPS only). Defaults to
    // true in production.
    secureCookies:
      (process.env.SECURE_COOKIES ||
        (process.env.NODE_ENV === "production" ? "true" : "false")) === "true",
    // SameSite policy for cookies.
    cookieSameSite: (process.env.COOKIE_SAMESITE || "lax") as
      | "lax"
      | "strict"
      | "none",
    // Hex/base64 32-byte key used for AES-256-GCM field encryption (PAN, bank
    // account numbers, etc.). When absent, encryption helpers degrade to a
    // documented no-op pass-through so the app still boots in dev (values are
    // stored as-is). MUST be set in production.
    encryptionKey: process.env.FIELD_ENCRYPTION_KEY || "",
  },
  // ------------------------------------------------------------------------
  // Scheduled jobs (cron-style intervals, in minutes). Set any value to 0 to
  // disable that job's scheduler.
  // ------------------------------------------------------------------------
  jobs: {
    quoteExpirationIntervalMinutes: parseInt(
      process.env.JOB_QUOTE_EXPIRATION_INTERVAL_MINUTES || "60"
    ),
    bookingStatusIntervalMinutes: parseInt(
      process.env.JOB_BOOKING_STATUS_INTERVAL_MINUTES || `${6 * 60}`
    ),
  },
  // ------------------------------------------------------------------------
  // Database backups (Task 74). The backup script (`npm run db:backup`) can be
  // scheduled externally (cron / k8s CronJob) — see docs/backups. Optionally an
  // in-process scheduled backup can be enabled for single-node deployments by
  // setting BACKUP_SCHEDULE_ENABLED=true. It is DISABLED by default so the
  // canonical path stays an external scheduler.
  // ------------------------------------------------------------------------
  backup: {
    // Enable the in-process scheduled backup timer. Off by default.
    scheduleEnabled: (process.env.BACKUP_SCHEDULE_ENABLED || "false") === "true",
    // Interval between scheduled in-process backups (minutes). Default: daily.
    intervalMinutes: parseInt(
      process.env.BACKUP_INTERVAL_MINUTES || `${24 * 60}`
    ),
    // Where dumps are written; mirrors the backup script's BACKUP_DIR.
    dir: process.env.BACKUP_DIR || "backups",
    // How many recent dumps to retain (older ones are pruned).
    retain: parseInt(process.env.BACKUP_RETAIN || "7", 10),
  },
  // ------------------------------------------------------------------------
  // GDPR / data privacy
  // ------------------------------------------------------------------------
  privacy: {
    // Retention window (days) after which soft-deleted/anonymized accounts are
    // eligible for permanent purge. Informational + used by retention tooling.
    accountRetentionDays: parseInt(
      process.env.ACCOUNT_RETENTION_DAYS || "30"
    ),
    // Retention (days) for audit logs.
    auditLogRetentionDays: parseInt(
      process.env.AUDIT_LOG_RETENTION_DAYS || "365"
    ),
    privacyPolicyVersion: process.env.PRIVACY_POLICY_VERSION || "1.0",
    privacyContactEmail:
      process.env.PRIVACY_CONTACT_EMAIL || "privacy@apnademand.com",
    // Version of the Terms of Service document currently in force.
    termsVersion: process.env.TERMS_VERSION || "1.0",
    // Version of the cookie policy; bump to re-prompt the cookie consent banner.
    cookiePolicyVersion: process.env.COOKIE_POLICY_VERSION || "1.0",
    // How long (days) a recorded cookie-consent choice remains valid before the
    // banner is shown again. Consumed by the frontend cookie consent banner.
    cookieConsentMaxAgeDays: parseInt(
      process.env.COOKIE_CONSENT_MAX_AGE_DAYS || "180"
    ),
  },
};
