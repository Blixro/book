import { Router, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  NotFoundError,
  ForbiddenError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  checkAvailability,
  toUtcMidnight,
  endOfUtcDay,
  type BookingResourceType,
} from "../services/bookingValidation.service";
import {
  createBlockSchema,
  blockIdParamSchema,
  serviceIdParamSchema,
  calendarQuerySchema,
  listBlocksQuerySchema,
  checkAvailabilitySchema,
} from "../validators/availability";

// ============================================================================
// AVAILABILITY ROUTES  (Task 48 — Req 6.1 – 6.2)
// ----------------------------------------------------------------------------
// Mounted at /availability. Vendor-facing calendar + block management built on
// top of the shared booking-validation/conflict engine
// (services/bookingValidation.service.ts):
//
//   • 48.1  GET  /availability/services/:serviceId/calendar — date-specific +
//            recurring blocks, blocked dates with reasons, and booked dates.
//   • 48.2  POST /availability/block + DELETE — vendors block dates (e.g.
//            maintenance) at service / hall / room-type granularity, with
//            optional time-slot bounds and weekly recurrence. (Confirmed
//            bookings are auto-blocked by the booking engine.)
//   • 48.3  POST /availability/check — conflict detection (overlapping bookings
//            on the same resource + buffer time) before confirmation.
//
// RECURRING BLOCKS are stored as AvailabilityBlock rows with
// resourceType = "RECURRING_WEEKLY" and resourceId = the weekday (0–6); the
// block's [startDate,endDate] bounds the recurrence's active window. The
// calendar expands them per-day so they never pollute the date-overlap query
// used by the standard booking conflict engine.
// ============================================================================

const router = Router();

const RECURRING_TYPE = "RECURRING_WEEKLY";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Resolve the authenticated vendor id or 403. */
function requireVendorId(req: AuthRequest): string {
  const vendorId = req.user?.vendorId;
  if (!vendorId) throw new ForbiddenError("A vendor profile is required");
  return vendorId;
}

/**
 * Load a service and assert the caller owns it (or is an admin). Returns the
 * service. Used by all vendor-facing block/calendar operations.
 */
async function loadOwnedService(req: AuthRequest, serviceId: string) {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    select: { id: true, name: true, vendorId: true, serviceType: true },
  });
  if (!service) throw new NotFoundError("Service not found");

  const isAdmin = req.user!.role === "ADMIN" || req.user!.role === "SUB_ADMIN";
  if (!isAdmin && service.vendorId !== req.user!.vendorId) {
    throw new ForbiddenError("You can only manage availability for your own services");
  }
  return service;
}

/** ISO date (YYYY-MM-DD) for a Date in UTC. */
function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// ============================================================================
// 48.2  CREATE A BLOCK — POST /availability/block
// ============================================================================

/**
 * POST /availability/block
 * Block a date / date-range (or a repeating weekday) for a service or a
 * specific hall / room type, optionally limited to a time slot. Vendors use
 * this for maintenance, private events, or any manual unavailability.
 */
router.post(
  "/block",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validate(createBlockSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as {
      serviceId: string;
      resourceType: BookingResourceType;
      resourceId?: string;
      kind: "DATE" | "RECURRING_WEEKLY";
      startDate: Date;
      endDate?: Date;
      weekday?: number;
      startTime?: string;
      endTime?: string;
      reason?: string;
    };

    const service = await loadOwnedService(req, body.serviceId);

    let block;
    if (body.kind === RECURRING_TYPE) {
      // Recurring weekly block: store the weekday in resourceId, bound by the
      // active window [startDate, endDate ?? +1 year].
      const start = toUtcMidnight(body.startDate);
      const end = body.endDate
        ? toUtcMidnight(body.endDate)
        : new Date(start.getTime() + 365 * MS_PER_DAY);

      block = await prisma.availabilityBlock.create({
        data: {
          serviceId: service.id,
          resourceType: RECURRING_TYPE,
          resourceId: String(body.weekday),
          startDate: start,
          endDate: end,
          startTime: body.startTime ?? null,
          endTime: body.endTime ?? null,
          reason: body.reason ?? "Recurring weekly block",
          createdBy: req.user!.id,
        },
      });
    } else {
      const start = toUtcMidnight(body.startDate);
      const end = toUtcMidnight(body.endDate ?? body.startDate);
      block = await prisma.availabilityBlock.create({
        data: {
          serviceId: service.id,
          resourceType: body.resourceType,
          resourceId: body.resourceId ?? null,
          startDate: start,
          endDate: end,
          startTime: body.startTime ?? null,
          endTime: body.endTime ?? null,
          reason: body.reason ?? "Blocked by vendor",
          createdBy: req.user!.id,
        },
      });
    }

    res.status(201).json({
      success: true,
      message: "Availability block created",
      data: block,
    });
  })
);

// ============================================================================
// 48.2  REMOVE A BLOCK — DELETE /availability/block/:id
// ============================================================================

/**
 * DELETE /availability/block/:id
 * Remove a manual block. Booking-driven blocks (those linked to a booking) can
 * only be cleared by cancelling the underlying booking, so they are protected
 * here.
 */
router.delete(
  "/block/:id",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validateRequest({ params: blockIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const blockId = String(req.params.id);
    const block = await prisma.availabilityBlock.findUnique({
      where: { id: blockId },
      include: { service: { select: { vendorId: true } } },
    });
    if (!block) throw new NotFoundError("Block not found");

    const isAdmin = req.user!.role === "ADMIN" || req.user!.role === "SUB_ADMIN";
    if (!isAdmin && block.service.vendorId !== req.user!.vendorId) {
      throw new ForbiddenError("You can only remove your own blocks");
    }
    if (block.bookingId) {
      throw new ForbiddenError(
        "This date is blocked by a confirmed booking and cannot be unblocked manually. Cancel the booking instead."
      );
    }

    await prisma.availabilityBlock.delete({ where: { id: blockId } });
    res.json({ success: true, message: "Block removed" });
  })
);

// ============================================================================
// 48.2  LIST BLOCKS — GET /availability/blocks
// ============================================================================

/**
 * GET /availability/blocks
 * The authenticated vendor's blocks (optionally filtered to one service).
 */
router.get(
  "/blocks",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ query: listBlocksQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const { serviceId, page, limit } = req.query as unknown as {
      serviceId?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.AvailabilityBlockWhereInput = {
      service: { vendorId },
    };
    if (serviceId) where.serviceId = serviceId;

    const skip = (page - 1) * limit;
    const [total, blocks] = await Promise.all([
      prisma.availabilityBlock.count({ where }),
      prisma.availabilityBlock.findMany({
        where,
        include: { service: { select: { id: true, name: true } } },
        orderBy: { startDate: "asc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: blocks,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

// ============================================================================
// 48.1  AVAILABILITY CALENDAR — GET /availability/services/:serviceId/calendar
// ============================================================================

/**
 * GET /availability/services/:serviceId/calendar?from&to
 * A day-by-day calendar for a service across [from, to]. Each day reports
 * whether it is blocked (manual date block, expanded recurring weekly block, or
 * a booking-driven block) and lists the active bookings + the reasons a day is
 * unavailable. Used by the vendor calendar UI and the customer booking flow.
 */
router.get(
  "/services/:serviceId/calendar",
  authenticate,
  validateRequest({ params: serviceIdParamSchema, query: calendarQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.serviceId);
    const { from, to, resourceType, resourceId } = req.query as unknown as {
      from: Date;
      to: Date;
      resourceType?: BookingResourceType;
      resourceId?: string;
    };

    const service = await prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true, name: true, serviceType: true, vendorId: true },
    });
    if (!service) throw new NotFoundError("Service not found");

    const rangeStart = toUtcMidnight(from);
    const rangeEnd = toUtcMidnight(to);

    // Fetch all date blocks overlapping the window for the target resource.
    const dateBlocks = await prisma.availabilityBlock.findMany({
      where: {
        serviceId,
        resourceType: { not: RECURRING_TYPE },
        ...(resourceType ? { resourceType } : {}),
        ...(resourceId ? { resourceId } : {}),
        startDate: { lte: rangeEnd },
        endDate: { gte: rangeStart },
      },
      orderBy: { startDate: "asc" },
    });

    // Recurring weekly blocks active anywhere in the window.
    const recurringBlocks = await prisma.availabilityBlock.findMany({
      where: {
        serviceId,
        resourceType: RECURRING_TYPE,
        startDate: { lte: rangeEnd },
        endDate: { gte: rangeStart },
      },
    });

    // Active bookings within the window (occupy the date for exclusive resources).
    const bookings = await prisma.booking.findMany({
      where: {
        serviceId,
        status: { in: ["PENDING", "CONFIRMED", "IN_PROGRESS"] },
        eventDate: { gte: rangeStart, lt: endOfUtcDay(rangeEnd) },
      },
      select: {
        id: true,
        bookingNumber: true,
        status: true,
        eventDate: true,
        eventTime: true,
      },
    });

    // Index bookings by ISO date.
    const bookingsByDate = new Map<string, typeof bookings>();
    for (const b of bookings) {
      const key = isoDate(toUtcMidnight(b.eventDate));
      const arr = bookingsByDate.get(key) ?? [];
      arr.push(b);
      bookingsByDate.set(key, arr);
    }

    // Walk each day in [from, to] and assemble its availability snapshot.
    const days: Array<{
      date: string;
      blocked: boolean;
      reasons: string[];
      blocks: Array<{ id: string; reason: string | null; startTime: string | null; endTime: string | null; recurring: boolean }>;
      bookings: Array<{ id: string; bookingNumber: string; status: string; eventTime: string | null }>;
    }> = [];

    for (
      let t = rangeStart.getTime();
      t <= rangeEnd.getTime();
      t += MS_PER_DAY
    ) {
      const day = new Date(t);
      const key = isoDate(day);
      const weekday = day.getUTCDay();
      const reasons: string[] = [];
      const dayBlocks: typeof days[number]["blocks"] = [];

      // Date-specific blocks covering this day.
      for (const blk of dateBlocks) {
        if (
          toUtcMidnight(blk.startDate).getTime() <= t &&
          toUtcMidnight(blk.endDate).getTime() >= t
        ) {
          dayBlocks.push({
            id: blk.id,
            reason: blk.reason,
            startTime: blk.startTime,
            endTime: blk.endTime,
            recurring: false,
          });
          if (blk.reason) reasons.push(blk.reason);
        }
      }

      // Recurring weekly blocks matching this weekday and within their window.
      for (const blk of recurringBlocks) {
        if (
          Number(blk.resourceId) === weekday &&
          toUtcMidnight(blk.startDate).getTime() <= t &&
          toUtcMidnight(blk.endDate).getTime() >= t
        ) {
          dayBlocks.push({
            id: blk.id,
            reason: blk.reason,
            startTime: blk.startTime,
            endTime: blk.endTime,
            recurring: true,
          });
          if (blk.reason) reasons.push(blk.reason);
        }
      }

      const dayBookings = (bookingsByDate.get(key) ?? []).map((b) => ({
        id: b.id,
        bookingNumber: b.bookingNumber,
        status: b.status,
        eventTime: b.eventTime,
      }));
      if (dayBookings.length > 0) {
        reasons.push(`Booked (${dayBookings.map((b) => b.bookingNumber).join(", ")})`);
      }

      // A day is "blocked" if it has a full-day block (no time bounds) or any
      // active booking. Time-bounded blocks are surfaced but don't mark the
      // whole day unavailable.
      const fullDayBlock = dayBlocks.some((b) => !b.startTime && !b.endTime);
      days.push({
        date: key,
        blocked: fullDayBlock || dayBookings.length > 0,
        reasons,
        blocks: dayBlocks,
        bookings: dayBookings,
      });
    }

    res.json({
      success: true,
      data: {
        service: { id: service.id, name: service.name, serviceType: service.serviceType },
        range: { from: isoDate(rangeStart), to: isoDate(rangeEnd) },
        days,
      },
    });
  })
);

// ============================================================================
// 48.3  CONFLICT DETECTION — POST /availability/check
// ============================================================================

/**
 * POST /availability/check
 * Check whether a resource is available for a requested date / range before a
 * booking is confirmed. Wraps the shared conflict engine (overlapping bookings
 * on the same resource + manual blocks) and additionally applies an optional
 * BUFFER (turnaround) window and evaluates recurring weekly blocks for the
 * requested dates.
 */
router.post(
  "/check",
  authenticate,
  validate(checkAvailabilitySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as {
      serviceId: string;
      resourceType: BookingResourceType;
      resourceId?: string;
      startDate: Date;
      endDate?: Date;
      quantity: number;
      bufferDays: number;
      excludeBookingId?: string;
    };

    const service = await prisma.service.findUnique({
      where: { id: body.serviceId },
      select: { id: true, serviceType: true },
    });
    if (!service) throw new NotFoundError("Service not found");

    // Pad the requested range by the buffer (turnaround) on both sides so a
    // back-to-back booking that violates the buffer is reported as a conflict.
    const start = toUtcMidnight(body.startDate);
    const end = toUtcMidnight(body.endDate ?? body.startDate);
    const paddedStart = new Date(start.getTime() - body.bufferDays * MS_PER_DAY);
    const paddedEnd = new Date(end.getTime() + body.bufferDays * MS_PER_DAY);

    const result = await checkAvailability(prisma, {
      serviceId: body.serviceId,
      serviceType: service.serviceType,
      startDate: paddedStart,
      endDate: paddedEnd,
      resourceType: body.resourceType,
      resourceId: body.resourceId ?? null,
      quantity: body.quantity,
      excludeBookingId: body.excludeBookingId ?? null,
    });

    // Evaluate recurring weekly blocks for each requested day.
    const recurring = await prisma.availabilityBlock.findMany({
      where: {
        serviceId: body.serviceId,
        resourceType: RECURRING_TYPE,
        startDate: { lte: end },
        endDate: { gte: start },
      },
    });
    const recurringHits: string[] = [];
    for (let t = start.getTime(); t <= end.getTime(); t += MS_PER_DAY) {
      const day = new Date(t);
      for (const blk of recurring) {
        if (
          Number(blk.resourceId) === day.getUTCDay() &&
          toUtcMidnight(blk.startDate).getTime() <= t &&
          toUtcMidnight(blk.endDate).getTime() >= t
        ) {
          recurringHits.push(
            `${isoDate(day)} is a recurring blocked day${blk.reason ? ` (${blk.reason})` : ""}`
          );
        }
      }
    }

    const reasons = [...result.reasons, ...recurringHits];
    const available = result.available && recurringHits.length === 0;

    res.json({
      success: true,
      data: {
        available,
        resourceType: result.resourceType,
        resourceId: result.resourceId,
        availableUnits: result.availableUnits,
        bufferDays: body.bufferDays,
        conflicts: result.conflicts,
        recurringConflicts: recurringHits,
        reasons,
      },
    });
  })
);

export default router;
