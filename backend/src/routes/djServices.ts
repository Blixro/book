import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  djConfigSchema,
  djPackageSchema,
  updateDjPackageSchema,
} from "../validators/djService";
import { NotFoundError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  getServiceOrThrow,
  getOwnedServiceOfType,
  normalizeConfigObject,
} from "../utils/serviceConfig";

// DJ / music configuration routes are mounted under /services/:id/dj-config
// and gate mutations to the owning DJ_MUSIC-type service.
const router = Router({ mergeParams: true });

// ============================================
// TYPES (persisted shapes — include generated ids)
// ============================================

interface DjEquipment {
  id: string;
  name: string;
  category: string;
  quantity: number;
  specification: string | null;
}

interface DjPackage {
  id: string;
  name: string;
  description: string | null;
  durationHours: number;
  price: number;
  inclusions: string[];
  genres: string[];
}

interface DjConfig {
  equipment: DjEquipment[];
  genres: string[];
  packages: DjPackage[];
  hourlyRate: number | null;
  minimumHours: number | null;
  updatedAt: string;
}

const SERVICE_TYPE = "DJ_MUSIC" as const;

// ============================================
// HELPERS
// ============================================

function emptyConfig(): DjConfig {
  return {
    equipment: [],
    genres: [],
    packages: [],
    hourlyRate: null,
    minimumHours: null,
    updatedAt: new Date().toISOString(),
  };
}

function normalize(raw: unknown): DjConfig {
  const cfg = normalizeConfigObject<Partial<DjConfig>>(raw);
  if (!cfg) return emptyConfig();
  return {
    equipment: Array.isArray(cfg.equipment) ? cfg.equipment : [],
    genres: Array.isArray(cfg.genres) ? cfg.genres : [],
    packages: Array.isArray(cfg.packages) ? cfg.packages : [],
    hourlyRate: typeof cfg.hourlyRate === "number" ? cfg.hourlyRate : null,
    minimumHours:
      typeof cfg.minimumHours === "number" ? cfg.minimumHours : null,
    updatedAt: cfg.updatedAt ?? new Date().toISOString(),
  };
}

async function save(serviceId: string, config: DjConfig) {
  config.updatedAt = new Date().toISOString();
  await prisma.service.update({
    where: { id: serviceId },
    data: { djConfig: config as unknown as Prisma.InputJsonValue },
  });
}

// ============================================
// CONFIG READ / REPLACE
// ============================================

/**
 * GET /services/:id/dj-config
 * Read the full DJ configuration (public). Returns null when not set.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getServiceOrThrow(serviceId);
    const config = normalizeConfigObject<DjConfig>(service.djConfig);
    res.json({ success: true, data: config });
  })
);

/**
 * PUT /services/:id/dj-config
 * Set / replace the entire DJ configuration (owning Vendor only).
 */
router.put(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(djConfigSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const body = req.body as {
      equipment: Array<Omit<DjEquipment, "id">>;
      genres: string[];
      packages: Array<Omit<DjPackage, "id">>;
      hourlyRate?: number | null;
      minimumHours?: number;
    };

    const config: DjConfig = {
      equipment: body.equipment.map((e) => ({ id: randomUUID(), ...e })),
      genres: body.genres ?? [],
      packages: body.packages.map((p) => ({ id: randomUUID(), ...p })),
      hourlyRate: body.hourlyRate ?? null,
      minimumHours: body.minimumHours ?? null,
      updatedAt: new Date().toISOString(),
    };

    await save(service.id, config);

    res.json({
      success: true,
      message: "DJ configuration updated successfully",
      data: config,
    });
  })
);

// ============================================
// PACKAGE COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/dj-config/packages
 * Add a single DJ package (owning Vendor only).
 */
router.post(
  "/packages",
  authenticate,
  authorize("VENDOR"),
  validate(djPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.djConfig);
    const pkg: DjPackage = {
      id: randomUUID(),
      ...(req.body as Omit<DjPackage, "id">),
    };
    config.packages.push(pkg);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "DJ package added successfully",
      data: pkg,
    });
  })
);

/**
 * PUT /services/:id/dj-config/packages/:packageId
 * Update a single DJ package (owning Vendor only).
 */
router.put(
  "/packages/:packageId",
  authenticate,
  authorize("VENDOR"),
  validate(updateDjPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const packageId = String(req.params.packageId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.djConfig);
    const index = config.packages.findIndex((p) => p.id === packageId);
    if (index === -1) {
      throw new NotFoundError("DJ package not found");
    }

    config.packages[index] = {
      ...config.packages[index],
      ...(req.body as Partial<DjPackage>),
      id: packageId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "DJ package updated successfully",
      data: config.packages[index],
    });
  })
);

/**
 * DELETE /services/:id/dj-config/packages/:packageId
 * Remove a DJ package (owning Vendor only).
 */
router.delete(
  "/packages/:packageId",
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

    const config = normalize(service.djConfig);
    if (!config.packages.some((p) => p.id === packageId)) {
      throw new NotFoundError("DJ package not found");
    }
    config.packages = config.packages.filter((p) => p.id !== packageId);
    await save(service.id, config);

    res.json({
      success: true,
      message: "DJ package deleted successfully",
      data: { id: packageId },
    });
  })
);

export default router;
