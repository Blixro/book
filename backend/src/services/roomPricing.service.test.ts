import {
  normalizePricingConfig,
  quoteStay,
  gstRateForTariff,
  dynamicMultiplier,
  resolveBaseRate,
  findSeasonalRule,
  seasonalAdjustmentAmount,
  toUtcMidnight,
  daysBetween,
  RoomPricingConfig,
} from "./roomPricing.service";

/**
 * Build a normalized pricing config from a partial override. Using the
 * normaliser ensures defaults (GST slab, weekend days, etc.) match runtime.
 */
function makeConfig(overrides: Record<string, unknown> = {}): RoomPricingConfig {
  return normalizePricingConfig({ basePrice: 5000, ...overrides });
}

describe("roomPricing.service - date helpers", () => {
  it("computes whole-day differences", () => {
    const a = toUtcMidnight("2024-06-01");
    const b = toUtcMidnight("2024-06-04");
    expect(daysBetween(a, b)).toBe(3);
  });
});

describe("roomPricing.service - GST slab", () => {
  const taxes = makeConfig().taxes;

  it("applies 12% GST when tariff is at or below the ₹7500 threshold", () => {
    expect(gstRateForTariff(7500, taxes)).toBe(12);
    expect(gstRateForTariff(5000, taxes)).toBe(12);
  });

  it("applies 18% GST when tariff is above the ₹7500 threshold", () => {
    expect(gstRateForTariff(7501, taxes)).toBe(18);
    expect(gstRateForTariff(12000, taxes)).toBe(18);
  });

  it("returns 0 when GST is disabled", () => {
    const disabled = makeConfig({ taxes: { gstEnabled: false } }).taxes;
    expect(gstRateForTariff(10000, disabled)).toBe(0);
  });
});

describe("roomPricing.service - base rate resolution", () => {
  it("uses the base rate on a weekday", () => {
    // 2024-06-03 is a Monday.
    const r = resolveBaseRate(toUtcMidnight("2024-06-03"), makeConfig());
    expect(r).toEqual({ rate: 5000, category: "BASE" });
  });

  it("uses the weekend rate on a configured weekend day", () => {
    // 2024-06-01 is a Saturday (default weekend days FRI, SAT).
    const cfg = makeConfig({ weekendPrice: 7000 });
    const r = resolveBaseRate(toUtcMidnight("2024-06-01"), cfg);
    expect(r).toEqual({ rate: 7000, category: "WEEKEND" });
  });

  it("prefers the holiday rate over the weekend rate", () => {
    const cfg = makeConfig({
      weekendPrice: 7000,
      holidayPrice: 9000,
      holidays: ["2024-06-01"],
    });
    const r = resolveBaseRate(toUtcMidnight("2024-06-01"), cfg);
    expect(r).toEqual({ rate: 9000, category: "HOLIDAY" });
  });
});

describe("roomPricing.service - seasonal adjustment", () => {
  const cfg = makeConfig({
    seasonalPricing: [
      {
        name: "Peak",
        startDate: "2024-12-20",
        endDate: "2024-12-31",
        priceAdjustment: 20,
        adjustmentType: "PERCENTAGE",
      },
      {
        name: "Festive Flat",
        startDate: "2024-10-01",
        endDate: "2024-10-05",
        priceAdjustment: 1000,
        adjustmentType: "FIXED",
      },
    ],
  });

  it("applies a percentage seasonal adjustment", () => {
    const rule = findSeasonalRule(toUtcMidnight("2024-12-25"), cfg.seasonalPricing);
    expect(rule?.name).toBe("Peak");
    expect(seasonalAdjustmentAmount(5000, rule)).toBe(1000); // 20% of 5000
  });

  it("applies a fixed seasonal adjustment", () => {
    const rule = findSeasonalRule(toUtcMidnight("2024-10-03"), cfg.seasonalPricing);
    expect(rule?.name).toBe("Festive Flat");
    expect(seasonalAdjustmentAmount(5000, rule)).toBe(1000);
  });

  it("returns no rule outside any season", () => {
    expect(findSeasonalRule(toUtcMidnight("2024-06-03"), cfg.seasonalPricing)).toBeUndefined();
  });
});

describe("roomPricing.service - dynamic multiplier", () => {
  const dynamic = {
    enabled: true,
    advanceBooking: [
      { days: 30, discountPercent: 10 },
      { days: 60, discountPercent: 20 },
    ],
    lastMinute: [{ days: 3, premiumPercent: 20 }],
    occupancyThresholds: [{ occupancyPercent: 80, premiumPercent: 15 }],
  };

  it("returns 1 when dynamic pricing is disabled", () => {
    expect(dynamicMultiplier(40, undefined, { ...dynamic, enabled: false })).toBe(1);
  });

  it("applies the best advance-booking discount tier", () => {
    // 70 days lead qualifies for both tiers; the larger (60d/20%) wins.
    expect(dynamicMultiplier(70, undefined, dynamic)).toBeCloseTo(0.8, 5);
  });

  it("applies a last-minute premium", () => {
    expect(dynamicMultiplier(2, undefined, dynamic)).toBeCloseTo(1.2, 5);
  });

  it("applies an occupancy-based premium", () => {
    // 40 days lead -> 10% advance discount (0.9) AND 90% occupancy -> +15% (1.15)
    expect(dynamicMultiplier(40, 90, dynamic)).toBeCloseTo(0.9 * 1.15, 5);
  });
});

describe("roomPricing.service - quoteStay", () => {
  it("computes a simple 2-night weekday stay with 12% GST", () => {
    // Mon 2024-06-03 -> Wed 2024-06-05 = 2 nights, both weekdays.
    const quote = quoteStay({
      config: makeConfig(),
      checkIn: "2024-06-03",
      checkOut: "2024-06-05",
      bookingDate: "2024-06-03",
    });

    expect(quote.nights).toBe(2);
    expect(quote.perRoom.roomSubtotal).toBe(10000);
    expect(quote.perRoom.gstAmount).toBe(1200); // 12% of 10000
    expect(quote.perRoom.total).toBe(11200);
    expect(quote.totals.grandTotal).toBe(11200);
  });

  it("applies the 18% GST slab for a tariff above ₹7500", () => {
    const quote = quoteStay({
      config: makeConfig({ basePrice: 10000 }),
      checkIn: "2024-06-03",
      checkOut: "2024-06-04",
      bookingDate: "2024-06-03",
    });

    expect(quote.perRoom.roomSubtotal).toBe(10000);
    expect(quote.perRoom.gstAmount).toBe(1800); // 18% of 10000
    expect(quote.perRoom.total).toBe(11800);
  });

  it("adds taxable per-night extra charges", () => {
    const quote = quoteStay({
      config: makeConfig({
        extraCharges: [
          { name: "Breakfast", type: "PER_NIGHT", amount: 500, taxable: true },
        ],
      }),
      checkIn: "2024-06-03",
      checkOut: "2024-06-05",
      bookingDate: "2024-06-03",
    });

    // Room: 2 x 5000 = 10000 (GST 1200). Extra: 2 x 500 = 1000 (GST 12% = 120).
    expect(quote.perRoom.extraChargesSubtotal).toBe(1000);
    expect(quote.perRoom.gstAmount).toBe(1320);
    expect(quote.perRoom.total).toBe(12320);
  });

  it("multiplies totals by the number of rooms", () => {
    const quote = quoteStay({
      config: makeConfig(),
      checkIn: "2024-06-03",
      checkOut: "2024-06-04",
      rooms: 3,
      bookingDate: "2024-06-03",
    });

    // Per room: 5000 + 600 GST = 5600. x3 = 16800.
    expect(quote.perRoom.total).toBe(5600);
    expect(quote.totals.grandTotal).toBe(16800);
  });

  it("back-calculates embedded GST for tax-inclusive pricing", () => {
    const quote = quoteStay({
      config: makeConfig({ basePrice: 5600, taxes: { inclusive: true } }),
      checkIn: "2024-06-03",
      checkOut: "2024-06-04",
      bookingDate: "2024-06-03",
    });

    // 5600 inclusive of 12% GST -> base 5000, GST 600. Total stays 5600.
    expect(quote.perRoom.gstAmount).toBeCloseTo(600, 1);
    expect(quote.perRoom.total).toBe(5600);
  });

  it("throws when checkOut is not after checkIn", () => {
    expect(() =>
      quoteStay({
        config: makeConfig(),
        checkIn: "2024-06-05",
        checkOut: "2024-06-05",
      })
    ).toThrow();
  });
});
