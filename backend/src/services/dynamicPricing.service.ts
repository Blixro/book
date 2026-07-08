/**
 * ============================================================================
 * DYNAMIC PRICING ENGINE  (Task 24.1)
 * ============================================================================
 *
 * Pure, side-effect-free engine that adjusts a base price for an event/stay
 * date using six independent demand signals. It is consumed by the Booking
 * Engine (Phase 10) and complements the room-level pricing in
 * `roomPricing.service.ts` (which focuses on per-night hotel tariffs + GST);
 * this engine expresses the higher-level demand model the platform applies
 * across ALL service types.
 *
 * Has NO dependency on Prisma, Express or any IO so it can be unit tested in
 * isolation.
 *
 * --------------------------------------------------------------------------
 * FACTORS (Req 8.4 / 11.5), with default magnitudes:
 *
 *   1. Weekend premium        +30%  (date falls on a configured weekend day)
 *   2. Holiday premium        +25%  (date is a configured holiday)
 *   3. Seasonal premium       +20%  (date is in the peak season, Oct–Feb)
 *   4. Advance-booking discount
 *                             -15%  (90+ days lead time)
 *                             -10%  (60–89 days)
 *                             -5%   (30–59 days)
 *   5. Last-minute premium    +25%  (booked within 3 days of the date)
 *   6. Occupancy-based pricing
 *                             +15%  (occupancy >= 80%)
 *                             -10%  (occupancy < 30%)
 *
 * --------------------------------------------------------------------------
 * COMBINATION MODEL
 *
 *   Factors are grouped so they compose sensibly rather than stacking
 *   unrealistically:
 *
 *     - DAY factor      = max(weekend, holiday) premium that applies. A date
 *                         that is both a weekend and a holiday takes the
 *                         larger of the two premiums (not both), avoiding a
 *                         compounded 30%+25% spike.
 *     - SEASON factor   = peak-season premium (stacks on top of the day
 *                         factor; a peak-season weekend is both popular *and*
 *                         in-season).
 *     - LEAD-TIME factor = advance discount OR last-minute premium. These are
 *                         mutually exclusive (you cannot be 90 days out and
 *                         within 3 days at once); the last-minute window wins
 *                         if both somehow match.
 *     - OCCUPANCY factor = supply/demand premium or discount based on how full
 *                         the inventory is.
 *
 *   The final price = basePrice × dayMult × seasonMult × leadTimeMult ×
 *   occupancyMult, with every applied factor itemised in the breakdown.
 * ============================================================================
 */

// ----------------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------------

export type DayCode = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

export type PricingFactorKind =
  | "WEEKEND"
  | "HOLIDAY"
  | "SEASONAL"
  | "ADVANCE_BOOKING"
  | "LAST_MINUTE"
  | "OCCUPANCY";

export interface AdvanceBookingTier {
  /** Minimum lead time (days) for this discount to apply. */
  minDays: number;
  /** Percentage discount applied to the price. */
  discountPercent: number;
}

export interface LastMinuteTier {
  /** Maximum lead time (days) for this premium to apply. */
  maxDays: number;
  /** Percentage premium applied to the price. */
  premiumPercent: number;
}

export interface OccupancyTier {
  /** Inclusive lower bound of occupancy (0–100) for this tier. */
  minOccupancy: number;
  /** Exclusive upper bound of occupancy (0–100) for this tier. */
  maxOccupancy: number;
  /** Signed percentage adjustment (positive = premium, negative = discount). */
  adjustmentPercent: number;
  label: string;
}

export interface DynamicPricingConfig {
  /** Days treated as weekend. Default ["FRI", "SAT"]. */
  weekendDays: DayCode[];
  weekendPremiumPercent: number;
  holidayPremiumPercent: number;
  /** Holiday dates as ISO "YYYY-MM-DD" strings. */
  holidays: string[];
  /** Calendar months (1–12) that count as peak season. Default Oct–Feb. */
  peakSeasonMonths: number[];
  seasonalPremiumPercent: number;
  advanceBookingTiers: AdvanceBookingTier[];
  lastMinuteTiers: LastMinuteTier[];
  occupancyTiers: OccupancyTier[];
}

export interface DynamicPricingParams {
  basePrice: number;
  /** The event / stay date being priced. */
  targetDate: string | Date;
  /** When the booking is being made (for lead-time signals). Defaults to now. */
  bookingDate?: string | Date;
  /** Current inventory occupancy (0–100) for occupancy-based pricing. */
  occupancyPercent?: number;
  currency?: string;
  config?: Partial<DynamicPricingConfig>;
}

export interface AppliedFactor {
  kind: PricingFactorKind;
  label: string;
  /** Signed percentage applied (e.g. +30, -15). */
  percent: number;
  /** Multiplier form (e.g. 1.30, 0.85). */
  multiplier: number;
  /** Price delta this factor contributed, in currency units. */
  amount: number;
}

export interface DynamicPricingResult {
  currency: string;
  basePrice: number;
  targetDate: string;
  bookingDate: string;
  leadTimeDays: number;
  occupancyPercent: number | null;
  appliedFactors: AppliedFactor[];
  /** Product of every applied multiplier. */
  totalMultiplier: number;
  /** basePrice × totalMultiplier, rounded to 2 decimals. */
  finalPrice: number;
  /** finalPrice − basePrice (can be negative). */
  totalAdjustment: number;
}

// ----------------------------------------------------------------------------
// Defaults (Req 8.4 / 11.5)
// ----------------------------------------------------------------------------

export const DEFAULT_WEEKEND_DAYS: DayCode[] = ["FRI", "SAT"];

/** Peak season Oct–Feb => months 10, 11, 12, 1, 2. */
export const DEFAULT_PEAK_SEASON_MONTHS: number[] = [10, 11, 12, 1, 2];

export const DEFAULT_ADVANCE_BOOKING_TIERS: AdvanceBookingTier[] = [
  { minDays: 90, discountPercent: 15 },
  { minDays: 60, discountPercent: 10 },
  { minDays: 30, discountPercent: 5 },
];

export const DEFAULT_LAST_MINUTE_TIERS: LastMinuteTier[] = [
  { maxDays: 3, premiumPercent: 25 },
];

export const DEFAULT_OCCUPANCY_TIERS: OccupancyTier[] = [
  {
    minOccupancy: 80,
    maxOccupancy: 100.0001,
    adjustmentPercent: 15,
    label: "High demand (80%+ occupied)",
  },
  {
    minOccupancy: 0,
    maxOccupancy: 30,
    adjustmentPercent: -10,
    label: "Low demand (<30% occupied)",
  },
];

export const DEFAULT_CONFIG: DynamicPricingConfig = {
  weekendDays: DEFAULT_WEEKEND_DAYS,
  weekendPremiumPercent: 30,
  holidayPremiumPercent: 25,
  holidays: [],
  peakSeasonMonths: DEFAULT_PEAK_SEASON_MONTHS,
  seasonalPremiumPercent: 20,
  advanceBookingTiers: DEFAULT_ADVANCE_BOOKING_TIERS,
  lastMinuteTiers: DEFAULT_LAST_MINUTE_TIERS,
  occupancyTiers: DEFAULT_OCCUPANCY_TIERS,
};

const DAY_CODES: DayCode[] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

// ----------------------------------------------------------------------------
// Date helpers (UTC)
// ----------------------------------------------------------------------------

const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

export function dayCodeOf(date: Date): DayCode {
  return DAY_CODES[date.getUTCDay()];
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// ----------------------------------------------------------------------------
// Config normalisation
// ----------------------------------------------------------------------------

/** Merge a partial config over the defaults, preserving array overrides. */
export function normalizeConfig(
  partial?: Partial<DynamicPricingConfig>
): DynamicPricingConfig {
  if (!partial) return { ...DEFAULT_CONFIG };
  return {
    weekendDays: partial.weekendDays ?? DEFAULT_CONFIG.weekendDays,
    weekendPremiumPercent:
      partial.weekendPremiumPercent ?? DEFAULT_CONFIG.weekendPremiumPercent,
    holidayPremiumPercent:
      partial.holidayPremiumPercent ?? DEFAULT_CONFIG.holidayPremiumPercent,
    holidays: partial.holidays ?? DEFAULT_CONFIG.holidays,
    peakSeasonMonths:
      partial.peakSeasonMonths ?? DEFAULT_CONFIG.peakSeasonMonths,
    seasonalPremiumPercent:
      partial.seasonalPremiumPercent ?? DEFAULT_CONFIG.seasonalPremiumPercent,
    advanceBookingTiers:
      partial.advanceBookingTiers ?? DEFAULT_CONFIG.advanceBookingTiers,
    lastMinuteTiers: partial.lastMinuteTiers ?? DEFAULT_CONFIG.lastMinuteTiers,
    occupancyTiers: partial.occupancyTiers ?? DEFAULT_CONFIG.occupancyTiers,
  };
}

// ----------------------------------------------------------------------------
// Individual signal helpers
// ----------------------------------------------------------------------------

export function isWeekend(date: Date, weekendDays: DayCode[]): boolean {
  return weekendDays.includes(dayCodeOf(date));
}

export function isHoliday(date: Date, holidays: string[]): boolean {
  return holidays.includes(formatIsoDate(date));
}

export function isPeakSeason(date: Date, peakMonths: number[]): boolean {
  // getUTCMonth() is 0-based; peak months are expressed 1–12.
  return peakMonths.includes(date.getUTCMonth() + 1);
}

/**
 * Resolve the advance-booking discount percentage for a lead time. The tier
 * with the LARGEST qualifying `minDays` wins (more notice => bigger discount).
 * Returns 0 if none qualify.
 */
export function resolveAdvanceDiscount(
  leadTimeDays: number,
  tiers: AdvanceBookingTier[]
): number {
  const tier = [...tiers]
    .filter((t) => leadTimeDays >= t.minDays)
    .sort((a, b) => b.minDays - a.minDays)[0];
  return tier?.discountPercent ?? 0;
}

/**
 * Resolve the last-minute premium for a lead time. The tier with the SMALLEST
 * qualifying `maxDays` wins (closer to the date => higher premium). Returns 0
 * if none qualify.
 */
export function resolveLastMinutePremium(
  leadTimeDays: number,
  tiers: LastMinuteTier[]
): number {
  const tier = [...tiers]
    .filter((t) => leadTimeDays <= t.maxDays)
    .sort((a, b) => a.maxDays - b.maxDays)[0];
  return tier?.premiumPercent ?? 0;
}

/**
 * Resolve the occupancy adjustment percentage (signed) for a given occupancy.
 * The first matching tier (by configured order) wins. Returns 0 if none match.
 */
export function resolveOccupancyAdjustment(
  occupancyPercent: number,
  tiers: OccupancyTier[]
): { percent: number; label: string } | null {
  const tier = tiers.find(
    (t) =>
      occupancyPercent >= t.minOccupancy && occupancyPercent < t.maxOccupancy
  );
  return tier
    ? { percent: tier.adjustmentPercent, label: tier.label }
    : null;
}

// ----------------------------------------------------------------------------
// Engine
// ----------------------------------------------------------------------------

/**
 * Compute the dynamically-adjusted price for a target date, returning an
 * itemised breakdown of every factor that was applied.
 */
export function calculateDynamicPrice(
  params: DynamicPricingParams
): DynamicPricingResult {
  const basePrice = round2(params.basePrice);
  if (!(basePrice >= 0)) {
    throw new Error("basePrice must be a non-negative number");
  }

  const config = normalizeConfig(params.config);
  const targetDate = toUtcMidnight(params.targetDate);
  const bookingDate = params.bookingDate
    ? toUtcMidnight(params.bookingDate)
    : toUtcMidnight(new Date());
  const leadTimeDays = Math.max(daysBetween(bookingDate, targetDate), 0);
  const occupancyPercent =
    params.occupancyPercent === undefined ? null : params.occupancyPercent;

  const appliedFactors: AppliedFactor[] = [];
  let runningPrice = basePrice;

  const applyFactor = (
    kind: PricingFactorKind,
    label: string,
    percent: number
  ) => {
    if (percent === 0) return;
    const multiplier = 1 + percent / 100;
    const before = runningPrice;
    const after = round2(before * multiplier);
    appliedFactors.push({
      kind,
      label,
      percent,
      multiplier: round2(multiplier),
      amount: round2(after - before),
    });
    runningPrice = after;
  };

  // ---- 1 & 2. Day factor: max(weekend, holiday) ----
  const weekend = isWeekend(targetDate, config.weekendDays);
  const holiday = isHoliday(targetDate, config.holidays);
  if (weekend || holiday) {
    const weekendPct = weekend ? config.weekendPremiumPercent : 0;
    const holidayPct = holiday ? config.holidayPremiumPercent : 0;
    if (holidayPct >= weekendPct && holiday) {
      applyFactor("HOLIDAY", "Holiday premium", holidayPct);
    } else {
      applyFactor("WEEKEND", "Weekend premium", weekendPct);
    }
  }

  // ---- 3. Seasonal factor (stacks) ----
  if (isPeakSeason(targetDate, config.peakSeasonMonths)) {
    applyFactor(
      "SEASONAL",
      "Peak-season premium",
      config.seasonalPremiumPercent
    );
  }

  // ---- 4 & 5. Lead-time factor: last-minute premium OR advance discount ----
  const lastMinutePremium = resolveLastMinutePremium(
    leadTimeDays,
    config.lastMinuteTiers
  );
  if (lastMinutePremium > 0) {
    applyFactor("LAST_MINUTE", "Last-minute premium", lastMinutePremium);
  } else {
    const advanceDiscount = resolveAdvanceDiscount(
      leadTimeDays,
      config.advanceBookingTiers
    );
    if (advanceDiscount > 0) {
      applyFactor(
        "ADVANCE_BOOKING",
        "Advance-booking discount",
        -advanceDiscount
      );
    }
  }

  // ---- 6. Occupancy factor ----
  if (occupancyPercent !== null) {
    const occ = resolveOccupancyAdjustment(
      occupancyPercent,
      config.occupancyTiers
    );
    if (occ) {
      applyFactor("OCCUPANCY", occ.label, occ.percent);
    }
  }

  const finalPrice = round2(runningPrice);
  const totalMultiplier = basePrice > 0 ? round2(finalPrice / basePrice) : 1;

  return {
    currency: params.currency ?? "INR",
    basePrice,
    targetDate: formatIsoDate(targetDate),
    bookingDate: formatIsoDate(bookingDate),
    leadTimeDays,
    occupancyPercent,
    appliedFactors,
    totalMultiplier,
    finalPrice,
    totalAdjustment: round2(finalPrice - basePrice),
  };
}
