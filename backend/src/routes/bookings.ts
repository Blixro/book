import { Router, Response } from "express";
import { Prisma, BookingStatus, BookingType, PaymentStatus } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  AppError,
  NotFoundError,
  ForbiddenError,
  BadRequestError,
  ConflictError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  createBookingSchema,
  modifyBookingSchema,
  updateBookingStatusSchema,
  acceptBookingSchema,
  rejectBookingSchema,
  cancelBookingSchema,
  checkAvailabilitySchema,
  listBookingsQuerySchema,
} from "../validators/booking";
import {
  assertEventDateInFuture,
  assertValidDateRange,
  assertVendorApproved,
  assertGuestCapacity,
  resolveServiceCapacity,
  checkAvailability,
  assertAvailable,
  toUtcMidnight,
  type BookingResourceType,
  type PrismaLike,
} from "../services/bookingValidation.service";
import {
  computeBookingPricing,
  type BookingPricingResult,
} from "../services/bookingPricing.service";
import { buildMilestonePlan } from "../services/milestonePayment.service";
import { calculateDynamicPrice } from "../services/dynamicPricing.service";
import {
  normalizePricingConfig,
  quoteStay,
} from "../services/roomPricing.service";
import { allocateRooms, deallocateRooms } from "./roomTypes";
import { invalidateOnBookingCreated } from "../services/hotCache";

const router = Router();

// ============================================================================
// CONSTANTS & TYPES
// ============================================================================

/** Allowed forward status transitions for the booking lifecycle (Req 5.4). */
const STATUS_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "DISPUTED"],
  COMPLETED: [],
  CANCELLED: [],
  DISPUTED: ["IN_PROGRESS", "CANCELLED"],
};

interface ResolvedResource {
  resourceType: BookingResourceType;
  resourceId: string | null;
  quantity: number;
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Generate a unique, human-readable booking number. Combines a base-36
 * timestamp with a short random suffix; the `bookingNumber` unique constraint
 * is the ultimate guard (creation is retried on the rare collision).
 */
function generateBookingNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BK${ts}${rand}`;
}

/**
 * Resolve which resource a booking targets based on the service type and the
 * supplied customizations / explicit resource fields.
 */
function resolveResource(
  serviceType: string,
  body: {
    resourceType?: BookingResourceType;
    resourceId?: string | null;
    quantity?: number;
    customizations?: {
      roomTypeId?: string;
      hallId?: string;
      rooms?: number;
    } | null;
  }
): ResolvedResource {
  const custom = body.customizations ?? {};

  if (body.resourceType) {
    return {
      resourceType: body.resourceType,
      resourceId: body.resourceId ?? custom.roomTypeId ?? custom.hallId ?? null,
      quantity: body.quantity ?? custom.rooms ?? 1,
    };
  }

  if (serviceType === "HOTEL") {
    return {
      resourceType: "ROOM_TYPE",
      resourceId: body.resourceId ?? custom.roomTypeId ?? null,
      quantity: body.quantity ?? custom.rooms ?? 1,
    };
  }

  if (serviceType === "BANQUET_HALL") {
    return {
      resourceType: "BANQUET_HALL",
      resourceId: body.resourceId ?? custom.hallId ?? null,
      quantity: 1,
    };
  }

  // Photography, catering, DJ, tent house, salon, etc.: the whole service is
  // the exclusive bookable unit for the date.
  return { resourceType: "SERVICE", resourceId: null, quantity: 1 };
}

/**
 * Resolve the pre-tax base amount (and any tax hints) for a booking.
 *
 * - HOTEL with a chosen room type + stay dates: priced via the room-pricing
 *   engine (tax-inclusive grand total, with the exact GST figure carried over).
 * - PACKAGE: the sum of the supplied package-service line amounts.
 * - Everything else: the caller-supplied `baseAmount`, optionally adjusted by
 *   the dynamic-pricing engine.
 */
async function resolveBaseAmount(
  db: PrismaLike,
  service: { id: string; serviceType: string },
  body: any,
  resource: ResolvedResource,
  eventDate: Date
): Promise<{
  baseAmount: number;
  taxInclusive: boolean;
  taxAmountOverride?: number;
  pricingSource: string;
  pricingDetail?: unknown;
}> {
  const custom = body.customizations ?? {};

  // ---- Hotel: derive from the room-pricing engine when possible ----
  if (
    service.serviceType === "HOTEL" &&
    resource.resourceId &&
    custom.checkIn &&
    custom.checkOut
  ) {
    const roomType = await db.roomType.findUnique({
      where: { id: resource.resourceId },
    });
    if (!roomType || roomType.serviceId !== service.id) {
      throw new NotFoundError("Room type not found for this service");
    }
    const config = normalizePricingConfig(roomType.pricing);
    if (!config.basePrice || config.basePrice <= 0) {
      throw new AppError(
        "This room type does not have pricing configured yet",
        409
      );
    }
    const quote = quoteStay({
      config,
      checkIn: custom.checkIn,
      checkOut: custom.checkOut,
      guests: body.guestCount ?? 1,
      rooms: resource.quantity,
      bookingDate: new Date(),
      occupancyPercent: body.occupancyPercent,
    });
    return {
      baseAmount: quote.totals.grandTotal,
      taxInclusive: true,
      taxAmountOverride: quote.totals.taxTotal,
      pricingSource: "ROOM_PRICING_ENGINE",
      pricingDetail: quote,
    };
  }

  // ---- Package: sum the line items ----
  if (body.bookingType === "PACKAGE" && Array.isArray(body.packageServices)) {
    const sum = body.packageServices.reduce(
      (acc: number, s: { amount: number }) => acc + Number(s.amount || 0),
      0
    );
    return {
      baseAmount: sum,
      taxInclusive: false,
      pricingSource: "PACKAGE_SUM",
    };
  }

  // ---- Generic: caller-supplied base, optional dynamic pricing ----
  if (body.baseAmount === undefined || body.baseAmount === null) {
    throw new BadRequestError(
      "baseAmount is required for this booking (or supply hotel stay details)"
    );
  }

  if (body.applyDynamicPricing) {
    const dynamic = calculateDynamicPrice({
      basePrice: Number(body.baseAmount),
      targetDate: eventDate,
      bookingDate: new Date(),
      occupancyPercent: body.occupancyPercent,
    });
    return {
      baseAmount: dynamic.finalPrice,
      taxInclusive: false,
      pricingSource: "DYNAMIC_PRICING_ENGINE",
      pricingDetail: dynamic,
    };
  }

  return {
    baseAmount: Number(body.baseAmount),
    taxInclusive: false,
    pricingSource: "CLIENT_SUPPLIED",
  };
}

/**
 * Map a computed milestone plan onto Prisma `PaymentMilestone` create rows.
 */
function milestoneRows(
  bookingId: string,
  totalAmount: number,
  eventDate: Date,
  serviceType: string
): Prisma.PaymentMilestoneCreateManyInput[] {
  const plan = buildMilestonePlan({
    totalAmount,
    eventDate,
    bookingDate: new Date(),
    serviceType,
  });
  return plan.milestones.map((m) => ({
    bookingId,
    step: m.step,
    name: m.name,
    description: m.description,
    percentage: m.percentage,
    amount: m.amount,
    dueDate: new Date(m.dueDate),
    status: "PENDING" as const,
  }));
}

/** Record a booking lifecycle event in the audit log (history tracking). */
async function recordHistory(
  db: PrismaLike,
  params: {
    userId?: string | null;
    bookingId: string;
    action: string;
    oldValues?: unknown;
    newValues?: unknown;
  }
): Promise<void> {
  await db.auditLog.create({
    data: {
      userId: params.userId ?? null,
      action: params.action,
      entityType: "BOOKING",
      entityId: params.bookingId,
      oldValues: (params.oldValues as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      newValues: (params.newValues as Prisma.InputJsonValue) ?? Prisma.JsonNull,
    },
  });
}

/** Create an in-app notification for a user (e.g. notifying the vendor). */
async function notifyUser(
  db: PrismaLike,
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

/** The standard include used when returning a fully-detailed booking. */
const bookingDetailInclude = {
  vendor: {
    select: {
      id: true,
      businessName: true,
      businessAddress: true,
      status: true,
      userId: true,
    },
  },
  service: {
    select: { id: true, name: true, serviceType: true, categoryId: true },
  },
  user: { select: { id: true, name: true, phone: true, email: true } },
  bookingServices: true,
  paymentMilestones: { orderBy: { step: "asc" } },
  payments: true,
} satisfies Prisma.BookingInclude;

/**
 * Load a booking and assert the authenticated user may access it: the booking
 * owner (USER), the owning VENDOR, or an ADMIN / SUB_ADMIN.
 */
async function loadBookingForAccess(
  id: string,
  user: NonNullable<AuthRequest["user"]>,
  include: Prisma.BookingInclude = bookingDetailInclude
) {
  const booking = await prisma.booking.findUnique({ where: { id }, include });
  if (!booking) {
    throw new NotFoundError("Booking not found");
  }
  const isOwner = booking.userId === user.id;
  const isVendor = !!user.vendorId && booking.vendorId === user.vendorId;
  const isAdmin = user.role === "ADMIN" || user.role === "SUB_ADMIN";
  if (!isOwner && !isVendor && !isAdmin) {
    throw new ForbiddenError("You do not have access to this booking");
  }
  return booking;
}

/** Extract the stored room allocation (roomTypeId + rooms) from a booking. */
function extractRoomAllocation(bookingServices: { customizations: Prisma.JsonValue | null }[]):
  | { roomTypeId: string; rooms: number }
  | null {
  for (const bs of bookingServices) {
    const c = bs.customizations as Record<string, unknown> | null;
    if (c && typeof c.roomTypeId === "string") {
      const rooms = typeof c.rooms === "number" ? c.rooms : 1;
      return { roomTypeId: c.roomTypeId, rooms };
    }
  }
  return null;
}

// ============================================================================
// 26.1  AVAILABILITY CHECK ENDPOINT
// ============================================================================

/**
 * POST /bookings/check-availability
 * Pre-flight availability / conflict / capacity check for a service + date
 * before a booking is attempted. Does not create anything.
 */
router.post(
  "/check-availability",
  authenticate,
  validate(checkAvailabilitySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as {
      serviceId: string;
      eventDate: Date;
      eventEndDate?: Date;
      resourceType?: BookingResourceType;
      resourceId?: string;
      quantity?: number;
      guestCount?: number;
    };

    const service = await prisma.service.findUnique({
      where: { id: body.serviceId },
      include: { vendor: { select: { status: true } } },
    });
    if (!service) throw new NotFoundError("Service not found");

    assertVendorApproved(service.vendor);
    assertEventDateInFuture(body.eventDate);
    assertValidDateRange(body.eventDate, body.eventEndDate);

    const resource = resolveResource(service.serviceType, {
      resourceType: body.resourceType,
      resourceId: body.resourceId,
      quantity: body.quantity,
    });

    const capacity = await resolveServiceCapacity(prisma, service, {
      resourceType: resource.resourceType,
      resourceId: resource.resourceId,
      quantity: resource.quantity,
    });

    let capacityOk = true;
    let capacityMessage: string | null = null;
    try {
      assertGuestCapacity(body.guestCount, capacity);
    } catch (err) {
      capacityOk = false;
      capacityMessage = err instanceof Error ? err.message : "Capacity exceeded";
    }

    const availability = await checkAvailability(prisma, {
      serviceId: service.id,
      serviceType: service.serviceType,
      startDate: body.eventDate,
      endDate: body.eventEndDate ?? null,
      resourceType: resource.resourceType,
      resourceId: resource.resourceId,
      quantity: resource.quantity,
    });

    res.json({
      success: true,
      data: {
        available: availability.available && capacityOk,
        availability,
        capacity: { maxCapacity: capacity, ok: capacityOk, message: capacityMessage },
      },
    });
  })
);

// ============================================================================
// 26.2  BOOKING CREATION
// ============================================================================

/**
 * POST /bookings
 * Create a booking. Validates availability / capacity / vendor approval,
 * computes pricing (base + taxes + platform fee), generates payment milestones
 * via the milestone engine, stores customizations and reserves inventory — all
 * inside a single transaction. The booking is created in PENDING status.
 */
router.post(
  "/",
  authenticate,
  authorize("USER"),
  validate(createBookingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body;
    const userId = req.user!.id;

    // ---- Load service + vendor ----
    const service = await prisma.service.findUnique({
      where: { id: body.serviceId },
      include: { vendor: { select: { id: true, status: true, userId: true } } },
    });
    if (!service) throw new NotFoundError("Service not found");
    if (service.vendorId !== body.vendorId) {
      throw new BadRequestError("Service does not belong to the supplied vendor");
    }
    if (service.status !== "ACTIVE") {
      throw new ConflictError("This service is not available for booking");
    }

    // ---- 26.1 guards ----
    assertVendorApproved(service.vendor);
    assertEventDateInFuture(body.eventDate);
    assertValidDateRange(body.eventDate, body.eventEndDate);

    const resource = resolveResource(service.serviceType, body);

    const capacity = await resolveServiceCapacity(prisma, service, {
      resourceType: resource.resourceType,
      resourceId: resource.resourceId,
      quantity: resource.quantity,
    });
    assertGuestCapacity(body.guestCount, capacity);

    // ---- Pricing (26.2) ----
    const priced = await resolveBaseAmount(
      prisma,
      service,
      body,
      resource,
      body.eventDate
    );
    const pricing: BookingPricingResult = computeBookingPricing({
      baseAmount: priced.baseAmount,
      discountAmount: body.discountAmount,
      taxPercent: body.taxPercent,
      platformFeePercent: body.platformFeePercent,
      taxInclusive: priced.taxInclusive,
      taxAmountOverride: priced.taxAmountOverride,
    });

    const bookingNumber = generateBookingNumber();

    // ---- Persist booking + milestones + customizations + inventory ----
    const created = await prisma.$transaction(async (tx) => {
      // Conflict / availability re-check inside the transaction (Req 5.1/6.1).
      const availability = await checkAvailability(tx, {
        serviceId: service.id,
        serviceType: service.serviceType,
        startDate: body.eventDate,
        endDate: body.eventEndDate ?? null,
        resourceType: resource.resourceType,
        resourceId: resource.resourceId,
        quantity: resource.quantity,
      });
      assertAvailable(availability);

      const booking = await tx.booking.create({
        data: {
          bookingNumber,
          userId,
          vendorId: service.vendorId,
          serviceId: service.id,
          serviceType: service.serviceType,
          bookingType: body.bookingType,
          status: "PENDING",
          eventType: body.eventType ?? null,
          eventDate: body.eventDate,
          eventTime: body.eventTime ?? null,
          guestCount: body.guestCount ?? null,
          baseAmount: pricing.baseAmount,
          discountAmount: pricing.discountAmount,
          taxAmount: pricing.taxAmount,
          platformFee: pricing.platformFee,
          totalAmount: pricing.totalAmount,
          paymentMethod: body.paymentMethod ?? null,
          paymentStatus: "PENDING",
          specialRequests: body.specialRequests ?? null,
        },
      });

      // Payment milestones (Req 11.1) via the milestone engine.
      const rows = milestoneRows(
        booking.id,
        pricing.totalAmount,
        body.eventDate,
        service.serviceType
      );
      await tx.paymentMilestone.createMany({ data: rows });

      // Customization storage (Req 5.7).
      if (body.bookingType === "PACKAGE" && Array.isArray(body.packageServices)) {
        await tx.bookingService.createMany({
          data: body.packageServices.map((s: any) => ({
            bookingId: booking.id,
            serviceId: s.serviceId,
            serviceName: s.serviceName ?? null,
            amount: Number(s.amount || 0),
            customizations:
              (s.customizations as Prisma.InputJsonValue) ?? Prisma.JsonNull,
          })),
        });
      } else if (body.customizations) {
        await tx.bookingService.create({
          data: {
            bookingId: booking.id,
            serviceId: service.id,
            serviceName: service.name,
            amount: pricing.baseAmount,
            customizations: body.customizations as Prisma.InputJsonValue,
          },
        });
      }

      // Inventory reservation.
      if (resource.resourceType === "ROOM_TYPE" && resource.resourceId) {
        await allocateRooms(resource.resourceId, resource.quantity, tx);
      } else {
        // Exclusive resources (hall / whole-service event): block the date so
        // it cannot be double-booked.
        await tx.availabilityBlock.create({
          data: {
            serviceId: service.id,
            resourceType: resource.resourceType,
            resourceId: resource.resourceId,
            startDate: toUtcMidnight(body.eventDate),
            endDate: toUtcMidnight(body.eventEndDate ?? body.eventDate),
            reason: `Booking ${bookingNumber}`,
            bookingId: booking.id,
            createdBy: userId,
          },
        });
      }

      await recordHistory(tx, {
        userId,
        bookingId: booking.id,
        action: "BOOKING_CREATED",
        newValues: {
          status: "PENDING",
          bookingType: body.bookingType,
          totalAmount: pricing.totalAmount,
          pricingSource: priced.pricingSource,
        },
      });

      // Notify the vendor of the new booking.
      await notifyUser(tx, service.vendor!.userId, {
        type: "BOOKING_CREATED",
        title: "New booking received",
        message: `You have a new ${body.bookingType} booking (${bookingNumber}).`,
        data: { bookingId: booking.id, bookingNumber },
      });

      return booking;
    });

    const full = await prisma.booking.findUnique({
      where: { id: created.id },
      include: bookingDetailInclude,
    });

    // Invalidate hot-data caches affected by the new booking (Task 71.2):
    // service availability/popularity and search result pages.
    void invalidateOnBookingCreated(created.serviceId, created.vendorId);

    res.status(201).json({
      success: true,
      message: "Booking created successfully",
      data: { ...full, pricingBreakdown: pricing },
    });
  })
);

// ============================================================================
// 26.4  LISTING & RETRIEVAL
// ============================================================================

/**
 * GET /bookings
 * Role-aware listing with status / type / date-range filters and pagination.
 *  - USER  -> their own bookings
 *  - VENDOR-> bookings for their services
 *  - ADMIN -> all bookings
 */
router.get(
  "/",
  authenticate,
  validateRequest({ query: listBookingsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, bookingType, dateFrom, dateTo, page, limit } =
      req.query as unknown as {
        status?: BookingStatus;
        bookingType?: BookingType;
        dateFrom?: Date;
        dateTo?: Date;
        page: number;
        limit: number;
      };

    const where: Prisma.BookingWhereInput = {};
    const user = req.user!;
    if (user.role === "VENDOR") {
      if (!user.vendorId) throw new ForbiddenError("Vendor profile required");
      where.vendorId = user.vendorId;
    } else if (user.role === "USER") {
      where.userId = user.id;
    }
    // ADMIN / SUB_ADMIN: no owner filter (see everything).

    if (status) where.status = status;
    if (bookingType) where.bookingType = bookingType;
    if (dateFrom || dateTo) {
      const eventDateFilter: Prisma.DateTimeFilter = {};
      if (dateFrom) eventDateFilter.gte = toUtcMidnight(dateFrom);
      if (dateTo) eventDateFilter.lte = toUtcMidnight(dateTo);
      where.eventDate = eventDateFilter;
    }

    const skip = (page - 1) * limit;
    const [total, bookings] = await Promise.all([
      prisma.booking.count({ where }),
      prisma.booking.findMany({
        where,
        include: {
          vendor: { select: { id: true, businessName: true, status: true } },
          service: { select: { id: true, name: true, serviceType: true } },
          user:
            user.role === "USER"
              ? false
              : { select: { id: true, name: true, phone: true } },
          paymentMilestones: { orderBy: { step: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: bookings,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  })
);

/**
 * GET /bookings/my-bookings
 * Convenience endpoint: the authenticated user's bookings.
 */
router.get(
  "/my-bookings",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookings = await prisma.booking.findMany({
      where: { userId: req.user!.id },
      include: {
        vendor: { select: { id: true, businessName: true } },
        service: { select: { id: true, name: true, serviceType: true } },
        paymentMilestones: { orderBy: { step: "asc" } },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: bookings });
  })
);

/**
 * GET /bookings/vendor-bookings
 * Convenience endpoint: bookings for the authenticated vendor.
 */
router.get(
  "/vendor-bookings",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.user!.vendorId) throw new ForbiddenError("Vendor profile required");
    const bookings = await prisma.booking.findMany({
      where: { vendorId: req.user!.vendorId },
      include: {
        user: { select: { id: true, name: true, phone: true } },
        service: { select: { id: true, name: true, serviceType: true } },
        paymentMilestones: { orderBy: { step: "asc" } },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: bookings });
  })
);

/**
 * GET /bookings/:id
 * Full booking details (milestones, customizations, payments). Access limited
 * to the owner, the owning vendor, or an admin.
 */
router.get(
  "/:id",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const booking = await loadBookingForAccess(
      String(req.params.id),
      req.user!
    );
    res.json({ success: true, data: booking });
  })
);

/**
 * GET /bookings/:id/history
 * Lifecycle / audit history for a booking (created, status changes, payment,
 * modifications, cancellation). Access limited to owner / vendor / admin.
 */
router.get(
  "/:id/history",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    await loadBookingForAccess(String(req.params.id), req.user!, {});
    const history = await prisma.auditLog.findMany({
      where: { entityType: "BOOKING", entityId: String(req.params.id) },
      orderBy: { createdAt: "asc" },
    });
    res.json({ success: true, data: history });
  })
);

// ============================================================================
// 26.3  STATUS MANAGEMENT
// ============================================================================

/**
 * PUT /bookings/:id/status
 * Advance a booking along the lifecycle (CONFIRMED → IN_PROGRESS → COMPLETED).
 * Restricted to the owning vendor or an admin; transitions are validated
 * against the allowed transition map.
 */
router.put(
  "/:id/status",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validate(updateBookingStatusSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, note } = req.body as { status: string; note?: string };
    const booking = await loadBookingForAccess(String(req.params.id), req.user!, {
      vendor: { select: { userId: true } },
    });

    const allowed = STATUS_TRANSITIONS[booking.status] ?? [];
    if (!allowed.includes(status)) {
      throw new ConflictError(
        `Cannot transition a ${booking.status} booking to ${status}`
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.booking.update({
        where: { id: booking.id },
        data: { status: status as BookingStatus },
      });
      await recordHistory(tx, {
        userId: req.user!.id,
        bookingId: booking.id,
        action: `STATUS_${status}`,
        oldValues: { status: booking.status },
        newValues: { status, note: note ?? null },
      });
      await notifyUser(tx, booking.userId, {
        type: "BOOKING_STATUS_CHANGED",
        title: "Booking status updated",
        message: `Your booking ${booking.bookingNumber} is now ${status}.`,
        data: { bookingId: booking.id, status },
      });
      return result;
    });

    res.json({ success: true, message: "Booking status updated", data: updated });
  })
);

/**
 * POST /bookings/:id/accept
 * Vendor acceptance of a REQUEST booking (PENDING → CONFIRMED) (Req 5.5).
 */
router.post(
  "/:id/accept",
  authenticate,
  authorize("VENDOR"),
  validate(acceptBookingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const booking = await loadBookingForAccess(String(req.params.id), req.user!, {});
    if (booking.bookingType !== "REQUEST") {
      throw new ConflictError("Only REQUEST bookings require vendor acceptance");
    }
    if (booking.status !== "PENDING") {
      throw new ConflictError(`Cannot accept a ${booking.status} booking`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.booking.update({
        where: { id: booking.id },
        data: { status: "CONFIRMED" },
      });
      await recordHistory(tx, {
        userId: req.user!.id,
        bookingId: booking.id,
        action: "REQUEST_ACCEPTED",
        oldValues: { status: "PENDING" },
        newValues: { status: "CONFIRMED", note: req.body.note ?? null },
      });
      await notifyUser(tx, booking.userId, {
        type: "BOOKING_ACCEPTED",
        title: "Booking confirmed",
        message: `Your request ${booking.bookingNumber} was accepted by the vendor.`,
        data: { bookingId: booking.id },
      });
      return result;
    });

    res.json({ success: true, message: "Booking accepted", data: updated });
  })
);

/**
 * POST /bookings/:id/reject
 * Vendor rejection of a REQUEST booking (PENDING → CANCELLED) (Req 5.5).
 * Releases the reserved date / inventory.
 */
router.post(
  "/:id/reject",
  authenticate,
  authorize("VENDOR"),
  validate(rejectBookingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { reason } = req.body as { reason: string };
    const booking = await loadBookingForAccess(String(req.params.id), req.user!, {
      bookingServices: true,
    });
    if (booking.bookingType !== "REQUEST") {
      throw new ConflictError("Only REQUEST bookings can be rejected");
    }
    if (booking.status !== "PENDING") {
      throw new ConflictError(`Cannot reject a ${booking.status} booking`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancellationReason: reason,
          cancelledAt: new Date(),
          cancelledBy: req.user!.id,
        },
      });
      await releaseReservation(tx, booking);
      await recordHistory(tx, {
        userId: req.user!.id,
        bookingId: booking.id,
        action: "REQUEST_REJECTED",
        oldValues: { status: "PENDING" },
        newValues: { status: "CANCELLED", reason },
      });
      await notifyUser(tx, booking.userId, {
        type: "BOOKING_REJECTED",
        title: "Booking declined",
        message: `Your request ${booking.bookingNumber} was declined: ${reason}`,
        data: { bookingId: booking.id },
      });
      return result;
    });

    res.json({ success: true, message: "Booking rejected", data: updated });
  })
);

/**
 * POST /bookings/:id/confirm-payment
 * Marks a booking's payment state and auto-confirms INSTANT bookings once paid
 * (Req 5.4). Intended to be called by the payment module after a successful
 * settlement. `paymentStatus` defaults to PAID.
 */
router.post(
  "/:id/confirm-payment",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const paymentStatus = (req.body?.paymentStatus as PaymentStatus) ?? "PAID";
    if (!["PARTIAL", "PAID"].includes(paymentStatus)) {
      throw new BadRequestError("paymentStatus must be PARTIAL or PAID");
    }
    const booking = await loadBookingForAccess(String(req.params.id), req.user!, {});

    const updated = await prisma.$transaction(async (tx) => {
      // INSTANT bookings auto-confirm on payment; others stay as-is until the
      // vendor / workflow advances them.
      const autoConfirm =
        booking.bookingType === "INSTANT" &&
        booking.status === "PENDING" &&
        paymentStatus === "PAID";

      const result = await tx.booking.update({
        where: { id: booking.id },
        data: {
          paymentStatus,
          ...(autoConfirm ? { status: "CONFIRMED" } : {}),
        },
      });
      await recordHistory(tx, {
        userId: req.user!.id,
        bookingId: booking.id,
        action: "PAYMENT_CONFIRMED",
        oldValues: { paymentStatus: booking.paymentStatus, status: booking.status },
        newValues: { paymentStatus, status: result.status, autoConfirmed: autoConfirm },
      });
      return result;
    });

    res.json({
      success: true,
      message: "Payment recorded",
      data: updated,
    });
  })
);

/**
 * POST /bookings/:id/cancel
 * Cancel a booking (owner / vendor / admin) and release the reserved date /
 * inventory. Completed or already-cancelled bookings cannot be cancelled.
 */
router.post(
  "/:id/cancel",
  authenticate,
  validate(cancelBookingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { reason } = req.body as { reason: string };
    const booking = await loadBookingForAccess(String(req.params.id), req.user!, {
      bookingServices: true,
      vendor: { select: { userId: true } },
    });

    if (["COMPLETED", "CANCELLED"].includes(booking.status)) {
      throw new ConflictError(`Cannot cancel a ${booking.status} booking`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancellationReason: reason,
          cancelledAt: new Date(),
          cancelledBy: req.user!.id,
        },
      });
      await releaseReservation(tx, booking);
      await recordHistory(tx, {
        userId: req.user!.id,
        bookingId: booking.id,
        action: "BOOKING_CANCELLED",
        oldValues: { status: booking.status },
        newValues: { status: "CANCELLED", reason },
      });
      // Notify the counterparty (vendor if the user cancelled, else the user).
      const notifyUserId =
        req.user!.id === booking.userId
          ? (booking as any).vendor?.userId
          : booking.userId;
      if (notifyUserId) {
        await notifyUser(tx, notifyUserId, {
          type: "BOOKING_CANCELLED",
          title: "Booking cancelled",
          message: `Booking ${booking.bookingNumber} was cancelled: ${reason}`,
          data: { bookingId: booking.id },
        });
      }
      return result;
    });

    res.json({ success: true, message: "Booking cancelled", data: updated });
  })
);

// ============================================================================
// 27.2  MODIFICATION
// ============================================================================

/**
 * PUT /bookings/:id/modify
 * Modify an unfulfilled booking: change the date (re-checking availability),
 * guest count (re-checking capacity), or customizations, then recalculate
 * pricing + milestones and notify the vendor (Req 5.8). Only the booking owner
 * (or an admin) may modify, and only while the booking is PENDING / CONFIRMED
 * and unpaid for pricing-affecting changes.
 */
router.put(
  "/:id/modify",
  authenticate,
  validate(modifyBookingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body;
    const booking = await loadBookingForAccess(String(req.params.id), req.user!, {
      bookingServices: true,
      paymentMilestones: true,
      service: { select: { id: true, name: true, serviceType: true } },
      vendor: { select: { id: true, status: true, userId: true } },
    });

    // Only the owner or an admin may modify.
    const isOwner = booking.userId === req.user!.id;
    const isAdmin = ["ADMIN", "SUB_ADMIN"].includes(req.user!.role);
    if (!isOwner && !isAdmin) {
      throw new ForbiddenError("Only the booking owner can modify this booking");
    }
    if (!["PENDING", "CONFIRMED"].includes(booking.status)) {
      throw new ConflictError(`A ${booking.status} booking cannot be modified`);
    }

    const service = (booking as any).service as {
      id: string;
      name: string;
      serviceType: string;
    };

    // Resolve the post-modification values.
    const newEventDate = body.eventDate ?? booking.eventDate;
    const newEventEndDate =
      body.eventEndDate !== undefined ? body.eventEndDate : null;
    const newGuestCount =
      body.guestCount !== undefined ? body.guestCount : booking.guestCount;

    const dateChanged =
      body.eventDate !== undefined &&
      toUtcMidnight(body.eventDate).getTime() !==
        toUtcMidnight(booking.eventDate).getTime();

    // Merge customizations (existing primary + incoming).
    const existingAllocation = extractRoomAllocation(
      (booking as any).bookingServices ?? []
    );
    const mergedCustomizations = body.customizations
      ? body.customizations
      : undefined;

    const resource = resolveResource(service.serviceType, {
      resourceType: body.resourceType,
      resourceId: body.resourceId ?? existingAllocation?.roomTypeId ?? null,
      quantity: body.quantity ?? existingAllocation?.rooms,
      customizations: mergedCustomizations,
    });

    // ---- Guards ----
    if (dateChanged) {
      assertEventDateInFuture(newEventDate);
    }
    assertValidDateRange(newEventDate, newEventEndDate);

    if (body.guestCount !== undefined) {
      const capacity = await resolveServiceCapacity(prisma, service, {
        resourceType: resource.resourceType,
        resourceId: resource.resourceId,
        quantity: resource.quantity,
      });
      assertGuestCapacity(newGuestCount, capacity);
    }

    // ---- Recompute pricing when a pricing-affecting field changed ----
    const pricingAffecting =
      body.baseAmount !== undefined ||
      body.discountAmount !== undefined ||
      body.taxPercent !== undefined ||
      body.platformFeePercent !== undefined ||
      dateChanged ||
      body.customizations !== undefined ||
      body.quantity !== undefined;

    let newPricing: BookingPricingResult | null = null;
    if (pricingAffecting) {
      const hasPaidMilestone = ((booking as any).paymentMilestones ?? []).some(
        (m: { status: string }) => m.status === "PAID"
      );
      if (hasPaidMilestone || booking.paymentStatus !== "PENDING") {
        throw new ConflictError(
          "This booking has payments in progress and its pricing cannot be modified"
        );
      }
      const priced = await resolveBaseAmount(
        prisma,
        service,
        {
          ...body,
          bookingType: booking.bookingType,
          guestCount: newGuestCount,
          customizations: mergedCustomizations,
          baseAmount:
            body.baseAmount !== undefined
              ? body.baseAmount
              : Number(booking.baseAmount),
        },
        resource,
        newEventDate
      );
      newPricing = computeBookingPricing({
        baseAmount: priced.baseAmount,
        discountAmount:
          body.discountAmount !== undefined
            ? body.discountAmount
            : Number(booking.discountAmount),
        taxPercent: body.taxPercent,
        platformFeePercent: body.platformFeePercent,
        taxInclusive: priced.taxInclusive,
        taxAmountOverride: priced.taxAmountOverride,
      });
    }

    // ---- Availability re-check on date change (excluding this booking) ----
    const updated = await prisma.$transaction(async (tx) => {
      if (dateChanged) {
        const availability = await checkAvailability(tx, {
          serviceId: service.id,
          serviceType: service.serviceType,
          startDate: newEventDate,
          endDate: newEventEndDate,
          resourceType: resource.resourceType,
          resourceId: resource.resourceId,
          quantity: resource.quantity,
          excludeBookingId: booking.id,
        });
        assertAvailable(availability);

        // Move the booking-driven availability block to the new date.
        if (resource.resourceType !== "ROOM_TYPE") {
          await tx.availabilityBlock.updateMany({
            where: { bookingId: booking.id },
            data: {
              startDate: toUtcMidnight(newEventDate),
              endDate: toUtcMidnight(newEventEndDate ?? newEventDate),
            },
          });
        }
      }

      // Re-allocate hotel inventory if the room type or quantity changed.
      if (
        resource.resourceType === "ROOM_TYPE" &&
        existingAllocation &&
        (existingAllocation.roomTypeId !== resource.resourceId ||
          existingAllocation.rooms !== resource.quantity)
      ) {
        await deallocateRooms(
          existingAllocation.roomTypeId,
          existingAllocation.rooms,
          tx
        );
        if (resource.resourceId) {
          await allocateRooms(resource.resourceId, resource.quantity, tx);
        }
      }

      const data: Prisma.BookingUpdateInput = {
        ...(body.eventDate !== undefined && { eventDate: newEventDate }),
        ...(body.eventTime !== undefined && { eventTime: body.eventTime }),
        ...(body.guestCount !== undefined && { guestCount: newGuestCount }),
        ...(body.specialRequests !== undefined && {
          specialRequests: body.specialRequests,
        }),
        ...(newPricing && {
          baseAmount: newPricing.baseAmount,
          discountAmount: newPricing.discountAmount,
          taxAmount: newPricing.taxAmount,
          platformFee: newPricing.platformFee,
          totalAmount: newPricing.totalAmount,
        }),
      };

      const result = await tx.booking.update({
        where: { id: booking.id },
        data,
      });

      // Update / create the primary customization row.
      if (body.customizations !== undefined) {
        const primary = ((booking as any).bookingServices ?? []).find(
          (bs: { serviceId: string }) => bs.serviceId === service.id
        );
        if (primary) {
          await tx.bookingService.update({
            where: { id: primary.id },
            data: {
              customizations: body.customizations as Prisma.InputJsonValue,
              amount: newPricing ? newPricing.baseAmount : primary.amount,
            },
          });
        } else {
          await tx.bookingService.create({
            data: {
              bookingId: booking.id,
              serviceId: service.id,
              serviceName: service.name,
              amount: newPricing ? newPricing.baseAmount : Number(booking.baseAmount),
              customizations: body.customizations as Prisma.InputJsonValue,
            },
          });
        }
      }

      // Regenerate milestones when the total changed (no paid milestones exist).
      if (newPricing) {
        await tx.paymentMilestone.deleteMany({ where: { bookingId: booking.id } });
        await tx.paymentMilestone.createMany({
          data: milestoneRows(
            booking.id,
            newPricing.totalAmount,
            newEventDate,
            service.serviceType
          ),
        });
      }

      await recordHistory(tx, {
        userId: req.user!.id,
        bookingId: booking.id,
        action: "BOOKING_MODIFIED",
        oldValues: {
          eventDate: booking.eventDate,
          guestCount: booking.guestCount,
          totalAmount: Number(booking.totalAmount),
        },
        newValues: {
          eventDate: newEventDate,
          guestCount: newGuestCount,
          totalAmount: newPricing
            ? newPricing.totalAmount
            : Number(booking.totalAmount),
        },
      });

      // Notify the vendor of the modification (Req 5.8).
      await notifyUser(tx, (booking as any).vendor.userId, {
        type: "BOOKING_MODIFIED",
        title: "Booking modified",
        message: `Booking ${booking.bookingNumber} was modified by the customer.`,
        data: { bookingId: booking.id },
      });

      return result;
    });

    const full = await prisma.booking.findUnique({
      where: { id: updated.id },
      include: bookingDetailInclude,
    });

    res.json({
      success: true,
      message: "Booking modified successfully",
      data: { ...full, ...(newPricing ? { pricingBreakdown: newPricing } : {}) },
    });
  })
);

// ============================================================================
// SHARED: reservation release
// ============================================================================

/**
 * Release the inventory / date reserved by a booking: restore hotel room
 * inventory and remove any booking-driven availability blocks. Runs inside the
 * caller's transaction.
 */
async function releaseReservation(
  tx: Prisma.TransactionClient,
  booking: {
    id: string;
    resourceTypeHint?: string;
    bookingServices?: { customizations: Prisma.JsonValue | null }[];
  }
): Promise<void> {
  // Restore hotel inventory when a room allocation was recorded.
  const allocation = extractRoomAllocation(booking.bookingServices ?? []);
  if (allocation) {
    await deallocateRooms(allocation.roomTypeId, allocation.rooms, tx);
  }
  // Remove booking-driven availability blocks (halls / whole-service events).
  await tx.availabilityBlock.deleteMany({ where: { bookingId: booking.id } });
}

export default router;
