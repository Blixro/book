import { Router, Response } from "express";
import { Prisma, ReviewStatus } from "@prisma/client";
import { prisma } from "../index";
import {
  authenticate,
  authorize,
  AuthRequest,
  Permission,
  requirePermission,
} from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
  BadRequestError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  createReviewSchema,
  reviewResponseSchema,
  moderateReviewSchema,
  editReviewSchema,
  flagReviewSchema,
  listReviewsQuerySchema,
  adminListReviewsQuerySchema,
  reviewIdParamSchema,
  entityIdParamSchema,
  CategoryRatingsInput,
} from "../validators/review";
import { invalidateOnReviewSubmitted } from "../services/hotCache";

// ============================================================================
// REVIEW & RATING ROUTES  (Tasks 37.1 – 37.5, Requirements 8.1 – 8.7)
// ----------------------------------------------------------------------------
// `router`          → /reviews              (submit, respond, helpful, flag)
// `vendorReviews`   → /vendors              (GET /:id/reviews — listing)
// `serviceReviews`  → /services             (GET /:id/reviews — listing)
// `adminReviews`    → /admin/reviews        (moderation: list, edit, delete)
//
// One review per COMPLETED booking (enforced by the unique bookingId). Ratings
// are aggregated onto the vendor and service on every change so listings and
// search stay consistent.
// ============================================================================

const router = Router();

// Base API descriptor (public) — confirms the router is mounted.
router.get("/", (_req, res) => {
  res.json({ success: true, resource: "reviews" });
});
const vendorReviews = Router();
const serviceReviews = Router();
const adminReviews = Router();

/** Prisma client surface that works with both the base client and a tx. */
type Db = Prisma.TransactionClient | typeof prisma;

// ----------------------------------------------------------------------------
// AGGREGATION (Task 37.2)
// ----------------------------------------------------------------------------

/**
 * Recalculate and persist the vendor's average rating and the service's average
 * rating + review count from the set of ACTIVE reviews. Run inside the same
 * transaction as any review mutation so aggregates never drift.
 */
async function recalcAggregates(
  tx: Db,
  params: { vendorId: string; serviceId: string }
): Promise<{ vendorRating: number; serviceRating: number; serviceReviewCount: number }> {
  const [vendorAgg, serviceAgg] = await Promise.all([
    tx.review.aggregate({
      where: { vendorId: params.vendorId, status: "ACTIVE" },
      _avg: { rating: true },
    }),
    tx.review.aggregate({
      where: { serviceId: params.serviceId, status: "ACTIVE" },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const vendorRating = round2(Number(vendorAgg._avg.rating ?? 0));
  const serviceRating = round2(Number(serviceAgg._avg.rating ?? 0));
  const serviceReviewCount = serviceAgg._count._all;

  await Promise.all([
    tx.vendor.update({
      where: { id: params.vendorId },
      data: { rating: vendorRating },
    }),
    tx.service.update({
      where: { id: params.serviceId },
      data: { rating: serviceRating, reviewCount: serviceReviewCount },
    }),
  ]);

  return { vendorRating, serviceRating, serviceReviewCount };
}

/**
 * Build the `orderBy` clause for a review listing from the sort option.
 *  - helpfulness → most up-voted first (ties broken by recency)
 *  - rating      → highest rated first (ties broken by recency)
 *  - recency     → newest first (default)
 */
function reviewOrderBy(
  sort: "helpfulness" | "recency" | "rating"
): Prisma.ReviewOrderByWithRelationInput[] {
  switch (sort) {
    case "helpfulness":
      return [{ helpfulCount: "desc" }, { createdAt: "desc" }];
    case "rating":
      return [{ rating: "desc" }, { createdAt: "desc" }];
    case "recency":
    default:
      return [{ createdAt: "desc" }];
  }
}

/** Shared paginated listing used by both vendor and service review endpoints. */
async function listEntityReviews(
  where: Prisma.ReviewWhereInput,
  opts: {
    sort: "helpfulness" | "recency" | "rating";
    rating?: number;
    page: number;
    limit: number;
  }
) {
  const finalWhere: Prisma.ReviewWhereInput = { ...where, status: "ACTIVE" };
  if (opts.rating) finalWhere.rating = opts.rating;

  const skip = (opts.page - 1) * opts.limit;
  const [total, reviews, distribution] = await Promise.all([
    prisma.review.count({ where: finalWhere }),
    prisma.review.findMany({
      where: finalWhere,
      include: { user: { select: { name: true, profilePicture: true } } },
      orderBy: reviewOrderBy(opts.sort),
      skip,
      take: opts.limit,
    }),
    prisma.review.groupBy({
      by: ["rating"],
      where: { ...where, status: "ACTIVE" },
      _count: { _all: true },
    }),
  ]);

  // Rating histogram (1..5 → count) for the summary panel.
  const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of distribution) {
    ratingDistribution[row.rating] = row._count._all;
  }
  const totalRated = Object.values(ratingDistribution).reduce((a, b) => a + b, 0);
  const weighted = Object.entries(ratingDistribution).reduce(
    (sum, [star, count]) => sum + Number(star) * count,
    0
  );
  const averageRating = totalRated ? Math.round((weighted / totalRated) * 100) / 100 : 0;

  return {
    reviews,
    summary: { averageRating, totalReviews: totalRated, ratingDistribution },
    pagination: {
      page: opts.page,
      limit: opts.limit,
      total,
      totalPages: Math.ceil(total / opts.limit),
    },
  };
}

// ============================================================================
// 37.1  SUBMIT A REVIEW — POST /reviews
// ============================================================================

/**
 * POST /reviews
 * Submit a review for a COMPLETED booking owned by the authenticated user. The
 * vendor and service are derived from the booking (never trusted from input),
 * the review is flagged as a verified booking, and the vendor/service rating
 * aggregates are recalculated. One review per booking (unique constraint).
 */
router.post(
  "/",
  authenticate,
  validate(createReviewSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { bookingId, rating, categoryRatings, comment, photos } = req.body as {
      bookingId: string;
      rating: number;
      categoryRatings?: CategoryRatingsInput;
      comment?: string;
      photos?: string[];
    };

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        userId: true,
        vendorId: true,
        serviceId: true,
        status: true,
      },
    });
    if (!booking) throw new NotFoundError("Booking not found");
    if (booking.userId !== req.user!.id) {
      throw new ForbiddenError("You can only review your own bookings.");
    }
    // Requirement 8.1: the booking must be COMPLETED before it can be reviewed.
    if (booking.status !== "COMPLETED") {
      throw new ConflictError(
        `Only completed bookings can be reviewed (current status: ${booking.status}).`
      );
    }

    const existing = await prisma.review.findUnique({ where: { bookingId } });
    if (existing) {
      throw new ConflictError("You have already reviewed this booking.");
    }

    const result = await prisma.$transaction(async (tx) => {
      const review = await tx.review.create({
        data: {
          bookingId: booking.id,
          userId: req.user!.id,
          vendorId: booking.vendorId,
          serviceId: booking.serviceId,
          rating,
          categoryRatings: categoryRatings
            ? (categoryRatings as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          comment,
          photos: photos ?? [],
          verifiedBooking: true,
          status: "ACTIVE",
        },
      });

      const aggregates = await recalcAggregates(tx, {
        vendorId: booking.vendorId,
        serviceId: booking.serviceId,
      });

      // Notify the vendor of the new review.
      const vendor = await tx.vendor.findUnique({
        where: { id: booking.vendorId },
        select: { userId: true },
      });
      if (vendor?.userId) {
        await tx.notification.create({
          data: {
            userId: vendor.userId,
            type: "REVIEW_RECEIVED",
            title: "New review received",
            message: `You received a ${rating}-star review. Your average rating is now ${aggregates.vendorRating}.`,
            data: { reviewId: review.id, rating },
            channels: ["IN_APP"],
          },
        });
      }

      return { review, aggregates };
    });

    // Invalidate caches affected by the new review (Task 71.2): the service's
    // rating/review count + the vendor's aggregate rating appear in cached
    // service details, search results, and the vendor profile.
    void invalidateOnReviewSubmitted(result.review.serviceId, result.review.vendorId);

    res.status(201).json({
      success: true,
      message: "Review submitted",
      data: result.review,
      aggregates: result.aggregates,
    });
  })
);

// ============================================================================
// 37.3  VENDOR RESPONSE — POST /reviews/:id/response
// ============================================================================

/**
 * POST /reviews/:id/response
 * The owning vendor posts a single public response to a review. The response
 * and its timestamp are stored on the review (used to compute the vendor's
 * response rate and average response time — Requirement 8.5).
 */
router.post(
  "/:id/response",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ params: reviewIdParamSchema }),
  validate(reviewResponseSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { response } = req.body as { response: string };
    const review = await prisma.review.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, vendorId: true, userId: true, vendorResponse: true },
    });
    if (!review) throw new NotFoundError("Review not found");
    if (!req.user!.vendorId || review.vendorId !== req.user!.vendorId) {
      throw new ForbiddenError("You can only respond to reviews of your own business.");
    }
    if (review.vendorResponse) {
      throw new ConflictError("You have already responded to this review.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.review.update({
        where: { id: review.id },
        data: { vendorResponse: response, vendorRespondedAt: new Date() },
      });
      await tx.notification.create({
        data: {
          userId: review.userId,
          type: "REVIEW_RESPONSE",
          title: "The vendor responded to your review",
          message: "A vendor has posted a response to your review.",
          data: { reviewId: review.id },
          channels: ["IN_APP"],
        },
      });
      return u;
    });

    res.json({ success: true, message: "Response posted", data: updated });
  })
);

// ============================================================================
// 37.4  HELPFULNESS VOTING — POST /reviews/:id/helpful
// ============================================================================

/**
 * POST /reviews/:id/helpful
 * Mark a review as helpful (increments its helpful count, which feeds the
 * "helpfulness" ranking — Requirement 8.6). The review's author cannot vote on
 * their own review. Only ACTIVE reviews can be voted on.
 *
 * NOTE: the schema has no per-user vote ledger, so a single endpoint hit
 * registers one helpful vote; de-duplication per user would require a dedicated
 * votes table (left for a future migration).
 */
router.post(
  "/:id/helpful",
  authenticate,
  validateRequest({ params: reviewIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const review = await prisma.review.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, userId: true, status: true },
    });
    if (!review) throw new NotFoundError("Review not found");
    if (review.status !== "ACTIVE") {
      throw new ConflictError("Only active reviews can be voted on.");
    }
    if (review.userId === req.user!.id) {
      throw new BadRequestError("You cannot vote on your own review.");
    }

    const updated = await prisma.review.update({
      where: { id: review.id },
      data: { helpfulCount: { increment: 1 } },
      select: { id: true, helpfulCount: true },
    });

    res.json({
      success: true,
      message: "Marked as helpful",
      data: updated,
    });
  })
);

// ============================================================================
// 37.5  FLAG INAPPROPRIATE — POST /reviews/:id/flag
// ============================================================================

/**
 * POST /reviews/:id/flag
 * Any authenticated user may report a review as inappropriate. The review is
 * moved to FLAGGED (hidden from public listings pending moderation) and the
 * reason is recorded for admins (Requirement 8.7). Aggregates are recalculated
 * because a flagged review no longer counts towards the public average.
 */
router.post(
  "/:id/flag",
  authenticate,
  validateRequest({ params: reviewIdParamSchema }),
  validate(flagReviewSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { reason } = req.body as { reason: string };
    const review = await prisma.review.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, vendorId: true, serviceId: true, status: true },
    });
    if (!review) throw new NotFoundError("Review not found");
    if (review.status === "FLAGGED") {
      throw new ConflictError("This review is already flagged for moderation.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.review.update({
        where: { id: review.id },
        data: { status: "FLAGGED" },
      });
      await recalcAggregates(tx, {
        vendorId: review.vendorId,
        serviceId: review.serviceId,
      });
      // Record an audit trail entry capturing the reporter + reason.
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: "REVIEW_FLAGGED",
          entityType: "Review",
          entityId: review.id,
          newValues: { reason, status: "FLAGGED" },
        },
      });
      return u;
    });

    res.json({
      success: true,
      message: "Review flagged for moderation",
      data: updated,
    });
  })
);

// ============================================================================
// 37.2  VENDOR REVIEWS LISTING — GET /vendors/:id/reviews
// ============================================================================

/**
 * GET /vendors/:id/reviews
 * Paginated, public listing of a vendor's ACTIVE reviews, sortable by
 * helpfulness / recency / rating, with a rating-distribution summary and the
 * vendor's review-response stats (rate + average response time).
 */
vendorReviews.get(
  "/:id/reviews",
  validateRequest({ params: entityIdParamSchema, query: listReviewsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = String(req.params.id);
    const { sort, rating, page, limit } = req.query as unknown as {
      sort: "helpfulness" | "recency" | "rating";
      rating?: number;
      page: number;
      limit: number;
    };

    const listing = await listEntityReviews(
      { vendorId },
      { sort, rating, page, limit }
    );

    // Response stats (Requirement 8.5): rate + average response time in hours.
    const responded = await prisma.review.findMany({
      where: { vendorId, status: "ACTIVE", NOT: { vendorRespondedAt: null } },
      select: { createdAt: true, vendorRespondedAt: true },
    });
    const respondedCount = responded.length;
    const totalActive = listing.summary.totalReviews;
    const avgResponseHours =
      respondedCount > 0
        ? Math.round(
            (responded.reduce(
              (sum, r) =>
                sum +
                (r.vendorRespondedAt!.getTime() - r.createdAt.getTime()) /
                  (1000 * 60 * 60),
              0
            ) /
              respondedCount) *
              10
          ) / 10
        : null;

    res.json({
      success: true,
      data: listing.reviews,
      summary: {
        ...listing.summary,
        responseStats: {
          respondedCount,
          responseRate: totalActive
            ? Math.round((respondedCount / totalActive) * 1000) / 10
            : 0,
          avgResponseHours,
        },
      },
      pagination: listing.pagination,
    });
  })
);

// ============================================================================
// 37.2  SERVICE REVIEWS LISTING — GET /services/:id/reviews
// ============================================================================

/**
 * GET /services/:id/reviews
 * Paginated, public listing of a service's ACTIVE reviews with the same sort
 * options and rating-distribution summary as the vendor listing.
 */
serviceReviews.get(
  "/:id/reviews",
  validateRequest({ params: entityIdParamSchema, query: listReviewsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const { sort, rating, page, limit } = req.query as unknown as {
      sort: "helpfulness" | "recency" | "rating";
      rating?: number;
      page: number;
      limit: number;
    };

    const listing = await listEntityReviews(
      { serviceId },
      { sort, rating, page, limit }
    );

    res.json({
      success: true,
      data: listing.reviews,
      summary: listing.summary,
      pagination: listing.pagination,
    });
  })
);

// ============================================================================
// 37.5  MODERATION — admin endpoints (/admin/reviews)
// ============================================================================

/**
 * GET /admin/reviews
 * Moderation queue: list reviews filtered by status (e.g. FLAGGED) and/or
 * vendor. Admins use this to approve, edit, or remove reviews.
 */
adminReviews.get(
  "/",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ query: adminListReviewsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, vendorId, page, limit } = req.query as unknown as {
      status?: ReviewStatus;
      vendorId?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.ReviewWhereInput = {};
    if (status) where.status = status;
    if (vendorId) where.vendorId = vendorId;

    const skip = (page - 1) * limit;
    const [total, reviews] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        include: {
          user: { select: { name: true } },
          vendor: { select: { businessName: true } },
          service: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: reviews,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

/**
 * PUT /admin/reviews/:id/moderate
 * Approve (ACTIVE), hide (INACTIVE), or flag (FLAGGED) a review. Aggregates are
 * recalculated so only ACTIVE reviews count toward public ratings.
 */
adminReviews.put(
  "/:id/moderate",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: reviewIdParamSchema }),
  validate(moderateReviewSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, moderationNote } = req.body as {
      status: ReviewStatus;
      moderationNote?: string;
    };
    const review = await prisma.review.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, vendorId: true, serviceId: true, status: true },
    });
    if (!review) throw new NotFoundError("Review not found");

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.review.update({
        where: { id: review.id },
        data: { status },
      });
      const aggregates = await recalcAggregates(tx, {
        vendorId: review.vendorId,
        serviceId: review.serviceId,
      });
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: "REVIEW_MODERATED",
          entityType: "Review",
          entityId: review.id,
          oldValues: { status: review.status },
          newValues: { status, moderationNote },
        },
      });
      return { u, aggregates };
    });

    res.json({
      success: true,
      message: `Review set to ${status}`,
      data: updated.u,
      aggregates: updated.aggregates,
    });
  })
);

/**
 * PUT /admin/reviews/:id
 * Admin edit of a review's content (rating / categoryRatings / comment /
 * photos). Recalculates aggregates when the rating changes.
 */
adminReviews.put(
  "/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: reviewIdParamSchema }),
  validate(editReviewSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as {
      rating?: number;
      categoryRatings?: CategoryRatingsInput;
      comment?: string;
      photos?: string[];
    };
    const review = await prisma.review.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, vendorId: true, serviceId: true },
    });
    if (!review) throw new NotFoundError("Review not found");

    const data: Prisma.ReviewUpdateInput = {};
    if (body.rating !== undefined) data.rating = body.rating;
    if (body.comment !== undefined) data.comment = body.comment;
    if (body.photos !== undefined) data.photos = body.photos;
    if (body.categoryRatings !== undefined) {
      data.categoryRatings = body.categoryRatings as unknown as Prisma.InputJsonValue;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.review.update({ where: { id: review.id }, data });
      let aggregates = null;
      if (body.rating !== undefined) {
        aggregates = await recalcAggregates(tx, {
          vendorId: review.vendorId,
          serviceId: review.serviceId,
        });
      }
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: "REVIEW_EDITED",
          entityType: "Review",
          entityId: review.id,
          newValues: body as unknown as Prisma.InputJsonValue,
        },
      });
      return { u, aggregates };
    });

    res.json({
      success: true,
      message: "Review updated",
      data: updated.u,
      aggregates: updated.aggregates,
    });
  })
);

/**
 * DELETE /admin/reviews/:id
 * Permanently delete a review (admin only) and recalculate aggregates.
 */
adminReviews.delete(
  "/:id",
  authenticate,
  requirePermission(Permission.MANAGE_DISPUTES),
  validateRequest({ params: reviewIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const review = await prisma.review.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, vendorId: true, serviceId: true },
    });
    if (!review) throw new NotFoundError("Review not found");

    await prisma.$transaction(async (tx) => {
      await tx.review.delete({ where: { id: review.id } });
      await recalcAggregates(tx, {
        vendorId: review.vendorId,
        serviceId: review.serviceId,
      });
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: "REVIEW_DELETED",
          entityType: "Review",
          entityId: review.id,
        },
      });
    });

    res.json({ success: true, message: "Review deleted" });
  })
);

// ----------------------------------------------------------------------------
// BACKWARD-COMPAT: GET /reviews/vendor/:vendorId (legacy path)
// ----------------------------------------------------------------------------

router.get(
  "/vendor/:vendorId",
  validateRequest({ query: listReviewsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { sort, rating, page, limit } = req.query as unknown as {
      sort: "helpfulness" | "recency" | "rating";
      rating?: number;
      page: number;
      limit: number;
    };
    const listing = await listEntityReviews(
      { vendorId: String(req.params.vendorId) },
      { sort, rating, page, limit }
    );
    res.json({
      success: true,
      data: listing.reviews,
      summary: listing.summary,
      pagination: listing.pagination,
    });
  })
);

export { vendorReviews, serviceReviews, adminReviews };
export default router;
