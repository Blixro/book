import { z } from "zod";
import {
  FEATURED_TIER_VALUES,
  LEAD_BOOST_PACKAGE_KEYS,
} from "../services/promotion.service";

// ============================================================================
// PROMOTION VALIDATORS  (Tasks 45 – 46 — Req 15.1 – 15.5)
// ============================================================================

/** Razorpay checkout confirmation payload (shared by both purchase products). */
export const paymentConfirmationSchema = z.object({
  razorpayOrderId: z.string().min(1).optional(),
  razorpayPaymentId: z.string().min(1).optional(),
  razorpaySignature: z.string().min(1).optional(),
});

// ----------------------------------------------------------------------------
// Featured listings
// ----------------------------------------------------------------------------

export const purchaseFeaturedListingSchema = z.object({
  tier: z.enum(FEATURED_TIER_VALUES as [string, ...string[]]),
  /** The service to promote. Must belong to the purchasing vendor. */
  serviceId: z.string().uuid(),
});

export const activateFeaturedListingSchema = paymentConfirmationSchema;

export const listingIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const listPromotionsQuerySchema = z.object({
  status: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ----------------------------------------------------------------------------
// Lead boost
// ----------------------------------------------------------------------------

export const purchaseLeadBoostSchema = z.object({
  packageKey: z.enum(LEAD_BOOST_PACKAGE_KEYS as [string, ...string[]]),
  /** Optional service the boost is scoped to (else applies vendor-wide). */
  serviceId: z.string().uuid().optional(),
});

export const activateLeadBoostSchema = paymentConfirmationSchema;

export type PurchaseFeaturedListingInput = z.infer<
  typeof purchaseFeaturedListingSchema
>;
export type PurchaseLeadBoostInput = z.infer<typeof purchaseLeadBoostSchema>;
