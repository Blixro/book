/**
 * ============================================================================
 * INTELLIGENT MILESTONE PAYMENT ENGINE  (Tasks 23.1 & 23.2)
 * ============================================================================
 *
 * Pure, side-effect-free engine that turns a confirmed booking amount + event
 * date into a flexible, multi-step payment plan, and computes late fees /
 * early-payment discounts at the moment a milestone is settled.
 *
 * The engine has NO dependency on Prisma, Express or any IO, so it can be unit
 * tested in isolation and reused directly by the Booking Engine (Phase 10) when
 * persisting `payment_milestones` rows.
 *
 * --------------------------------------------------------------------------
 * 1. STEP DETERMINATION (Req 11.2)
 *    The number of milestones scales with the booking amount:
 *      ₹0     – ₹9,999      -> 1 step  (pay in full)
 *      ₹10K   – ₹49,999     -> 2 steps
 *      ₹50K   – ₹99,999     -> 2 steps
 *      ₹1L    – ₹1,99,999   -> 3 steps
 *      ₹2L    – ₹4,99,999   -> 4 steps
 *      ₹5L    – ₹9,99,999   -> 5 steps
 *      ₹10L+                -> 6 steps
 *
 * 2. PERCENTAGE SPLIT (Req 11.2)
 *    Each step-count maps to a percentage distribution that always sums to
 *    100%. The final milestone absorbs any rounding remainder so the milestone
 *    amounts add up to the booking total to the paisa.
 *
 * 3. DUE DATES (Req 11.3)
 *    Due dates are generated relative to the event date. The first milestone
 *    (booking advance) is due immediately; the remaining milestones are spread
 *    out so the balance is collected before the event.
 *
 * 4. SERVICE-SPECIFIC ADJUSTMENTS (Req 11.3)
 *    Photography bookings use a different split and a post-event "on delivery"
 *    final milestone (photographers collect the balance when edited media is
 *    handed over). Other service types fall back to the default template.
 *
 * 5. FLEXIBLE PAYMENT
 *    Milestones are independently payable. A user is NOT forced to pay them in
 *    order — `getPayableMilestones` returns every unpaid step so the UI / API
 *    can let the customer settle whichever step(s) they like, whenever they
 *    like. `computePaymentAdjustment` then applies late fees / early discounts
 *    for the specific step being paid.
 *
 * 6. LATE FEE (Req 11.4)
 *    A grace period (default 2 days) follows the due date with no penalty.
 *    After that the fee accrues per-day on a tiered basis:
 *      - days 3–5 late : 0.5% of the milestone amount per day
 *      - days 6+  late : 1.0% of the milestone amount per day
 *    The tiers are cumulative (a payment 7 days late pays 0.5%×3 for days 3–5
 *    plus 1%×2 for days 6–7). An optional cap prevents runaway fees.
 *
 * 7. EARLY PAYMENT DISCOUNT (Req 11.4)
 *    Paying ahead of the due date earns a discount on that milestone:
 *      - 30+ days early -> 5%
 *      - 15–29 days     -> 3%
 *      - 7–14 days      -> 1%
 *      - < 7 days early -> 0%
 *    The highest qualifying tier applies.
 * ============================================================================
 */

// ----------------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------------

export type MilestoneStatus = "PENDING" | "PAID" | "OVERDUE" | "WAIVED";

/** Known service types that influence the milestone template. */
export type MilestoneServiceType =
  | "HOTEL"
  | "BANQUET_HALL"
  | "SALON"
  | "TENT_HOUSE"
  | "PHOTOGRAPHY"
  | "CATERING"
  | "DJ_MUSIC"
  | "DEFAULT"
  | (string & {});

/** A single amount band that maps a minimum booking amount to a step count. */
export interface AmountStepBand {
  /** Inclusive lower bound of the band (in rupees). */
  minAmount: number;
  /** Number of milestone steps for bookings at or above `minAmount`. */
  steps: number;
}

/**
 * Schedule configuration controlling how due dates are placed relative to the
 * booking date and the event date.
 */
export interface ScheduleConfig {
  /** Offset (days) of the first milestone from the booking date. Default 0. */
  firstDueOffsetDaysFromBooking: number;
  /**
   * Offset (days) of the LAST milestone relative to the event date. Negative
   * means "before the event", positive means "after the event" (e.g. delivery).
   * Default -2 (final balance due 2 days before the event).
   */
  finalDueOffsetDaysFromEvent: number;
  /**
   * When true the final milestone is collected AFTER the event (e.g. on
   * delivery for Photography). The remaining pre-event milestones are then
   * spread between the booking date and `preFinalAnchorOffsetDaysFromEvent`.
   */
  finalMilestonePostEvent: boolean;
  /**
   * Offset (days, relative to event date) used as the anchor for the last
   * PRE-event milestone when `finalMilestonePostEvent` is true. Default -2.
   */
  preFinalAnchorOffsetDaysFromEvent: number;
}

/** Names/descriptions used when labelling milestone steps. */
export interface MilestoneLabels {
  firstName: string;
  firstDescription: string;
  middleName: (k: number, total: number) => string;
  middleDescription: (k: number, total: number) => string;
  finalName: string;
  finalDescription: string;
  /** Used when there is exactly one step (full payment). */
  singleName: string;
  singleDescription: string;
}

/** Complete template describing how to build a plan for a service type. */
export interface MilestoneTemplate {
  serviceType: MilestoneServiceType;
  /** step-count -> percentage list (must sum to 100). */
  percentagesByStep: Record<number, number[]>;
  schedule: ScheduleConfig;
  labels: MilestoneLabels;
}

/** Late-fee tier: a per-day rate that applies from `fromDay` (inclusive). */
export interface LateFeeTier {
  /** First late-day (counted from the due date) this rate applies to. */
  fromDay: number;
  /** Percentage of the milestone amount charged per day in this tier. */
  ratePercentPerDay: number;
}

export interface LateFeeConfig {
  /** Days after the due date with no penalty. Default 2. */
  gracePeriodDays: number;
  /** Tiers, evaluated cumulatively per late day. */
  tiers: LateFeeTier[];
  /**
   * Optional cap on the total late fee as a percentage of the milestone
   * amount. `null` (default) means uncapped.
   */
  maxPercent: number | null;
}

/** Early-discount tier: a discount for paying at least `minDaysEarly` ahead. */
export interface EarlyDiscountTier {
  minDaysEarly: number;
  discountPercent: number;
}

export type EarlyDiscountConfig = EarlyDiscountTier[];

export interface BuildPlanParams {
  /** Total booking amount in rupees (base + taxes + fees as applicable). */
  totalAmount: number;
  /** Event date (milestone due dates are generated relative to this). */
  eventDate: string | Date;
  /** When the booking is being made. Defaults to "now". */
  bookingDate?: string | Date;
  /** Service type driving template selection. Defaults to DEFAULT. */
  serviceType?: MilestoneServiceType;
  /** Currency code for display. Defaults to "INR". */
  currency?: string;
  /** Optional overrides for amount bands / templates. */
  amountBands?: AmountStepBand[];
  template?: MilestoneTemplate;
}

export interface Milestone {
  step: number;
  name: string;
  description: string;
  percentage: number;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  status: MilestoneStatus;
  /** Whether this milestone is collected after the event (e.g. on delivery). */
  postEvent: boolean;
}

export interface MilestonePlan {
  currency: string;
  serviceType: MilestoneServiceType;
  totalAmount: number;
  steps: number;
  /** True for every plan produced here — any step is independently payable. */
  flexiblePayment: boolean;
  eventDate: string;
  bookingDate: string;
  milestones: Milestone[];
}

export interface PaymentAdjustment {
  /** Whole days the payment is late (0 if on-time or early). */
  daysLate: number;
  /** Whole days the payment is early (0 if on-time or late). */
  daysEarly: number;
  lateFee: number;
  earlyDiscount: number;
  /** Effective discount tier percentage applied (0 if none). */
  earlyDiscountPercent: number;
  /** milestone.amount + lateFee - earlyDiscount (never below 0). */
  netPayable: number;
}

// ----------------------------------------------------------------------------
// Defaults (Req 11.2 / 11.3 / 11.4)
// ----------------------------------------------------------------------------

/** Booking-amount -> step-count bands. Sorted ascending by `minAmount`. */
export const DEFAULT_AMOUNT_BANDS: AmountStepBand[] = [
  { minAmount: 0, steps: 1 }, // below ₹10K: pay in full
  { minAmount: 10_000, steps: 2 }, // ₹10K – ₹49,999
  { minAmount: 50_000, steps: 2 }, // ₹50K – ₹99,999
  { minAmount: 100_000, steps: 3 }, // ₹1L – ₹1.99L
  { minAmount: 200_000, steps: 4 }, // ₹2L – ₹4.99L
  { minAmount: 500_000, steps: 5 }, // ₹5L – ₹9.99L
  { minAmount: 1_000_000, steps: 6 }, // ₹10L+
];

/** Default percentage splits per step count (each list sums to 100). */
export const DEFAULT_PERCENTAGES_BY_STEP: Record<number, number[]> = {
  1: [100],
  2: [50, 50],
  3: [40, 30, 30],
  4: [30, 30, 20, 20],
  5: [30, 20, 20, 15, 15],
  6: [25, 20, 20, 15, 10, 10],
};

/**
 * Photography splits: smaller advance, with the balance collected on delivery
 * of edited media (post-event). Each list sums to 100.
 */
export const PHOTOGRAPHY_PERCENTAGES_BY_STEP: Record<number, number[]> = {
  1: [100],
  2: [40, 60],
  3: [30, 40, 30],
  4: [25, 35, 20, 20],
  5: [25, 25, 20, 15, 15],
  6: [20, 20, 20, 15, 15, 10],
};

export const DEFAULT_SCHEDULE: ScheduleConfig = {
  firstDueOffsetDaysFromBooking: 0,
  finalDueOffsetDaysFromEvent: -2,
  finalMilestonePostEvent: false,
  preFinalAnchorOffsetDaysFromEvent: -2,
};

/** Photographers collect the final balance ~21 days after the event. */
export const PHOTOGRAPHY_SCHEDULE: ScheduleConfig = {
  firstDueOffsetDaysFromBooking: 0,
  finalDueOffsetDaysFromEvent: 21,
  finalMilestonePostEvent: true,
  preFinalAnchorOffsetDaysFromEvent: -2,
};

export const DEFAULT_LABELS: MilestoneLabels = {
  firstName: "Booking Advance",
  firstDescription: "Initial advance to confirm your booking",
  middleName: (k, total) => `Installment ${k} of ${total}`,
  middleDescription: (k, total) =>
    `Scheduled part-payment ${k} of ${total} towards your booking`,
  finalName: "Final Payment",
  finalDescription: "Balance payment due before the event",
  singleName: "Full Payment",
  singleDescription: "Complete payment to confirm your booking",
};

export const PHOTOGRAPHY_LABELS: MilestoneLabels = {
  firstName: "Booking Retainer",
  firstDescription: "Retainer to reserve your date with the photographer",
  middleName: (k, total) => `Installment ${k} of ${total}`,
  middleDescription: (k, total) =>
    `Scheduled part-payment ${k} of ${total} towards your shoot`,
  finalName: "Final Payment (On Delivery)",
  finalDescription: "Balance due on delivery of edited photographs / videos",
  singleName: "Full Payment",
  singleDescription: "Complete payment to reserve your shoot",
};

export const DEFAULT_LATE_FEE_CONFIG: LateFeeConfig = {
  gracePeriodDays: 2,
  tiers: [
    { fromDay: 3, ratePercentPerDay: 0.5 }, // days 3–5
    { fromDay: 6, ratePercentPerDay: 1.0 }, // days 6+
  ],
  maxPercent: null,
};

export const DEFAULT_EARLY_DISCOUNT_CONFIG: EarlyDiscountConfig = [
  { minDaysEarly: 30, discountPercent: 5 },
  { minDaysEarly: 15, discountPercent: 3 },
  { minDaysEarly: 7, discountPercent: 1 },
];

// ----------------------------------------------------------------------------
// Date helpers (UTC, to avoid timezone drift on date-only values)
// ----------------------------------------------------------------------------

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Parse a date-only or full date value into a UTC date pinned to midnight. */
export function toUtcMidnight(value: string | Date): Date {
  if (value instanceof Date) {
    return new Date(
      Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
    );
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date: ${value}`);
  }
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Whole-day difference (b - a). Assumes both are UTC midnights. */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + Math.round(days));
  return d;
}

/** Round to 2 decimal places, avoiding binary float artefacts. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// ----------------------------------------------------------------------------
// Template selection
// ----------------------------------------------------------------------------

/**
 * Resolve the milestone template for a service type. Photography has its own
 * split + post-event final milestone; everything else uses the default.
 */
export function getTemplate(
  serviceType: MilestoneServiceType = "DEFAULT"
): MilestoneTemplate {
  if (serviceType === "PHOTOGRAPHY") {
    return {
      serviceType: "PHOTOGRAPHY",
      percentagesByStep: PHOTOGRAPHY_PERCENTAGES_BY_STEP,
      schedule: PHOTOGRAPHY_SCHEDULE,
      labels: PHOTOGRAPHY_LABELS,
    };
  }
  return {
    serviceType,
    percentagesByStep: DEFAULT_PERCENTAGES_BY_STEP,
    schedule: DEFAULT_SCHEDULE,
    labels: DEFAULT_LABELS,
  };
}

// ----------------------------------------------------------------------------
// Step determination (Req 11.2)
// ----------------------------------------------------------------------------

/**
 * Determine the number of milestone steps for a booking amount using the
 * amount bands. Picks the highest band whose `minAmount` the amount satisfies.
 */
export function determineStepCount(
  amount: number,
  bands: AmountStepBand[] = DEFAULT_AMOUNT_BANDS
): number {
  if (!(amount > 0)) return 1; // zero / negative -> a single trivial step
  const sorted = [...bands].sort((a, b) => a.minAmount - b.minAmount);
  let steps = sorted[0]?.steps ?? 1;
  for (const band of sorted) {
    if (amount >= band.minAmount) {
      steps = band.steps;
    } else {
      break;
    }
  }
  return steps;
}

// ----------------------------------------------------------------------------
// Percentage resolution (Req 11.2)
// ----------------------------------------------------------------------------

/**
 * Resolve the percentage split for a given step count from a template. If the
 * template has no explicit entry, an even split is generated (last step takes
 * any rounding remainder) so the function never throws for an odd step count.
 */
export function getPercentages(
  steps: number,
  percentagesByStep: Record<number, number[]> = DEFAULT_PERCENTAGES_BY_STEP
): number[] {
  const explicit = percentagesByStep[steps];
  if (explicit && explicit.length === steps) {
    return explicit;
  }
  // Fallback: even split, normalised to sum exactly 100.
  const even = round2(100 / steps);
  const list = Array.from({ length: steps }, () => even);
  const drift = round2(100 - even * steps);
  list[list.length - 1] = round2(list[list.length - 1] + drift);
  return list;
}

// ----------------------------------------------------------------------------
// Amount allocation (Req 11.2)
// ----------------------------------------------------------------------------

/**
 * Split `totalAmount` across the given percentages. Each slice is rounded to
 * paisa; the FINAL slice absorbs the rounding remainder so the slices sum
 * exactly to `totalAmount`.
 */
export function allocateAmounts(
  totalAmount: number,
  percentages: number[]
): number[] {
  const total = round2(totalAmount);
  const amounts = percentages.map((p) => round2((total * p) / 100));
  const allocated = round2(amounts.slice(0, -1).reduce((s, a) => s + a, 0));
  amounts[amounts.length - 1] = round2(total - allocated);
  return amounts;
}

// ----------------------------------------------------------------------------
// Due-date generation (Req 11.3)
// ----------------------------------------------------------------------------

/**
 * Generate `steps` due dates relative to the booking and event dates using the
 * schedule config. Dates are returned as UTC midnights, strictly ordered and
 * never earlier than the first due date.
 */
export function generateDueDates(
  steps: number,
  bookingDate: Date,
  eventDate: Date,
  schedule: ScheduleConfig = DEFAULT_SCHEDULE
): Date[] {
  const firstDue = addDays(bookingDate, schedule.firstDueOffsetDaysFromBooking);

  if (steps <= 1) {
    return [firstDue];
  }

  const finalDue = addDays(eventDate, schedule.finalDueOffsetDaysFromEvent);
  const dates: Date[] = [];

  if (!schedule.finalMilestonePostEvent) {
    // All milestones (including the final) are collected before the event.
    // Spread every due date evenly between the first due date and the final
    // due date so index 0 == firstDue and index (steps-1) == finalDue.
    const end = finalDue.getTime() >= firstDue.getTime() ? finalDue : firstDue;
    const spanDays = daysBetween(firstDue, end);
    for (let i = 0; i < steps; i++) {
      const frac = i / (steps - 1); // 0 .. 1
      dates.push(addDays(firstDue, Math.round(spanDays * frac)));
    }
  } else {
    // The final milestone is collected AFTER the event (e.g. on delivery). The
    // remaining pre-event milestones are spread between the first due date and
    // a pre-event anchor; the final date is event + offset.
    const preFinalAnchor = addDays(
      eventDate,
      schedule.preFinalAnchorOffsetDaysFromEvent
    );
    const preCount = steps - 1; // indices 0..(steps-2)
    const end =
      preFinalAnchor.getTime() >= firstDue.getTime()
        ? preFinalAnchor
        : firstDue;
    const spanDays = daysBetween(firstDue, end);
    for (let i = 0; i < preCount; i++) {
      if (preCount === 1) {
        dates.push(firstDue);
      } else {
        const frac = i / (preCount - 1); // 0 .. 1
        dates.push(addDays(firstDue, Math.round(spanDays * frac)));
      }
    }
    dates.push(finalDue);
  }

  // Enforce monotonic non-decreasing ordering (defensive against tight windows).
  for (let i = 1; i < dates.length; i++) {
    if (dates[i].getTime() < dates[i - 1].getTime()) {
      // Keep the post-event final date as-is; only nudge pre-event entries.
      if (i === dates.length - 1 && schedule.finalMilestonePostEvent) continue;
      dates[i] = dates[i - 1];
    }
  }

  return dates;
}

// ----------------------------------------------------------------------------
// Plan builder (Req 11.2 + 11.3)
// ----------------------------------------------------------------------------

/**
 * Build a complete, flexible milestone payment plan for a booking. The returned
 * milestone amounts always sum exactly to `totalAmount`.
 */
export function buildMilestonePlan(params: BuildPlanParams): MilestonePlan {
  const total = round2(params.totalAmount);
  if (!(total >= 0)) {
    throw new Error("totalAmount must be a non-negative number");
  }

  const serviceType = params.serviceType ?? "DEFAULT";
  const template = params.template ?? getTemplate(serviceType);
  const bands = params.amountBands ?? DEFAULT_AMOUNT_BANDS;

  const bookingDate = params.bookingDate
    ? toUtcMidnight(params.bookingDate)
    : toUtcMidnight(new Date());
  const eventDate = toUtcMidnight(params.eventDate);

  const steps = determineStepCount(total, bands);
  const percentages = getPercentages(steps, template.percentagesByStep);
  const amounts = allocateAmounts(total, percentages);
  const dueDates = generateDueDates(
    steps,
    bookingDate,
    eventDate,
    template.schedule
  );

  const labels = template.labels;
  const milestones: Milestone[] = [];

  for (let i = 0; i < steps; i++) {
    const step = i + 1;
    const isFirst = i === 0;
    const isFinal = i === steps - 1;
    const postEvent =
      isFinal && template.schedule.finalMilestonePostEvent && steps > 1;

    let name: string;
    let description: string;
    if (steps === 1) {
      name = labels.singleName;
      description = labels.singleDescription;
    } else if (isFirst) {
      name = labels.firstName;
      description = labels.firstDescription;
    } else if (isFinal) {
      name = labels.finalName;
      description = labels.finalDescription;
    } else {
      // Middle installments numbered 1..(steps-2).
      const k = i; // first middle is k=1
      name = labels.middleName(k, steps);
      description = labels.middleDescription(k, steps);
    }

    milestones.push({
      step,
      name,
      description,
      percentage: percentages[i],
      amount: amounts[i],
      dueDate: formatIsoDate(dueDates[i]),
      status: "PENDING",
      postEvent,
    });
  }

  return {
    currency: params.currency ?? "INR",
    serviceType,
    totalAmount: total,
    steps,
    flexiblePayment: true,
    eventDate: formatIsoDate(eventDate),
    bookingDate: formatIsoDate(bookingDate),
    milestones,
  };
}

// ----------------------------------------------------------------------------
// Flexible payment helpers
// ----------------------------------------------------------------------------

/**
 * Return every milestone that can still be paid (PENDING or OVERDUE), so the
 * caller can let the user settle ANY step in ANY order. The list is ordered by
 * step for display but carries no payment-order constraint.
 */
export function getPayableMilestones(milestones: Milestone[]): Milestone[] {
  return milestones
    .filter((m) => m.status === "PENDING" || m.status === "OVERDUE")
    .sort((a, b) => a.step - b.step);
}

/** Total amount still outstanding across all unpaid milestones. */
export function outstandingBalance(milestones: Milestone[]): number {
  return round2(
    getPayableMilestones(milestones).reduce((s, m) => s + m.amount, 0)
  );
}

/** Total amount already collected (PAID milestones). */
export function paidAmount(milestones: Milestone[]): number {
  return round2(
    milestones
      .filter((m) => m.status === "PAID")
      .reduce((s, m) => s + m.amount, 0)
  );
}

/**
 * Re-evaluate the status of a PENDING milestone against the current date,
 * flagging it OVERDUE once the due date has passed. PAID/WAIVED are untouched.
 */
export function resolveMilestoneStatus(
  milestone: Pick<Milestone, "dueDate" | "status">,
  asOf: string | Date = new Date()
): MilestoneStatus {
  if (milestone.status === "PAID" || milestone.status === "WAIVED") {
    return milestone.status;
  }
  const due = toUtcMidnight(milestone.dueDate);
  const today = toUtcMidnight(asOf);
  return today.getTime() > due.getTime() ? "OVERDUE" : "PENDING";
}

// ----------------------------------------------------------------------------
// Late fee (Req 11.4)
// ----------------------------------------------------------------------------

export interface LateFeeResult {
  daysLate: number;
  lateFee: number;
  /** Effective late fee as a percentage of the milestone amount. */
  effectivePercent: number;
}

/**
 * Compute the late fee for paying `amount` on `paymentDate` when it was due on
 * `dueDate`. Fees accrue per-day on a cumulative tiered basis after the grace
 * period and are optionally capped.
 */
export function computeLateFee(
  amount: number,
  dueDate: string | Date,
  paymentDate: string | Date,
  config: LateFeeConfig = DEFAULT_LATE_FEE_CONFIG
): LateFeeResult {
  const due = toUtcMidnight(dueDate);
  const paid = toUtcMidnight(paymentDate);
  const daysLate = Math.max(daysBetween(due, paid), 0);

  if (daysLate <= config.gracePeriodDays) {
    return { daysLate, lateFee: 0, effectivePercent: 0 };
  }

  // Tiers sorted ascending by their starting day so we can find, per late day,
  // the highest tier whose `fromDay` the day satisfies.
  const tiers = [...config.tiers].sort((a, b) => a.fromDay - b.fromDay);

  let percentAccrued = 0;
  for (let day = config.gracePeriodDays + 1; day <= daysLate; day++) {
    let rate = 0;
    for (const tier of tiers) {
      if (day >= tier.fromDay) {
        rate = tier.ratePercentPerDay;
      }
    }
    percentAccrued += rate;
  }

  if (config.maxPercent != null) {
    percentAccrued = Math.min(percentAccrued, config.maxPercent);
  }

  const lateFee = round2((round2(amount) * percentAccrued) / 100);
  return { daysLate, lateFee, effectivePercent: round2(percentAccrued) };
}

// ----------------------------------------------------------------------------
// Early payment discount (Req 11.4)
// ----------------------------------------------------------------------------

export interface EarlyDiscountResult {
  daysEarly: number;
  discountPercent: number;
  earlyDiscount: number;
}

/**
 * Compute the early-payment discount for settling `amount` on `paymentDate`
 * ahead of `dueDate`. The highest qualifying tier wins.
 */
export function computeEarlyDiscount(
  amount: number,
  dueDate: string | Date,
  paymentDate: string | Date,
  config: EarlyDiscountConfig = DEFAULT_EARLY_DISCOUNT_CONFIG
): EarlyDiscountResult {
  const due = toUtcMidnight(dueDate);
  const paid = toUtcMidnight(paymentDate);
  const daysEarly = Math.max(daysBetween(paid, due), 0);

  const tier = [...config]
    .sort((a, b) => b.minDaysEarly - a.minDaysEarly)
    .find((t) => daysEarly >= t.minDaysEarly);

  const discountPercent = tier?.discountPercent ?? 0;
  const earlyDiscount = round2((round2(amount) * discountPercent) / 100);
  return { daysEarly, discountPercent, earlyDiscount };
}

// ----------------------------------------------------------------------------
// Combined adjustment, applied during payment processing (Req 11.4)
// ----------------------------------------------------------------------------

/**
 * Compute the full payment adjustment for settling a milestone on a given date.
 * A payment is either late (incurs a fee) or early (earns a discount) or on
 * time (neither) — the two are mutually exclusive by construction.
 */
export function computePaymentAdjustment(
  milestone: Pick<Milestone, "amount">,
  paymentDate: string | Date,
  dueDate: string | Date,
  lateConfig: LateFeeConfig = DEFAULT_LATE_FEE_CONFIG,
  earlyConfig: EarlyDiscountConfig = DEFAULT_EARLY_DISCOUNT_CONFIG
): PaymentAdjustment {
  const amount = round2(milestone.amount);
  const late = computeLateFee(amount, dueDate, paymentDate, lateConfig);
  const early =
    late.daysLate > 0
      ? { daysEarly: 0, discountPercent: 0, earlyDiscount: 0 }
      : computeEarlyDiscount(amount, dueDate, paymentDate, earlyConfig);

  const netPayable = Math.max(
    round2(amount + late.lateFee - early.earlyDiscount),
    0
  );

  return {
    daysLate: late.daysLate,
    daysEarly: early.daysEarly,
    lateFee: late.lateFee,
    earlyDiscount: early.earlyDiscount,
    earlyDiscountPercent: early.discountPercent,
    netPayable,
  };
}
