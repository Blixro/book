import {
  round2,
  packageDiscountPercentByCount,
  pricePrebuiltPackage,
  priceCustomPackage,
  DEFAULT_PACKAGE_DISCOUNT_TIERS,
  type PackageServiceLine,
} from "./packagePricing.service";

function lines(...amounts: number[]): PackageServiceLine[] {
  return amounts.map((amount, i) => ({
    serviceId: `svc-${i}`,
    serviceName: `Service ${i}`,
    amount,
  }));
}

// ----------------------------------------------------------------------------
// Discount tiers (Req 6.4): 5%–15% by service count
// ----------------------------------------------------------------------------

describe("packageDiscountPercentByCount", () => {
  it("gives no bundle discount for fewer than two services", () => {
    expect(packageDiscountPercentByCount(0)).toBe(0);
    expect(packageDiscountPercentByCount(1)).toBe(0);
  });

  it("scales the discount with the number of services", () => {
    expect(packageDiscountPercentByCount(2)).toBe(5);
    expect(packageDiscountPercentByCount(3)).toBe(8);
    expect(packageDiscountPercentByCount(4)).toBe(11);
    expect(packageDiscountPercentByCount(5)).toBe(15);
  });

  it("caps the discount at 15% for large bundles", () => {
    expect(packageDiscountPercentByCount(6)).toBe(15);
    expect(packageDiscountPercentByCount(20)).toBe(15);
  });

  it("never exceeds the configured maximum tier", () => {
    const max = Math.max(
      ...DEFAULT_PACKAGE_DISCOUNT_TIERS.map((t) => t.discountPercent)
    );
    for (let n = 0; n <= 12; n++) {
      expect(packageDiscountPercentByCount(n)).toBeLessThanOrEqual(max);
    }
  });
});

// ----------------------------------------------------------------------------
// Pre-built package pricing (Req 6.3)
// ----------------------------------------------------------------------------

describe("pricePrebuiltPackage", () => {
  it("sums service prices into the base price", () => {
    const result = pricePrebuiltPackage(lines(1000, 2000, 500), 0);
    expect(result.basePrice).toBe(3500);
    expect(result.serviceCount).toBe(3);
  });

  it("applies the admin discount to compute the final price", () => {
    const result = pricePrebuiltPackage(lines(10000, 10000), 20);
    expect(result.basePrice).toBe(20000);
    expect(result.discountAmount).toBe(4000);
    expect(result.finalPrice).toBe(16000);
    expect(result.savings).toBe(4000);
  });

  it("treats a 0% discount as full price", () => {
    const result = pricePrebuiltPackage(lines(1500, 2500), 0);
    expect(result.finalPrice).toBe(4000);
    expect(result.discountAmount).toBe(0);
  });

  it("ignores negative line amounts (floored at 0)", () => {
    const result = pricePrebuiltPackage(lines(1000, -500), 10);
    expect(result.basePrice).toBe(1000);
    expect(result.finalPrice).toBe(900);
  });

  it("rejects an out-of-range discount percentage", () => {
    expect(() => pricePrebuiltPackage(lines(100, 200), -1)).toThrow();
    expect(() => pricePrebuiltPackage(lines(100, 200), 101)).toThrow();
  });

  it("keeps final price = base - discount to the paisa", () => {
    const result = pricePrebuiltPackage(lines(333.33, 666.67), 12.5);
    expect(round2(result.basePrice - result.discountAmount)).toBe(
      result.finalPrice
    );
  });
});

// ----------------------------------------------------------------------------
// Custom package pricing (Req 6.4)
// ----------------------------------------------------------------------------

describe("priceCustomPackage", () => {
  it("derives the discount from the number of services", () => {
    const two = priceCustomPackage(lines(5000, 5000));
    expect(two.discountPercentage).toBe(5);
    expect(two.finalPrice).toBe(9500);

    const four = priceCustomPackage(lines(2500, 2500, 2500, 2500));
    expect(four.discountPercentage).toBe(11);
    expect(four.finalPrice).toBe(8900);
  });

  it("surfaces the savings vs booking individually", () => {
    const result = priceCustomPackage(lines(10000, 10000, 10000));
    // 3 services -> 8% off ₹30,000 = ₹2,400 saved.
    expect(result.savings).toBe(2400);
    expect(result.basePrice - result.finalPrice).toBe(result.savings);
  });

  it("applies the 15% cap for 5+ services", () => {
    const result = priceCustomPackage(lines(1000, 1000, 1000, 1000, 1000, 1000));
    expect(result.discountPercentage).toBe(15);
    expect(result.finalPrice).toBe(5100);
  });
});
