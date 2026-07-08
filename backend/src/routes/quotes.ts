import { Router, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
  BadRequestError,
} from "../utils/appError";
import {
  requestQuoteSchema,
  submitQuoteSchema,
  counterQuoteSchema,
  acceptQuoteSchema,
  listQuoteRequestsQuerySchema,
  quoteRequestIdParamSchema,
} from "../validators/quote";
import {
  computeQuoteTotals,
  nextQuoteVersion,
  resolveQuoteValidUntil,
  resolveRequestExpiry,
  isRequestExpired,
  isTerminalRequestStatus,
  buildNegotiationTimeline,
  type QuoteTotals,
  type TimelineQuote,
} from "../services/quote.service";
import { computeBookingPricing } from "../services/bookingPricing.service";
import { buildMilestonePlan } from "../services/milestonePayment.service";
import { allocateLeadsToVendors } from "../services/promotion.service";

const router = Router();

// Base API descriptor (public) — confirms the router is mounted.
router.get("/", (_req, res) => {
  res.json({ success: true, resource: "quotes" });
});

// ============================================================================
// QUOTE REQUEST & NEGOTIATION ROUTES  (Tasks 35.1 – 35.5, Req 9.1 – 9.5)
// ----------------------------------------------------------------------------
// Workflow:
//   1. A USER raises a quote request for a vendor's service (35.1).
//   2. The VENDOR submits an itemized quote — v1 (35.2).
//   3. Either party counters, producing versioned quotes v2, v3, … (35.3).
//   4. A quote is accepted and converted into a QUOTE_BASED booking, reusing
//      the booking-pricing + milestone engines (35.4).
//   5. Requests/quotes can be listed and retrieved with a full negotiation
//      timeline + every quote version (35.5).
// ============================================================================

// ----------------------------------------------------------------------------
// Types & helpers
// ----------------------------------------------------------------------------

type PrismaTx = Prisma.TransactionClient;

/** Standard include used when returning a fully-detailed quote request. */
const requestDetailInclude = {
  vendor: {
    select: { id: true, businessName: true, userId: true, status: true },
  },
  service: {
    select: { id: true, name: true, serviceType: true, vendorId: true },
  },
  user: { select: { id: true, name: true, phone: true, email: true } },
  quotes: { orderBy: { version: "asc" } },
} satisfies Prisma.QuoteRequestInclude;

type RequestWithQuotes = Prisma.QuoteRequestGetPayload<{
  include: typeof requestDetailInclude;
}>;

/**
 * Generate a unique, human-readable booking number. Combines a base-36
 * timestamp with a short random suffix; the `bookingNumber` unique constraint
 * is the ultimate guard against the (astronomically rare) collision.
 */
function generateBookingNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BK${ts}${rand}`;
}

/** Create an in-app notification for a user. */
async function notify(
  db: PrismaTx,
  userId: string,
  payload: { type: string; title: string; message: string; data?: unknown }
): Promise<void> {
  await db.notification.create({
    data: {
      userId,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      data: (payload.data as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      channels: ["IN_APP"],
    },
  });
}

/** Record a quote/booking lifecycle event in the audit log (history). */
async function recordHistory(
  db: PrismaTx,
  params: {
    userId?: string | null;
    entityType: string;
    entityId: string;
    action: string;
    oldValues?: unknown;
    newValues?: unknown;
  }
): Promise<void> {
  await db.auditLog.create({
    data: {
      userId: params.userId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      oldValues: (params.oldValues as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      newValues: (params.newValues as Prisma.InputJsonValue) ?? Prisma.JsonNull,
    },
  });
}

/** Load a quote request (with detail) or throw a 404. */
async function loadRequest(id: string): Promise<RequestWithQuotes> {
  const request = await prisma.quoteRequest.findUnique({
    where: { id },
    include: requestDetailInclude,
  });
  if (!request) throw new NotFoundError("Quote request not found");
  return request;
}

/** Assert the authenticated user may view/act on a quote request. */
function assertRequestAccess(
  request: { userId: string; vendorId: string },
  user: NonNullable<AuthRequest["user"]>
): { isOwner: boolean; isVendor: boolean; isAdmin: boolean } {
  const isOwner = request.userId === user.id;
  const isVendor = !!user.vendorId && request.vendorId === user.vendorId;
  const isAdmin = user.role === "ADMIN" || user.role === "SUB_ADMIN";
  if (!isOwner && !isVendor && !isAdmin) {
    throw new ForbiddenError("You do not have access to this quote request");
  }
  return { isOwner, isVendor, isAdmin };
}

/**
 * Lazily lapse an open request into EXPIRED once its window has passed. The
 * mutated status is persisted and reflected on the in-memory object.
 */
async function expireIfLapsed<T extends { id: string; status: string; expiresAt: Date }>(
  request: T
): Promise<T> {
  if (isRequestExpired(request, new Date())) {
    await prisma.quoteRequest.update({
      where: { id: request.id },
      data: { status: "EXPIRED" },
    });
    request.status = "EXPIRED";
  }
  return request;
}

/**
 * Persist a new versioned quote inside a transaction. Any currently ACTIVE
 * quote on the request is first marked COUNTERED, then the new version is
 * created as ACTIVE. The new version number is strictly increasing (v1, v2, …).
 */
async function persistQuoteVersion(
  tx: PrismaTx,
  params: {
    request: RequestWithQuotes;
    issuedBy: "VENDOR" | "USER";
    totals: QuoteTotals;
    notes?: string | null;
    validUntil: Date;
  }
) {
  await tx.quote.updateMany({
    where: { requestId: params.request.id, status: "ACTIVE" },
    data: { status: "COUNTERED" },
  });

  const version = nextQuoteVersion(params.request.quotes);

  return tx.quote.create({
    data: {
      requestId: params.request.id,
      version,
      issuedBy: params.issuedBy,
      items: params.totals.items as unknown as Prisma.InputJsonValue,
      subtotal: params.totals.subtotal,
      discount: params.totals.discount,
      taxes: params.totals.taxes,
      total: params.totals.total,
      notes: params.notes ?? null,
      validUntil: params.validUntil,
      status: "ACTIVE",
    },
  });
}

/** Map a Prisma quote row onto the timeline-quote shape (numeric Decimals). */
function toTimelineQuote(q: {
  id: string;
  version: number;
  issuedBy: string;
  subtotal: Prisma.Decimal;
  discount: Prisma.Decimal;
  taxes: Prisma.Decimal;
  total: Prisma.Decimal;
  status: string;
  createdAt: Date;
}): TimelineQuote {
  return {
    id: q.id,
    version: q.version,
    issuedBy: q.issuedBy as "VENDOR" | "USER",
    subtotal: Number(q.subtotal),
    discount: Number(q.discount),
    taxes: Number(q.taxes),
    total: Number(q.total),
    status: q.status,
    createdAt: q.createdAt,
  };
}

// ============================================================================
// 35.1  QUOTE REQUEST CREATION
// ============================================================================

/**
 * POST /quotes/request
 * A user asks a vendor to quote for an event. Stores the event details,
 * requirements and budget, sets a 7-day expiration window and notifies the
 * vendor of the new request (Req 9.1).
 */
router.post(
  "/request",
  authenticate,
  authorize("USER"),
  validate(requestQuoteSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as {
      vendorId: string;
      serviceId: string;
      eventType?: string;
      eventDate: Date;
      guestCount?: number;
      budget?: number;
      requirements?: string;
    };
    const userId = req.user!.id;

    // Validate the service exists, belongs to the vendor and is bookable.
    const service = await prisma.service.findUnique({
      where: { id: body.serviceId },
      include: { vendor: { select: { id: true, status: true, userId: true } } },
    });
    if (!service) throw new NotFoundError("Service not found");
    if (service.vendorId !== body.vendorId) {
      throw new BadRequestError(
        "Service does not belong to the supplied vendor"
      );
    }
    if (service.vendor.status !== "APPROVED") {
      throw new ConflictError("This vendor is not currently accepting quotes");
    }
    if (service.status !== "ACTIVE") {
      throw new ConflictError("This service is not available for quotes");
    }

    const expiresAt = resolveRequestExpiry(new Date());

    const created = await prisma.$transaction(async (tx) => {
      const request = await tx.quoteRequest.create({
        data: {
          userId,
          vendorId: body.vendorId,
          serviceId: body.serviceId,
          eventType: body.eventType ?? null,
          eventDate: body.eventDate,
          guestCount: body.guestCount ?? null,
          budget: body.budget ?? null,
          requirements: body.requirements ?? null,
          status: "PENDING",
          expiresAt,
        },
      });

      await recordHistory(tx, {
        userId,
        entityType: "QUOTE_REQUEST",
        entityId: request.id,
        action: "QUOTE_REQUEST_CREATED",
        newValues: {
          vendorId: body.vendorId,
          serviceId: body.serviceId,
          eventDate: body.eventDate,
          budget: body.budget ?? null,
          expiresAt,
        },
      });

      // Notify the vendor of the new quote request (Req 9.1).
      await notify(tx, service.vendor.userId, {
        type: "QUOTE_REQUEST_RECEIVED",
        title: "New quote request",
        message: `You have a new quote request for "${service.name}".`,
        data: { quoteRequestId: request.id, serviceId: service.id },
      });

      // Lead allocation (Req 15.5 / Task 46.2): when the receiving vendor holds
      // an active lead-boost package, consume one lead for this request. No-op
      // for vendors without an active boost. Tracks consumption + auto-expires
      // an exhausted package.
      await allocateLeadsToVendors(tx, [body.vendorId], {
        quoteRequestId: request.id,
      });

      return request;
    });

    const full = await prisma.quoteRequest.findUnique({
      where: { id: created.id },
      include: requestDetailInclude,
    });

    res.status(201).json({
      success: true,
      message: "Quote request created successfully",
      data: full,
    });
  })
);

// ============================================================================
// 35.5  LISTING  (declared before "/requests/:id" so it matches first)
// ============================================================================

/**
 * GET /quotes/requests
 * Role-aware listing with status / vendor / service filters and pagination.
 *  - USER  -> their own requests
 *  - VENDOR-> requests addressed to them
 *  - ADMIN -> all requests
 */
router.get(
  "/requests",
  authenticate,
  validateRequest({ query: listQuoteRequestsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, vendorId, serviceId, page, limit } =
      req.query as unknown as {
        status?: string;
        vendorId?: string;
        serviceId?: string;
        page: number;
        limit: number;
      };

    const user = req.user!;
    const where: Prisma.QuoteRequestWhereInput = {};

    if (user.role === "USER") {
      where.userId = user.id;
    } else if (user.role === "VENDOR") {
      if (!user.vendorId) throw new ForbiddenError("Vendor profile required");
      where.vendorId = user.vendorId;
    } else if (vendorId) {
      // ADMIN / SUB_ADMIN may optionally narrow by vendor.
      where.vendorId = vendorId;
    }

    if (status) where.status = status as Prisma.QuoteRequestWhereInput["status"];
    if (serviceId) where.serviceId = serviceId;

    const skip = (page - 1) * limit;
    const [total, requests] = await Promise.all([
      prisma.quoteRequest.count({ where }),
      prisma.quoteRequest.findMany({
        where,
        include: {
          vendor: { select: { id: true, businessName: true } },
          service: { select: { id: true, name: true, serviceType: true } },
          user:
            user.role === "USER"
              ? false
              : { select: { id: true, name: true, phone: true } },
          quotes: { orderBy: { version: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    // Reflect lapsed windows in the returned status without an extra write per
    // row (list views are read-mostly): compute an effective status flag.
    const data = requests.map((r) => ({
      ...r,
      expired: isRequestExpired(r, new Date()),
      latestQuote:
        r.quotes.length > 0 ? r.quotes[r.quotes.length - 1] : null,
    }));

    res.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  })
);

// ============================================================================
// 35.5  RETRIEVAL (single request + negotiation timeline + all versions)
// ============================================================================

/**
 * GET /quotes/requests/:id
 * Full request detail: every quote version (ordered v1..vN) plus a
 * chronological negotiation timeline. Access limited to the owner, the owning
 * vendor, or an admin.
 */
router.get(
  "/requests/:id",
  authenticate,
  validateRequest({ params: quoteRequestIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const request = await loadRequest(String(req.params.id));
    assertRequestAccess(request, req.user!);
    await expireIfLapsed(request);

    const timeline = buildNegotiationTimeline(
      request,
      request.quotes.map(toTimelineQuote)
    );

    res.json({
      success: true,
      data: {
        ...request,
        expired: isRequestExpired(request, new Date()),
        versions: request.quotes,
        timeline,
      },
    });
  })
);

// ============================================================================
// 35.2  VENDOR QUOTE SUBMISSION
// ============================================================================

/**
 * POST /quotes/requests/:id/quote
 * The owning vendor submits an itemized quote (v1). Subtotal, taxes and total
 * are computed server-side from the line items. The user is notified (Req 9.2).
 */
router.post(
  "/requests/:id/quote",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ params: quoteRequestIdParamSchema, body: submitQuoteSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = req.user!;
    if (!user.vendorId) throw new ForbiddenError("Vendor profile required");

    const request = await loadRequest(String(req.params.id));
    if (request.vendorId !== user.vendorId) {
      throw new ForbiddenError("This quote request is not addressed to you");
    }
    await expireIfLapsed(request);
    if (isTerminalRequestStatus(request.status)) {
      throw new ConflictError(
        `Cannot quote on a ${request.status.toLowerCase()} request`
      );
    }

    const body = req.body as {
      items: { name: string; description?: string; quantity: number; unitPrice: number }[];
      discount?: number;
      taxPercent?: number;
      notes?: string;
      validUntil?: Date;
      validityDays?: number;
    };

    const totals = computeQuoteTotals({
      items: body.items,
      discount: body.discount,
      taxPercent: body.taxPercent,
    });
    const validUntil = resolveQuoteValidUntil({
      validUntil: body.validUntil ?? null,
      validityDays: body.validityDays ?? null,
    });

    const result = await prisma.$transaction(async (tx) => {
      const quote = await persistQuoteVersion(tx, {
        request,
        issuedBy: "VENDOR",
        totals,
        notes: body.notes ?? null,
        validUntil,
      });

      // First vendor response -> QUOTED; a response amid negotiation -> NEGOTIATING.
      const newStatus = quote.version === 1 ? "QUOTED" : "NEGOTIATING";
      await tx.quoteRequest.update({
        where: { id: request.id },
        data: { status: newStatus },
      });

      await recordHistory(tx, {
        userId: user.id,
        entityType: "QUOTE_REQUEST",
        entityId: request.id,
        action: "QUOTE_SUBMITTED",
        newValues: {
          quoteId: quote.id,
          version: quote.version,
          total: totals.total,
          validUntil,
        },
      });

      // Notify the user that a quote is ready (Req 9.2).
      await notify(tx, request.userId, {
        type: "QUOTE_RECEIVED",
        title: "You received a quote",
        message: `The vendor sent a quote (₹${totals.total}) for "${request.service.name}".`,
        data: { quoteRequestId: request.id, quoteId: quote.id, version: quote.version },
      });

      return quote;
    });

    res.status(201).json({
      success: true,
      message: "Quote submitted successfully",
      data: { ...result, breakdown: totals },
    });
  })
);

// ============================================================================
// 35.3  COUNTER-OFFER MECHANISM
// ============================================================================

/**
 * POST /quotes/requests/:id/counter
 * Either party counters the latest quote, producing a new version (v2, v3, …).
 * The previously ACTIVE quote becomes COUNTERED; the request moves to
 * NEGOTIATING. The counterparty is notified (Req 9.3).
 */
router.post(
  "/requests/:id/counter",
  authenticate,
  authorize("USER", "VENDOR"),
  validateRequest({ params: quoteRequestIdParamSchema, body: counterQuoteSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = req.user!;
    const request = await loadRequest(String(req.params.id));
    const { isOwner, isVendor } = assertRequestAccess(request, user);

    // Only the two negotiating parties may counter (not an admin observer).
    if (!isOwner && !isVendor) {
      throw new ForbiddenError("Only the customer or vendor may counter");
    }
    const issuedBy: "USER" | "VENDOR" = isVendor ? "VENDOR" : "USER";

    await expireIfLapsed(request);
    if (isTerminalRequestStatus(request.status)) {
      throw new ConflictError(
        `Cannot counter a ${request.status.toLowerCase()} request`
      );
    }

    // A counter only makes sense once the counterparty has put a quote on the
    // table. The latest ACTIVE quote must have been issued by the OTHER party.
    const activeQuote = request.quotes
      .filter((q) => q.status === "ACTIVE")
      .sort((a, b) => b.version - a.version)[0];
    if (!activeQuote) {
      throw new ConflictError("There is no active quote to counter yet");
    }
    if (activeQuote.issuedBy === issuedBy) {
      throw new ConflictError(
        "You cannot counter your own quote — wait for the other party to respond"
      );
    }

    const body = req.body as {
      items: { name: string; description?: string; quantity: number; unitPrice: number }[];
      discount?: number;
      taxPercent?: number;
      notes?: string;
      validUntil?: Date;
      validityDays?: number;
    };

    const totals = computeQuoteTotals({
      items: body.items,
      discount: body.discount,
      taxPercent: body.taxPercent,
    });
    const validUntil = resolveQuoteValidUntil({
      validUntil: body.validUntil ?? null,
      validityDays: body.validityDays ?? null,
    });

    const result = await prisma.$transaction(async (tx) => {
      const quote = await persistQuoteVersion(tx, {
        request,
        issuedBy,
        totals,
        notes: body.notes ?? null,
        validUntil,
      });

      await tx.quoteRequest.update({
        where: { id: request.id },
        data: { status: "NEGOTIATING" },
      });

      await recordHistory(tx, {
        userId: user.id,
        entityType: "QUOTE_REQUEST",
        entityId: request.id,
        action: "QUOTE_COUNTERED",
        oldValues: { counteredQuoteId: activeQuote.id, version: activeQuote.version },
        newValues: {
          quoteId: quote.id,
          version: quote.version,
          issuedBy,
          total: totals.total,
        },
      });

      // Notify the counterparty (the user-id of whichever party did NOT counter).
      const recipientUserId =
        issuedBy === "VENDOR" ? request.userId : request.vendor.userId;
      await notify(tx, recipientUserId, {
        type: "QUOTE_COUNTERED",
        title: "New counter-offer",
        message: `A counter-offer (v${quote.version}, ₹${totals.total}) was made on "${request.service.name}".`,
        data: { quoteRequestId: request.id, quoteId: quote.id, version: quote.version },
      });

      return quote;
    });

    res.status(201).json({
      success: true,
      message: "Counter-offer submitted successfully",
      data: { ...result, breakdown: totals },
    });
  })
);

// ============================================================================
// 35.4  QUOTE ACCEPTANCE  ->  BOOKING CONVERSION
// ============================================================================

/**
 * POST /quotes/requests/:id/accept
 * Accept a quote and convert it into a QUOTE_BASED booking. Reuses the
 * booking-pricing engine (to itemise base/discount/tax/total) and the
 * milestone engine (to generate the payment schedule). All other quotes on the
 * request are rejected and the request is marked ACCEPTED (Req 9.4).
 *
 * Acceptance rules:
 *  - A USER may only accept a quote issued by the VENDOR.
 *  - A VENDOR may only accept a quote (counter) issued by the USER.
 *  - The accepted quote must still be ACTIVE and within its validity window.
 */
router.post(
  "/requests/:id/accept",
  authenticate,
  authorize("USER", "VENDOR"),
  validateRequest({ params: quoteRequestIdParamSchema, body: acceptQuoteSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = req.user!;
    const request = await loadRequest(String(req.params.id));
    const { isOwner, isVendor } = assertRequestAccess(request, user);
    if (!isOwner && !isVendor) {
      throw new ForbiddenError("Only the customer or vendor may accept a quote");
    }
    const acceptorRole: "USER" | "VENDOR" = isVendor ? "VENDOR" : "USER";

    await expireIfLapsed(request);
    if (isTerminalRequestStatus(request.status)) {
      throw new ConflictError(
        `Cannot accept a quote on a ${request.status.toLowerCase()} request`
      );
    }

    const body = req.body as {
      quoteId?: string;
      eventTime?: string;
      paymentMethod?: string;
      specialRequests?: string;
      platformFeePercent?: number;
    };

    // Resolve the quote being accepted: explicit id, else the latest ACTIVE one.
    const candidate = body.quoteId
      ? request.quotes.find((q) => q.id === body.quoteId)
      : request.quotes
          .filter((q) => q.status === "ACTIVE")
          .sort((a, b) => b.version - a.version)[0];

    if (!candidate) {
      throw new NotFoundError("No quote available to accept");
    }
    if (candidate.status !== "ACTIVE") {
      throw new ConflictError(
        `Quote v${candidate.version} is ${candidate.status.toLowerCase()} and cannot be accepted`
      );
    }
    if (new Date(candidate.validUntil).getTime() < Date.now()) {
      throw new ConflictError("This quote has expired and can no longer be accepted");
    }
    // A party can only accept the counterparty's quote.
    const counterparty = acceptorRole === "USER" ? "VENDOR" : "USER";
    if (candidate.issuedBy !== counterparty) {
      throw new ConflictError(
        "You can only accept a quote issued by the other party"
      );
    }

    // ---- Pricing: honour the negotiated quote total exactly ----
    // base = subtotal, discount = quote.discount, tax = quote.taxes (override),
    // platform fee defaults to 0 so booking.totalAmount === quote.total.
    const pricing = computeBookingPricing({
      baseAmount: Number(candidate.subtotal),
      discountAmount: Number(candidate.discount),
      taxAmountOverride: Number(candidate.taxes),
      taxInclusive: false,
      platformFeePercent: body.platformFeePercent ?? 0,
    });

    const bookingNumber = generateBookingNumber();

    const result = await prisma.$transaction(async (tx) => {
      // Booking (QUOTE_BASED). Acceptance reflects mutual agreement -> CONFIRMED.
      const booking = await tx.booking.create({
        data: {
          bookingNumber,
          userId: request.userId,
          vendorId: request.vendorId,
          serviceId: request.serviceId,
          serviceType: request.service.serviceType,
          bookingType: "QUOTE_BASED",
          status: "CONFIRMED",
          eventType: request.eventType ?? null,
          eventDate: request.eventDate,
          eventTime: body.eventTime ?? null,
          guestCount: request.guestCount ?? null,
          baseAmount: pricing.baseAmount,
          discountAmount: pricing.discountAmount,
          taxAmount: pricing.taxAmount,
          platformFee: pricing.platformFee,
          totalAmount: pricing.totalAmount,
          paymentMethod: body.paymentMethod ?? null,
          paymentStatus: "PENDING",
          specialRequests: body.specialRequests ?? request.requirements ?? null,
        },
      });

      // Payment milestones from the negotiated total (Req 9.4 + 11.x).
      const plan = buildMilestonePlan({
        totalAmount: pricing.totalAmount,
        eventDate: request.eventDate,
        bookingDate: new Date(),
        serviceType: request.service.serviceType,
      });
      await tx.paymentMilestone.createMany({
        data: plan.milestones.map((m) => ({
          bookingId: booking.id,
          step: m.step,
          name: m.name,
          description: m.description,
          percentage: m.percentage,
          amount: m.amount,
          dueDate: new Date(m.dueDate),
          status: "PENDING" as const,
        })),
      });

      // Persist the accepted quote's line items as the booking's customization
      // record so the agreed scope is retained on the booking.
      await tx.bookingService.create({
        data: {
          bookingId: booking.id,
          serviceId: request.serviceId,
          serviceName: request.service.name,
          amount: pricing.baseAmount,
          customizations: {
            source: "QUOTE",
            quoteId: candidate.id,
            version: candidate.version,
            items: candidate.items as Prisma.InputJsonValue,
          } as Prisma.InputJsonValue,
        },
      });

      // Mark the accepted quote ACCEPTED and every other quote REJECTED.
      await tx.quote.update({
        where: { id: candidate.id },
        data: { status: "ACCEPTED" },
      });
      await tx.quote.updateMany({
        where: { requestId: request.id, id: { not: candidate.id } },
        data: { status: "REJECTED" },
      });

      // Close out the request.
      await tx.quoteRequest.update({
        where: { id: request.id },
        data: { status: "ACCEPTED" },
      });

      await recordHistory(tx, {
        userId: user.id,
        entityType: "QUOTE_REQUEST",
        entityId: request.id,
        action: "QUOTE_ACCEPTED",
        newValues: {
          acceptedQuoteId: candidate.id,
          version: candidate.version,
          acceptedBy: acceptorRole,
          bookingId: booking.id,
          bookingNumber,
          totalAmount: pricing.totalAmount,
        },
      });
      await recordHistory(tx, {
        userId: user.id,
        entityType: "BOOKING",
        entityId: booking.id,
        action: "BOOKING_CREATED",
        newValues: {
          source: "QUOTE",
          quoteRequestId: request.id,
          quoteId: candidate.id,
          bookingType: "QUOTE_BASED",
          totalAmount: pricing.totalAmount,
        },
      });

      // Notify both parties.
      await notify(tx, request.userId, {
        type: "QUOTE_ACCEPTED",
        title: "Quote accepted — booking confirmed",
        message: `Quote v${candidate.version} was accepted. Booking ${bookingNumber} is confirmed.`,
        data: { quoteRequestId: request.id, bookingId: booking.id, bookingNumber },
      });
      await notify(tx, request.vendor.userId, {
        type: "QUOTE_ACCEPTED",
        title: "Quote accepted — booking confirmed",
        message: `Quote v${candidate.version} for "${request.service.name}" was accepted. Booking ${bookingNumber} is confirmed.`,
        data: { quoteRequestId: request.id, bookingId: booking.id, bookingNumber },
      });

      return booking;
    });

    const full = await prisma.booking.findUnique({
      where: { id: result.id },
      include: {
        paymentMilestones: { orderBy: { step: "asc" } },
        bookingServices: true,
        vendor: { select: { id: true, businessName: true } },
        service: { select: { id: true, name: true, serviceType: true } },
      },
    });

    res.status(201).json({
      success: true,
      message: "Quote accepted and converted to booking",
      data: {
        booking: full,
        acceptedQuoteId: candidate.id,
        pricingBreakdown: pricing,
      },
    });
  })
);

export default router;
