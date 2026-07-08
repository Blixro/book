import {
  determineStepCount,
  getPercentages,
  allocateAmounts,
  generateDueDates,
  buildMilestonePlan,
  getPayableMilestones,
  outstandingBalance,
  paidAmount,
  resolveMilestoneStatus,
  computeLateFee,
  computeEarlyDiscount,
  computePaymentAdjustment,
  getTemplate,
  toUtcMidnight,
  formatIsoDate,
  daysBetween,
  DEFAULT_PERCENTAGES_BY_STEP,
  PHOTOGRAPHY_PERCENTAGES_BY_STEP,
  Milestone,
} from "./milestonePayment.service";

// ----------------------------------------------------------------------------
// Step determination (Req 11.2)
// ----------------------------------------------------------------------------

describe("milestonePayment - determineStepCount", () => {
  it("uses a single full payment below ₹10K", () => {
    expect(determineStepCount(0)).toBe(1);
    expect(determineStepCount(9_999)).toBe(1);
  });

  it("uses 2 steps for ₹10K – ₹99,999 (Req 11.2)", () => {
    expect(determineStepCount(10_000)).toBe(2);
    expect(determineStepCount(49_000)).toBe(2);
    expect(determineStepCount(50_000)).toBe(2);
    expect(determineStepCount(99_999)).toBe(2);
  });

  it("uses 3 steps for ₹1L – ₹1.99L", () => {
    expect(determineStepCount(100_000)).toBe(3);
    expect(determineStepCount(199_999)).toBe(3);
  });

  it("uses 4 steps for ₹2L – ₹4.99L", () => {
    expect(determineStepCount(200_000)).toBe(4);
    expect(determineStepCount(499_999)).toBe(4);
  });

  it("uses 5 steps for ₹5L – ₹9.99L", () => {
    expect(determineStepCount(500_000)).toBe(5);
    expect(determineStepCount(999_999)).toBe(5);
  });

  it("uses 6 steps for ₹10L and above", () => {
    expect(determineStepCount(1_000_000)).toBe(6);
    expect(determineStepCount(5_000_000)).toBe(6);
  });
});

// ----------------------------------------------------------------------------
// Percentages (Req 11.2)
// ----------------------------------------------------------------------------

describe("milestonePayment - getPercentages", () => {
  it("returns splits that always sum to 100 for default templates", () => {
    for (let steps = 1; steps <= 6; steps++) {
      const pcts = getPercentages(steps, DEFAULT_PERCENTAGES_BY_STEP);
      expect(pcts).toHaveLength(steps);
      expect(pcts.reduce((s, p) => s + p, 0)).toBe(100);
    }
  });

  it("returns splits that always sum to 100 for photography templates", () => {
    for (let steps = 1; steps <= 6; steps++) {
      const pcts = getPercentages(steps, PHOTOGRAPHY_PERCENTAGES_BY_STEP);
      expect(pcts).toHaveLength(steps);
      expect(pcts.reduce((s, p) => s + p, 0)).toBe(100);
    }
  });

  it("falls back to an even split (summing 100) for unknown step counts", () => {
    const pcts = getPercentages(7, {});
    expect(pcts).toHaveLength(7);
    // 2-decimal percentages of an odd split (100/7) cannot sum to exactly 100
    // in IEEE-754 float; assert closeness rather than exact equality. The money
    // allocator (allocateAmounts) guarantees amounts sum exactly to the total.
    expect(pcts.reduce((s, p) => s + p, 0)).toBeCloseTo(100, 6);
  });
});

// ----------------------------------------------------------------------------
// Amount allocation (Req 11.2)
// ----------------------------------------------------------------------------

describe("milestonePayment - allocateAmounts", () => {
  it("splits the amount so slices sum exactly to the total", () => {
    const amounts = allocateAmounts(40_000, [50, 50]);
    expect(amounts).toEqual([20_000, 20_000]);
  });

  it("absorbs rounding drift in the final slice", () => {
    // 100/3 splits cannot divide ₹10,000 evenly; total must still match.
    const amounts = allocateAmounts(10_000, [33.33, 33.33, 33.34]);
    expect(amounts.reduce((s, a) => s + a, 0)).toBeCloseTo(10_000, 2);
  });

  it("keeps the total exact for an awkward amount across 6 steps", () => {
    const pcts = getPercentages(6, DEFAULT_PERCENTAGES_BY_STEP);
    const amounts = allocateAmounts(1_234_567.89, pcts);
    expect(amounts.reduce((s, a) => s + a, 0)).toBeCloseTo(1_234_567.89, 2);
  });
});

// ----------------------------------------------------------------------------
// Due dates (Req 11.3)
// ----------------------------------------------------------------------------

describe("milestonePayment - generateDueDates", () => {
  const booking = toUtcMidnight("2025-01-01");
  const event = toUtcMidnight("2025-06-01");

  it("returns a single due date for a one-step plan", () => {
    const dates = generateDueDates(1, booking, event, getTemplate().schedule);
    expect(dates).toHaveLength(1);
    expect(formatIsoDate(dates[0])).toBe("2025-01-01");
  });

  it("places the first milestone at the booking date and the last before the event", () => {
    const schedule = getTemplate().schedule;
    const dates = generateDueDates(3, booking, event, schedule);
    expect(formatIsoDate(dates[0])).toBe("2025-01-01");
    // final due is event - 2 days by default.
    expect(formatIsoDate(dates[dates.length - 1])).toBe("2025-05-30");
  });

  it("produces strictly non-decreasing, non-duplicated due dates for 6 steps", () => {
    const dates = generateDueDates(6, booking, event, getTemplate().schedule);
    expect(dates).toHaveLength(6);
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i].getTime()).toBeGreaterThan(dates[i - 1].getTime());
    }
  });

  it("schedules the photography final milestone AFTER the event (delivery)", () => {
    const schedule = getTemplate("PHOTOGRAPHY").schedule;
    const dates = generateDueDates(3, booking, event, schedule);
    const last = dates[dates.length - 1];
    expect(last.getTime()).toBeGreaterThan(event.getTime());
    expect(formatIsoDate(last)).toBe("2025-06-22"); // event + 21 days
  });
});

// ----------------------------------------------------------------------------
// Plan builder (Req 11.2 + 11.3)
// ----------------------------------------------------------------------------

describe("milestonePayment - buildMilestonePlan", () => {
  const baseParams = {
    eventDate: "2025-06-01",
    bookingDate: "2025-01-01",
  };

  it("builds a 2-step plan for a ₹40K booking with amounts summing to the total", () => {
    const plan = buildMilestonePlan({ ...baseParams, totalAmount: 40_000 });
    expect(plan.steps).toBe(2);
    expect(plan.milestones).toHaveLength(2);
    expect(plan.milestones[0].name).toBe("Booking Advance");
    expect(plan.milestones[1].name).toBe("Final Payment");
    expect(
      plan.milestones.reduce((s, m) => s + m.amount, 0)
    ).toBeCloseTo(40_000, 2);
  });

  it("builds a 3-step plan for ₹1.5L with [40,30,30] split", () => {
    const plan = buildMilestonePlan({ ...baseParams, totalAmount: 150_000 });
    expect(plan.steps).toBe(3);
    expect(plan.milestones.map((m) => m.percentage)).toEqual([40, 30, 30]);
    expect(plan.milestones.map((m) => m.amount)).toEqual([60_000, 45_000, 45_000]);
    expect(plan.milestones[1].name).toBe("Installment 1 of 3");
  });

  it("builds a 4-step plan for ₹2.5L", () => {
    const plan = buildMilestonePlan({ ...baseParams, totalAmount: 250_000 });
    expect(plan.steps).toBe(4);
    expect(plan.milestones.map((m) => m.amount)).toEqual([
      75_000, 75_000, 50_000, 50_000,
    ]);
  });

  it("builds a 5-step plan for ₹7L", () => {
    const plan = buildMilestonePlan({ ...baseParams, totalAmount: 700_000 });
    expect(plan.steps).toBe(5);
    expect(
      plan.milestones.reduce((s, m) => s + m.amount, 0)
    ).toBeCloseTo(700_000, 2);
  });

  it("builds a 6-step plan for a ₹15L booking", () => {
    const plan = buildMilestonePlan({ ...baseParams, totalAmount: 1_500_000 });
    expect(plan.steps).toBe(6);
    expect(plan.milestones).toHaveLength(6);
    expect(
      plan.milestones.reduce((s, m) => s + m.amount, 0)
    ).toBeCloseTo(1_500_000, 2);
  });

  it("marks every plan as flexible (any step independently payable)", () => {
    const plan = buildMilestonePlan({ ...baseParams, totalAmount: 250_000 });
    expect(plan.flexiblePayment).toBe(true);
    expect(plan.milestones.every((m) => m.status === "PENDING")).toBe(true);
  });

  it("applies photography-specific split and post-event final milestone", () => {
    const plan = buildMilestonePlan({
      ...baseParams,
      totalAmount: 40_000,
      serviceType: "PHOTOGRAPHY",
    });
    expect(plan.milestones.map((m) => m.percentage)).toEqual([40, 60]);
    const final = plan.milestones[plan.milestones.length - 1];
    expect(final.postEvent).toBe(true);
    expect(final.name).toContain("On Delivery");
    expect(final.dueDate > plan.eventDate).toBe(true);
  });

  it("differs between photography and default templates for the same booking", () => {
    const def = buildMilestonePlan({ ...baseParams, totalAmount: 250_000 });
    const photo = buildMilestonePlan({
      ...baseParams,
      totalAmount: 250_000,
      serviceType: "PHOTOGRAPHY",
    });
    expect(photo.milestones.map((m) => m.percentage)).not.toEqual(
      def.milestones.map((m) => m.percentage)
    );
  });

  it("throws on a negative total amount", () => {
    expect(() =>
      buildMilestonePlan({ ...baseParams, totalAmount: -1 })
    ).toThrow();
  });
});

// ----------------------------------------------------------------------------
// Flexible payment helpers
// ----------------------------------------------------------------------------

describe("milestonePayment - flexible payment helpers", () => {
  function plan(): Milestone[] {
    return buildMilestonePlan({
      eventDate: "2025-06-01",
      bookingDate: "2025-01-01",
      totalAmount: 250_000,
    }).milestones;
  }

  it("lets the user pay milestones out of order", () => {
    const milestones = plan();
    // Pay the LAST milestone first — allowed under flexible payment.
    milestones[3].status = "PAID";
    const payable = getPayableMilestones(milestones);
    expect(payable.map((m) => m.step)).toEqual([1, 2, 3]);
    expect(paidAmount(milestones)).toBeCloseTo(50_000, 2);
    expect(outstandingBalance(milestones)).toBeCloseTo(200_000, 2);
  });

  it("includes OVERDUE milestones as payable", () => {
    const milestones = plan();
    milestones[0].status = "OVERDUE";
    expect(getPayableMilestones(milestones).map((m) => m.step)).toContain(1);
  });

  it("resolves OVERDUE once the due date passes", () => {
    const milestones = plan();
    const m = milestones[0];
    expect(resolveMilestoneStatus(m, m.dueDate)).toBe("PENDING");
    const afterDue = toUtcMidnight(m.dueDate);
    afterDue.setUTCDate(afterDue.getUTCDate() + 5);
    expect(resolveMilestoneStatus(m, afterDue)).toBe("OVERDUE");
  });

  it("never reverts PAID/WAIVED milestones", () => {
    expect(
      resolveMilestoneStatus({ dueDate: "2020-01-01", status: "PAID" })
    ).toBe("PAID");
    expect(
      resolveMilestoneStatus({ dueDate: "2020-01-01", status: "WAIVED" })
    ).toBe("WAIVED");
  });
});

// ----------------------------------------------------------------------------
// Late fee (Req 11.4)
// ----------------------------------------------------------------------------

describe("milestonePayment - computeLateFee", () => {
  const amount = 10_000;
  const due = "2025-01-10";

  it("charges nothing when paid on or before the due date", () => {
    expect(computeLateFee(amount, due, "2025-01-10").lateFee).toBe(0);
    expect(computeLateFee(amount, due, "2025-01-05").lateFee).toBe(0);
  });

  it("charges nothing during the 2-day grace period", () => {
    expect(computeLateFee(amount, due, "2025-01-12").lateFee).toBe(0);
  });

  it("charges 0.5% per day for days 3-5 late", () => {
    expect(computeLateFee(amount, due, "2025-01-13").lateFee).toBe(50); // 3 days -> 0.5%
    expect(computeLateFee(amount, due, "2025-01-15").lateFee).toBe(150); // 5 days -> 1.5%
  });

  it("charges 1% per day cumulatively for days 6+ late", () => {
    // 7 days late: days 3-5 @0.5% (1.5%) + days 6-7 @1% (2%) = 3.5% -> ₹350
    const res = computeLateFee(amount, due, "2025-01-17");
    expect(res.daysLate).toBe(7);
    expect(res.lateFee).toBe(350);
    expect(res.effectivePercent).toBe(3.5);
  });

  it("respects an optional maximum cap", () => {
    const capped = computeLateFee(amount, due, "2025-03-01", {
      gracePeriodDays: 2,
      tiers: [
        { fromDay: 3, ratePercentPerDay: 0.5 },
        { fromDay: 6, ratePercentPerDay: 1 },
      ],
      maxPercent: 10,
    });
    expect(capped.lateFee).toBe(1_000); // capped at 10%
  });
});

// ----------------------------------------------------------------------------
// Early discount (Req 11.4)
// ----------------------------------------------------------------------------

describe("milestonePayment - computeEarlyDiscount", () => {
  const amount = 10_000;
  const due = "2025-02-01";

  it("gives 5% for paying 30+ days early", () => {
    expect(computeEarlyDiscount(amount, due, "2025-01-02").earlyDiscount).toBe(500);
  });

  it("gives 3% for paying 15-29 days early", () => {
    const res = computeEarlyDiscount(amount, due, "2025-01-12"); // 20 days early
    expect(res.discountPercent).toBe(3);
    expect(res.earlyDiscount).toBe(300);
  });

  it("gives 1% for paying 7-14 days early", () => {
    const res = computeEarlyDiscount(amount, due, "2025-01-22"); // 10 days early
    expect(res.discountPercent).toBe(1);
    expect(res.earlyDiscount).toBe(100);
  });

  it("gives no discount for paying less than 7 days early", () => {
    expect(computeEarlyDiscount(amount, due, "2025-01-28").earlyDiscount).toBe(0);
    expect(computeEarlyDiscount(amount, due, "2025-02-01").earlyDiscount).toBe(0);
  });
});

// ----------------------------------------------------------------------------
// Combined adjustment during payment processing (Req 11.4)
// ----------------------------------------------------------------------------

describe("milestonePayment - computePaymentAdjustment", () => {
  it("adds a late fee to the net payable when paid late", () => {
    const adj = computePaymentAdjustment(
      { amount: 10_000 },
      "2025-01-17",
      "2025-01-10"
    );
    expect(adj.lateFee).toBe(350);
    expect(adj.earlyDiscount).toBe(0);
    expect(adj.netPayable).toBe(10_350);
  });

  it("subtracts an early discount from the net payable when paid early", () => {
    const adj = computePaymentAdjustment(
      { amount: 10_000 },
      "2025-01-02",
      "2025-02-01"
    );
    expect(adj.earlyDiscount).toBe(500);
    expect(adj.lateFee).toBe(0);
    expect(adj.netPayable).toBe(9_500);
  });

  it("applies neither fee nor discount within the grace window", () => {
    const adj = computePaymentAdjustment(
      { amount: 10_000 },
      "2025-01-11",
      "2025-01-10"
    );
    expect(adj.lateFee).toBe(0);
    expect(adj.earlyDiscount).toBe(0);
    expect(adj.netPayable).toBe(10_000);
  });
});

// ----------------------------------------------------------------------------
// Sanity: date helpers
// ----------------------------------------------------------------------------

describe("milestonePayment - date helpers", () => {
  it("computes whole-day differences", () => {
    expect(
      daysBetween(toUtcMidnight("2025-01-01"), toUtcMidnight("2025-01-31"))
    ).toBe(30);
  });
});
