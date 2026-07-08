import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createRoomTypeSchema,
  updateRoomTypeSchema,
  occupancySchema,
  setAvailabilitySchema,
  setPackagesSchema,
  roomPricingSchema,
  quoteRequestSchema,
} from "../validators/roomType";
import {
  normalizePricingConfig,
  quoteStay,
} from "../services/roomPricing.service";
import {
  normalizePackages,
  listApplicablePackages,
  pricePackages,
} from "../services/roomPackages.service";
import {
  AppError,
  NotFoundError,
  ForbiddenError,
  ConflictError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

// Room type routes are mounted under /services/:id/room-types, so we need
// access to the parent `:id` (service id) route param.
const router = Router({ mergeParams: true });

// ============================================
// HELPERS
// ============================================

/**
 * Load a service and ensure it exists. Used by both read and write paths.
 */
async function getServiceOrThrow(serviceId: string) {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
  });
  if (!service) {
    throw new NotFoundError("Service not found");
  }
  return service;
}

/**
 * Load a service and verify it belongs to the authenticated vendor.
 * Used to gate all mutating room-type operations to the owning vendor.
 */
async function getOwnedServiceOrThrow(serviceId: string, vendorId?: string) {
  if (!vendorId) {
    throw new ForbiddenError("Vendor profile required to manage room types");
  }
  const service = await getServiceOrThrow(serviceId);
  if (service.vendorId !== vendorId) {
    throw new ForbiddenError("You do not have access to this service");
  }
  return service;
}

/**
 * Build the Prisma data payload from a validated create body.
 * `availableRooms` defaults to `totalRooms` when not supplied.
 */
function buildCreateData(serviceId: string, body: any): Prisma.RoomTypeCreateInput {
  return {
    service: { connect: { id: serviceId } },
    name: body.name,
    code: body.code,
    description: body.description ?? null,
    roomSize: body.roomSize ?? null,
    floor: body.floor ?? [],
    view: body.view ?? null,
    smoking: body.smoking ?? false,
    bedConfig: body.bedConfig,
    bathroom: body.bathroom,
    amenities: body.amenities,
    photos: body.photos ?? [],
    virtualTour: body.virtualTour ?? Prisma.JsonNull,
    pricing: body.pricing ?? {},
    occupancy: body.occupancy ?? {},
    totalRooms: body.totalRooms,
    availableRooms:
      body.availableRooms !== undefined ? body.availableRooms : body.totalRooms,
    roomNumbers: body.roomNumbers ?? [],
    cancellationPolicy: body.cancellationPolicy ?? Prisma.JsonNull,
    houseRules: body.houseRules ?? Prisma.JsonNull,
    packages: body.packages ?? Prisma.JsonNull,
  };
}

/**
 * Load a room type, verify it belongs to the given service, and that the
 * service is owned by the authenticated vendor. Returns the room type.
 */
async function getOwnedRoomTypeOrThrow(
  serviceId: string,
  roomTypeId: string,
  vendorId?: string
) {
  await getOwnedServiceOrThrow(serviceId, vendorId);
  const roomType = await prisma.roomType.findUnique({
    where: { id: roomTypeId },
  });
  if (!roomType || roomType.serviceId !== serviceId) {
    throw new NotFoundError("Room type not found");
  }
  return roomType;
}

// ============================================
// INVENTORY HELPERS (exported for the booking engine)
// ============================================

/**
 * Prisma client or interactive transaction client. When the booking engine
 * allocates rooms it passes its own transaction client so the inventory
 * decrement participates in the same atomic unit as the booking insert.
 */
type RoomInventoryClient = typeof prisma | Prisma.TransactionClient;

/**
 * Atomically allocate `qty` rooms of a room type by decrementing its
 * `availableRooms` counter. Used by the booking engine when a booking is
 * created. Throws if the room type does not exist or there is insufficient
 * availability. The read + update run inside a transaction so concurrent
 * allocations cannot oversell inventory.
 *
 * When an existing transaction `client` is supplied the work runs on that
 * client (joining the caller's transaction); otherwise a dedicated
 * transaction is opened.
 */
export async function allocateRooms(
  roomTypeId: string,
  qty: number,
  client?: RoomInventoryClient
) {
  const id = String(roomTypeId);
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new AppError("Allocation quantity must be a positive integer", 400);
  }

  const run = async (tx: Prisma.TransactionClient | typeof prisma) => {
    const roomType = await tx.roomType.findUnique({ where: { id } });
    if (!roomType) {
      throw new NotFoundError("Room type not found");
    }
    if (roomType.availableRooms < qty) {
      throw new ConflictError(
        `Insufficient availability: only ${roomType.availableRooms} room(s) available`
      );
    }
    return tx.roomType.update({
      where: { id },
      data: { availableRooms: { decrement: qty } },
    });
  };

  return client ? run(client) : prisma.$transaction(run);
}

/**
 * Atomically deallocate `qty` rooms of a room type by incrementing its
 * `availableRooms` counter (e.g. on cancellation). The counter is clamped so
 * it never exceeds `totalRooms`. Runs inside a transaction for consistency, or
 * joins the supplied transaction `client` when one is provided.
 */
export async function deallocateRooms(
  roomTypeId: string,
  qty: number,
  client?: RoomInventoryClient
) {
  const id = String(roomTypeId);
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new AppError("Deallocation quantity must be a positive integer", 400);
  }

  const run = async (tx: Prisma.TransactionClient | typeof prisma) => {
    const roomType = await tx.roomType.findUnique({ where: { id } });
    if (!roomType) {
      throw new NotFoundError("Room type not found");
    }
    const nextAvailable = Math.min(
      roomType.availableRooms + qty,
      roomType.totalRooms
    );
    return tx.roomType.update({
      where: { id },
      data: { availableRooms: nextAvailable },
    });
  };

  return client ? run(client) : prisma.$transaction(run);
}

// ============================================
// LIST / READ ENDPOINTS (public)
// ============================================

/**
 * GET /services/:id/room-types
 * List all room types for a service.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    await getServiceOrThrow(serviceId);

    const roomTypes = await prisma.roomType.findMany({
      where: { serviceId },
      orderBy: { createdAt: "asc" },
    });

    res.json({ success: true, data: roomTypes });
  })
);

/**
 * GET /services/:id/room-types/:roomTypeId
 * Get a single room type with full configuration.
 */
router.get(
  "/:roomTypeId",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);

    const roomType = await prisma.roomType.findUnique({
      where: { id: roomTypeId },
    });

    if (!roomType || roomType.serviceId !== serviceId) {
      throw new NotFoundError("Room type not found");
    }

    res.json({ success: true, data: roomType });
  })
);

// ============================================
// VENDOR MUTATION ENDPOINTS (owning vendor only)
// ============================================

/**
 * POST /services/:id/room-types
 * Create a new room type with full configuration (owning Vendor only).
 */
router.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(createRoomTypeSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    // Enforce unique room-type code per service (matches @@unique([serviceId, code]))
    const existing = await prisma.roomType.findFirst({
      where: { serviceId, code: req.body.code },
    });
    if (existing) {
      throw new ConflictError(
        `A room type with code "${req.body.code}" already exists for this service`
      );
    }

    const roomType = await prisma.roomType.create({
      data: buildCreateData(serviceId, req.body),
    });

    res.status(201).json({
      success: true,
      message: "Room type created successfully",
      data: roomType,
    });
  })
);

/**
 * PUT /services/:id/room-types/:roomTypeId
 * Update an existing room type (owning Vendor only).
 */
router.put(
  "/:roomTypeId",
  authenticate,
  authorize("VENDOR"),
  validate(updateRoomTypeSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.roomType.findUnique({
      where: { id: roomTypeId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Room type not found");
    }

    const body = req.body;

    // If code is being changed, ensure it stays unique within the service.
    if (body.code !== undefined && body.code !== existing.code) {
      const codeClash = await prisma.roomType.findFirst({
        where: { serviceId, code: body.code, id: { not: roomTypeId } },
      });
      if (codeClash) {
        throw new ConflictError(
          `A room type with code "${body.code}" already exists for this service`
        );
      }
    }

    // Cross-field guard against partial updates that violate inventory rules.
    const nextTotal =
      body.totalRooms !== undefined ? body.totalRooms : existing.totalRooms;
    const nextAvailable =
      body.availableRooms !== undefined
        ? body.availableRooms
        : existing.availableRooms;
    if (nextAvailable > nextTotal) {
      throw new AppError("Available rooms cannot exceed total rooms", 400);
    }

    const data: Prisma.RoomTypeUpdateInput = {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.code !== undefined && { code: body.code }),
      ...(body.description !== undefined && {
        description: body.description ?? null,
      }),
      ...(body.roomSize !== undefined && { roomSize: body.roomSize ?? null }),
      ...(body.floor !== undefined && { floor: body.floor }),
      ...(body.view !== undefined && { view: body.view ?? null }),
      ...(body.smoking !== undefined && { smoking: body.smoking }),
      ...(body.bedConfig !== undefined && { bedConfig: body.bedConfig }),
      ...(body.bathroom !== undefined && { bathroom: body.bathroom }),
      ...(body.amenities !== undefined && { amenities: body.amenities }),
      ...(body.photos !== undefined && { photos: body.photos }),
      ...(body.virtualTour !== undefined && {
        virtualTour: body.virtualTour ?? Prisma.JsonNull,
      }),
      ...(body.pricing !== undefined && { pricing: body.pricing }),
      ...(body.occupancy !== undefined && { occupancy: body.occupancy }),
      ...(body.cancellationPolicy !== undefined && {
        cancellationPolicy: body.cancellationPolicy ?? Prisma.JsonNull,
      }),
      ...(body.houseRules !== undefined && {
        houseRules: body.houseRules ?? Prisma.JsonNull,
      }),
      ...(body.packages !== undefined && {
        packages: body.packages ?? Prisma.JsonNull,
      }),
      ...(body.totalRooms !== undefined && { totalRooms: body.totalRooms }),
      ...(body.availableRooms !== undefined && {
        availableRooms: body.availableRooms,
      }),
      ...(body.roomNumbers !== undefined && { roomNumbers: body.roomNumbers }),
    };

    const roomType = await prisma.roomType.update({
      where: { id: roomTypeId },
      data,
    });

    res.json({
      success: true,
      message: "Room type updated successfully",
      data: roomType,
    });
  })
);

/**
 * PUT /services/:id/room-types/:roomTypeId/occupancy
 * Set / replace the occupancy rules for a room type (owning Vendor only).
 * Stores min/standard/max occupancy and adult/children caps in the
 * `occupancy` JSON column.
 */
router.put(
  "/:roomTypeId/occupancy",
  authenticate,
  authorize("VENDOR"),
  validate(occupancySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);
    await getOwnedRoomTypeOrThrow(serviceId, roomTypeId, req.user?.vendorId);

    const roomType = await prisma.roomType.update({
      where: { id: roomTypeId },
      data: { occupancy: req.body },
    });

    res.json({
      success: true,
      message: "Occupancy rules updated successfully",
      data: roomType,
    });
  })
);

/**
 * PUT /services/:id/room-types/:roomTypeId/pricing
 * Set / replace the advanced pricing configuration for a room type
 * (owning Vendor only).
 *
 * Stores the validated, fully-typed pricing config (base/weekend/holiday
 * rates, seasonal rules, dynamic pricing rules, extra charges and GST/tax
 * configuration) in the `pricing` JSON column. The stored shape is consumed
 * by the pricing engine (services/roomPricing.service.ts) when generating
 * quotes.
 */
router.put(
  "/:roomTypeId/pricing",
  authenticate,
  authorize("VENDOR"),
  validate(roomPricingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);
    await getOwnedRoomTypeOrThrow(serviceId, roomTypeId, req.user?.vendorId);

    // Coerced Date instances from Zod are persisted as ISO strings in JSON.
    const roomType = await prisma.roomType.update({
      where: { id: roomTypeId },
      data: { pricing: req.body as Prisma.InputJsonValue },
    });

    res.json({
      success: true,
      message: "Room pricing updated successfully",
      data: roomType,
    });
  })
);

/**
 * POST /services/:id/room-types/:roomTypeId/quote
 * Compute an itemised price quote for a prospective stay (public).
 *
 * Runs the configured pricing through the pricing engine: per-night rates
 * (base/weekend/holiday + seasonal + dynamic), extra charges, GST (slab based
 * on per-night tariff) and other taxes, returning a full breakdown and the
 * grand total for the requested number of rooms.
 */
router.post(
  "/:roomTypeId/quote",
  validate(quoteRequestSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);

    const roomType = await prisma.roomType.findUnique({
      where: { id: roomTypeId },
    });
    if (!roomType || roomType.serviceId !== serviceId) {
      throw new NotFoundError("Room type not found");
    }

    const config = normalizePricingConfig(roomType.pricing);
    if (!config.basePrice || config.basePrice <= 0) {
      throw new AppError(
        "This room type does not have pricing configured yet",
        409
      );
    }

    const { checkIn, checkOut, guests, rooms, bookingDate, occupancyPercent } =
      req.body as {
        checkIn: Date;
        checkOut: Date;
        guests: number;
        rooms: number;
        bookingDate?: Date;
        occupancyPercent?: number;
      };

    // Guard the requested room count against current inventory.
    if (rooms > roomType.availableRooms) {
      throw new ConflictError(
        `Only ${roomType.availableRooms} room(s) available for this room type`
      );
    }

    let quote;
    try {
      quote = quoteStay({
        config,
        checkIn,
        checkOut,
        guests,
        rooms,
        bookingDate,
        occupancyPercent,
      });
    } catch (err) {
      throw new AppError(
        err instanceof Error ? err.message : "Failed to compute quote",
        400
      );
    }

    res.json({
      success: true,
      message: "Quote computed successfully",
      data: {
        roomTypeId,
        roomTypeName: roomType.name,
        ...quote,
      },
    });
  })
);

/**
 * PUT /services/:id/room-types/:roomTypeId/availability
 * Manage inventory for a room type (owning Vendor only).
 *
 * Supports any combination of:
 *  - updating `totalRooms` / `availableRooms`
 *  - replacing the set of blocked-date ranges (availability blocking),
 *    stored as `AvailabilityBlock` rows with resourceType = "ROOM_TYPE"
 *    and resourceId = roomTypeId.
 *
 * The inventory counts and block replacement are applied inside a single
 * transaction so the operation is atomic.
 */
router.put(
  "/:roomTypeId/availability",
  authenticate,
  authorize("VENDOR"),
  validate(setAvailabilitySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);
    const existing = await getOwnedRoomTypeOrThrow(
      serviceId,
      roomTypeId,
      req.user?.vendorId
    );

    const body = req.body as {
      totalRooms?: number;
      availableRooms?: number;
      blockedDates?: { startDate: Date; endDate: Date; reason?: string | null }[];
    };

    // Cross-field guard: the resulting available count must not exceed the
    // resulting total count, accounting for partial updates.
    const nextTotal =
      body.totalRooms !== undefined ? body.totalRooms : existing.totalRooms;
    const nextAvailable =
      body.availableRooms !== undefined
        ? body.availableRooms
        : existing.availableRooms;
    if (nextAvailable > nextTotal) {
      throw new AppError("Available rooms cannot exceed total rooms", 400);
    }

    const userId = req.user?.id;
    if (!userId) {
      throw new ForbiddenError("Authentication required");
    }

    const roomType = await prisma.$transaction(async (tx) => {
      const inventoryData: Prisma.RoomTypeUpdateInput = {
        ...(body.totalRooms !== undefined && { totalRooms: body.totalRooms }),
        ...(body.availableRooms !== undefined && {
          availableRooms: body.availableRooms,
        }),
      };

      const updated =
        Object.keys(inventoryData).length > 0
          ? await tx.roomType.update({
              where: { id: roomTypeId },
              data: inventoryData,
            })
          : existing;

      if (body.blockedDates !== undefined) {
        // Replace the existing block set for this room type.
        await tx.availabilityBlock.deleteMany({
          where: { resourceType: "ROOM_TYPE", resourceId: roomTypeId },
        });
        if (body.blockedDates.length > 0) {
          await tx.availabilityBlock.createMany({
            data: body.blockedDates.map((b) => ({
              serviceId,
              resourceType: "ROOM_TYPE",
              resourceId: roomTypeId,
              startDate: b.startDate,
              endDate: b.endDate,
              reason: b.reason ?? null,
              createdBy: userId,
            })),
          });
        }
      }

      return updated;
    });

    const blockedDates = await prisma.availabilityBlock.findMany({
      where: { resourceType: "ROOM_TYPE", resourceId: roomTypeId },
      orderBy: { startDate: "asc" },
    });

    res.json({
      success: true,
      message: "Availability updated successfully",
      data: { roomType, blockedDates },
    });
  })
);

/**
 * GET /services/:id/room-types/:roomTypeId/packages
 * List the configured packages for a room type with resolved per-night
 * pricing (public).
 *
 * Each package's effective per-night tariff is resolved against the room's
 * base nightly rate (absolute price or base + delta) and annotated with the
 * difference vs the bare room rate and a standard meal-plan description.
 *
 * Optional query params:
 *  - `date` (YYYY-MM-DD): when supplied, only packages applicable on that
 *    date (active, within validity window and matching any day restriction)
 *    are returned.
 *  - `includeInactive=true`: include inactive packages (ignored when `date`
 *    is supplied, since applicability already excludes inactive packages).
 */
router.get(
  "/:roomTypeId/packages",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);

    const roomType = await prisma.roomType.findUnique({
      where: { id: roomTypeId },
    });
    if (!roomType || roomType.serviceId !== serviceId) {
      throw new NotFoundError("Room type not found");
    }

    // Base nightly rate used to resolve relative (delta) package pricing.
    const pricingConfig = normalizePricingConfig(roomType.pricing);
    const baseRate = pricingConfig.basePrice;

    let packages = normalizePackages(roomType.packages);

    const dateParam = req.query.date;
    if (typeof dateParam === "string" && dateParam.length > 0) {
      const date = new Date(dateParam);
      if (Number.isNaN(date.getTime())) {
        throw new AppError("Invalid date query parameter", 400);
      }
      packages = listApplicablePackages(packages, date);
    } else if (req.query.includeInactive !== "true") {
      packages = packages.filter((p) => p.active);
    }

    const data = pricePackages(packages, baseRate);

    res.json({
      success: true,
      data,
      meta: { roomTypeId, roomTypeName: roomType.name, baseRate },
    });
  })
);

/**
 * PUT /services/:id/room-types/:roomTypeId/packages
 * Set / replace the packages array for a room type (owning Vendor only).
 *
 * Stores the validated package list in the `packages` JSON column. Supports
 * meal-plan packages (EP/CP/MAP/AP), weekend packages and special offers,
 * each with a name, meal plan, inclusions, pricing (absolute or delta) and
 * an optional validity window.
 */
router.put(
  "/:roomTypeId/packages",
  authenticate,
  authorize("VENDOR"),
  validate(setPackagesSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);
    await getOwnedRoomTypeOrThrow(serviceId, roomTypeId, req.user?.vendorId);

    const roomType = await prisma.roomType.update({
      where: { id: roomTypeId },
      data: { packages: req.body.packages as Prisma.InputJsonValue },
    });

    res.json({
      success: true,
      message: "Room packages updated successfully",
      data: roomType,
    });
  })
);

/**
 * DELETE /services/:id/room-types/:roomTypeId
 * Permanently delete a room type (owning Vendor only).
 */
router.delete(
  "/:roomTypeId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const roomTypeId = String(req.params.roomTypeId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.roomType.findUnique({
      where: { id: roomTypeId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Room type not found");
    }

    await prisma.roomType.delete({ where: { id: roomTypeId } });

    res.json({
      success: true,
      message: "Room type deleted successfully",
      data: { id: roomTypeId },
    });
  })
);

export default router;
