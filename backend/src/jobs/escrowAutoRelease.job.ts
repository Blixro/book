/**
 * ============================================================================
 * ESCROW AUTO-RELEASE JOB  (Task 31.4 — Requirement 12.4)
 * ============================================================================
 *
 * Scheduled job that automatically releases escrowed funds to vendors for
 * events that completed at least 48 hours ago, provided there is NO active
 * dispute against the booking.
 *
 * For each eligible booking:
 *   1. verify the event ended >= AUTO_RELEASE_DELAY_HOURS ago
 *   2. check for active disputes (DISPUTED booking, pending cancellation
 *      request, or open support ticket) — skip if any exist
 *   3. release every PAID-but-not-yet-released milestone to the vendor
 *      (commission / GST / TDS handled by releaseMilestoneToVendor)
 *   4. mark the booking COMPLETED and notify the vendor
 *
 * Each booking is processed in its OWN transaction so a failure on one booking
 * cannot roll back or block the others. The release primitive is idempotent, so
 * a re-run (or overlap with a manual release) is safe.
 *
 * The job is registered on a fixed interval in `src/index.ts`. It is NOT run on
 * startup — only on the schedule (or when invoked manually for tests/ops).
 * ============================================================================
 */

import { PrismaClient } from "@prisma/client";
import { logger } from "../utils/logger";
import {
  releaseMilestoneToVendor,
  getLockedAmountForBooking,
} from "../services/escrow.service";

/** Hours after the event before funds are auto-released (Requirement 12.4). */
export const AUTO_RELEASE_DELAY_HOURS = 48;

/** Default interval between job runs (every 6 hours). */
export const AUTO_RELEASE_INTERVAL_MINUTES = 6 * 60;

export interface AutoReleaseSummary {
  scannedBookings: number;
  releasedBookings: number;
  releasedMilestones: number;
  skippedForDispute: number;
  errors: number;
  totalNetReleased: number;
}

/**
 * Determine whether a booking has an active dispute that should BLOCK an
 * automatic release. Returns true when the booking is itself DISPUTED, has a
 * pending cancellation request, or has an open / in-progress support ticket.
 */
export async function bookingHasActiveDispute(
  prisma: PrismaClient,
  bookingId: string,
  bookingStatus: string
): Promise<boolean> {
  if (bookingStatus === "DISPUTED") return true;

  const [pendingCancellation, openTicket] = await Promise.all([
    prisma.cancellationRequest.findFirst({
      where: { bookingId, status: "PENDING" },
      select: { id: true },
    }),
    prisma.supportTicket.findFirst({
      where: {
        bookingId,
        status: { in: ["OPEN", "IN_PROGRESS"] },
      },
      select: { id: true },
    }),
  ]);

  return Boolean(pendingCancellation || openTicket);
}

/**
 * Run one pass of the escrow auto-release job.
 *
 * @param prisma - the Prisma client to use (injected for testability)
 * @param now    - the reference "current time" (injected for deterministic tests)
 */
export async function runEscrowAutoRelease(
  prisma: PrismaClient,
  now: Date = new Date()
): Promise<AutoReleaseSummary> {
  const summary: AutoReleaseSummary = {
    scannedBookings: 0,
    releasedBookings: 0,
    releasedMilestones: 0,
    skippedForDispute: 0,
    errors: 0,
    totalNetReleased: 0,
  };

  // Events whose date is at least AUTO_RELEASE_DELAY_HOURS in the past.
  const cutoff = new Date(
    now.getTime() - AUTO_RELEASE_DELAY_HOURS * 60 * 60 * 1000
  );

  // Candidate bookings: the event has passed the cutoff, the booking is not
  // cancelled/disputed, and it still has at least one PAID milestone (i.e. funds
  // potentially held in escrow). We re-verify locked funds per booking below.
  const candidates = await prisma.booking.findMany({
    where: {
      eventDate: { lte: cutoff },
      status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] },
      paymentMilestones: { some: { status: "PAID" } },
    },
    select: {
      id: true,
      bookingNumber: true,
      status: true,
      vendorId: true,
      vendor: { select: { userId: true } },
      paymentMilestones: {
        where: { status: "PAID" },
        select: { id: true, step: true },
        orderBy: { step: "asc" },
      },
    },
  });

  summary.scannedBookings = candidates.length;

  for (const booking of candidates) {
    try {
      // Skip bookings under active dispute — funds stay held until resolved.
      const disputed = await bookingHasActiveDispute(
        prisma,
        booking.id,
        booking.status
      );
      if (disputed) {
        summary.skippedForDispute += 1;
        logger.info("Auto-release skipped: active dispute", {
          bookingId: booking.id,
          bookingNumber: booking.bookingNumber,
        });
        continue;
      }

      // Nothing locked? Nothing to release.
      const locked = await getLockedAmountForBooking(prisma, booking.id);
      if (!(locked > 0)) {
        continue;
      }

      let releasedAny = false;

      // Release each PAID milestone (idempotent: already-released ones are
      // skipped by the primitive). Each runs in its own transaction.
      for (const milestone of booking.paymentMilestones) {
        const result = await prisma.$transaction((tx) =>
          releaseMilestoneToVendor(tx, {
            milestoneId: milestone.id,
            actorUserId: null, // system actor
          })
        );

        if (result.released) {
          releasedAny = true;
          summary.releasedMilestones += 1;
          summary.totalNetReleased += result.breakdown?.netToVendor ?? 0;
        }
      }

      if (releasedAny) {
        summary.releasedBookings += 1;

        // Mark the booking COMPLETED (and notify the vendor) once funds are
        // released. Only transition forward from a non-terminal state.
        if (booking.status !== "COMPLETED") {
          await prisma.booking.update({
            where: { id: booking.id },
            data: { status: "COMPLETED" },
          });
        }

        if (booking.vendor?.userId) {
          await prisma.notification.create({
            data: {
              userId: booking.vendor.userId,
              type: "ESCROW_AUTO_RELEASED",
              title: "Escrow funds auto-released",
              message: `Funds for booking ${booking.bookingNumber} were automatically released to your wallet (no disputes ${AUTO_RELEASE_DELAY_HOURS}h after the event).`,
              data: { bookingId: booking.id },
              channels: ["IN_APP"],
            },
          });
        }

        logger.info("Auto-release completed for booking", {
          bookingId: booking.id,
          bookingNumber: booking.bookingNumber,
        });
      }
    } catch (err) {
      summary.errors += 1;
      logger.error("Auto-release failed for booking", {
        bookingId: booking.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  summary.totalNetReleased = Math.round(summary.totalNetReleased * 100) / 100;

  logger.info("Escrow auto-release pass finished", { ...summary });
  return summary;
}

/**
 * Register the escrow auto-release job on a fixed interval and return the timer
 * handle (so callers can clear it on graceful shutdown).
 *
 * IMPORTANT: this does NOT run the job immediately — it only schedules future
 * runs. The first execution happens after `intervalMinutes`.
 */
export function registerEscrowAutoReleaseJob(
  prisma: PrismaClient,
  intervalMinutes: number = AUTO_RELEASE_INTERVAL_MINUTES
): NodeJS.Timeout | null {
  if (!(intervalMinutes > 0)) {
    logger.warn(
      "Escrow auto-release job disabled (non-positive interval)",
      { intervalMinutes }
    );
    return null;
  }

  const timer = setInterval(() => {
    runEscrowAutoRelease(prisma).catch((err) =>
      logger.error("Scheduled escrow auto-release run failed", err)
    );
  }, intervalMinutes * 60 * 1000);

  // Do not keep the event loop alive solely for this timer.
  timer.unref?.();

  logger.info(
    `Scheduled escrow auto-release job every ${intervalMinutes} minute(s)`
  );
  return timer;
}
