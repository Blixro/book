/**
 * ============================================================================
 * SENTRY ERROR TRACKING  (Task 76 — Error tracking & monitoring)
 * ============================================================================
 *
 * OPTIONAL, fully-guarded Sentry integration. The `@sentry/node` package is NOT
 * a hard dependency: this module loads it lazily via `require` inside a
 * try/catch, so the application compiles and boots whether or not the package
 * is installed and whether or not a DSN is configured.
 *
 *   - If `config.sentry.enabled` is false (no DSN) -> all functions no-op.
 *   - If the package is missing -> a single warning is logged and functions
 *     no-op.
 *   - If both are present -> errors and (optionally) traces are reported.
 *
 * This keeps production observability available without forcing every
 * environment (CI, local dev) to install or configure Sentry.
 * ============================================================================
 */

import type { ErrorRequestHandler, RequestHandler } from "express";
import { config } from "./index";
import { logger } from "../utils/logger";

/* eslint-disable @typescript-eslint/no-explicit-any */
let sentry: any = null;
let initialized = false;

/**
 * Initialize Sentry if a DSN is configured and the SDK is installed. Safe to
 * call once at startup; returns true when Sentry is active.
 */
export function initSentry(): boolean {
  if (initialized) return sentry !== null;
  initialized = true;

  if (!config.sentry.enabled) {
    logger.info("Sentry disabled (no SENTRY_DSN configured)");
    return false;
  }

  try {
    // Lazy require so the dependency is optional. TS does not statically
    // resolve the module string, so this compiles without the package present.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    sentry = require("@sentry/node");
    sentry.init({
      dsn: config.sentry.dsn,
      environment: config.sentry.environment,
      tracesSampleRate: config.sentry.tracesSampleRate,
    });
    logger.info("Sentry initialized", { environment: config.sentry.environment });
    return true;
  } catch (error) {
    logger.warn(
      "Sentry DSN configured but @sentry/node is not installed - error tracking disabled. Run `npm i @sentry/node` to enable.",
      error
    );
    sentry = null;
    return false;
  }
}

/** Whether Sentry is active. */
export function isSentryEnabled(): boolean {
  return sentry !== null;
}

/**
 * Express request handler that should be mounted BEFORE routes. Returns a
 * pass-through no-op middleware when Sentry is inactive.
 */
export function sentryRequestHandler(): RequestHandler {
  if (sentry?.Handlers?.requestHandler) {
    return sentry.Handlers.requestHandler();
  }
  return (_req, _res, next) => next();
}

/**
 * Express error handler that should be mounted AFTER routes but BEFORE the
 * app's own error handler. No-ops when Sentry is inactive.
 */
export function sentryErrorHandler(): ErrorRequestHandler {
  if (sentry?.Handlers?.errorHandler) {
    return sentry.Handlers.errorHandler();
  }
  return (err, _req, _res, next) => next(err);
}

/** Manually capture an exception (no-op when Sentry is inactive). */
export function captureException(error: unknown, context?: Record<string, unknown>): void {
  if (!sentry) return;
  try {
    if (context) {
      sentry.withScope((scope: any) => {
        scope.setExtras(context);
        sentry.captureException(error);
      });
    } else {
      sentry.captureException(error);
    }
  } catch {
    /* never let telemetry break the app */
  }
}

/** Flush buffered events (call before process exit). No-op when inactive. */
export async function flushSentry(timeoutMs = 2000): Promise<void> {
  if (!sentry?.flush) return;
  try {
    await sentry.flush(timeoutMs);
  } catch {
    /* ignore */
  }
}
