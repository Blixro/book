import { Router, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
  BadRequestError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { config } from "../config";
import {
  createRazorpayOrder,
  verifyCheckoutSignature,
  isRazorpayConfigured,
  getPublishableKeyId,
} from "../services/payment.service";
import {
  FEATURED_TIERS,
  LEAD_BOOST_PACKAGES,
  getFeaturedTierSpec,
  getLeadBoostPackageSpec,
  PROMOTION_STATUS,
  addDays,
  isListingLive,
  expireFeaturedListings,
  expireLeadBoosts,
  type LeadBoostPackageKey,
} from "../services/promotion.service";
import {
  purchaseFeaturedListingSchema,
  activateFeaturedListingSchema,
  purchaseLeadBoostSchema,
  activateLeadBoostSchema,
  listingIdParamSchema,
  listPromotionsQuerySchema,
} from "../validators/promotion";

// ============================================================================
// PROMOTIONS ROUTES  (Tasks 45 – 46 — Req 15.1 – 15.5)
// ----------------------------------------------------------------------------
// Mounted at /promotions. Vendors purchase FEATURED LISTINGS (search-ranking
// boost + badge + impression/click tracking) and LEAD BOOST packages (priority
// allocation of incoming quote requests). Purchases settle through Razorpay
// when configured; in environments without gateway credentials the purchase
// activates immediately so the flow is fully exercisable end-to-end.
// ============================================================================

const router = Router();

/**
 * Resolve the authenticated vendor id, 403-ing when the caller has no vendor
 * profile. Used by every purchase/management endpoint.
 */
function requireVendorId(req: AuthRequest): string {
  const vendorId = req.user?.vendorId;
  if (!vendorId) {
    throw new ForbiddenError("A vendor profile is required for this action");
  }
  return vendorId;
}

/**
 * Whether promotion purchases must settle through the live gateway. When
 * Razorpay is not configured (local/dev/test) purchases auto-activate so the
 * feature is testable without external credentials.
 */
function gatewayRequired(): boolean {
  return isRazorpayConfigured() && config.nodeEnv === "production";
}

// ============================================================================
// CATALOGUE — GET /promotions/catalogue
// ============================================================================

/**
 * GET /promotions/catalogue
 * Public catalogue of featured-listing tiers and lead-boost packages with their
 * prices, durations and (for featured tiers) ranking boost factors (Req 15.1 /
 * 15.4). Drives the vendor-facing purchase UI.
 */
router.get(
  "/catalogue",
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    res.json({
      success: true,
      data: {
        featuredTiers: Object.values(FEATURED_TIERS),
        leadBoostPackages: Object.values(LEAD_BOOST_PACKAGES),
        gateway: {
          provider: "RAZORPAY",
          configured: isRazorpayConfigured(),
          publishableKeyId: isRazorpayConfigured() ? getPublishableKeyId() : null,
        },
      },
    });
  })
);

// ============================================================================
// 45.2  FEATURED LISTING — PURCHASE  (POST /promotions/featured-listings)
// ============================================================================

/**
 * POST /promotions/featured-listings
 * Begin a featured-listing purchase for a service the vendor owns. Creates a
 * PENDING_PAYMENT listing and (when the gateway is live) a Razorpay order the
 * client completes; otherwise the listing activates immediately.
 */
router.post(
  "/featured-listings",
  authenticate,
  authorize("VENDOR"),
  validate(purchaseFeaturedListingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const { tier, serviceId } = req.body as { tier: keyof typeof FEATURED_TIERS; serviceId: string };
    const spec = getFeaturedTierSpec(tier);

    const service = await prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true, vendorId: true, name: true, featured: true },
    });
    if (!service) throw new NotFoundError("Service not found");
    if (service.vendorId !== vendorId) {
      throw new ForbiddenError("You can only promote your own services");
    }

    const now = new Date();
    const autoActivate = !gatewayRequired();

    const listing = await prisma.$transaction(async (tx) => {
      const created = await tx.featuredListing.create({
        data: {
          vendorId,
          serviceId,
          tier,
          price: new Prisma.Decimal(spec.price),
          durationDays: spec.durationDays,
          startDate: now,
          endDate: addDays(now, spec.durationDays),
          status: autoActivate
            ? PROMOTION_STATUS.ACTIVE
            : PROMOTION_STATUS.PENDING_PAYMENT,
        },
      });

      // In gateway-less environments the listing goes live immediately and the
      // service is flagged featured so the search ranker boosts it (Req 15.3).
      if (autoActivate) {
        await tx.service.update({
          where: { id: serviceId },
          data: { featured: true },
        });
      }

      return created;
    });

    // Create the gateway order when a live payment is required.
    let order = null;
    if (!autoActivate) {
      order = await createRazorpayOrder({
        amount: spec.price,
        receipt: `feat_${listing.id}`,
        notes: {
          type: "FEATURED_LISTING",
          listingId: listing.id,
          vendorId,
          tier,
        },
      });
    }

    res.status(201).json({
      success: true,
      message: autoActivate
        ? "Featured listing activated"
        : "Featured listing created — complete payment to activate",
      data: {
        listing,
        boostFactor: spec.boostFactor,
        requiresPayment: !autoActivate,
        order,
        publishableKeyId:
          !autoActivate && isRazorpayConfigured() ? getPublishableKeyId() : null,
      },
    });
  })
);

// ============================================================================
// 45.2  FEATURED LISTING — ACTIVATE  (POST /promotions/featured-listings/:id/activate)
// ============================================================================

/**
 * POST /promotions/featured-listings/:id/activate
 * Confirm payment for a PENDING_PAYMENT listing and activate it: verifies the
 * Razorpay checkout signature (when the gateway is live), stamps the active
 * window from "now", and flips the service `featured` flag so it is boosted in
 * search and shows the featured badge (Req 15.3).
 */
router.post(
  "/featured-listings/:id/activate",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ params: listingIdParamSchema }),
  validate(activateFeaturedListingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const listingId = String(req.params.id);
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } =
      req.body as {
        razorpayOrderId?: string;
        razorpayPaymentId?: string;
        razorpaySignature?: string;
      };

    const listing = await prisma.featuredListing.findUnique({
      where: { id: listingId },
    });
    if (!listing) throw new NotFoundError("Featured listing not found");
    if (listing.vendorId !== vendorId) {
      throw new ForbiddenError("You can only activate your own listings");
    }
    if (listing.status === PROMOTION_STATUS.ACTIVE) {
      throw new ConflictError("This listing is already active");
    }
    if (listing.status !== PROMOTION_STATUS.PENDING_PAYMENT) {
      throw new ConflictError(
        `A ${listing.status} listing cannot be activated`
      );
    }

    // Verify the payment signature when a live gateway is in use.
    if (gatewayRequired()) {
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        throw new BadRequestError(
          "razorpayOrderId, razorpayPaymentId and razorpaySignature are required"
        );
      }
      const valid = verifyCheckoutSignature({
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      });
      if (!valid) {
        throw new BadRequestError("Payment verification failed");
      }
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.featuredListing.update({
        where: { id: listing.id },
        data: {
          status: PROMOTION_STATUS.ACTIVE,
          startDate: now,
          endDate: addDays(now, listing.durationDays),
        },
      });
      if (listing.serviceId) {
        await tx.service.update({
          where: { id: listing.serviceId },
          data: { featured: true },
        });
      }
      return u;
    });

    res.json({
      success: true,
      message: "Featured listing activated",
      data: {
        listing: updated,
        boostFactor: getFeaturedTierSpec(listing.tier).boostFactor,
      },
    });
  })
);

// ============================================================================
// FEATURED LISTING — LISTING (GET /promotions/featured-listings)
// ============================================================================

/**
 * GET /promotions/featured-listings
 * The authenticated vendor's featured listings (most recent first), with a
 * computed `live` flag and the tier's boost factor. Lapsed listings are swept
 * to EXPIRED on read so the data is always current (Req 15.3).
 */
router.get(
  "/featured-listings",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ query: listPromotionsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const { status, page, limit } = req.query as unknown as {
      status?: string;
      page: number;
      limit: number;
    };

    // Opportunistic expiry sweep (keeps the featured flag + statuses honest).
    await prisma.$transaction(async (tx) => {
      await expireFeaturedListings(tx);
    });

    const where: Prisma.FeaturedListingWhereInput = { vendorId };
    if (status) where.status = status;

    const skip = (page - 1) * limit;
    const [total, listings] = await Promise.all([
      prisma.featuredListing.count({ where }),
      prisma.featuredListing.findMany({
        where,
        include: { service: { select: { id: true, name: true, featured: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const now = new Date();
    const data = listings.map((l) => ({
      ...l,
      live: isListingLive(l, now),
      boostFactor: getFeaturedTierSpec(l.tier).boostFactor,
    }));

    res.json({
      success: true,
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

// ============================================================================
// 45.3  IMPRESSION / CLICK TRACKING
// ============================================================================

/**
 * POST /promotions/featured-listings/:id/impression
 * Increment the impression counter for a live featured listing. Called by the
 * search/listing surface when a promoted result is shown. Unauthenticated (it
 * is fired from public search result rendering) and best-effort: a non-live or
 * unknown listing is a no-op so tracking never breaks the page.
 */
router.post(
  "/featured-listings/:id/impression",
  validateRequest({ params: listingIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const listingId = String(req.params.id);
    const listing = await prisma.featuredListing.findUnique({
      where: { id: listingId },
      select: { id: true, status: true, startDate: true, endDate: true },
    });

    if (listing && isListingLive(listing)) {
      await prisma.featuredListing.update({
        where: { id: listingId },
        data: { impressions: { increment: 1 } },
      });
    }

    res.json({ success: true });
  })
);

/**
 * POST /promotions/featured-listings/:id/click
 * Increment the click counter for a live featured listing (CTR analytics).
 */
router.post(
  "/featured-listings/:id/click",
  validateRequest({ params: listingIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const listingId = String(req.params.id);
    const listing = await prisma.featuredListing.findUnique({
      where: { id: listingId },
      select: { id: true, status: true, startDate: true, endDate: true },
    });

    if (listing && isListingLive(listing)) {
      await prisma.featuredListing.update({
        where: { id: listingId },
        data: { clicks: { increment: 1 } },
      });
    }

    res.json({ success: true });
  })
);

// ============================================================================
// 46.1  LEAD BOOST — PURCHASE  (POST /promotions/lead-boosts)
// ============================================================================

/**
 * POST /promotions/lead-boosts
 * Begin a lead-boost package purchase. Creates a PENDING_PAYMENT bundle and a
 * Razorpay order (or activates immediately without a gateway).
 */
router.post(
  "/lead-boosts",
  authenticate,
  authorize("VENDOR"),
  validate(purchaseLeadBoostSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const { packageKey, serviceId } = req.body as {
      packageKey: LeadBoostPackageKey;
      serviceId?: string;
    };
    const spec = getLeadBoostPackageSpec(packageKey);

    if (serviceId) {
      const service = await prisma.service.findUnique({
        where: { id: serviceId },
        select: { vendorId: true },
      });
      if (!service) throw new NotFoundError("Service not found");
      if (service.vendorId !== vendorId) {
        throw new ForbiddenError("You can only boost your own services");
      }
    }

    const now = new Date();
    const autoActivate = !gatewayRequired();

    const boost = await prisma.leadBoost.create({
      data: {
        vendorId,
        serviceId: serviceId ?? null,
        packageType: spec.key,
        leadsPurchased: spec.leads,
        leadsConsumed: 0,
        price: new Prisma.Decimal(spec.price),
        validFrom: now,
        validUntil: addDays(now, spec.validityDays),
        status: autoActivate
          ? PROMOTION_STATUS.ACTIVE
          : PROMOTION_STATUS.PENDING_PAYMENT,
      },
    });

    let order = null;
    if (!autoActivate) {
      order = await createRazorpayOrder({
        amount: spec.price,
        receipt: `lead_${boost.id}`,
        notes: {
          type: "LEAD_BOOST",
          leadBoostId: boost.id,
          vendorId,
          packageKey: spec.key,
        },
      });
    }

    res.status(201).json({
      success: true,
      message: autoActivate
        ? "Lead boost activated"
        : "Lead boost created — complete payment to activate",
      data: {
        leadBoost: boost,
        requiresPayment: !autoActivate,
        order,
        publishableKeyId:
          !autoActivate && isRazorpayConfigured() ? getPublishableKeyId() : null,
      },
    });
  })
);

// ============================================================================
// 46.1  LEAD BOOST — ACTIVATE  (POST /promotions/lead-boosts/:id/activate)
// ============================================================================

router.post(
  "/lead-boosts/:id/activate",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ params: listingIdParamSchema }),
  validate(activateLeadBoostSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const boostId = String(req.params.id);
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } =
      req.body as {
        razorpayOrderId?: string;
        razorpayPaymentId?: string;
        razorpaySignature?: string;
      };

    const boost = await prisma.leadBoost.findUnique({ where: { id: boostId } });
    if (!boost) throw new NotFoundError("Lead boost not found");
    if (boost.vendorId !== vendorId) {
      throw new ForbiddenError("You can only activate your own lead boosts");
    }
    if (boost.status === PROMOTION_STATUS.ACTIVE) {
      throw new ConflictError("This lead boost is already active");
    }
    if (boost.status !== PROMOTION_STATUS.PENDING_PAYMENT) {
      throw new ConflictError(`A ${boost.status} lead boost cannot be activated`);
    }

    if (gatewayRequired()) {
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        throw new BadRequestError(
          "razorpayOrderId, razorpayPaymentId and razorpaySignature are required"
        );
      }
      const valid = verifyCheckoutSignature({
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      });
      if (!valid) throw new BadRequestError("Payment verification failed");
    }

    const spec = getLeadBoostPackageSpec(boost.packageType as LeadBoostPackageKey);
    const now = new Date();
    const updated = await prisma.leadBoost.update({
      where: { id: boost.id },
      data: {
        status: PROMOTION_STATUS.ACTIVE,
        validFrom: now,
        validUntil: addDays(now, spec.validityDays),
      },
    });

    res.json({
      success: true,
      message: "Lead boost activated",
      data: updated,
    });
  })
);

// ============================================================================
// LEAD BOOST — LISTING (GET /promotions/lead-boosts)
// ============================================================================

/**
 * GET /promotions/lead-boosts
 * The vendor's lead-boost bundles with remaining-lead counts. Lapsed bundles
 * are swept to EXPIRED on read (Req 15.5).
 */
router.get(
  "/lead-boosts",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ query: listPromotionsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const { status, page, limit } = req.query as unknown as {
      status?: string;
      page: number;
      limit: number;
    };

    await expireLeadBoosts(prisma);

    const where: Prisma.LeadBoostWhereInput = { vendorId };
    if (status) where.status = status;

    const skip = (page - 1) * limit;
    const [total, boosts] = await Promise.all([
      prisma.leadBoost.count({ where }),
      prisma.leadBoost.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const data = boosts.map((b) => ({
      ...b,
      leadsRemaining: Math.max(0, b.leadsPurchased - b.leadsConsumed),
    }));

    res.json({
      success: true,
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

export default router;
