import { z } from "zod";

/**
 * Validation schemas for the Search & Discovery API (Tasks 21.1, 21.3, 22).
 *
 * The search endpoint is a POST so a rich, nested filter payload can be sent
 * cleanly. Suggestions/autocomplete are GET endpoints with query parameters,
 * so their schemas coerce string inputs into the appropriate types.
 */

export const SERVICE_TYPES = [
  "HOTEL",
  "BANQUET_HALL",
  "SALON",
  "TENT_HOUSE",
  "PHOTOGRAPHY",
  "CATERING",
  "DJ_MUSIC",
] as const;

export const SORT_OPTIONS = [
  "relevance",
  "price_asc",
  "price_desc",
  "rating",
  "popularity",
  "newest",
] as const;

const geoPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

/** Body schema for POST /search/services. */
export const searchServicesSchema = z
  .object({
    query: z.string().trim().max(200).optional(),
    categoryId: z.string().uuid().optional(),
    subCategoryId: z.string().uuid().optional(),
    serviceType: z.enum(SERVICE_TYPES).optional(),

    // Location-based search: a city name and/or a precise center + radius.
    city: z.string().trim().max(120).optional(),
    location: geoPointSchema.optional(),
    radiusKm: z.number().positive().max(500).optional(),

    // Date-based availability filtering (yyyy-mm-dd).
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be in yyyy-mm-dd format")
      .optional(),

    // Price range filtering.
    minPrice: z.number().nonnegative().optional(),
    maxPrice: z.number().nonnegative().optional(),

    // Amenity-based filtering (every listed amenity must be present).
    amenities: z.array(z.string().trim().min(1)).max(50).optional(),

    // Rating / review-count filtering.
    minRating: z.number().min(0).max(5).optional(),
    minReviewCount: z.number().int().nonnegative().optional(),

    featuredOnly: z.boolean().optional(),

    sort: z.enum(SORT_OPTIONS).default("relevance"),
    page: z.number().int().positive().default(1),
    limit: z.number().int().positive().max(100).default(20),
  })
  .refine(
    (v) => v.minPrice == null || v.maxPrice == null || v.minPrice <= v.maxPrice,
    { message: "minPrice must be less than or equal to maxPrice", path: ["minPrice"] }
  )
  .refine((v) => !v.location || v.radiusKm != null, {
    message: "radiusKm is required when location is provided",
    path: ["radiusKm"],
  });

export type SearchServicesInput = z.infer<typeof searchServicesSchema>;

/** Query schema for GET /search/suggestions. */
export const suggestionsQuerySchema = z.object({
  q: z.string().trim().min(1, "q is required").max(120),
  city: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().positive().max(25).default(10),
});

export type SuggestionsQueryInput = z.infer<typeof suggestionsQuerySchema>;

/** Query schema for GET /search/locations (location autocomplete). */
export const locationAutocompleteQuerySchema = z.object({
  q: z.string().trim().min(1, "q is required").max(120),
  limit: z.coerce.number().int().positive().max(25).default(8),
});

export type LocationAutocompleteQueryInput = z.infer<
  typeof locationAutocompleteQuerySchema
>;
