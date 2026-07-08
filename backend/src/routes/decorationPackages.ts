import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createDecorationPackageSchema,
  updateDecorationPackageSchema,
} from "../validators/decorationPackage";
import { NotFoundError, ForbiddenError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

// Decoration package routes are mounted under
// /services/:id/decoration-packages, so we need access to the parent `:id`
// (service id) route param.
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
 * Used to gate all mutating decoration-package operations to the owner.
 */
async function getOwnedServiceOrThrow(serviceId: string, vendorId?: string) {
  if (!vendorId) {
    throw new ForbiddenError(
      "Vendor profile required to manage decoration packages"
    );
  }
  const service = await getServiceOrThrow(serviceId);
  if (service.vendorId !== vendorId) {
    throw new ForbiddenError("You do not have access to this service");
  }
  return service;
}

/**
 * Build the Prisma data payload from a validated create body. The inclusions
 * list maps to a String[] column, photos to a JSON column and price to a
 * Decimal column. setupTime stores the setup requirement in minutes.
 */
function buildCreateData(
  serviceId: string,
  body: any
): Prisma.DecorationPackageCreateInput {
  return {
    service: { connect: { id: serviceId } },
    name: body.name,
    tier: body.tier,
    description: body.description ?? null,
    inclusions: body.inclusions ?? [],
    price: new Prisma.Decimal(body.price),
    photos: body.photos ?? [],
    setupTime: body.setupTime ?? null,
  };
}

// ============================================
// LIST / READ ENDPOINTS (public)
// ============================================

/**
 * GET /services/:id/decoration-packages
 * List all decoration packages for a service.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    await getServiceOrThrow(serviceId);

    const decorationPackages = await prisma.decorationPackage.findMany({
      where: { serviceId },
      orderBy: { createdAt: "asc" },
    });

    res.json({ success: true, data: decorationPackages });
  })
);

/**
 * GET /services/:id/decoration-packages/:packageId
 * Get a single decoration package with full configuration.
 */
router.get(
  "/:packageId",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const packageId = String(req.params.packageId);

    const decorationPackage = await prisma.decorationPackage.findUnique({
      where: { id: packageId },
    });

    if (!decorationPackage || decorationPackage.serviceId !== serviceId) {
      throw new NotFoundError("Decoration package not found");
    }

    res.json({ success: true, data: decorationPackage });
  })
);

// ============================================
// VENDOR MUTATION ENDPOINTS (owning vendor only)
// ============================================

/**
 * POST /services/:id/decoration-packages
 * Create a new decoration package with a tier (BASIC/STANDARD/PREMIUM/LUXURY),
 * inclusions (flowers, lighting, stage setup, entry gate, etc.), price, setup
 * time and multiple photos (owning Vendor only).
 */
router.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(createDecorationPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const decorationPackage = await prisma.decorationPackage.create({
      data: buildCreateData(serviceId, req.body),
    });

    res.status(201).json({
      success: true,
      message: "Decoration package created successfully",
      data: decorationPackage,
    });
  })
);

/**
 * PUT /services/:id/decoration-packages/:packageId
 * Update an existing decoration package (owning Vendor only).
 */
router.put(
  "/:packageId",
  authenticate,
  authorize("VENDOR"),
  validate(updateDecorationPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const packageId = String(req.params.packageId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.decorationPackage.findUnique({
      where: { id: packageId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Decoration package not found");
    }

    const body = req.body;

    const data: Prisma.DecorationPackageUpdateInput = {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.tier !== undefined && { tier: body.tier }),
      ...(body.description !== undefined && {
        description: body.description ?? null,
      }),
      ...(body.inclusions !== undefined && { inclusions: body.inclusions }),
      ...(body.price !== undefined && {
        price: new Prisma.Decimal(body.price),
      }),
      ...(body.photos !== undefined && { photos: body.photos }),
      ...(body.setupTime !== undefined && {
        setupTime: body.setupTime ?? null,
      }),
    };

    const decorationPackage = await prisma.decorationPackage.update({
      where: { id: packageId },
      data,
    });

    res.json({
      success: true,
      message: "Decoration package updated successfully",
      data: decorationPackage,
    });
  })
);

/**
 * DELETE /services/:id/decoration-packages/:packageId
 * Permanently delete a decoration package (owning Vendor only).
 */
router.delete(
  "/:packageId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const packageId = String(req.params.packageId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.decorationPackage.findUnique({
      where: { id: packageId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Decoration package not found");
    }

    await prisma.decorationPackage.delete({ where: { id: packageId } });

    res.json({
      success: true,
      message: "Decoration package deleted successfully",
      data: { id: packageId },
    });
  })
);

export default router;
