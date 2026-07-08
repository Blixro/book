import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createFoodMenuSchema,
  updateFoodMenuSchema,
} from "../validators/foodMenu";
import { NotFoundError, ForbiddenError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

// Food menu routes are mounted under /services/:id/food-menus, so we need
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
 * Used to gate all mutating food-menu operations to the owning vendor.
 */
async function getOwnedServiceOrThrow(serviceId: string, vendorId?: string) {
  if (!vendorId) {
    throw new ForbiddenError("Vendor profile required to manage food menus");
  }
  const service = await getServiceOrThrow(serviceId);
  if (service.vendorId !== vendorId) {
    throw new ForbiddenError("You do not have access to this service");
  }
  return service;
}

/**
 * Build the Prisma data payload from a validated create body. The
 * categories (nested categories -> items) and liveCounters blobs are
 * persisted as JSON, while perPlatePrice maps to a Decimal column.
 */
function buildCreateData(
  serviceId: string,
  body: any
): Prisma.FoodMenuCreateInput {
  return {
    service: { connect: { id: serviceId } },
    name: body.name,
    menuType: body.menuType,
    categories: body.categories,
    liveCounters: body.liveCounters ?? [],
    perPlatePrice: new Prisma.Decimal(body.perPlatePrice),
    minimumOrder: body.minimumOrder ?? null,
    photos: body.photos ?? [],
  };
}

// ============================================
// LIST / READ ENDPOINTS (public)
// ============================================

/**
 * GET /services/:id/food-menus
 * List all food menus for a service.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    await getServiceOrThrow(serviceId);

    const foodMenus = await prisma.foodMenu.findMany({
      where: { serviceId },
      orderBy: { createdAt: "asc" },
    });

    res.json({ success: true, data: foodMenus });
  })
);

/**
 * GET /services/:id/food-menus/:menuId
 * Get a single food menu with full configuration.
 */
router.get(
  "/:menuId",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const menuId = String(req.params.menuId);

    const foodMenu = await prisma.foodMenu.findUnique({
      where: { id: menuId },
    });

    if (!foodMenu || foodMenu.serviceId !== serviceId) {
      throw new NotFoundError("Food menu not found");
    }

    res.json({ success: true, data: foodMenu });
  })
);

// ============================================
// VENDOR MUTATION ENDPOINTS (owning vendor only)
// ============================================

/**
 * POST /services/:id/food-menus
 * Create a new food menu with nested categories -> items, live counters,
 * per-plate pricing and minimum order quantity (owning Vendor only).
 */
router.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(createFoodMenuSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const foodMenu = await prisma.foodMenu.create({
      data: buildCreateData(serviceId, req.body),
    });

    res.status(201).json({
      success: true,
      message: "Food menu created successfully",
      data: foodMenu,
    });
  })
);

/**
 * PUT /services/:id/food-menus/:menuId
 * Update an existing food menu (owning Vendor only).
 */
router.put(
  "/:menuId",
  authenticate,
  authorize("VENDOR"),
  validate(updateFoodMenuSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const menuId = String(req.params.menuId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.foodMenu.findUnique({
      where: { id: menuId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Food menu not found");
    }

    const body = req.body;

    const data: Prisma.FoodMenuUpdateInput = {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.menuType !== undefined && { menuType: body.menuType }),
      ...(body.categories !== undefined && { categories: body.categories }),
      ...(body.liveCounters !== undefined && {
        liveCounters: body.liveCounters ?? [],
      }),
      ...(body.perPlatePrice !== undefined && {
        perPlatePrice: new Prisma.Decimal(body.perPlatePrice),
      }),
      ...(body.minimumOrder !== undefined && {
        minimumOrder: body.minimumOrder ?? null,
      }),
      ...(body.photos !== undefined && { photos: body.photos }),
    };

    const foodMenu = await prisma.foodMenu.update({
      where: { id: menuId },
      data,
    });

    res.json({
      success: true,
      message: "Food menu updated successfully",
      data: foodMenu,
    });
  })
);

/**
 * DELETE /services/:id/food-menus/:menuId
 * Permanently delete a food menu (owning Vendor only).
 */
router.delete(
  "/:menuId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const menuId = String(req.params.menuId);
    await getOwnedServiceOrThrow(serviceId, req.user?.vendorId);

    const existing = await prisma.foodMenu.findUnique({
      where: { id: menuId },
    });
    if (!existing || existing.serviceId !== serviceId) {
      throw new NotFoundError("Food menu not found");
    }

    await prisma.foodMenu.delete({ where: { id: menuId } });

    res.json({
      success: true,
      message: "Food menu deleted successfully",
      data: { id: menuId },
    });
  })
);

export default router;
