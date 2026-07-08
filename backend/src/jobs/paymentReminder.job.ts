/**
 * ============================================================================
 * PAYMENT REMINDER JOB  (Task 41.3 — Requirement 20.3)
 * ============================================================================
 *
 * Scheduled job that sends payment-milestone reminders to customers a few days
 * BEFORE a milestone falls due (default: 3 days). It scans for unpaid
 * milestones whose due date is within the reminder window and dispatches a
 * `PAYMENT_REMINDER` notification through the central notification service
 * (which fans out to the user's opted-in channels and tracks delivery).
 *
 * DEDUPLICATION: a milestone is reminded at most once per due date. Before
 * dispatching, the job checks for an existing `PAYMENT_REMINDER` notification
 * tagged with the same `milestoneId` + `dueDate`, so re-running the job (it is
 * designed to run daily) never double-notifies.
 *
 * Like the escrow auto-release job, this module only SCHEDULES future runs when
 * registered — it does NOT execute on startup. The reminder logic is exported
 * as a pure-ish function (`runPaymentReminders`) with injectable `prisma`/`now`
 * for deterministic testing.
 * ============================================================================
 */

import type { PrismaClient, Prisma } from "@prisma/client";
import { logger } from "../utils/logger";
import { dispatchNotification } from "../services/notification.service";

/** Days before the due date that a reminder is sent (Requirement 20.3). */
export const REMINDER_DAYS_BEFORE = 3;

/** Default interval between job runs (once a day). */
export const PAYMENT_REMINDER_INTERVAL_MINUTES = 24 * 60;

export interface PaymentReminderSummary {
  scannedMilestones: number;
  remindersSent: number;
  skippedAlreadyReminded: number;
  skippedOptedOut: number;
  errors: number;
}

/**
 * Whether a reminder was already sent for this milestone + due date. Uses a
 * JSON filter on the notification `data` blob (where the dispatcher stores
 * `milestoneId` and `dueDate`).
 */
async function alreadyReminded(
  prisma: PrismaClient,
  userId: string,
  milestoneId: string,
  dueDateIso: string
): Promise<boolean> {
  const existing = await prisma.notification.findFirst({
    where: {
      userId,
      type: "PAYMENT_REMINDER",
      AND: [
        { data: { path: ["milestoneId"], equals: milestoneId } },
        { data: { path: ["dueDate"], equals: dueDateIso } },
      ],
    },
    select: { id: true },
  });
  return Boolean(existing);
}

/**
 * Run one pass of the payment-reminder job.
 *
 * @param prisma - Prisma client (injected for testability)
 * @param now    - reference "current time" (injected for deterministic tests)
 */
export async function runPaymentReminders(
  prisma: PrismaClient,
  now: Date = new Date()
): Promise<PaymentReminderSummary> {
  const summary: PaymentReminderSummary = {
    scannedMilestones: 0,
    remindersSent: 0,
    skippedAlreadyReminded: 0,
    skippedOptedOut: 0,
    errors: 0,
  };

  // Reminder window: milestones due from now up to `REMINDER_DAYS_BEFORE` days
  // ahead that are still unpaid. The end of the window is end-of-day to catch
  // date-only due dates landing exactly on the boundary day.
  const windowEnd = new Date(now.getTime());
  windowEnd.setDate(windowEnd.getDate() + REMINDER_DAYS_BEFORE);
  windowEnd.setHours(23, 59, 59, 999);

  const milestones = await prisma.paymentMilestone.findMany({
    where: {
      status: { in: ["PENDING", "OVERDUE"] },
      dueDate: { gte: now, lte: windowEnd },
      booking: {
        status: { in: ["PENDING", "CONFIRMED", "IN_PROGRESS"] },
        paymentStatus: { in: ["PENDING", "PARTIAL"] },
      },
    },
    select: {
      id: true,
      name: true,
      amount: true,
      dueDate: true,
      booking: {
        select: {
          id: true,
          bookingNumber: true,
          userId: true,
        },
      },
    },
  });

  summary.scannedMilestones = milestones.length;

  for (const milestone of milestones) {
    try {
      const dueIso = milestone.dueDate.toISOString();
      const userId = milestone.booking.userId;

      if (await alreadyReminded(prisma, userId, milestone.id, dueIso)) {
        summary.skippedAlreadyReminded += 1;
        continue;
      }

      const result = await dispatchNotification(
        {
          userId,
          type: "PAYMENT_REMINDER",
          data: {
            bookingId: milestone.booking.id,
            bookingNumber: milestone.booking.bookingNumber,
            milestoneId: milestone.id,
            milestoneName: milestone.name,
            amount: Number(milestone.amount as unknown as Prisma.Decimal),
            dueDate: dueIso,
          },
        },
        prisma
      );

      if (result.suppressed) {
        summary.skippedOptedOut += 1;
      } else {
        summary.remindersSent += 1;
      }
    } catch (err) {
      summary.errors += 1;
      logger.error("Payment reminder failed for milestone", {
        milestoneId: milestone.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  logger.info("Payment reminder pass finished", { ...summary });
  return summary;
}

/**
 * Register the payment-reminder job on a fixed interval and return the timer
 * handle (so callers can clear it on graceful shutdown).
 *
 * IMPORTANT: this does NOT run the job immediately — it only schedules future
 * runs. The first execution happens after `intervalMinutes`.
 */
export function registerPaymentReminderJob(
  prisma: PrismaClient,
  intervalMinutes: number = PAYMENT_REMINDER_INTERVAL_MINUTES
): NodeJS.Timeout | null {
  if (!(intervalMinutes > 0)) {
    logger.warn("Payment reminder job disabled (non-positive interval)", {
      intervalMinutes,
    });
    return null;
  }

  const timer = setInterval(() => {
    runPaymentReminders(prisma).catch((err) =>
      logger.error("Scheduled payment reminder run failed", err)
    );
  }, intervalMinutes * 60 * 1000);

  // Do not keep the event loop alive solely for this timer.
  timer.unref?.();

  logger.info(
    `Scheduled payment reminder job every ${intervalMinutes} minute(s)`
  );
  return timer;
}
