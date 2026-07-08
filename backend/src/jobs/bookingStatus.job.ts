/**
 * ============================================================================
 * BOOKING STATUS UPDATE JOB  (Task 75.2 — Scheduled tasks: booking status)
 * ============================================================================
 *
 * Keeps booking lifecycle states in sync with the passage of time:
 *
 *   1. CONFIRMED -> IN_PROGRESS
 *      When a confirmed booking's event date has arrived (event day reached),
 *      transition it to IN_PROGRESS so dashboards/operations reflect that the
 *      event is happening.
 *
 *   2. IN_PROGRESS -> COMPLETED
 *      Once the event date is sufficiently in the past (default 24h after the
 *      event day) and the booking is not disputed, mark it COMPLETED. (Escrow
 *      auto-release runs separately at 48h.)
 *
 *   3. PENDING expiry
 *      PENDING bookings that were never paid and whose event date has already
 *      passed are CANCELLED to free inventory and clean up dashboards.
 *
 * Disputed/cancelled bookings are never touched. The job is idempotent and runs
 * on a fixed interval; it does NOT run on startup.
 * ============================================================================
 */

import type { PrismaClient } from "@prisma/client";
import { logger } from "../utils/logger";

/** Default interval between runs (every 6 hours). */
export const BOOKING_STATUS_INTERVAL_MINUTES = 6 * 60;

/** Hours after the event day before a booking is auto-completed. */
export const AUTO_COMPLETE_DELAY_HOURS = 24;

export interface BookingStatusSummary {
  startedInProgress: number;
  completed: number;
  expiredPending: number;
  errors: number;
}

/** Start-of-day for a date (local server time). */
function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/**
 * Run one pass of the booking-status job.
 *
 * @param prisma - Prisma client (injected for testability)
 * @param now    - reference "current time" (injected for deterministic tests)
 */
export async function runBookingStatusUpdates(
  prisma: PrismaClient,
  now: Date = new Date()
): Promise<BookingStatusSummary> {
  const summary: BookingStatusSummary = {
    startedInProgress: 0,
    completed: 0,
    expiredPending: 0,
    errors: 0,
  };

  const today = startOfDay(now);
  const completeCutoff = new Date(
    now.getTime() - AUTO_COMPLETE_DELAY_HOURS * 60 * 60 * 1000
  );

  // 1. CONFIRMED -> IN_PROGRESS once the event date has arrived.
  try {
    const result = await prisma.booking.updateMany({
      where: {
        status: "CONFIRMED",
        eventDate: { lte: now },
      },
      data: { status: "IN_PROGRESS" },
    });
    summary.startedInProgress = result.count;
  } catch (err) {
    summary.errors += 1;
    logger.error("Booking status (start in-progress) failed", err);
  }

  // 2. IN_PROGRESS -> COMPLETED once the event is sufficiently in the past.
  try {
    const result = await prisma.booking.updateMany({
      where: {
        status: "IN_PROGRESS",
        eventDate: { lte: completeCutoff },
      },
      data: { status: "COMPLETED" },
    });
    summary.completed = result.count;
  } catch (err) {
    summary.errors += 1;
    logger.error("Booking status (auto-complete) failed", err);
  }

  // 3. Expire unpaid PENDING bookings whose event date has passed.
  try {
    const result = await prisma.booking.updateMany({
      where: {
        status: "PENDING",
        paymentStatus: "PENDING",
        eventDate: { lt: today },
      },
      data: {
        status: "CANCELLED",
        cancellationReason: "Auto-cancelled: unpaid booking past event date",
        cancelledAt: now,
      },
    });
    summary.expiredPending = result.count;
  } catch (err) {
    summary.errors += 1;
    logger.error("Booking status (expire pending) failed", err);
  }

  logger.info("Booking status update pass finished", { ...summary });
  return summary;
}

/**
 * Register the booking-status job on a fixed interval. Returns the timer handle
 * (or null when disabled). Does NOT run on startup.
 */
export function registerBookingStatusJob(
  prisma: PrismaClient,
  intervalMinutes: number = BOOKING_STATUS_INTERVAL_MINUTES
): NodeJS.Timeout | null {
  if (!(intervalMinutes > 0)) {
    logger.warn("Booking status job disabled (non-positive interval)", {
      intervalMinutes,
    });
    return null;
  }

  const timer = setInterval(() => {
    runBookingStatusUpdates(prisma).catch((err) =>
      logger.error("Scheduled booking status run failed", err)
    );
  }, intervalMinutes * 60 * 1000);

  timer.unref?.();
  logger.info(`Scheduled booking status job every ${intervalMinutes} minute(s)`);
  return timer;
}
