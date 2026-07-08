/**
 * ============================================================================
 * ADVANCED ROOM PRICING ENGINE  (Task 14.2)
 * ============================================================================
 *
 * Pure, side-effect-free pricing engine for hotel room types. Given a typed
 * pricing configuration (stored on `RoomType.pricing`) and stay parameters
 * (check-in / check-out / guests / booking date), it produces a fully
 * itemised quote: per-night room rates, extra charges, taxes and totals.
 *
 * The engine intentionally has NO dependency on Prisma, Express or any IO so
 * it can be unit-tested in isolation and reused by the booking engine.
 *
 * --------------------------------------------------------------------------
 * Pricing resolution (per night), highest precedence first:
 *   1. Holiday rate   — if the night is a configured holiday and a
 *                       `holidayPrice` is set.
 *   2. Weekend rate   — if the night falls on a configured weekend day and a
 *                       `weekendPrice` is set.
 *   3. Base rate      — the default weekday rate.
 *
 *   On top of the resolved rate the engine then applies, in order:
 *   4. Seasonal adjustment — FIXED amount or PERCENTAGE, for nights that fall
 *                            inside a seasonal date range.
 *   5. Dynamic pricing     — advance-booking discounts / last-minute premiums
 *                            (based on lead time) and optional occupancy-based
 *                            premiums. Applied as a multiplier to the night.
 *
 * Extra charges are then added (per-night / per-stay / per-person variants).
 *
 * --------------------------------------------------------------------------
 * GST (Goods & Services Tax) for Indian hotels:
 *   The slab is decided by the *per-night room tariff* (value of supply per
 *   unit per day):
 *     - tariff <= threshold (default ₹7500) -> 12% GST
 *     - tariff  > threshold (default ₹7500) -> 18% GST
 *   GST is computed per-night on each night's room rate (so a stay that
 *   straddles the threshold is taxed correctly night-by-night). Taxable extra
 *   charges are taxed at the slab implied by the highest nightly tariff.
 *
 *   NOTE: The task text phrased this as "GST 12% for hotels above ₹7500, 18%
 *   otherwise". That wording inverts the actual Indian GST slab, so this
 *   engine implements the legally-correct behaviour (<=₹7500 -> 12%,
 *   >₹7500 -> 18%) while keeping the threshold and both rates configurable on
 *   the pricing object, so the slab can be tuned without code changes.
 * ============================================================================
 */

// ----------------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------------

export type AdjustmentType = "FIXED" | "PERCENTAGE";

export type DayCode = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

export type ExtraChargeType =
  | "PER_NIGHT"
  | "PER_STAY"
  | "PER_PERSON"
  | "PER_PERSON_PER_NIGHT";

export interface SeasonalPrice {
  id?: string;
  name: string;
  startDate: string | Date;
  endDate: string | Date;
  priceAdjustment: number;
  adjustmentType: AdjustmentType;
}

export interface AdvanceBookingRule {
  /** Minimum lead time (in days) for this discount to apply. */
  days: number;
  /** Percentage discount applied to the nightly rate. */
  discountPercent: number;
}

export interface LastMinuteRule {
  /** Maximum lead time (in days) for this premium to apply. */
  days: number;
  /** Percentage premium applied to the nightly rate. */
  premiumPercent: number;
}

export interface OccupancyThresholdRule {
  /** Property occupancy (0-100). When current occupancy meets/exceeds this... */
  occupancyPercent: number;
  /** ...this percentage premium is applied to the nightly rate. */
  premiumPercent: number;
}

export interface DynamicPricingConfig {
  enabled: boolean;
  advanceBooking: AdvanceBookingRule[];
  lastMinute: LastMinuteRule[];
  occupancyThresholds: OccupancyThresholdRule[];
}

export interface ExtraCharge {
  id?: string;
  name: string;
  type: ExtraChargeType;
  amount: number;
  /** Whether GST/other taxes apply to this charge. Defaults to true. */
  taxable: boolean;
  /** Whether the guest can opt out of this charge. Informational only. */
  optional: boolean;
}

export interface OtherTax {
  name: string;
  ratePercent: number;
}

export interface TaxConfig {
  gstEnabled: boolean;
  /** Tariff threshold (per night) that decides the GST slab. Default 7500. */
  gstThreshold: number;
  /** GST rate (percent) for nightly tariff <= threshold. Default 12. */
  gstRateBelowOrEqual: number;
  /** GST rate (percent) for nightly tariff > threshold. Default 18. */
  gstRateAbove: number;
  /** When true, configured prices already include GST (back-calculated). */
  inclusive: boolean;
  /** Additional flat-rate taxes (e.g. luxury cess) applied to the taxable base. */
  otherTaxes: OtherTax[];
}

export interface RoomPricingConfig {
  currency: string;
  basePrice: number;
  weekendPrice?: number | null;
  holidayPrice?: number | null;
  /** Days treated as weekend. Defaults to ["FRI", "SAT"]. */
  weekendDays: DayCode[];
  /** Holiday dates as ISO "YYYY-MM-DD" strings. */
  holidays: string[];
  seasonalPricing: SeasonalPrice[];
  dynamicPricing: DynamicPricingConfig;
  extraCharges: ExtraCharge[];
  taxes: TaxConfig;
}

export interface QuoteParams {
  config: RoomPricingConfig;
  /** Stay start (night of). */
  checkIn: string | Date;
  /** Stay end (guest departs; this night is NOT charged). */
  checkOut: string | Date;
  /** Number of guests (adults + children) for per-person charges. */
  guests?: number;
  /** Number of rooms requested. Defaults to 1. */
  rooms?: number;
  /** When the booking is being made (for lead-time dynamic pricing). Defaults to now. */
  bookingDate?: string | Date;
  /** Current property occupancy 0-100 (for occupancy-based dynamic pricing). */
  occupancyPercent?: number;
}

export interface NightBreakdown {
  date: string; // YYYY-MM-DD
  dayOfWeek: DayCode;
  category: "BASE" | "WEEKEND" | "HOLIDAY";
  baseRate: number;
  seasonalRuleName?: string;
  seasonalAdjustment: number;
  dynamicMultiplier: number;
  /** Final pre-tax rate for the night (one room). */
  netRate: number;
  gstRatePercent: number;
  gstAmount: number;
}

export interface ExtraChargeLine {
  name: string;
  type: ExtraChargeType;
  taxable: boolean;
  optional: boolean;
  amount: number; // total for the stay (one room) before tax
}

export interface QuoteResult {
  currency: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  guests: number;
  perRoom: {
    roomSubtotal: number;
    extraChargesSubtotal: number;
    taxableBase: number;
    gstAmount: number;
    otherTaxAmount: number;
    taxTotal: number;
    total: number;
  };
  nightlyBreakdown: NightBreakdown[];
  extraCharges: ExtraChargeLine[];
  taxBreakdown: {
    gstAmount: number;
    otherTaxes: { name: string; ratePercent: number; amount: number }[];
    taxTotal: number;
  };
  totals: {
    roomSubtotal: number;
    extraChargesSubtotal: number;
    subtotal: number; // room + extra (pre-tax), all rooms
    taxTotal: number;
    grandTotal: number; // all rooms, tax inclusive
  };
}

// ----------------------------------------------------------------------------
// Defaults
// ----------------------------------------------------------------------------

export const DEFAULT_WEEKEND_DAYS: DayCode[] = ["FRI", "SAT"];
export const DEFAULT_GST_THRESHOLD = 7500;
export const DEFAULT_GST_RATE_BELOW_OR_EQUAL = 12;
export const DEFAULT_GST_RATE_ABOVE = 18;

const DAY_CODES: DayCode[] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

// ----------------------------------------------------------------------------
// Date helpers (work in UTC to avoid timezone drift on date-only values)
// ----------------------------------------------------------------------------

/** Parse a date-only or full date value into a UTC date pinned to midnight. */
export function toUtcMidnight(value: string | Date): Date {
  if (value instanceof Date) {
    return new Date(
      Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
    );
  }
  // Accept "YYYY-MM-DD" and full ISO strings alike.
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date: ${value}`);
  }
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
}

/** Format a Date as "YYYY-MM-DD" (UTC). */
export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Whole-day difference (b - a). Assumes both are UTC midnights. */
export function daysBetween(a: Date, b: Date): number {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

export function dayCodeOf(date: Date): DayCode {
  return DAY_CODES[date.getUTCDay()];
}

/** Round to 2 decimal places, avoiding binary float artefacts. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// ----------------------------------------------------------------------------
// Config normalisation
// ----------------------------------------------------------------------------

/**
 * Normalise a (possibly partial / untyped) pricing JSON blob into a fully
 * shaped `RoomPricingConfig` with safe defaults. This keeps the engine robust
 * against legacy room types whose `pricing` column only had a basePrice.
 */
export function normalizePricingConfig(raw: unknown): RoomPricingConfig {
  const cfg = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;

  const taxesRaw = (cfg.taxes && typeof cfg.taxes === "object"
    ? cfg.taxes
    : {}) as Record<string, unknown>;

  const dynRaw = (cfg.dynamicPricing && typeof cfg.dynamicPricing === "object"
    ? cfg.dynamicPricing
    : {}) as Record<string, unknown>;

  return {
    currency: typeof cfg.currency === "string" ? cfg.currency : "INR",
    basePrice: Number(cfg.basePrice) || 0,
    weekendPrice:
      cfg.weekendPrice === undefined || cfg.weekendPrice === null
        ? null
        : Number(cfg.weekendPrice),
    holidayPrice:
      cfg.holidayPrice === undefined || cfg.holidayPrice === null
        ? null
        : Number(cfg.holidayPrice),
    weekendDays: Array.isArray(cfg.weekendDays)
      ? (cfg.weekendDays as DayCode[])
      : DEFAULT_WEEKEND_DAYS,
    holidays: Array.isArray(cfg.holidays) ? (cfg.holidays as string[]) : [],
    seasonalPricing: Array.isArray(cfg.seasonalPricing)
      ? (cfg.seasonalPricing as SeasonalPrice[])
      : [],
    dynamicPricing: {
      enabled: Boolean(dynRaw.enabled),
      advanceBooking: Array.isArray(dynRaw.advanceBooking)
        ? (dynRaw.advanceBooking as AdvanceBookingRule[])
        : [],
      lastMinute: Array.isArray(dynRaw.lastMinute)
        ? (dynRaw.lastMinute as LastMinuteRule[])
        : [],
      occupancyThresholds: Array.isArray(dynRaw.occupancyThresholds)
        ? (dynRaw.occupancyThresholds as OccupancyThresholdRule[])
        : [],
    },
    extraCharges: Array.isArray(cfg.extraCharges)
      ? (cfg.extraCharges as ExtraCharge[]).map((c) => ({
          ...c,
          taxable: c.taxable !== false,
          optional: Boolean(c.optional),
        }))
      : [],
    taxes: {
      gstEnabled: taxesRaw.gstEnabled !== false,
      gstThreshold:
        Number(taxesRaw.gstThreshold) || DEFAULT_GST_THRESHOLD,
      gstRateBelowOrEqual:
        taxesRaw.gstRateBelowOrEqual !== undefined
          ? Number(taxesRaw.gstRateBelowOrEqual)
          : DEFAULT_GST_RATE_BELOW_OR_EQUAL,
      gstRateAbove:
        taxesRaw.gstRateAbove !== undefined
          ? Number(taxesRaw.gstRateAbove)
          : DEFAULT_GST_RATE_ABOVE,
      inclusive: Boolean(taxesRaw.inclusive),
      otherTaxes: Array.isArray(taxesRaw.otherTaxes)
        ? (taxesRaw.otherTaxes as OtherTax[])
        : [],
    },
  };
}

// ----------------------------------------------------------------------------
// Core resolution helpers
// ----------------------------------------------------------------------------

export function isHoliday(date: Date, holidays: string[]): boolean {
  const iso = formatIsoDate(date);
  return holidays.includes(iso);
}

export function isWeekend(date: Date, weekendDays: DayCode[]): boolean {
  return weekendDays.includes(dayCodeOf(date));
}

/**
 * Determine the base nightly rate (before seasonal/dynamic adjustments) and
 * the category that produced it.
 */
export function resolveBaseRate(
  date: Date,
  config: RoomPricingConfig
): { rate: number; category: NightBreakdown["category"] } {
  if (
    isHoliday(date, config.holidays) &&
    config.holidayPrice != null &&
    config.holidayPrice > 0
  ) {
    return { rate: config.holidayPrice, category: "HOLIDAY" };
  }
  if (
    isWeekend(date, config.weekendDays) &&
    config.weekendPrice != null &&
    config.weekendPrice > 0
  ) {
    return { rate: config.weekendPrice, category: "WEEKEND" };
  }
  return { rate: config.basePrice, category: "BASE" };
}

/**
 * Find the seasonal rule (if any) that contains `date`. The first matching
 * rule wins when ranges overlap.
 */
export function findSeasonalRule(
  date: Date,
  seasonalPricing: SeasonalPrice[]
): SeasonalPrice | undefined {
  return seasonalPricing.find((rule) => {
    const start = toUtcMidnight(rule.startDate);
    const end = toUtcMidnight(rule.endDate);
    return date >= start && date <= end;
  });
}

/**
 * Compute the seasonal adjustment amount for a given base rate.
 * Returns the signed delta to apply (can be negative for discounts).
 */
export function seasonalAdjustmentAmount(
  baseRate: number,
  rule: SeasonalPrice | undefined
): number {
  if (!rule) return 0;
  if (rule.adjustmentType === "PERCENTAGE") {
    return round2((baseRate * rule.priceAdjustment) / 100);
  }
  return round2(rule.priceAdjustment);
}

/**
 * Compute the dynamic-pricing multiplier for a night, combining advance-booking
 * discounts, last-minute premiums and occupancy-based premiums.
 *
 * - Advance booking: the rule with the LARGEST `days` threshold that the lead
 *   time satisfies wins (the more notice, the better the discount).
 * - Last minute: the rule with the SMALLEST `days` threshold that the lead time
 *   falls within wins (the closer to the date, the higher the premium).
 * - Occupancy: the rule with the highest `occupancyPercent` met wins.
 *
 * Returns a multiplier (e.g. 0.9 for a 10% discount, 1.15 for a 15% premium).
 */
export function dynamicMultiplier(
  leadTimeDays: number,
  occupancyPercent: number | undefined,
  dynamic: DynamicPricingConfig
): number {
  if (!dynamic.enabled) return 1;

  let multiplier = 1;

  // Advance booking discount — pick the best-qualifying (largest days) rule.
  const advance = [...dynamic.advanceBooking]
    .filter((r) => leadTimeDays >= r.days)
    .sort((a, b) => b.days - a.days)[0];
  if (advance) {
    multiplier *= 1 - advance.discountPercent / 100;
  }

  // Last-minute premium — pick the tightest-qualifying (smallest days) rule.
  const lastMinute = [...dynamic.lastMinute]
    .filter((r) => leadTimeDays <= r.days)
    .sort((a, b) => a.days - b.days)[0];
  if (lastMinute) {
    multiplier *= 1 + lastMinute.premiumPercent / 100;
  }

  // Occupancy-based premium — pick the highest threshold that is met.
  if (occupancyPercent !== undefined) {
    const occ = [...dynamic.occupancyThresholds]
      .filter((r) => occupancyPercent >= r.occupancyPercent)
      .sort((a, b) => b.occupancyPercent - a.occupancyPercent)[0];
    if (occ) {
      multiplier *= 1 + occ.premiumPercent / 100;
    }
  }

  // Never allow a negative or zero multiplier from misconfigured rules.
  return multiplier <= 0 ? 0 : multiplier;
}

/**
 * Resolve the GST rate (percent) for a given per-night tariff using the
 * configured slab. tariff <= threshold -> lower rate, else -> higher rate.
 */
export function gstRateForTariff(tariff: number, taxes: TaxConfig): number {
  if (!taxes.gstEnabled) return 0;
  return tariff > taxes.gstThreshold
    ? taxes.gstRateAbove
    : taxes.gstRateBelowOrEqual;
}

// ----------------------------------------------------------------------------
// Quote engine
// ----------------------------------------------------------------------------

/**
 * Produce a fully itemised price quote for a stay. Throws on invalid date
 * ranges. All monetary values are rounded to 2 decimals.
 */
export function quoteStay(params: QuoteParams): QuoteResult {
  const config = params.config;
  const checkIn = toUtcMidnight(params.checkIn);
  const checkOut = toUtcMidnight(params.checkOut);
  const nights = daysBetween(checkIn, checkOut);

  if (nights <= 0) {
    throw new Error("checkOut must be after checkIn (at least one night)");
  }

  const rooms = params.rooms && params.rooms > 0 ? Math.floor(params.rooms) : 1;
  const guests =
    params.guests && params.guests > 0 ? Math.floor(params.guests) : 1;
  const bookingDate = params.bookingDate
    ? toUtcMidnight(params.bookingDate)
    : toUtcMidnight(new Date());
  const leadTimeDays = Math.max(daysBetween(bookingDate, checkIn), 0);

  // ---- Per-night room rates + per-night GST ----
  const nightlyBreakdown: NightBreakdown[] = [];
  let roomSubtotal = 0;
  let roomGst = 0;
  let maxNightlyTariff = 0;

  for (let i = 0; i < nights; i++) {
    const date = new Date(checkIn.getTime());
    date.setUTCDate(date.getUTCDate() + i);

    const { rate: baseRate, category } = resolveBaseRate(date, config);
    const seasonalRule = findSeasonalRule(date, config.seasonalPricing);
    const seasonalAdj = seasonalAdjustmentAmount(baseRate, seasonalRule);
    const afterSeasonal = Math.max(baseRate + seasonalAdj, 0);

    const mult = dynamicMultiplier(
      leadTimeDays,
      params.occupancyPercent,
      config.dynamicPricing
    );
    const netRate = round2(afterSeasonal * mult);

    // GST slab is decided by this night's net (pre-tax) tariff.
    const gstRate = gstRateForTariff(netRate, config.taxes);
    let nightGst = 0;
    if (config.taxes.gstEnabled && gstRate > 0) {
      if (config.taxes.inclusive) {
        // Price already includes GST: back-calculate the embedded tax.
        nightGst = round2(netRate - netRate / (1 + gstRate / 100));
      } else {
        nightGst = round2((netRate * gstRate) / 100);
      }
    }

    maxNightlyTariff = Math.max(maxNightlyTariff, netRate);
    roomSubtotal = round2(roomSubtotal + netRate);
    roomGst = round2(roomGst + nightGst);

    nightlyBreakdown.push({
      date: formatIsoDate(date),
      dayOfWeek: dayCodeOf(date),
      category,
      baseRate: round2(baseRate),
      seasonalRuleName: seasonalRule?.name,
      seasonalAdjustment: seasonalAdj,
      dynamicMultiplier: round2(mult),
      netRate,
      gstRatePercent: gstRate,
      gstAmount: nightGst,
    });
  }

  // ---- Extra charges (per room) ----
  const extraChargeLines: ExtraChargeLine[] = [];
  let extraChargesSubtotal = 0;
  let taxableExtraBase = 0;

  for (const charge of config.extraCharges) {
    let amount = 0;
    switch (charge.type) {
      case "PER_NIGHT":
        amount = charge.amount * nights;
        break;
      case "PER_STAY":
        amount = charge.amount;
        break;
      case "PER_PERSON":
        amount = charge.amount * guests;
        break;
      case "PER_PERSON_PER_NIGHT":
        amount = charge.amount * guests * nights;
        break;
      default:
        amount = charge.amount;
    }
    amount = round2(amount);
    extraChargesSubtotal = round2(extraChargesSubtotal + amount);
    if (charge.taxable) {
      taxableExtraBase = round2(taxableExtraBase + amount);
    }
    extraChargeLines.push({
      name: charge.name,
      type: charge.type,
      taxable: charge.taxable,
      optional: charge.optional,
      amount,
    });
  }

  // ---- GST on taxable extra charges (slab of the highest nightly tariff) ----
  let extraGst = 0;
  if (config.taxes.gstEnabled && taxableExtraBase > 0) {
    const extraGstRate = gstRateForTariff(maxNightlyTariff, config.taxes);
    if (extraGstRate > 0) {
      if (config.taxes.inclusive) {
        extraGst = round2(
          taxableExtraBase - taxableExtraBase / (1 + extraGstRate / 100)
        );
      } else {
        extraGst = round2((taxableExtraBase * extraGstRate) / 100);
      }
    }
  }

  const gstAmount = round2(roomGst + extraGst);

  // ---- Other flat-rate taxes (applied to room + taxable extras) ----
  const otherTaxableBase = config.taxes.inclusive
    ? 0 // inclusive pricing already bundles everything; skip extra layering
    : round2(roomSubtotal + taxableExtraBase);
  const otherTaxLines = (config.taxes.otherTaxes ?? []).map((t) => ({
    name: t.name,
    ratePercent: t.ratePercent,
    amount: round2((otherTaxableBase * t.ratePercent) / 100),
  }));
  const otherTaxAmount = round2(
    otherTaxLines.reduce((sum, t) => sum + t.amount, 0)
  );

  const taxTotal = round2(gstAmount + otherTaxAmount);
  const taxableBase = round2(roomSubtotal + taxableExtraBase);

  // ---- Per-room totals ----
  // For inclusive pricing, taxes are already embedded in the subtotal, so the
  // per-room total is just room + extras. For exclusive pricing, add taxes.
  const perRoomPreTax = round2(roomSubtotal + extraChargesSubtotal);
  const perRoomTotal = config.taxes.inclusive
    ? perRoomPreTax
    : round2(perRoomPreTax + taxTotal);

  return {
    currency: config.currency,
    checkIn: formatIsoDate(checkIn),
    checkOut: formatIsoDate(checkOut),
    nights,
    rooms,
    guests,
    perRoom: {
      roomSubtotal,
      extraChargesSubtotal,
      taxableBase,
      gstAmount,
      otherTaxAmount,
      taxTotal,
      total: perRoomTotal,
    },
    nightlyBreakdown,
    extraCharges: extraChargeLines,
    taxBreakdown: {
      gstAmount,
      otherTaxes: otherTaxLines,
      taxTotal,
    },
    totals: {
      roomSubtotal: round2(roomSubtotal * rooms),
      extraChargesSubtotal: round2(extraChargesSubtotal * rooms),
      subtotal: round2(perRoomPreTax * rooms),
      taxTotal: round2(taxTotal * rooms),
      grandTotal: round2(perRoomTotal * rooms),
    },
  };
}
