/**
 * ============================================================================
 * QUOTE EXPIRATION JOB  (Task 75.2 — Scheduled tasks: quote expiration)
 * ============================================================================
 *
 * Periodically expires:
 *   1. Quote REQUESTS whose `expiresAt` has passed and are still in an open
 *      state (PENDING / QUOTED / NEGOTIATING).
 *   2. Individual QUOTES whose `validUntil` has passed and are still ACTIVE or
 *      COUNTERED.
 *
 * Expiring a request also expires its still-open quotes and notifies the
 * customer. The job is idempotent (only transitions open -> EXPIRED) so
 * repeated runs are safe. It runs on a fixed interval registered in the central
 * scheduler and does NOT execute on startup.
 * ============================================================================
 */

import type { PrismaClient } from "@prisma/client";
import { logger } from "../utils/logger";

/** Default interval between runs (hourly). */
export const QUOTE_EXPIRATION_INTERVAL_MINUTES = 60;

export interface QuoteExpirationSummary {
  expiredRequests: number;
  expiredQuotes: number;
  errors: number;
}

/**
 * Run one pass of the quote-expiration job.
 *
 * @param prisma - Prisma client (injected for testability)
 * @param now    - reference "current time" (injected for deterministic tests)
 */
export async function runQuoteExpiration(
  prisma: PrismaClient,
  now: Date = new Date()
): Promise<QuoteExpirationSummary> {
  const summary: QuoteExpirationSummary = {
    expiredRequests: 0,
    expiredQuotes: 0,
    errors: 0,
  };

  try {
    // 1. Expire individual quotes past their validity window.
    const quoteResult = await prisma.quote.updateMany({
      where: {
        validUntil: { lt: now },
        status: { in: ["ACTIVE", "COUNTERED"] },
      },
      data: { status: "EXPIRED" },
    });
    summary.expiredQuotes += quoteResult.count;
  } catch (err) {
    summary.errors += 1;
    logger.error("Quote expiration (quotes) failed", err);
  }

  try {
    // 2. Find expired-but-open quote requests, then expire them + notify.
    const expiredRequests = await prisma.quoteRequest.findMany({
      where: {
        expiresAt: { lt: now },
        status: { in: ["PENDING", "QUOTED", "NEGOTIATING"] },
      },
      select: { id: true, userId: true },
    });

    for (const request of expiredRequests) {
      try {
        await prisma.$transaction(async (tx) => {
          await tx.quoteRequest.update({
            where: { id: request.id },
            data: { status: "EXPIRED" },
          });
          await tx.quote.updateMany({
            where: {
              requestId: request.id,
              status: { in: ["ACTIVE", "COUNTERED"] },
            },
            data: { status: "EXPIRED" },
          });
          await tx.notification.create({
            data: {
              userId: request.userId,
              type: "QUOTE_EXPIRED",
              title: "Quote request expired",
              message:
                "Your quote request has expired. You can submit a new request to the vendor at any time.",
              data: { quoteRequestId: request.id },
              channels: ["IN_APP"],
            },
          });
        });
        summary.expiredRequests += 1;
      } catch (err) {
        summary.errors += 1;
        logger.error("Failed to expire quote request", {
          quoteRequestId: request.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  } catch (err) {
    summary.errors += 1;
    logger.error("Quote expiration (requests) failed", err);
  }

  logger.info("Quote expiration pass finished", { ...summary });
  return summary;
}

/**
 * Register the quote-expiration job on a fixed interval. Returns the timer
 * handle (or null when disabled). Does NOT run on startup.
 */
export function registerQuoteExpirationJob(
  prisma: PrismaClient,
  intervalMinutes: number = QUOTE_EXPIRATION_INTERVAL_MINUTES
): NodeJS.Timeout | null {
  if (!(intervalMinutes > 0)) {
    logger.warn("Quote expiration job disabled (non-positive interval)", {
      intervalMinutes,
    });
    return null;
  }

  const timer = setInterval(() => {
    runQuoteExpiration(prisma).catch((err) =>
      logger.error("Scheduled quote expiration run failed", err)
    );
  }, intervalMinutes * 60 * 1000);

  timer.unref?.();
  logger.info(
    `Scheduled quote expiration job every ${intervalMinutes} minute(s)`
  );
  return timer;
}
