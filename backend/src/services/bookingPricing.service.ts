/**
 * ============================================================================
 * BOOKING PRICING ENGINE  (Task 26.2)
 * ============================================================================
 *
 * Pure, side-effect-free helper that turns a resolved booking base amount into
 * a fully itemised financial breakdown:
 *
 *     base amount  ->  (− discount)  ->  + taxes  ->  + platform fee  ->  total
 *
 * The Booking Engine persists the resulting figures onto the `bookings` row
 * (`baseAmount`, `discountAmount`, `taxAmount`, `platformFee`, `totalAmount`)
 * and feeds `totalAmount` to the milestone engine
 * (`milestonePayment.service.ts`) to generate the payment schedule.
 *
 * The engine has NO dependency on Prisma, Express or any IO so it can be unit
 * tested in isolation and reused by the quote / package flows.
 *
 * --------------------------------------------------------------------------
 * TAX MODEL
 *   Two modes are supported:
 *     - EXCLUSIVE (default): the base amount is pre-tax. GST is added on top of
 *       the taxable amount (base − discount).
 *     - INCLUSIVE: the base amount already bundles GST (e.g. the grand total
 *       produced by the hotel room-pricing engine). The embedded tax is
 *       back-calculated for reporting and NOT added again.
 *
 * PLATFORM FEE
 *   A convenience/booking fee charged to the customer, expressed as a
 *   percentage of the taxable amount. It is always added on top of the total
 *   (it is the platform's margin, never bundled into an inclusive price).
 * ============================================================================
 */

/** Default GST rate (percent) applied to the taxable amount. */
export const DEFAULT_TAX_PERCENT = 18;

/** Default platform/booking fee (percent of the taxable amount). */
export const DEFAULT_PLATFORM_FEE_PERCENT = 2;

export interface BookingPricingInput {
  /** Resolved base amount for the booking (per the service / quote). */
  baseAmount: number;
  /** Flat discount applied before tax. Defaults to 0. */
  discountAmount?: number;
  /** GST rate (percent) applied to the taxable amount. Defaults to 18. */
  taxPercent?: number;
  /** Platform fee (percent of taxable amount). Defaults to 2. */
  platformFeePercent?: number;
  /**
   * When true the `baseAmount` already includes GST (e.g. a tax-inclusive hotel
   * grand total). The embedded tax is back-calculated and NOT added again.
   * Defaults to false (exclusive pricing).
   */
  taxInclusive?: boolean;
  /**
   * Explicit tax amount override (e.g. the exact GST figure produced by the
   * room-pricing engine). When provided it takes precedence over the computed
   * `taxPercent` figure.
   */
  taxAmountOverride?: number;
}

export interface BookingPricingResult {
  baseAmount: number;
  discountAmount: number;
  /** base − discount, never below 0. */
  taxableAmount: number;
  taxPercent: number;
  taxAmount: number;
  platformFeePercent: number;
  platformFee: number;
  /** Whether tax was treated as embedded in the base amount. */
  taxInclusive: boolean;
  totalAmount: number;
}

/** Round to 2 decimal places, avoiding binary float artefacts. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Compute the full financial breakdown for a booking.
 *
 * @throws Error when `baseAmount` is negative or not finite.
 */
export function computeBookingPricing(
  input: BookingPricingInput
): BookingPricingResult {
  const baseAmount = round2(input.baseAmount);
  if (!Number.isFinite(baseAmount) || baseAmount < 0) {
    throw new Error("baseAmount must be a non-negative number");
  }

  const discountAmount = round2(Math.max(input.discountAmount ?? 0, 0));
  const taxPercent = input.taxPercent ?? DEFAULT_TAX_PERCENT;
  const platformFeePercent =
    input.platformFeePercent ?? DEFAULT_PLATFORM_FEE_PERCENT;
  const taxInclusive = Boolean(input.taxInclusive);

  // Discount can never exceed the base amount.
  const effectiveDiscount = Math.min(discountAmount, baseAmount);
  const taxableAmount = round2(Math.max(baseAmount - effectiveDiscount, 0));

  let taxAmount: number;
  if (input.taxAmountOverride !== undefined) {
    taxAmount = round2(Math.max(input.taxAmountOverride, 0));
  } else if (taxInclusive) {
    // Back-calculate the GST already embedded in the taxable amount.
    taxAmount =
      taxPercent > 0
        ? round2(taxableAmount - taxableAmount / (1 + taxPercent / 100))
        : 0;
  } else {
    taxAmount = taxPercent > 0 ? round2((taxableAmount * taxPercent) / 100) : 0;
  }

  const platformFee =
    platformFeePercent > 0
      ? round2((taxableAmount * platformFeePercent) / 100)
      : 0;

  // For inclusive pricing the tax is already inside `taxableAmount`, so only
  // the platform fee is layered on top. For exclusive pricing, add the tax too.
  const totalAmount = taxInclusive
    ? round2(taxableAmount + platformFee)
    : round2(taxableAmount + taxAmount + platformFee);

  return {
    baseAmount,
    discountAmount: round2(effectiveDiscount),
    taxableAmount,
    taxPercent,
    taxAmount,
    platformFeePercent,
    platformFee,
    taxInclusive,
    totalAmount,
  };
}
