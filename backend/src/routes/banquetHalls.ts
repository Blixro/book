import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createBanquetHallSchema,
  updateBanquetHallSchema,
  banquetPoliciesSchema,
  banquetPricingSchema,
  seatingLayoutsSchema,
} from "../validators/banquetHall";
import { NotFoundError, ForbiddenError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

// Banquet hall routes are mounted under /services/:id/banquet-halls, so we
// need access to the parent `:id` (service id) route param.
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
 * Used to gate all mutating banquet-hall operations to the owning vendor.
 */
async function getOwnedServiceOrThrow(serviceId: string, vendorId?: string) {
  if (!vendorId) {
    throw new ForbiddenError("Vendor profile required to manage banquet halls");
  }
  const service = await getServiceOrThrow(serviceId);
  if (service.vendorId !== vendorId) {
    throw new ForbiddenError("You do not have access to this service");
  }
  return service;
}

/**
 * Merge a list of floor plans into the virtual tours array, tagging each
 * floor plan with type "FLOOR_PLAN". The BanquetHall model stores both
 * 360 tours and floor plans within the single `virtualTours` JSON column.
 */
function mergeVirtualTours(virtualTours: any[] = [], floorPlans: any[] = []) {
  const taggedFloorPlans = floorPlans.map((plan) => ({
    ...plan,
    type: plan?.type ?? "FLOOR_PLAN",
  }));
  return [...virtualTours, ...taggedFloorPlans];
}

/**
 * Build the Prisma data payload from a validated create body.
 */
function buildCreateData(
  serviceId: string,
  body: any
): Prisma.BanquetHallCreateInput {
  return {
    service: { connect: { id: serviceId } },
    name: body.name,
    hallType: body.hallType,
    capacity: body.capacity,
    dimensions: body.dimensions,
    features: body.features ?? Prisma.JsonNull,
    photos: body.photos ?? [],
    virtualTours: mergeVirtualTours(body.virtualTours, body.floorPlans),
    pricing: body.pricing ?? {},
    seatingLayouts: body.seatingLayouts ?? Prisma.JsonNull,
    policies: body.policies ?? Prisma.JsonNull,
  };
}

// ============================================
// LIST / READ ENDPOINTS (public)
// ============================================

/**
 * GET /services/:id/banquet-halls
 * List all banquet halls for a service.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    await getServiceOrThrow(serviceId);

    const banquetHalls = await prisma.banquetHall.findMany({
      where: { serviceId },
      orderBy: { createdAt: "asc" },
    });

    res.json({ success: true, data: banquetHalls });
  })
);

/**
 * GET /services/:id/banquet-halls/:hallId
 * Get a single banquet hall with full configuration.
 */
router.get(
  "/:hallId",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const hallId = String(req.params.hallId);

    const hall = await prisma.banquetHall.findUnique({
      where: { id: hallId },
    });

    if (!hall || hall.serviceId !== serviceId) {
      throw new NotFoundError("Banquet hall not found");
    }

    res.json({ success: true, data: hall });
  })
);

// ============================================
// VENDOR MUTATION ENDPOINTS (owning vendor only)
// ============================================

/**
 * POST /services/:id/banquet-halls
 * Create a new banquet hall with full configuration (owning Vendor only).
 */
router.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(createBanquetHallSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const banquetHall = await prisma.banquetHall.create({
      data: buildCreateData(serviceId, req.body),
    });

    res.status(201).json({
      success: true,
      message: "Banquet hall created successfully",
      data: banquetHall,
    });
  })
);

/**
 * PUT /services/:id/banquet-halls/:hallId
 * Update an existing banquet hall (owning Vendor only).
 */
router.put(
  "/:hallId",
  authenticate,
  authorize("VENDOR"),
  validate(updateBanquetHallSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const hallId = String(req.params.hallId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.banquetHall.findUnique({
      where: { id: hallId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Banquet hall not found");
    }

    const body = req.body;

    // When either virtualTours or floorPlans is supplied, recompute the
    // combined virtualTours JSON column.
    const virtualToursProvided =
      body.virtualTours !== undefined || body.floorPlans !== undefined;
    const mergedVirtualTours = virtualToursProvided
      ? mergeVirtualTours(
          body.virtualTours ??
            (Array.isArray(existing.virtualTours)
              ? (existing.virtualTours as any[])
              : []),
          body.floorPlans ?? []
        )
      : undefined;

    const data: Prisma.BanquetHallUpdateInput = {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.hallType !== undefined && { hallType: body.hallType }),
      ...(body.capacity !== undefined && { capacity: body.capacity }),
      ...(body.dimensions !== undefined && { dimensions: body.dimensions }),
      ...(body.features !== undefined && {
        features: body.features ?? Prisma.JsonNull,
      }),
      ...(body.photos !== undefined && { photos: body.photos }),
      ...(mergedVirtualTours !== undefined && {
        virtualTours: mergedVirtualTours,
      }),
      ...(body.pricing !== undefined && { pricing: body.pricing }),
      ...(body.seatingLayouts !== undefined && {
        seatingLayouts: body.seatingLayouts ?? Prisma.JsonNull,
      }),
      ...(body.policies !== undefined && {
        policies: body.policies ?? Prisma.JsonNull,
      }),
    };

    const banquetHall = await prisma.banquetHall.update({
      where: { id: hallId },
      data,
    });

    res.json({
      success: true,
      message: "Banquet hall updated successfully",
      data: banquetHall,
    });
  })
);

/**
 * PUT /services/:id/banquet-halls/:hallId/policies
 * Set the banquet policies blob for a hall (owning Vendor only).
 *
 * Stores the venue policies in the BanquetHall `policies` JSON column:
 * outside catering/decoration, alcohol, DJ + time limit, firecrackers,
 * minimum notice / advance booking windows, same-day availability and
 * any additional free-form notes.
 */
router.put(
  "/:hallId/policies",
  authenticate,
  authorize("VENDOR"),
  validate(banquetPoliciesSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const hallId = String(req.params.hallId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.banquetHall.findUnique({
      where: { id: hallId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Banquet hall not found");
    }

    const banquetHall = await prisma.banquetHall.update({
      where: { id: hallId },
      data: { policies: req.body as Prisma.InputJsonValue },
    });

    res.json({
      success: true,
      message: "Banquet hall policies updated successfully",
      data: banquetHall,
    });
  })
);

/**
 * PUT /services/:id/banquet-halls/:hallId/pricing
 * Set the banquet pricing blob for a hall (owning Vendor only).
 *
 * Stores the pricing configuration in the BanquetHall `pricing` JSON
 * column: the pricing model (PER_PLATE / HALL_RENT / FULL_PACKAGE) and its
 * associated rates, time-slot-based pricing (morning / evening / full day),
 * the buffer time (minutes) between bookings and any additional charges
 * (DJ, extra hours, decorations).
 */
router.put(
  "/:hallId/pricing",
  authenticate,
  authorize("VENDOR"),
  validate(banquetPricingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const hallId = String(req.params.hallId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.banquetHall.findUnique({
      where: { id: hallId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Banquet hall not found");
    }

    const banquetHall = await prisma.banquetHall.update({
      where: { id: hallId },
      data: { pricing: req.body as Prisma.InputJsonValue },
    });

    res.json({
      success: true,
      message: "Banquet hall pricing updated successfully",
      data: banquetHall,
    });
  })
);

/**
 * PUT /services/:id/banquet-halls/:hallId/seating-layouts
 * Set the seating layout options for a hall (owning Vendor only).
 *
 * Stores the seating layouts in the BanquetHall `seatingLayouts` JSON
 * column as an array (matching the design SeatingLayout[] shape). Each
 * layout carries a type (CLUSTER / ROUND_TABLE / THEATRE / U_SHAPE /
 * CLASSROOM), a per-layout guest capacity and an optional uploaded layout
 * diagram. The request body wraps the array in a `layouts` field; the
 * array itself is persisted.
 */
router.put(
  "/:hallId/seating-layouts",
  authenticate,
  authorize("VENDOR"),
  validate(seatingLayoutsSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const hallId = String(req.params.hallId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.banquetHall.findUnique({
      where: { id: hallId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Banquet hall not found");
    }

    const banquetHall = await prisma.banquetHall.update({
      where: { id: hallId },
      data: { seatingLayouts: req.body.layouts as Prisma.InputJsonValue },
    });

    res.json({
      success: true,
      message: "Banquet hall seating layouts updated successfully",
      data: banquetHall,
    });
  })
);

/**
 * DELETE /services/:id/banquet-halls/:hallId
 * Permanently delete a banquet hall (owning Vendor only).
 */
router.delete(
  "/:hallId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const hallId = String(req.params.hallId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.banquetHall.findUnique({
      where: { id: hallId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Banquet hall not found");
    }

    await prisma.banquetHall.delete({ where: { id: hallId } });

    res.json({
      success: true,
      message: "Banquet hall deleted successfully",
      data: { id: hallId },
    });
  })
);

export default router;
