/**
 * ============================================================================
 * MONITORING & HEALTH ROUTES  (Task 76 — Error tracking & monitoring)
 * ============================================================================
 *
 * Lightweight operational endpoints for load balancers, orchestrators, and
 * dashboards:
 *
 *   GET /monitoring/health    - liveness (process is up)
 *   GET /monitoring/ready     - readiness (dependencies reachable: DB, Redis)
 *   GET /monitoring/metrics   - process + runtime metrics (memory, uptime,
 *                               socket connections, dependency status)
 *
 * None of these require authentication (they expose no sensitive data) and all
 * degrade gracefully — a dependency being down yields a 503 with detail rather
 * than throwing. The detailed metrics endpoint is intentionally minimal and
 * dependency-free (no Prometheus client required) but shaped so it can be
 * scraped or adapted later.
 * ============================================================================
 */

import { Router, Request, Response } from "express";
import { prisma } from "../index";
import { redisService } from "../services/redis.service";
import { getConnectedSocketCount, getIO } from "../services/socket.service";
import { isSentryEnabled } from "../config/sentry";
import { isEncryptionEnabled } from "../utils/encryption";
import { config } from "../config";

const router = Router();

const startTime = Date.now();

/** Check database connectivity with a trivial query. */
async function checkDatabase(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// GET /monitoring/health — liveness probe
// ---------------------------------------------------------------------------
router.get("/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
  });
});

// ---------------------------------------------------------------------------
// GET /monitoring/ready — readiness probe (checks dependencies)
// ---------------------------------------------------------------------------
router.get("/ready", async (_req: Request, res: Response) => {
  const [dbOk, redisOk] = await Promise.all([
    checkDatabase(),
    redisService.ping(),
  ]);

  // DB is required for readiness; Redis is a soft dependency (caching degrades
  // gracefully) so it does not fail readiness on its own.
  const ready = dbOk;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    checks: {
      database: dbOk ? "up" : "down",
      redis: redisOk ? "up" : "down",
    },
    timestamp: new Date().toISOString(),
  });
});

// ---------------------------------------------------------------------------
// GET /monitoring/metrics — process + runtime metrics
// ---------------------------------------------------------------------------
router.get("/metrics", async (_req: Request, res: Response) => {
  const mem = process.memoryUsage();
  const [dbOk, redisOk, socketCount] = await Promise.all([
    checkDatabase(),
    redisService.ping(),
    getConnectedSocketCount(),
  ]);

  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv,
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
    process: {
      pid: process.pid,
      nodeVersion: process.version,
      memory: {
        rssMb: +(mem.rss / 1024 / 1024).toFixed(1),
        heapUsedMb: +(mem.heapUsed / 1024 / 1024).toFixed(1),
        heapTotalMb: +(mem.heapTotal / 1024 / 1024).toFixed(1),
      },
    },
    dependencies: {
      database: dbOk ? "up" : "down",
      redis: redisOk ? "up" : "down",
      elasticsearch: config.elasticsearch.enabled ? "configured" : "disabled",
    },
    realtime: {
      socketServer: getIO() ? "up" : "down",
      connectedSockets: socketCount,
    },
    features: {
      sentry: isSentryEnabled() ? "enabled" : "disabled",
      fieldEncryption: isEncryptionEnabled() ? "enabled" : "disabled",
    },
  });
});

export default router;
