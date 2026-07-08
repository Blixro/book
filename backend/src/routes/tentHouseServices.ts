import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  tentHouseConfigSchema,
  tentTypeSchema,
  updateTentTypeSchema,
  tentInventoryItemSchema,
  updateTentInventoryItemSchema,
  tentCustomPackageSchema,
  updateTentCustomPackageSchema,
} from "../validators/tentHouseService";
import { NotFoundError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  getServiceOrThrow,
  getOwnedServiceOfType,
  normalizeConfigObject,
} from "../utils/serviceConfig";

// Tent house configuration routes are mounted under
// /services/:id/tent-config and gate mutations to the owning
// TENT_HOUSE-type service.
const router = Router({ mergeParams: true });

// ============================================
// TYPES (persisted shapes — include generated ids)
// ============================================

interface TentType {
  id: string;
  name: string;
  type: string;
  description: string | null;
  capacity: { minimum: number; maximum: number };
  areaSqFt: number | null;
  price: number;
  photos: string[];
}

interface TentInventoryItem {
  id: string;
  name: string;
  category: string;
  totalQuantity: number;
  unitPrice: number;
  unit: string | null;
  description: string | null;
}

interface TentCustomPackage {
  id: string;
  name: string;
  description: string | null;
  guestCapacity: number | null;
  inclusions: string[];
  price: number;
}

interface TentHouseConfig {
  tentTypes: TentType[];
  inventory: TentInventoryItem[];
  customPackages: TentCustomPackage[];
  updatedAt: string;
}

const SERVICE_TYPE = "TENT_HOUSE" as const;

// ============================================
// HELPERS
// ============================================

function emptyConfig(): TentHouseConfig {
  return {
    tentTypes: [],
    inventory: [],
    customPackages: [],
    updatedAt: new Date().toISOString(),
  };
}

function normalize(raw: unknown): TentHouseConfig {
  const cfg = normalizeConfigObject<Partial<TentHouseConfig>>(raw);
  if (!cfg) return emptyConfig();
  return {
    tentTypes: Array.isArray(cfg.tentTypes) ? cfg.tentTypes : [],
    inventory: Array.isArray(cfg.inventory) ? cfg.inventory : [],
    customPackages: Array.isArray(cfg.customPackages)
      ? cfg.customPackages
      : [],
    updatedAt: cfg.updatedAt ?? new Date().toISOString(),
  };
}

async function save(serviceId: string, config: TentHouseConfig) {
  config.updatedAt = new Date().toISOString();
  await prisma.service.update({
    where: { id: serviceId },
    data: { tentHouseConfig: config as unknown as Prisma.InputJsonValue },
  });
}

// ============================================
// CONFIG READ / REPLACE
// ============================================

/**
 * GET /services/:id/tent-config
 * Read the full tent house configuration (public). Returns null when not set.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getServiceOrThrow(serviceId);
    const config = normalizeConfigObject<TentHouseConfig>(
      service.tentHouseConfig
    );
    res.json({ success: true, data: config });
  })
);

/**
 * PUT /services/:id/tent-config
 * Set / replace the entire tent house configuration (owning Vendor only).
 */
router.put(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(tentHouseConfigSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const body = req.body as {
      tentTypes: Array<Omit<TentType, "id">>;
      inventory: Array<Omit<TentInventoryItem, "id">>;
      customPackages: Array<Omit<TentCustomPackage, "id">>;
    };

    const config: TentHouseConfig = {
      tentTypes: body.tentTypes.map((t) => ({ id: randomUUID(), ...t })),
      inventory: body.inventory.map((i) => ({ id: randomUUID(), ...i })),
      customPackages: body.customPackages.map((p) => ({
        id: randomUUID(),
        ...p,
      })),
      updatedAt: new Date().toISOString(),
    };

    await save(service.id, config);

    res.json({
      success: true,
      message: "Tent house configuration updated successfully",
      data: config,
    });
  })
);

// ============================================
// TENT TYPE COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/tent-config/tent-types
 * Add a single tent type (owning Vendor only).
 */
router.post(
  "/tent-types",
  authenticate,
  authorize("VENDOR"),
  validate(tentTypeSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    const tent: TentType = {
      id: randomUUID(),
      ...(req.body as Omit<TentType, "id">),
    };
    config.tentTypes.push(tent);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "Tent type added successfully",
      data: tent,
    });
  })
);

/**
 * PUT /services/:id/tent-config/tent-types/:tentTypeId
 * Update a single tent type (owning Vendor only).
 */
router.put(
  "/tent-types/:tentTypeId",
  authenticate,
  authorize("VENDOR"),
  validate(updateTentTypeSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const tentTypeId = String(req.params.tentTypeId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    const index = config.tentTypes.findIndex((t) => t.id === tentTypeId);
    if (index === -1) {
      throw new NotFoundError("Tent type not found");
    }

    config.tentTypes[index] = {
      ...config.tentTypes[index],
      ...(req.body as Partial<TentType>),
      id: tentTypeId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "Tent type updated successfully",
      data: config.tentTypes[index],
    });
  })
);

/**
 * DELETE /services/:id/tent-config/tent-types/:tentTypeId
 * Remove a tent type (owning Vendor only).
 */
router.delete(
  "/tent-types/:tentTypeId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const tentTypeId = String(req.params.tentTypeId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    if (!config.tentTypes.some((t) => t.id === tentTypeId)) {
      throw new NotFoundError("Tent type not found");
    }
    config.tentTypes = config.tentTypes.filter((t) => t.id !== tentTypeId);
    await save(service.id, config);

    res.json({
      success: true,
      message: "Tent type deleted successfully",
      data: { id: tentTypeId },
    });
  })
);

// ============================================
// INVENTORY COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/tent-config/inventory
 * Add a single inventory item (owning Vendor only).
 */
router.post(
  "/inventory",
  authenticate,
  authorize("VENDOR"),
  validate(tentInventoryItemSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    const item: TentInventoryItem = {
      id: randomUUID(),
      ...(req.body as Omit<TentInventoryItem, "id">),
    };
    config.inventory.push(item);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "Inventory item added successfully",
      data: item,
    });
  })
);

/**
 * PUT /services/:id/tent-config/inventory/:itemId
 * Update a single inventory item (owning Vendor only).
 */
router.put(
  "/inventory/:itemId",
  authenticate,
  authorize("VENDOR"),
  validate(updateTentInventoryItemSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const itemId = String(req.params.itemId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    const index = config.inventory.findIndex((i) => i.id === itemId);
    if (index === -1) {
      throw new NotFoundError("Inventory item not found");
    }

    config.inventory[index] = {
      ...config.inventory[index],
      ...(req.body as Partial<TentInventoryItem>),
      id: itemId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "Inventory item updated successfully",
      data: config.inventory[index],
    });
  })
);

/**
 * DELETE /services/:id/tent-config/inventory/:itemId
 * Remove an inventory item (owning Vendor only).
 */
router.delete(
  "/inventory/:itemId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const itemId = String(req.params.itemId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    if (!config.inventory.some((i) => i.id === itemId)) {
      throw new NotFoundError("Inventory item not found");
    }
    config.inventory = config.inventory.filter((i) => i.id !== itemId);
    await save(service.id, config);

    res.json({
      success: true,
      message: "Inventory item deleted successfully",
      data: { id: itemId },
    });
  })
);

// ============================================
// CUSTOM PACKAGE COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/tent-config/custom-packages
 * Create a custom package combining tents + inventory (owning Vendor only).
 */
router.post(
  "/custom-packages",
  authenticate,
  authorize("VENDOR"),
  validate(tentCustomPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    const pkg: TentCustomPackage = {
      id: randomUUID(),
      ...(req.body as Omit<TentCustomPackage, "id">),
    };
    config.customPackages.push(pkg);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "Custom package created successfully",
      data: pkg,
    });
  })
);

/**
 * PUT /services/:id/tent-config/custom-packages/:packageId
 * Update a custom package (owning Vendor only).
 */
router.put(
  "/custom-packages/:packageId",
  authenticate,
  authorize("VENDOR"),
  validate(updateTentCustomPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const packageId = String(req.params.packageId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    const index = config.customPackages.findIndex((p) => p.id === packageId);
    if (index === -1) {
      throw new NotFoundError("Custom package not found");
    }

    config.customPackages[index] = {
      ...config.customPackages[index],
      ...(req.body as Partial<TentCustomPackage>),
      id: packageId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "Custom package updated successfully",
      data: config.customPackages[index],
    });
  })
);

/**
 * DELETE /services/:id/tent-config/custom-packages/:packageId
 * Remove a custom package (owning Vendor only).
 */
router.delete(
  "/custom-packages/:packageId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const packageId = String(req.params.packageId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.tentHouseConfig);
    if (!config.customPackages.some((p) => p.id === packageId)) {
      throw new NotFoundError("Custom package not found");
    }
    config.customPackages = config.customPackages.filter(
      (p) => p.id !== packageId
    );
    await save(service.id, config);

    res.json({
      success: true,
      message: "Custom package deleted successfully",
      data: { id: packageId },
    });
  })
);

export default router;
