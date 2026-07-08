/**
 * ============================================================================
 * PACKAGE PRICING ENGINE  (Tasks 40.1 / 40.2 — Requirements 6.3 / 6.4)
 * ============================================================================
 *
 * Pure, side-effect-free helpers for pricing service packages:
 *
 *   - PRE-BUILT packages (Req 6.3): an admin sets an explicit discount % on a
 *     bundle of services; the final price is the discounted base total.
 *
 *   - CUSTOM packages (Req 6.4): a user combines multiple services and earns an
 *     automatic "bundle" discount that scales with the number of services
 *     (5%–15%). The engine surfaces the savings vs. booking each service
 *     individually.
 *
 * No dependency on Prisma / Express, so the logic is unit-testable in isolation
 * and reused by both the admin and user package routes.
 * ============================================================================
 */

/** Round to 2 decimal places, avoiding binary float artefacts. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface PackageServiceLine {
  serviceId: string;
  serviceName?: string | null;
  /** Individual (standalone) price of this service. */
  amount: number;
  vendorId?: string | null;
  customizations?: unknown;
}

// ----------------------------------------------------------------------------
// Custom-package discount tiers (Req 6.4): 5%–15% by service count
// ----------------------------------------------------------------------------

export interface PackageDiscountTier {
  /** Minimum number of services for this tier to apply. */
  minServices: number;
  /** Bundle discount percentage. */
  discountPercent: number;
}

/**
 * Default custom-package discount tiers. The more services bundled, the larger
 * the discount, capped at 15% (Requirement 6.4):
 *   2 services  -> 5%
 *   3 services  -> 8%
 *   4 services  -> 11%
 *   5+ services -> 15%
 * A single service earns no bundle discount.
 */
export const DEFAULT_PACKAGE_DISCOUNT_TIERS: PackageDiscountTier[] = [
  { minServices: 5, discountPercent: 15 },
  { minServices: 4, discountPercent: 11 },
  { minServices: 3, discountPercent: 8 },
  { minServices: 2, discountPercent: 5 },
  { minServices: 0, discountPercent: 0 },
];

/**
 * Resolve the bundle discount percentage for a given number of services using
 * the discount tiers (highest qualifying tier wins).
 */
export function packageDiscountPercentByCount(
  serviceCount: number,
  tiers: PackageDiscountTier[] = DEFAULT_PACKAGE_DISCOUNT_TIERS
): number {
  const sorted = [...tiers].sort((a, b) => b.minServices - a.minServices);
  for (const tier of sorted) {
    if (serviceCount >= tier.minServices) return tier.discountPercent;
  }
  return 0;
}

// ----------------------------------------------------------------------------
// Pricing results
// ----------------------------------------------------------------------------

export interface PackagePricingResult {
  /** Number of services in the package. */
  serviceCount: number;
  /** Sum of the individual service prices (price if booked separately). */
  basePrice: number;
  /** Applied discount percentage. */
  discountPercentage: number;
  /** Flat discount amount (basePrice × discount%). */
  discountAmount: number;
  /** Final package price after discount. */
  finalPrice: number;
  /** Savings vs booking every service individually (== discountAmount). */
  savings: number;
}

function sumLines(services: PackageServiceLine[]): number {
  return round2(
    services.reduce((acc, s) => acc + Math.max(Number(s.amount) || 0, 0), 0)
  );
}

/**
 * Price a PRE-BUILT package (Req 6.3): the admin supplies the discount %, and
 * the final price is the discounted base total.
 *
 * @throws Error when the discount percentage is out of the 0–100 range.
 */
export function pricePrebuiltPackage(
  services: PackageServiceLine[],
  discountPercentage: number
): PackagePricingResult {
  if (discountPercentage < 0 || discountPercentage > 100) {
    throw new Error("discountPercentage must be between 0 and 100");
  }
  const basePrice = sumLines(services);
  const discountAmount = round2((basePrice * discountPercentage) / 100);
  const finalPrice = round2(basePrice - discountAmount);
  return {
    serviceCount: services.length,
    basePrice,
    discountPercentage: round2(discountPercentage),
    discountAmount,
    finalPrice,
    savings: discountAmount,
  };
}

/**
 * Price a CUSTOM package (Req 6.4): the bundle discount is derived from the
 * number of services (5%–15%), and the savings vs. booking individually are
 * surfaced for the UI.
 */
export function priceCustomPackage(
  services: PackageServiceLine[],
  tiers: PackageDiscountTier[] = DEFAULT_PACKAGE_DISCOUNT_TIERS
): PackagePricingResult {
  const discountPercentage = packageDiscountPercentByCount(
    services.length,
    tiers
  );
  const basePrice = sumLines(services);
  const discountAmount = round2((basePrice * discountPercentage) / 100);
  const finalPrice = round2(basePrice - discountAmount);
  return {
    serviceCount: services.length,
    basePrice,
    discountPercentage,
    discountAmount,
    finalPrice,
    savings: discountAmount,
  };
}
