import { Request, Response, NextFunction } from "express";
import { redisService } from "../services/redis.service";
import { logger } from "../utils/logger";

interface RateLimitResult {
  exceeded: boolean;
  count: number;
  remaining: number;
  resetAt: number;
}

/**
 * Process-local rate limit store used as a fallback when Redis is unavailable.
 * This keeps security-sensitive endpoints (auth, payments) protected even when
 * the distributed store is down, at the cost of being per-instance only.
 */
const memoryStore = new Map<string, { count: number; resetAt: number }>();

/**
 * Periodically evict expired in-memory rate-limit entries to avoid unbounded
 * memory growth. Uses `unref` so it never keeps the process alive.
 */
const MEMORY_CLEANUP_INTERVAL_MS = 60 * 1000;
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of memoryStore.entries()) {
    if (entry.resetAt <= now) {
      memoryStore.delete(key);
    }
  }
}, MEMORY_CLEANUP_INTERVAL_MS);
if (typeof cleanupTimer.unref === "function") {
  cleanupTimer.unref();
}

/**
 * In-memory fixed-window rate limiter used when Redis is not ready.
 * @param identifier - Rate limit identifier (already namespaced)
 * @param maxRequests - Maximum allowed requests in the window
 * @param windowSeconds - Window size in seconds
 */
const checkRateLimitInMemory = (
  identifier: string,
  maxRequests: number,
  windowSeconds: number
): RateLimitResult => {
  const now = Date.now();
  const existing = memoryStore.get(identifier);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowSeconds * 1000;
    memoryStore.set(identifier, { count: 1, resetAt });
    return {
      exceeded: 1 > maxRequests,
      count: 1,
      remaining: Math.max(0, maxRequests - 1),
      resetAt,
    };
  }

  existing.count += 1;
  return {
    exceeded: existing.count > maxRequests,
    count: existing.count,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
};

/**
 * Rate limiting middleware using Redis for distributed rate limiting
 * Default: 100 requests per 60 seconds per IP address
 */
export const rateLimiter = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const windowMs = 60 * 1000; // 60 seconds
  const windowSeconds = Math.floor(windowMs / 1000);
  const maxRequests = 100;

  try {
    // Use Redis when available, otherwise fall back to an in-memory store so
    // rate limiting still applies (per-instance) while Redis is unavailable.
    const result = redisService.isReady()
      ? await redisService.checkRateLimit(ip, maxRequests, windowSeconds)
      : checkRateLimitInMemory(ip, maxRequests, windowSeconds);

    // Set rate limit headers
    res.setHeader("X-RateLimit-Limit", maxRequests.toString());
    res.setHeader("X-RateLimit-Remaining", result.remaining.toString());
    res.setHeader("X-RateLimit-Reset", new Date(result.resetAt).toISOString());

    if (result.exceeded) {
      const retryAfter = Math.max(
        1,
        Math.ceil((result.resetAt - Date.now()) / 1000)
      );
      res.setHeader("Retry-After", retryAfter.toString());
      res.status(429).json({
        success: false,
        message: "Too many requests. Please try again later.",
        retryAfter,
      });
      return;
    }

    next();
  } catch (error) {
    // If rate limiting fails, log error and allow request through
    logger.error("Rate limiter error:", error);
    next();
  }
};

/**
 * Create a custom rate limiter with specific limits
 * @param maxRequests - Maximum number of requests allowed
 * @param windowSeconds - Time window in seconds
 * @param prefix - Optional prefix for the rate limit key
 */
export const createRateLimiter = (
  maxRequests: number,
  windowSeconds: number,
  prefix: string = "custom"
) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const identifier = `${prefix}:${ip}`;

    try {
      // Use Redis when available, otherwise fall back to an in-memory store.
      const result = redisService.isReady()
        ? await redisService.checkRateLimit(identifier, maxRequests, windowSeconds)
        : checkRateLimitInMemory(identifier, maxRequests, windowSeconds);

      res.setHeader("X-RateLimit-Limit", maxRequests.toString());
      res.setHeader("X-RateLimit-Remaining", result.remaining.toString());
      res.setHeader("X-RateLimit-Reset", new Date(result.resetAt).toISOString());

      if (result.exceeded) {
        const retryAfter = Math.max(
          1,
          Math.ceil((result.resetAt - Date.now()) / 1000)
        );
        res.setHeader("Retry-After", retryAfter.toString());
        res.status(429).json({
          success: false,
          message: "Too many requests. Please try again later.",
          retryAfter,
        });
        return;
      }

      next();
    } catch (error) {
      logger.error(`Rate limiter error for ${prefix}:`, error);
      next();
    }
  };
};

/**
 * Stricter rate limiter for authentication endpoints
 * 5 requests per 15 minutes per IP
 */
export const authRateLimiter = createRateLimiter(5, 900, "auth");

/**
 * Rate limiter for payment endpoints
 * 10 requests per minute per IP
 */
export const paymentRateLimiter = createRateLimiter(10, 60, "payment");

/**
 * Rate limiter for search endpoints
 * 30 requests per minute per IP
 */
export const searchRateLimiter = createRateLimiter(30, 60, "search");

/**
 * Rate limiter for file upload endpoints
 * 20 uploads per minute per IP
 */
export const uploadRateLimiter = createRateLimiter(20, 60, "upload");

/**
 * Rate limiter for data export / privacy endpoints (heavier operations)
 * 5 requests per 5 minutes per IP
 */
export const exportRateLimiter = createRateLimiter(5, 300, "export");

/**
 * Rate limiter for write-heavy admin operations
 * 60 requests per minute per IP
 */
export const adminRateLimiter = createRateLimiter(60, 60, "admin");

