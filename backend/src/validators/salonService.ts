import { z } from "zod";

// ============================================
// SALON SERVICE ITEM VALIDATION SCHEMAS
// ============================================
// Mirrors the design `SalonServiceItem` interface. Salon service items are
// stored as a JSON array on the parent Service (`salonServices` field), since
// there is no dedicated Prisma model for them.
//
// Each item describes a single bookable salon service (e.g. a bridal makeup
// package, a haircut, a mehendi design) with its duration and pricing. Pricing
// supports two mutually-exclusive shapes:
//   1. A fixed price (`price`) for standard, non-negotiable services.
//   2. A price range (`priceRange.min` / `priceRange.max`) for negotiable
//      services whose final cost depends on requirements.

// Allowed salon service categories (mirrors design SalonServiceItem.category).
export const salonServiceCategoryEnum = z.enum([
  "BRIDAL",
  "PARTY",
  "REGULAR",
  "HAIR",
  "MEHENDI",
  "FACIAL",
  "NAIL_ART",
]);

// Price range schema for negotiable services.
export const salonPriceRangeSchema = z
  .object({
    min: z.number().min(0, "Minimum price cannot be negative"),
    max: z.number().min(0, "Maximum price cannot be negative"),
  })
  .refine((data) => data.max >= data.min, {
    message: "Maximum price cannot be less than minimum price",
    path: ["max"],
  });

/**
 * Shared base shape for a salon service item.
 */
const salonServiceBase = {
  name: z.string().min(2, "Service name must be at least 2 characters"),
  category: salonServiceCategoryEnum,
  description: z.string().optional().nullable(),
  durationMinutes: z
    .number()
    .int("Duration must be a whole number of minutes")
    .positive("Duration must be greater than zero"),
  // Negotiable services use a price range; fixed services use a single price.
  negotiable: z.boolean().optional().default(false),
  price: z.number().min(0, "Price cannot be negative").optional().nullable(),
  priceRange: salonPriceRangeSchema.optional().nullable(),
};

/**
 * Cross-field pricing validation shared by create/update.
 * - Negotiable services MUST provide a price range (and not a fixed price).
 * - Non-negotiable services MUST provide a fixed price (and not a range).
 */
function validatePricing(
  data: { negotiable?: boolean; price?: number | null; priceRange?: unknown },
  ctx: z.RefinementCtx
): void {
  const negotiable = data.negotiable ?? false;
  const hasPrice = data.price !== undefined && data.price !== null;
  const hasRange = data.priceRange !== undefined && data.priceRange !== null;

  if (negotiable) {
    if (!hasRange) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Negotiable services must provide a priceRange (min/max)",
        path: ["priceRange"],
      });
    }
    if (hasPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Negotiable services must not provide a fixed price",
        path: ["price"],
      });
    }
  } else {
    if (!hasPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Non-negotiable services must provide a fixed price",
        path: ["price"],
      });
    }
    if (hasRange) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Non-negotiable services must not provide a priceRange",
        path: ["priceRange"],
      });
    }
  }
}

/**
 * Create salon service item schema.
 */
export const createSalonServiceSchema = z
  .object(salonServiceBase)
  .superRefine(validatePricing);

/**
 * Update salon service item schema.
 *
 * All fields are optional so a vendor can patch individual attributes. Pricing
 * is re-validated against the (possibly partial) payload: when `negotiable` is
 * provided the matching pricing field must accompany it. When pricing fields
 * are supplied without `negotiable`, only consistency between the two pricing
 * shapes is enforced.
 */
export const updateSalonServiceSchema = z
  .object({
    name: z
      .string()
      .min(2, "Service name must be at least 2 characters")
      .optional(),
    category: salonServiceCategoryEnum.optional(),
    description: z.string().optional().nullable(),
    durationMinutes: z
      .number()
      .int("Duration must be a whole number of minutes")
      .positive("Duration must be greater than zero")
      .optional(),
    negotiable: z.boolean().optional(),
    price: z.number().min(0, "Price cannot be negative").optional().nullable(),
    priceRange: salonPriceRangeSchema.optional().nullable(),
  })
  .superRefine((data, ctx) => {
    // Only enforce the full mutual-exclusion rule when negotiable is part of
    // the patch; otherwise just guard against supplying both pricing shapes.
    if (data.negotiable !== undefined) {
      validatePricing(data, ctx);
      return;
    }
    const hasPrice = data.price !== undefined && data.price !== null;
    const hasRange =
      data.priceRange !== undefined && data.priceRange !== null;
    if (hasPrice && hasRange) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide either a fixed price or a priceRange, not both",
        path: ["price"],
      });
    }
  });

export type CreateSalonServiceInput = z.infer<typeof createSalonServiceSchema>;
export type UpdateSalonServiceInput = z.infer<typeof updateSalonServiceSchema>;

// ============================================
// SALON ARTIST / STAFF PORTFOLIO VALIDATION SCHEMAS
// ============================================
// Mirrors the design `Artist` / `PortfolioItem` interfaces. Salon artists are
// stored as a JSON array on the parent Service (`salonArtists` field), since
// there is no dedicated Prisma model for them.
//
// An artist optionally references a `VendorStaff` record (`vendorStaffId`) so
// the salon can reuse the staff member's identity (name, role, photo). The
// artist payload additionally captures salon-specific portfolio data:
//   - specializations: the salon disciplines the artist covers (e.g. BRIDAL).
//   - certifications: any professional certifications/qualifications.
//   - portfolio: a collection of before/after photo pairs showcasing work.
//   - rating: an aggregate artist rating (0-5).

// A single portfolio entry pairing a before and after photo with metadata.
export const salonPortfolioItemSchema = z.object({
  title: z.string().min(1, "Portfolio title is required"),
  category: z.string().min(1, "Portfolio category is required").optional(),
  beforePhoto: z.string().url("beforePhoto must be a valid URL").optional().nullable(),
  afterPhoto: z.string().url("afterPhoto must be a valid URL").optional().nullable(),
  description: z.string().optional().nullable(),
});

/**
 * Shared base shape for a salon artist.
 */
const salonArtistBase = {
  // Optional link to a VendorStaff record. When provided, the artist mirrors
  // that staff member; when omitted, the artist is a standalone portfolio.
  vendorStaffId: z.string().min(1).optional().nullable(),
  name: z.string().min(2, "Artist name must be at least 2 characters"),
  specializations: z.array(z.string().min(1)).optional().default([]),
  certifications: z.array(z.string().min(1)).optional().default([]),
  portfolio: z.array(salonPortfolioItemSchema).optional().default([]),
  rating: z
    .number()
    .min(0, "Rating cannot be negative")
    .max(5, "Rating cannot exceed 5")
    .optional()
    .default(0),
};

/**
 * Create salon artist schema.
 */
export const createSalonArtistSchema = z.object(salonArtistBase);

/**
 * Update salon artist schema.
 *
 * All fields are optional so a vendor can patch individual attributes.
 */
export const updateSalonArtistSchema = z.object({
  vendorStaffId: z.string().min(1).optional().nullable(),
  name: z
    .string()
    .min(2, "Artist name must be at least 2 characters")
    .optional(),
  specializations: z.array(z.string().min(1)).optional(),
  certifications: z.array(z.string().min(1)).optional(),
  portfolio: z.array(salonPortfolioItemSchema).optional(),
  rating: z
    .number()
    .min(0, "Rating cannot be negative")
    .max(5, "Rating cannot exceed 5")
    .optional(),
});

export type SalonPortfolioItemInput = z.infer<typeof salonPortfolioItemSchema>;
export type CreateSalonArtistInput = z.infer<typeof createSalonArtistSchema>;
export type UpdateSalonArtistInput = z.infer<typeof updateSalonArtistSchema>;

// ============================================
// SALON HOME SERVICE CONFIG VALIDATION SCHEMA
// ============================================
// Mirrors the design home-service configuration. The config is stored as a
// single JSON object on the parent Service (`salonHomeService` field), since
// there is no dedicated Prisma model for it. It captures whether the salon
// offers at-home appointments and the distance-based pricing model used to
// charge for travel:
//   - homeServiceAvailable: master on/off flag for at-home bookings.
//   - baseHomeCharge: flat charge applied to any home-service booking.
//   - freeRadiusKm: distance (km) included at no extra travel cost.
//   - perKmCharge: travel charge applied per km beyond the free radius.
//   - maxRadiusKm: furthest distance (km) the salon is willing to travel.
//
// Cross-field rules:
//   - freeRadiusKm must not exceed maxRadiusKm (otherwise the free band would
//     extend past the serviceable area, which is contradictory).

export const salonHomeServiceSchema = z
  .object({
    homeServiceAvailable: z.boolean(),
    baseHomeCharge: z
      .number()
      .min(0, "Base home charge cannot be negative"),
    freeRadiusKm: z
      .number()
      .min(0, "Free radius cannot be negative"),
    perKmCharge: z
      .number()
      .min(0, "Per-km charge cannot be negative"),
    maxRadiusKm: z
      .number()
      .positive("Max radius must be greater than zero"),
  })
  .superRefine((data, ctx) => {
    if (data.freeRadiusKm > data.maxRadiusKm) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Free radius cannot exceed max radius",
        path: ["freeRadiusKm"],
      });
    }
  });

export type SalonHomeServiceInput = z.infer<typeof salonHomeServiceSchema>;
