import { z } from "zod";

// Vendor types supported by the platform (mirrors Prisma VendorType enum)
export const serviceTypeEnum = z.enum([
  "HOTEL",
  "BANQUET_HALL",
  "SALON",
  "TENT_HOUSE",
  "PHOTOGRAPHY",
  "CATERING",
  "DJ_MUSIC",
]);

// Service lifecycle status (mirrors Prisma ServiceStatus enum)
export const serviceStatusEnum = z.enum(["DRAFT", "ACTIVE", "INACTIVE"]);

/**
 * Create service schema
 * New services are always created in DRAFT status server-side,
 * so `status` is intentionally NOT accepted here.
 */
export const createServiceSchema = z.object({
  branchId: z.string().uuid("Invalid branch ID").optional().nullable(),
  serviceType: serviceTypeEnum,
  name: z.string().min(2, "Service name must be at least 2 characters"),
  description: z.string().optional().nullable(),
  categoryId: z.string().uuid("Invalid category ID"),
  subCategoryId: z.string().uuid("Invalid sub-category ID").optional().nullable(),
  // JSON blobs - pricing and availability are required by the data model
  media: z.any().optional(),
  amenities: z.any().optional(),
  pricing: z.any(),
  availability: z.any(),
  policies: z.any().optional(),
});

/**
 * Update service schema
 * All fields optional. `status` is allowed here to support
 * DRAFT -> ACTIVE -> INACTIVE transitions.
 */
export const updateServiceSchema = z.object({
  branchId: z.string().uuid("Invalid branch ID").optional().nullable(),
  serviceType: serviceTypeEnum.optional(),
  name: z.string().min(2, "Service name must be at least 2 characters").optional(),
  description: z.string().optional().nullable(),
  categoryId: z.string().uuid("Invalid category ID").optional(),
  subCategoryId: z.string().uuid("Invalid sub-category ID").optional().nullable(),
  status: serviceStatusEnum.optional(),
  featured: z.boolean().optional(),
  media: z.any().optional(),
  amenities: z.any().optional(),
  pricing: z.any().optional(),
  availability: z.any().optional(),
  policies: z.any().optional(),
});

/**
 * Dedicated status transition schema for PATCH-style status updates.
 */
export const updateServiceStatusSchema = z.object({
  status: serviceStatusEnum,
});

// ============================================
// AMENITY MANAGEMENT (Task 13.3)
// ============================================

/**
 * A single amenity entry. Used both for selecting predefined amenities and
 * for adding custom (vendor-defined) amenities.
 * - `id` is optional: predefined amenities may carry a catalog id, custom
 *   amenities are assigned a generated id server-side when missing.
 * - `custom` marks vendor-defined amenities so the UI can distinguish them.
 */
export const amenitySchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Amenity name is required"),
  category: z.string().optional(),
  icon: z.string().optional(),
  description: z.string().optional(),
  available: z.boolean().optional().default(true),
  custom: z.boolean().optional().default(false),
});

/**
 * Body for PUT /services/:id/amenities.
 * Replaces the full amenity selection. `amenities` carries the selected
 * (typically predefined) amenities; `customAmenities` carries vendor-added
 * custom amenities. Both are merged and persisted to Service.amenities.
 */
export const updateAmenitiesSchema = z.object({
  amenities: z.array(amenitySchema).default([]),
  customAmenities: z.array(amenitySchema).optional(),
});

// ============================================
// POLICY MANAGEMENT (Task 13.3)
// ============================================

/**
 * A single refund tier for a cancellation policy. Refund percentage applies
 * when the cancellation occurs within [minDaysBefore, maxDaysBefore) days
 * before the event.
 */
export const refundRuleSchema = z
  .object({
    minDaysBefore: z.number().int().min(0, "minDaysBefore must be >= 0"),
    maxDaysBefore: z.number().int().min(0, "maxDaysBefore must be >= 0"),
    refundPercentage: z
      .number()
      .min(0, "refundPercentage must be >= 0")
      .max(100, "refundPercentage must be <= 100"),
  })
  .refine((r) => r.maxDaysBefore > r.minDaysBefore, {
    message: "maxDaysBefore must be greater than minDaysBefore",
    path: ["maxDaysBefore"],
  });

/**
 * Cancellation policy configuration with free-cancellation window and
 * timeframe-based refund tiers.
 */
export const cancellationPolicySchema = z.object({
  freeUntilDays: z.number().int().min(0).optional(),
  refundRules: z.array(refundRuleSchema).optional(),
  nonRefundable: z.boolean().optional().default(false),
});

/**
 * House rules for a service, covering check-in/out timing and guest conduct.
 */
export const houseRulesSchema = z.object({
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  smokingAllowed: z.boolean().optional(),
  petsAllowed: z.boolean().optional(),
  alcoholAllowed: z.boolean().optional(),
  loudMusicAllowed: z.boolean().optional(),
  minimumAge: z.number().int().min(0).optional(),
  quietHours: z
    .object({
      from: z.string(),
      to: z.string(),
    })
    .optional(),
  additionalRules: z.array(z.string()).optional(),
});

/**
 * Body for PUT /services/:id/policies.
 * Performs a partial merge into Service.policies. Each top-level group is
 * optional so vendors can update one aspect without clearing the others.
 */
export const updatePoliciesSchema = z.object({
  cancellationPolicy: cancellationPolicySchema.optional(),
  houseRules: houseRulesSchema.optional(),
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  paymentTerms: z.string().optional(),
  advanceBookingPeriod: z.number().int().min(0).optional(),
  minimumNotice: z.number().int().min(0).optional(),
  termsAndConditions: z.string().optional(),
  additionalPolicies: z.array(z.string()).optional(),
});
