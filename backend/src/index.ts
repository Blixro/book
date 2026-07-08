import express from "express";
import http from "http";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import { errorHandler } from "./middleware/errorHandler";
import { notFoundHandler } from "./middleware/notFound";
import { rateLimiter } from "./middleware/rateLimiter";
import { csrfProtection } from "./middleware/csrf";
import { sanitizeRequest } from "./middleware/sanitize";
import { requestLogger } from "./middleware/requestLogger";
import { logger } from "./utils/logger";
import { redisService } from "./services/redis.service";
import { config } from "./config";
import { createPrismaClient } from "./config/database";
import {
  initElasticsearch,
  closeElasticsearch,
} from "./services/elasticsearch.service";
import apiV1Routes from "./routes/index";
import { registerAllJobs, stopAllJobs, ScheduledJobs } from "./jobs/scheduler";
import { initNotificationQueue } from "./services/notification.service";
import { initSocketServer, closeSocketServer } from "./services/socket.service";
import {
  initSentry,
  sentryRequestHandler,
  sentryErrorHandler,
  flushSentry,
} from "./config/sentry";
import { assertEncryptionConfigured } from "./utils/encryption";

dotenv.config();

// Initialize optional error tracking as early as possible so startup errors are
// captured. Fully guarded: no-ops when SENTRY_DSN is absent / package missing.
initSentry();

const app = express();
// Use the centralized factory so the tuned connection pool (connection_limit,
// pool_timeout, connect_timeout) from config.database is applied (Task 80).
const prisma = createPrismaClient();
const httpServer = http.createServer(app);
const PORT = process.env.PORT || 4000;

// Handles for all scheduled background jobs (cleared on shutdown).
let scheduledJobs: ScheduledJobs | null = null;

// ============================================
// SECURITY MIDDLEWARE
// ============================================

// Sentry request handler must be the FIRST middleware (no-op when disabled).
app.use(sentryRequestHandler());

// Helmet for security headers (CSP, HSTS, and sane defaults).
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
    },
  },
  // HTTP Strict Transport Security: instruct browsers to use HTTPS only.
  // Enabled with includeSubDomains + preload; effective behind TLS termination.
  hsts: {
    maxAge: config.security.hstsMaxAge,
    includeSubDomains: true,
    preload: true,
  },
  // Prevent the API from being framed (clickjacking protection).
  frameguard: { action: "deny" },
  referrerPolicy: { policy: "no-referrer" },
}));

// ============================================
// CORS CONFIGURATION
// ============================================

const corsOrigins = process.env.CORS_ORIGINS 
  ? process.env.CORS_ORIGINS.split(',')
  : [
      process.env.FRONTEND_URL || "http://localhost:5173",
      process.env.VENDOR_URL || "http://localhost:5174",
      process.env.ADMIN_URL || "http://localhost:5175",
    ];

app.use(cors({
  origin: corsOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
}));

// ============================================
// REQUEST PARSING & COMPRESSION
// ============================================

app.use(compression());
app.use(
  express.json({
    limit: "10mb",
    // Capture the raw request body for the Razorpay webhook so its HMAC-SHA256
    // signature can be verified against the EXACT bytes Razorpay signed (a
    // re-serialized JSON object would not byte-match and fail verification).
    verify: (req, _res, buf) => {
      if (req.url?.includes("/payments/webhook")) {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      }
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());

// ============================================
// LOGGING MIDDLEWARE
// ============================================

// Morgan for HTTP logging (development only)
if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

// Custom request logger
app.use(requestLogger);

// ============================================
// RATE LIMITING
// ============================================

app.use(rateLimiter);

// ============================================
// CSRF PROTECTION
// ============================================

// Protects state-changing operations (POST/PUT/PATCH/DELETE). Safe methods and
// stateless Bearer-token requests are skipped (see middleware/csrf.ts).
app.use(csrfProtection);

// ============================================
// INPUT SANITIZATION (XSS PREVENTION)
// ============================================

// Strips HTML/script vectors from all incoming string values (body/query/
// params) before they reach validators or handlers. Runs after body parsing.
app.use(sanitizeRequest);

// ============================================
// ROOT & HEALTH CHECK ENDPOINTS
// ============================================

app.get("/", (_req, res) => {
  res.json({
    name: "ApnaDemand Event Booking Platform API",
    version: "1.0.0",
    docs: "/api/v1",
    health: "/health",
  });
});

app.get("/health", async (_req, res) => {
  try {
    // Check database connection
    await prisma.$queryRaw`SELECT 1`;
    
    // Check Redis connection
    const redisConnected = await redisService.ping();
    
    res.json({ 
      status: "ok", 
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || "development",
      version: "1.0.0",
      database: "connected",
      redis: redisConnected ? "connected" : "disconnected"
    });
  } catch (error) {
    logger.error("Health check failed", error);
    res.status(503).json({
      status: "error",
      timestamp: new Date().toISOString(),
      database: "disconnected",
      redis: "disconnected"
    });
  }
});

// ============================================
// API VERSIONING - V1 ROUTES
// ============================================

app.use("/api/v1", apiV1Routes);

// Legacy routes (backward compatibility - redirect to v1)
app.use("/api", (req, res, next) => {
  // Skip if already going to /api/v1
  if (req.path.startsWith("/v1")) {
    return next();
  }
  // Redirect to v1
  const newUrl = `/api/v1${req.url}`;
  logger.warn(`Legacy API route accessed: ${req.originalUrl}, redirecting to: ${newUrl}`);
  res.redirect(308, newUrl);
});

// ============================================
// ERROR HANDLING
// ============================================

// 404 handler (must be after all routes)
app.use(notFoundHandler);

// Sentry error handler must run BEFORE the app's own error handler so failures
// are reported (no-op when Sentry is disabled).
app.use(sentryErrorHandler());

// Global error handler (must be last)
app.use(errorHandler);

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

const gracefulShutdown = async (signal: string) => {
  logger.info(`${signal} received, starting graceful shutdown`);
  
  try {
    // Stop all scheduled background jobs.
    stopAllJobs(scheduledJobs);
    scheduledJobs = null;

    // Close the Socket.io server (stops accepting realtime connections).
    await closeSocketServer();

    // Close the Elasticsearch client
    await closeElasticsearch();
    logger.info("Elasticsearch connection closed");

    // Disconnect from Redis
    await redisService.disconnect();
    logger.info("Redis connection closed");
    
    // Disconnect from database
    await prisma.$disconnect();
    logger.info("Database connections closed");

    // Flush any buffered error-tracking events before exit.
    await flushSentry();
    
    process.exit(0);
  } catch (error) {
    logger.error("Error during graceful shutdown", error);
    process.exit(1);
  }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// ============================================
// SERVER STARTUP
// ============================================

const REDIS_CONNECT_TIMEOUT_MS = 5000;

const startServer = async () => {
  // Initialize Redis connection (non-fatal: the app must still boot if Redis
  // is unavailable in the local/dev environment). The Redis client keeps
  // attempting to reconnect in the background, and all Redis-backed features
  // (caching, sessions, distributed rate limiting) safely degrade until it
  // becomes ready again.
  try {
    logger.info("Connecting to Redis...");
    // Attach a catch so a late rejection (after the timeout wins the race)
    // does not surface as an unhandled promise rejection.
    const connectPromise = redisService.connect();
    connectPromise.catch(() => {
      /* handled via the race below */
    });
    await Promise.race([
      connectPromise,
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Redis connection timed out")),
          REDIS_CONNECT_TIMEOUT_MS
        )
      ),
    ]);
    logger.info("Redis connected successfully");
  } catch (error) {
    logger.warn(
      "Redis unavailable - continuing without it. Caching, sessions, and distributed rate limiting are disabled until Redis is reachable.",
      error
    );
  }

  // Initialize the Search & Discovery subsystem (non-fatal). When
  // Elasticsearch is reachable this ensures the services index/alias exists and
  // performs an initial bulk index when empty. When it is unavailable, search
  // transparently uses the PostgreSQL fallback engine, so the app still boots.
  try {
    logger.info("Initializing Elasticsearch...");
    await initElasticsearch();
  } catch (error) {
    logger.warn(
      "Elasticsearch initialization failed - search will use the database fallback engine.",
      error
    );
  }

  // Schedule all recurring background jobs (search reindex, escrow auto-release,
  // payment reminders, quote expiration, booking status updates). Each job only
  // SCHEDULES future runs; none execute on startup.
  scheduledJobs = registerAllJobs(prisma);

  // Initialise the notification delivery queue (Task 41.2). Wires the async
  // delivery processor to the shared Prisma client. Idempotent.
  initNotificationQueue(prisma);

  // Initialize the Socket.io realtime server (Task 69.1). Attaches to the same
  // HTTP server and registers the realtime emitter so notification dispatch is
  // delivered live. Non-fatal: REST keeps serving if this fails.
  try {
    initSocketServer(httpServer);
  } catch (error) {
    logger.warn("Socket.io server failed to initialize - realtime disabled", error);
  }

  // Fail fast in production if at-rest field encryption is required but the key
  // is missing (no-op in non-production environments).
  try {
    assertEncryptionConfigured();
  } catch (error) {
    logger.error("Encryption configuration check failed", error);
    throw error;
  }

  try {
    // Start the HTTP server (serves both REST + Socket.io).
    httpServer.listen(PORT, () => {
      logger.info("Server started successfully");
      console.log(`
╔═══════════════════════════════════════════════╗
║   ApnaDemand Event Booking Platform API      ║
╚═══════════════════════════════════════════════╝

🚀 Server:        http://localhost:${PORT}
🏥 Health Check:  http://localhost:${PORT}/health
🌍 Environment:   ${process.env.NODE_ENV || 'development'}
📅 Started:       ${new Date().toISOString()}

📁 API Routes (v1):
   • Auth:          /api/v1/auth
   • Vendors:       /api/v1/vendors
   • Bookings:      /api/v1/bookings
   • Payments:      /api/v1/payments
   • Reviews:       /api/v1/reviews
   • Search:        /api/v1/search
   • Categories:    /api/v1/categories
   • Users:         /api/v1/users
   • Quotes:        /api/v1/quotes
   • Site Visits:   /api/v1/site-visits
   • Notifications: /api/v1/notifications
   • Packages:      /api/v1/packages
   • Upload:        /api/v1/upload
   • Escrow:        /api/v1/escrow
   • Admin:         /api/v1/admin

Ready to accept requests! 🎉
      `);
    });
  } catch (error) {
    logger.error("Failed to start server", error);
    console.error("❌ Server startup failed:", error);
    process.exit(1);
  }
};

// Start the server (skip when running under tests — suites import `app`
// directly via supertest and must not bind a real port, which would cause
// EADDRINUSE across suites).
if (process.env.NODE_ENV !== "test") {
  startServer();
}

export { app, prisma };
