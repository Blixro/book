import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  cateringConfigSchema,
  cateringMenuSchema,
  updateCateringMenuSchema,
  cateringLiveCounterSchema,
  updateCateringLiveCounterSchema,
  cateringBeveragePackageSchema,
  updateCateringBeveragePackageSchema,
} from "../validators/cateringService";
import { NotFoundError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  getServiceOrThrow,
  getOwnedServiceOfType,
  normalizeConfigObject,
} from "../utils/serviceConfig";

// Catering configuration routes are mounted under
// /services/:id/catering-config and gate mutations to the owning
// CATERING-type service.
const router = Router({ mergeParams: true });

// ============================================
// TYPES (persisted shapes — include generated ids)
// ============================================

interface CateringMenu {
  id: string;
  name: string;
  type: string;
  categories: Array<{
    name: string;
    items: Array<Record<string, unknown>>;
  }>;
  perPlatePrice: number;
  minimumOrder: number;
  photos: string[];
}

interface CateringLiveCounter {
  id: string;
  name: string;
  items: string[];
  price: number;
  staffRequired: number;
  minimumOrder?: number;
}

interface CateringBeveragePackage {
  id: string;
  name: string;
  type: string;
  items: string[];
  pricePerGuest: number;
}

interface CateringConfig {
  menus: CateringMenu[];
  liveCounters: CateringLiveCounter[];
  beveragePackages: CateringBeveragePackage[];
  cuisines: string[];
  dietaryOptions: string[];
  updatedAt: string;
}

const SERVICE_TYPE = "CATERING" as const;

// ============================================
// HELPERS
// ============================================

function emptyConfig(): CateringConfig {
  return {
    menus: [],
    liveCounters: [],
    beveragePackages: [],
    cuisines: [],
    dietaryOptions: [],
    updatedAt: new Date().toISOString(),
  };
}

function normalize(raw: unknown): CateringConfig {
  const cfg = normalizeConfigObject<Partial<CateringConfig>>(raw);
  if (!cfg) return emptyConfig();
  return {
    menus: Array.isArray(cfg.menus) ? cfg.menus : [],
    liveCounters: Array.isArray(cfg.liveCounters) ? cfg.liveCounters : [],
    beveragePackages: Array.isArray(cfg.beveragePackages)
      ? cfg.beveragePackages
      : [],
    cuisines: Array.isArray(cfg.cuisines) ? cfg.cuisines : [],
    dietaryOptions: Array.isArray(cfg.dietaryOptions) ? cfg.dietaryOptions : [],
    updatedAt: cfg.updatedAt ?? new Date().toISOString(),
  };
}

async function save(serviceId: string, config: CateringConfig) {
  config.updatedAt = new Date().toISOString();
  await prisma.service.update({
    where: { id: serviceId },
    data: { cateringConfig: config as unknown as Prisma.InputJsonValue },
  });
}

// ============================================
// CONFIG READ / REPLACE
// ============================================

/**
 * GET /services/:id/catering-config
 * Read the full catering configuration (public). Returns null when not set.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getServiceOrThrow(serviceId);
    const config = normalizeConfigObject<CateringConfig>(
      service.cateringConfig
    );
    res.json({ success: true, data: config });
  })
);

/**
 * PUT /services/:id/catering-config
 * Set / replace the entire catering configuration (owning Vendor only).
 */
router.put(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(cateringConfigSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const body = req.body as {
      menus: Array<Omit<CateringMenu, "id">>;
      liveCounters: Array<Omit<CateringLiveCounter, "id">>;
      beveragePackages: Array<Omit<CateringBeveragePackage, "id">>;
      cuisines: string[];
      dietaryOptions: string[];
    };

    const config: CateringConfig = {
      menus: body.menus.map((m) => ({ id: randomUUID(), ...m })),
      liveCounters: body.liveCounters.map((c) => ({ id: randomUUID(), ...c })),
      beveragePackages: body.beveragePackages.map((b) => ({
        id: randomUUID(),
        ...b,
      })),
      cuisines: body.cuisines ?? [],
      dietaryOptions: body.dietaryOptions ?? [],
      updatedAt: new Date().toISOString(),
    };

    await save(service.id, config);

    res.json({
      success: true,
      message: "Catering configuration updated successfully",
      data: config,
    });
  })
);

// ============================================
// MENU COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/catering-config/menus
 * Add a single per-plate menu (owning Vendor only).
 */
router.post(
  "/menus",
  authenticate,
  authorize("VENDOR"),
  validate(cateringMenuSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.cateringConfig);
    const menu: CateringMenu = {
      id: randomUUID(),
      ...(req.body as Omit<CateringMenu, "id">),
    };
    config.menus.push(menu);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "Catering menu added successfully",
      data: menu,
    });
  })
);

/**
 * PUT /services/:id/catering-config/menus/:menuId
 * Update a single per-plate menu (owning Vendor only).
 */
router.put(
  "/menus/:menuId",
  authenticate,
  authorize("VENDOR"),
  validate(updateCateringMenuSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const menuId = String(req.params.menuId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.cateringConfig);
    const index = config.menus.findIndex((m) => m.id === menuId);
    if (index === -1) {
      throw new NotFoundError("Catering menu not found");
    }

    config.menus[index] = {
      ...config.menus[index],
      ...(req.body as Partial<CateringMenu>),
      id: menuId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "Catering menu updated successfully",
      data: config.menus[index],
    });
  })
);

/**
 * DELETE /services/:id/catering-config/menus/:menuId
 * Remove a per-plate menu (owning Vendor only).
 */
router.delete(
  "/menus/:menuId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const menuId = String(req.params.menuId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.cateringConfig);
    if (!config.menus.some((m) => m.id === menuId)) {
      throw new NotFoundError("Catering menu not found");
    }
    config.menus = config.menus.filter((m) => m.id !== menuId);
    await save(service.id, config);

    res.json({
      success: true,
      message: "Catering menu deleted successfully",
      data: { id: menuId },
    });
  })
);

// ============================================
// LIVE COUNTER COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/catering-config/live-counters
 * Add a live cooking counter (owning Vendor only).
 */
router.post(
  "/live-counters",
  authenticate,
  authorize("VENDOR"),
  validate(cateringLiveCounterSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.cateringConfig);
    const counter: CateringLiveCounter = {
      id: randomUUID(),
      ...(req.body as Omit<CateringLiveCounter, "id">),
    };
    config.liveCounters.push(counter);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "Live counter added successfully",
      data: counter,
    });
  })
);

/**
 * PUT /services/:id/catering-config/live-counters/:counterId
 * Update a live cooking counter (owning Vendor only).
 */
router.put(
  "/live-counters/:counterId",
  authenticate,
  authorize("VENDOR"),
  validate(updateCateringLiveCounterSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const counterId = String(req.params.counterId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.cateringConfig);
    const index = config.liveCounters.findIndex((c) => c.id === counterId);
    if (index === -1) {
      throw new NotFoundError("Live counter not found");
    }

    config.liveCounters[index] = {
      ...config.liveCounters[index],
      ...(req.body as Partial<CateringLiveCounter>),
      id: counterId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "Live counter updated successfully",
      data: config.liveCounters[index],
    });
  })
);

/**
 * DELETE /services/:id/catering-config/live-counters/:counterId
 * Remove a live cooking counter (owning Vendor only).
 */
router.delete(
  "/live-counters/:counterId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const counterId = String(req.params.counterId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.cateringConfig);
    if (!config.liveCounters.some((c) => c.id === counterId)) {
      throw new NotFoundError("Live counter not found");
    }
    config.liveCounters = config.liveCounters.filter(
      (c) => c.id !== counterId
    );
    await save(service.id, config);

    res.json({
      success: true,
      message: "Live counter deleted successfully",
      data: { id: counterId },
    });
  })
);

// ============================================
// BEVERAGE PACKAGE COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/catering-config/beverage-packages
 * Add a beverage package (owning Vendor only).
 */
router.post(
  "/beverage-packages",
  authenticate,
  authorize("VENDOR"),
  validate(cateringBeveragePackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.cateringConfig);
    const pkg: CateringBeveragePackage = {
      id: randomUUID(),
      ...(req.body as Omit<CateringBeveragePackage, "id">),
    };
    config.beveragePackages.push(pkg);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "Beverage package added successfully",
      data: pkg,
    });
  })
);

/**
 * PUT /services/:id/catering-config/beverage-packages/:packageId
 * Update a beverage package (owning Vendor only).
 */
router.put(
  "/beverage-packages/:packageId",
  authenticate,
  authorize("VENDOR"),
  validate(updateCateringBeveragePackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const packageId = String(req.params.packageId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.cateringConfig);
    const index = config.beveragePackages.findIndex((b) => b.id === packageId);
    if (index === -1) {
      throw new NotFoundError("Beverage package not found");
    }

    config.beveragePackages[index] = {
      ...config.beveragePackages[index],
      ...(req.body as Partial<CateringBeveragePackage>),
      id: packageId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "Beverage package updated successfully",
      data: config.beveragePackages[index],
    });
  })
);

/**
 * DELETE /services/:id/catering-config/beverage-packages/:packageId
 * Remove a beverage package (owning Vendor only).
 */
router.delete(
  "/beverage-packages/:packageId",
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

    const config = normalize(service.cateringConfig);
    if (!config.beveragePackages.some((b) => b.id === packageId)) {
      throw new NotFoundError("Beverage package not found");
    }
    config.beveragePackages = config.beveragePackages.filter(
      (b) => b.id !== packageId
    );
    await save(service.id, config);

    res.json({
      success: true,
      message: "Beverage package deleted successfully",
      data: { id: packageId },
    });
  })
);

export default router;
