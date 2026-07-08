import {
  calculateDynamicPrice,
  resolveAdvanceDiscount,
  resolveLastMinutePremium,
  resolveOccupancyAdjustment,
  isWeekend,
  isHoliday,
  isPeakSeason,
  normalizeConfig,
  toUtcMidnight,
  dayCodeOf,
  DEFAULT_ADVANCE_BOOKING_TIERS,
  DEFAULT_LAST_MINUTE_TIERS,
  DEFAULT_OCCUPANCY_TIERS,
  DEFAULT_PEAK_SEASON_MONTHS,
  PricingFactorKind,
} from "./dynamicPricing.service";

function kinds(result: { appliedFactors: { kind: PricingFactorKind }[] }) {
  return result.appliedFactors.map((f) => f.kind);
}

// ----------------------------------------------------------------------------
// Signal helpers
// ----------------------------------------------------------------------------

describe("dynamicPricing - signal helpers", () => {
  it("detects configured weekend days", () => {
    // 2025-06-07 is a Saturday, 2025-06-04 is a Wednesday.
    expect(dayCodeOf(toUtcMidnight("2025-06-07"))).toBe("SAT");
    expect(isWeekend(toUtcMidnight("2025-06-07"), ["FRI", "SAT"])).toBe(true);
    expect(isWeekend(toUtcMidnight("2025-06-04"), ["FRI", "SAT"])).toBe(false);
  });

  it("detects holidays from the configured list", () => {
    expect(isHoliday(toUtcMidnight("2025-06-04"), ["2025-06-04"])).toBe(true);
    expect(isHoliday(toUtcMidnight("2025-06-05"), ["2025-06-04"])).toBe(false);
  });

  it("treats Oct–Feb as peak season", () => {
    const peak = DEFAULT_PEAK_SEASON_MONTHS;
    expect(isPeakSeason(toUtcMidnight("2025-10-15"), peak)).toBe(true);
    expect(isPeakSeason(toUtcMidnight("2025-11-15"), peak)).toBe(true);
    expect(isPeakSeason(toUtcMidnight("2025-12-15"), peak)).toBe(true);
    expect(isPeakSeason(toUtcMidnight("2025-01-15"), peak)).toBe(true);
    expect(isPeakSeason(toUtcMidnight("2025-02-15"), peak)).toBe(true);
    expect(isPeakSeason(toUtcMidnight("2025-06-15"), peak)).toBe(false);
  });

  it("resolves advance-booking discount tiers (largest qualifying wins)", () => {
    const t = DEFAULT_ADVANCE_BOOKING_TIERS;
    expect(resolveAdvanceDiscount(95, t)).toBe(15);
    expect(resolveAdvanceDiscount(90, t)).toBe(15);
    expect(resolveAdvanceDiscount(75, t)).toBe(10);
    expect(resolveAdvanceDiscount(60, t)).toBe(10);
    expect(resolveAdvanceDiscount(45, t)).toBe(5);
    expect(resolveAdvanceDiscount(30, t)).toBe(5);
    expect(resolveAdvanceDiscount(20, t)).toBe(0);
  });

  it("resolves last-minute premium within 3 days", () => {
    const t = DEFAULT_LAST_MINUTE_TIERS;
    expect(resolveLastMinutePremium(0, t)).toBe(25);
    expect(resolveLastMinutePremium(3, t)).toBe(25);
    expect(resolveLastMinutePremium(4, t)).toBe(0);
  });

  it("resolves occupancy adjustments", () => {
    const t = DEFAULT_OCCUPANCY_TIERS;
    expect(resolveOccupancyAdjustment(90, t)?.percent).toBe(15);
    expect(resolveOccupancyAdjustment(80, t)?.percent).toBe(15);
    expect(resolveOccupancyAdjustment(20, t)?.percent).toBe(-10);
    expect(resolveOccupancyAdjustment(29.99, t)?.percent).toBe(-10);
    expect(resolveOccupancyAdjustment(50, t)).toBeNull();
  });
});

// ----------------------------------------------------------------------------
// Individual pricing factors (Req 8.4 / 11.5)
// ----------------------------------------------------------------------------

describe("dynamicPricing - individual factors", () => {
  it("applies a 30% weekend premium", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-07", // Saturday, non-peak
      bookingDate: "2025-05-20", // 18 days lead (neutral)
    });
    expect(kinds(r)).toEqual(["WEEKEND"]);
    expect(r.finalPrice).toBe(1300);
  });

  it("applies a 25% holiday premium", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04", // Wednesday, non-peak
      bookingDate: "2025-05-20",
      config: { holidays: ["2025-06-04"] },
    });
    expect(kinds(r)).toEqual(["HOLIDAY"]);
    expect(r.finalPrice).toBe(1250);
  });

  it("takes the larger day premium when a date is both weekend and holiday", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-07", // Saturday
      bookingDate: "2025-05-20",
      config: { holidays: ["2025-06-07"] },
    });
    // weekend 30% > holiday 25% -> weekend wins, not stacked.
    expect(kinds(r)).toEqual(["WEEKEND"]);
    expect(r.finalPrice).toBe(1300);
  });

  it("applies a 20% peak-season premium (Oct–Feb)", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-11-05", // Wednesday, peak season
      bookingDate: "2025-10-18", // 18 days lead (neutral)
    });
    expect(kinds(r)).toEqual(["SEASONAL"]);
    expect(r.finalPrice).toBe(1200);
  });

  it("applies a 15% advance-booking discount for 90+ days lead time", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04", // Wednesday, non-peak
      bookingDate: "2025-01-01", // 154 days lead
    });
    expect(kinds(r)).toEqual(["ADVANCE_BOOKING"]);
    expect(r.finalPrice).toBe(850);
  });

  it("applies a 25% last-minute premium within 3 days", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04",
      bookingDate: "2025-06-02", // 2 days lead
    });
    expect(kinds(r)).toEqual(["LAST_MINUTE"]);
    expect(r.finalPrice).toBe(1250);
  });

  it("applies a 15% occupancy premium when 80%+ occupied", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04",
      bookingDate: "2025-05-20",
      occupancyPercent: 90,
    });
    expect(kinds(r)).toEqual(["OCCUPANCY"]);
    expect(r.finalPrice).toBe(1150);
  });

  it("applies a 10% occupancy discount when below 30% occupied", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04",
      bookingDate: "2025-05-20",
      occupancyPercent: 20,
    });
    expect(kinds(r)).toEqual(["OCCUPANCY"]);
    expect(r.finalPrice).toBe(900);
  });

  it("applies no occupancy factor in the neutral 30–80% band", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04",
      bookingDate: "2025-05-20",
      occupancyPercent: 50,
    });
    expect(kinds(r)).toEqual([]);
    expect(r.finalPrice).toBe(1000);
  });
});

// ----------------------------------------------------------------------------
// Lead-time exclusivity
// ----------------------------------------------------------------------------

describe("dynamicPricing - lead-time exclusivity", () => {
  it("never applies both an advance discount and a last-minute premium", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04",
      bookingDate: "2025-06-03", // 1 day lead -> last minute only
    });
    const leadFactors = kinds(r).filter(
      (k) => k === "ADVANCE_BOOKING" || k === "LAST_MINUTE"
    );
    expect(leadFactors).toEqual(["LAST_MINUTE"]);
  });
});

// ----------------------------------------------------------------------------
// Combined factors
// ----------------------------------------------------------------------------

describe("dynamicPricing - combined factors", () => {
  it("stacks weekend, seasonal, advance and occupancy factors multiplicatively", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-11-01", // Saturday in peak season
      bookingDate: "2025-01-01", // 304 days lead -> 15% advance discount
      occupancyPercent: 90, // +15% occupancy
    });
    expect(kinds(r)).toEqual([
      "WEEKEND",
      "SEASONAL",
      "ADVANCE_BOOKING",
      "OCCUPANCY",
    ]);
    // 1000 ×1.30 ×1.20 ×0.85 ×1.15 (rounded per step) ≈ 1524.9
    expect(r.finalPrice).toBeCloseTo(1524.9, 1);
  });

  it("keeps finalPrice self-consistent with the applied multipliers", () => {
    const r = calculateDynamicPrice({
      basePrice: 2500,
      targetDate: "2025-12-13", // Saturday in peak season
      bookingDate: "2025-11-01",
      occupancyPercent: 85,
    });
    const product = r.appliedFactors.reduce((m, f) => m * f.multiplier, 1);
    expect(r.finalPrice).toBeCloseTo(2500 * product, 0);
    expect(r.totalAdjustment).toBeCloseTo(r.finalPrice - 2500, 2);
  });

  it("returns no factors and the base price when nothing applies", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04", // Wednesday, non-peak
      bookingDate: "2025-05-20", // neutral lead time
    });
    expect(r.appliedFactors).toHaveLength(0);
    expect(r.finalPrice).toBe(1000);
    expect(r.totalMultiplier).toBe(1);
  });
});

// ----------------------------------------------------------------------------
// Config + validation
// ----------------------------------------------------------------------------

describe("dynamicPricing - config and validation", () => {
  it("merges partial config over defaults", () => {
    const cfg = normalizeConfig({ weekendPremiumPercent: 40 });
    expect(cfg.weekendPremiumPercent).toBe(40);
    expect(cfg.holidayPremiumPercent).toBe(25); // default preserved
  });

  it("throws on a negative base price", () => {
    expect(() =>
      calculateDynamicPrice({ basePrice: -1, targetDate: "2025-06-04" })
    ).toThrow();
  });

  it("reports null occupancy when none is provided", () => {
    const r = calculateDynamicPrice({
      basePrice: 1000,
      targetDate: "2025-06-04",
      bookingDate: "2025-05-20",
    });
    expect(r.occupancyPercent).toBeNull();
  });
});
