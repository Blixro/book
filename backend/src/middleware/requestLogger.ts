import { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";
import { logger } from "../utils/logger";

/**
 * Request logging middleware.
 *
 * Ensures every request carries a stable correlation id for the duration of
 * its lifecycle:
 *   - Reuses an inbound `X-Request-ID` header when the caller supplies one
 *     (useful for tracing across services / gateways).
 *   - Otherwise generates a UUID.
 *
 * The id is written back onto `req.headers["x-request-id"]` so that
 * `logger.request(req)` produces consistent, correlated log lines, and echoed
 * on the response via the `X-Request-ID` header (already whitelisted in the
 * CORS config) so clients can reference it when reporting issues.
 */
export const requestLogger = (req: Request, res: Response, next: NextFunction): void => {
  const startTime = Date.now();

  // Establish / propagate the correlation id.
  const incomingId = req.headers["x-request-id"];
  const requestId =
    (Array.isArray(incomingId) ? incomingId[0] : incomingId) || randomUUID();
  req.headers["x-request-id"] = requestId;
  res.setHeader("X-Request-ID", requestId);

  // Log the incoming request.
  logger.logRequest(req);

  // Capture the original end function.
  const originalEnd = res.end.bind(res);

  // Override the end function to log the response once it completes.
  res.end = function (this: Response, ...args: unknown[]): Response {
    const duration = Date.now() - startTime;
    logger.logResponse(req, res.statusCode, duration);

    // Call the original end function.
    return (originalEnd as (...a: unknown[]) => Response)(...args);
  };

  next();
};
