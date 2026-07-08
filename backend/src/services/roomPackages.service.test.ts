import {
  normalizePackage,
  normalizePackages,
  resolvePackagePrice,
  isWithinValidity,
  isPackageApplicable,
  listApplicablePackages,
  pricePackages,
  MEAL_PLAN_INCLUSIONS,
  MEAL_PLAN_MEAL_COUNT,
  RoomPackage,
} from "./roomPackages.service";

/** Build a normalized package from a partial override. */
function makePackage(overrides: Record<string, unknown> = {}): RoomPackage {
  return normalizePackage({
    name: "Test Package",
    type: "MEAL_PLAN",
    mealPlan: "CP",
    inclusions: ["Breakfast"],
    price: 6000,
    ...overrides,
  });
}

describe("roomPackages.service - normalization", () => {
  it("normalizes a full meal-plan package", () => {
    const pkg = makePackage();
    expect(pkg.name).toBe("Test Package");
    expect(pkg.type).toBe("MEAL_PLAN");
    expect(pkg.mealPlan).toBe("CP");
    expect(pkg.inclusions).toEqual(["Breakfast"]);
    expect(pkg.price).toBe(6000);
    expect(pkg.active).toBe(true);
  });

  it("defaults unknown meal plan and type to safe values", () => {
    const pkg = normalizePackage({ name: "X", mealPlan: "ZZ", type: "WAT" });
    expect(pkg.mealPlan).toBe("EP");
    expect(pkg.type).toBe("MEAL_PLAN");
  });

  it("accepts all four standard meal plans (EP, CP, MAP, AP)", () => {
    for (const plan of ["EP", "CP", "MAP", "AP"] as const) {
      expect(makePackage({ mealPlan: plan }).mealPlan).toBe(plan);
    }
  });

  it("filters invalid applicable days and drops empty lists", () => {
    expect(makePackage({ applicableDays: ["SAT", "BAD", "SUN"] }).applicableDays).toEqual([
      "SAT",
      "SUN",
    ]);
    expect(makePackage({ applicableDays: ["BAD"] }).applicableDays).toBeUndefined();
  });

  it("normalizes a non-array packages blob to an empty list", () => {
    expect(normalizePackages(null)).toEqual([]);
    expect(normalizePackages({})).toEqual([]);
    expect(normalizePackages([makePackage()]).length).toBe(1);
  });

  it("treats active=false as inactive", () => {
    expect(makePackage({ active: false }).active).toBe(false);
  });
});

describe("roomPackages.service - meal plan metadata", () => {
  it("exposes inclusions and meal counts for every plan", () => {
    expect(MEAL_PLAN_MEAL_COUNT).toEqual({ EP: 0, CP: 1, MAP: 2, AP: 3 });
    expect(MEAL_PLAN_INCLUSIONS.EP).toMatch(/no meals/i);
    expect(MEAL_PLAN_INCLUSIONS.AP).toMatch(/all meals/i);
  });
});

describe("roomPackages.service - price resolution", () => {
  it("uses an absolute price when present", () => {
    expect(resolvePackagePrice(makePackage({ price: 7500 }), 5000)).toBe(7500);
  });

  it("adds a positive delta to the room nightly rate", () => {
    const pkg = makePackage({ price: undefined, priceDelta: 800 });
    expect(resolvePackagePrice(pkg, 5000)).toBe(5800);
  });

  it("applies a negative delta but clamps the result at zero", () => {
    const pkg = makePackage({ price: undefined, priceDelta: -800 });
    expect(resolvePackagePrice(pkg, 5000)).toBe(4200);

    const bigDiscount = makePackage({ price: undefined, priceDelta: -9000 });
    expect(resolvePackagePrice(bigDiscount, 5000)).toBe(0);
  });

  it("falls back to the room rate when neither price nor delta is set", () => {
    const pkg = normalizePackage({ name: "X", mealPlan: "EP", type: "MEAL_PLAN" });
    expect(resolvePackagePrice(pkg, 5000)).toBe(5000);
  });
});

describe("roomPackages.service - applicability", () => {
  it("excludes inactive packages", () => {
    const pkg = makePackage({ active: false });
    expect(isPackageApplicable(pkg, "2024-06-01")).toBe(false);
  });

  it("respects an inclusive validity window", () => {
    const pkg = makePackage({
      validity: { startDate: "2024-06-01", endDate: "2024-06-30" },
    });
    expect(isWithinValidity(pkg, "2024-05-31")).toBe(false);
    expect(isWithinValidity(pkg, "2024-06-01")).toBe(true);
    expect(isWithinValidity(pkg, "2024-06-30")).toBe(true);
    expect(isWithinValidity(pkg, "2024-07-01")).toBe(false);
  });

  it("treats an open-ended validity window as always valid", () => {
    expect(isWithinValidity(makePackage({ validity: null }), "2030-01-01")).toBe(true);
  });

  it("restricts weekend packages to their applicable days", () => {
    // 2024-06-01 is a Saturday, 2024-06-03 is a Monday.
    const weekend = makePackage({
      type: "WEEKEND",
      applicableDays: ["SAT", "SUN"],
    });
    expect(isPackageApplicable(weekend, "2024-06-01")).toBe(true);
    expect(isPackageApplicable(weekend, "2024-06-03")).toBe(false);
  });

  it("lists only applicable packages for a date", () => {
    const everyday = makePackage({ name: "EP Everyday" });
    const weekendOnly = makePackage({
      name: "Weekend Special",
      type: "WEEKEND",
      applicableDays: ["SAT", "SUN"],
    });
    const inactive = makePackage({ name: "Old Offer", active: false });
    const all = [everyday, weekendOnly, inactive];

    // Monday: only the everyday package applies.
    expect(listApplicablePackages(all, "2024-06-03").map((p) => p.name)).toEqual([
      "EP Everyday",
    ]);
    // Saturday: everyday + weekend special.
    expect(listApplicablePackages(all, "2024-06-01").map((p) => p.name)).toEqual([
      "EP Everyday",
      "Weekend Special",
    ]);
  });
});

describe("roomPackages.service - pricePackages", () => {
  it("annotates each package with effective price and difference", () => {
    const packages = [
      makePackage({ name: "EP", mealPlan: "EP", price: undefined, priceDelta: 0 }),
      makePackage({ name: "CP", mealPlan: "CP", price: undefined, priceDelta: 800 }),
      makePackage({ name: "AP", mealPlan: "AP", price: 9000 }),
    ];
    const priced = pricePackages(packages, 5000);

    expect(priced[0]).toMatchObject({ effectivePrice: 5000, priceDifference: 0 });
    expect(priced[1]).toMatchObject({ effectivePrice: 5800, priceDifference: 800 });
    expect(priced[2]).toMatchObject({ effectivePrice: 9000, priceDifference: 4000 });
    expect(priced[2].mealPlanDescription).toMatch(/all meals/i);
  });
});
