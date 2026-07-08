import { z } from "zod";

// ============================================================================
// REVIEW VALIDATION SCHEMAS  (Tasks 37.1 – 37.5, Requirements 8.1 – 8.7)
// ----------------------------------------------------------------------------
// Reviews are tied to a COMPLETED booking (one review per booking — enforced by
// the unique `bookingId` on the Prisma `Review` model). A review carries an
// overall 1–5 rating plus optional per-category ratings, a text comment and
// photo URLs. Vendors may post a single response; users may mark a review as
// helpful; admins moderate (approve / flag / edit / delete).
// ----------------------------------------------------------------------------

/** Review status (mirror of the Prisma `ReviewStatus` enum). */
export const reviewStatusEnum = z.enum(["ACTIVE", "INACTIVE", "FLAGGED"]);

/** A single 1–5 star rating. */
const starRating = z.coerce
  .number()
  .int("rating must be a whole number")
  .min(1, "rating must be between 1 and 5")
  .max(5, "rating must be between 1 and 5");

/**
 * Optional per-category ratings. Each dimension is an independent 1–5 score;
 * any subset may be supplied. Stored as JSON on `Review.categoryRatings`.
 */
export const categoryRatingsSchema = z
  .object({
    cleanliness: starRating.optional(),
    service: starRating.optional(),
    value: starRating.optional(),
    location: starRating.optional(),
    amenities: starRating.optional(),
  })
  .strict();

/**
 * POST /reviews — submit a review for a COMPLETED booking.
 *  - bookingId       : the completed booking being reviewed (vendor/service are
 *                      derived from it server-side; never trusted from input)
 *  - rating          : overall 1–5 star rating
 *  - categoryRatings : optional per-dimension 1–5 ratings
 *  - comment         : optional free-text review
 *  - photos          : optional array of uploaded photo URLs (max 10)
 */
export const createReviewSchema = z.object({
  bookingId: z.string().uuid("bookingId must be a valid UUID"),
  rating: starRating,
  categoryRatings: categoryRatingsSchema.optional(),
  comment: z.string().trim().max(4000).optional(),
  photos: z
    .array(z.string().trim().url("each photo must be a valid URL"))
    .max(10, "at most 10 photos are allowed")
    .optional(),
});

/** POST /reviews/:id/response — a vendor responds to a review. */
export const reviewResponseSchema = z.object({
  response: z
    .string()
    .trim()
    .min(1, "A response message is required")
    .max(2000, "Response is too long"),
});

/**
 * PUT /reviews/:id/moderate — admin moderation. Set the review status
 * (ACTIVE = approved/visible, INACTIVE = hidden, FLAGGED = pending review) and
 * optionally record a moderation note.
 */
export const moderateReviewSchema = z.object({
  status: reviewStatusEnum,
  moderationNote: z.string().trim().max(1000).optional(),
});

/** PUT /reviews/:id — admin edit of a review's content. */
export const editReviewSchema = z
  .object({
    rating: starRating.optional(),
    categoryRatings: categoryRatingsSchema.optional(),
    comment: z.string().trim().max(4000).optional(),
    photos: z
      .array(z.string().trim().url("each photo must be a valid URL"))
      .max(10)
      .optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "Provide at least one field to update",
  });

/** POST /reviews/:id/flag — a user reports a review as inappropriate. */
export const flagReviewSchema = z.object({
  reason: z.string().trim().min(1, "A reason is required").max(500),
});

/**
 * Sort options for review listings (Requirement 8.3):
 *  - helpfulness : most up-voted first
 *  - recency     : newest first (default)
 *  - rating      : highest rated first
 */
export const reviewSortEnum = z.enum(["helpfulness", "recency", "rating"]);

/** GET /vendors/:id/reviews & /services/:id/reviews — paginated listing. */
export const listReviewsQuerySchema = z.object({
  sort: reviewSortEnum.optional().default("recency"),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

/** GET /admin/reviews — admin moderation queue listing. */
export const adminListReviewsQuerySchema = z.object({
  status: reviewStatusEnum.optional(),
  vendorId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

/** Path param: a review id. */
export const reviewIdParamSchema = z.object({
  id: z.string().uuid("review id must be a valid UUID"),
});

/** Path param: an entity (vendor/service) id used by review listings. */
export const entityIdParamSchema = z.object({
  id: z.string().uuid("id must be a valid UUID"),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type ReviewResponseInput = z.infer<typeof reviewResponseSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;
export type EditReviewInput = z.infer<typeof editReviewSchema>;
export type FlagReviewInput = z.infer<typeof flagReviewSchema>;
export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>;
export type AdminListReviewsQuery = z.infer<typeof adminListReviewsQuerySchema>;
export type CategoryRatingsInput = z.infer<typeof categoryRatingsSchema>;
