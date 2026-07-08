import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  photographyConfigSchema,
  photographyPackageSchema,
  updatePhotographyPackageSchema,
  photographyGallerySchema,
  updatePhotographyGallerySchema,
} from "../validators/photographyService";
import { NotFoundError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  getServiceOrThrow,
  getOwnedServiceOfType,
  normalizeConfigObject,
} from "../utils/serviceConfig";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";

// Photography configuration routes are mounted under
// /services/:id/photography-config and gate mutations to the owning
// PHOTOGRAPHY-type service.
const router = Router({ mergeParams: true });

// ============================================
// TYPES (persisted shapes — include generated ids)
// ============================================

interface PhotographyPackage {
  id: string;
  name: string;
  type: string;
  description: string | null;
  durationHours: number;
  photographerCount: number;
  price: number;
  deliverables: string[];
  inclusions: string[];
}

interface PhotographyEquipment {
  id: string;
  name: string;
  category: string;
  quantity: number;
  details: string | null;
}

interface PhotographyGalleryImage {
  id: string;
  url: string;
  caption: string | null;
}

interface PhotographyGallery {
  id: string;
  title: string;
  category: string | null;
  coverPhoto: string | null;
  images: PhotographyGalleryImage[];
}

interface PhotographyConfig {
  packages: PhotographyPackage[];
  equipment: PhotographyEquipment[];
  deliveryTimelines: Record<string, number>;
  galleries: PhotographyGallery[];
  updatedAt: string;
}

const SERVICE_TYPE = "PHOTOGRAPHY" as const;

// ============================================
// HELPERS
// ============================================

function emptyConfig(): PhotographyConfig {
  return {
    packages: [],
    equipment: [],
    deliveryTimelines: {},
    galleries: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Normalize the persisted JSON into a fully-shaped config, defaulting any
 * missing collections so downstream handlers can mutate them safely.
 */
function normalize(raw: unknown): PhotographyConfig {
  const cfg = normalizeConfigObject<Partial<PhotographyConfig>>(raw);
  if (!cfg) return emptyConfig();
  return {
    packages: Array.isArray(cfg.packages) ? cfg.packages : [],
    equipment: Array.isArray(cfg.equipment) ? cfg.equipment : [],
    deliveryTimelines:
      cfg.deliveryTimelines && typeof cfg.deliveryTimelines === "object"
        ? cfg.deliveryTimelines
        : {},
    galleries: Array.isArray(cfg.galleries) ? cfg.galleries : [],
    updatedAt: cfg.updatedAt ?? new Date().toISOString(),
  };
}

async function save(serviceId: string, config: PhotographyConfig) {
  config.updatedAt = new Date().toISOString();
  await prisma.service.update({
    where: { id: serviceId },
    data: {
      photographyConfig: config as unknown as Prisma.InputJsonValue,
    },
  });
}

function buildGalleryImages(
  images: Array<{ url: string; caption?: string | null }>
): PhotographyGalleryImage[] {
  return images.map((img) => ({
    id: randomUUID(),
    url: img.url,
    caption: img.caption ?? null,
  }));
}

// ============================================
// CONFIG READ / REPLACE
// ============================================

/**
 * GET /services/:id/photography-config
 * Read the full photography configuration (public). Returns null when not set.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getServiceOrThrow(serviceId);
    const config = normalizeConfigObject<PhotographyConfig>(
      service.photographyConfig
    );
    res.json({ success: true, data: config });
  })
);

/**
 * PUT /services/:id/photography-config
 * Set / replace the entire photography configuration (owning Vendor only).
 * Generates stable ids for every package, equipment item, gallery and image.
 */
router.put(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(photographyConfigSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const body = req.body as {
      packages: Array<Omit<PhotographyPackage, "id">>;
      equipment: Array<Omit<PhotographyEquipment, "id">>;
      deliveryTimelines: Record<string, number>;
      galleries: Array<{
        title: string;
        category?: string | null;
        coverPhoto?: string | null;
        images: Array<{ url: string; caption?: string | null }>;
      }>;
    };

    const config: PhotographyConfig = {
      packages: body.packages.map((p) => ({ id: randomUUID(), ...p })),
      equipment: body.equipment.map((e) => ({ id: randomUUID(), ...e })),
      deliveryTimelines: body.deliveryTimelines ?? {},
      galleries: body.galleries.map((g) => ({
        id: randomUUID(),
        title: g.title,
        category: g.category ?? null,
        coverPhoto: g.coverPhoto ?? null,
        images: buildGalleryImages(g.images ?? []),
      })),
      updatedAt: new Date().toISOString(),
    };

    await save(service.id, config);

    res.json({
      success: true,
      message: "Photography configuration updated successfully",
      data: config,
    });
  })
);

// ============================================
// PACKAGE COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/photography-config/packages
 * Add a single photography package (owning Vendor only).
 */
router.post(
  "/packages",
  authenticate,
  authorize("VENDOR"),
  validate(photographyPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.photographyConfig);
    const pkg: PhotographyPackage = {
      id: randomUUID(),
      ...(req.body as Omit<PhotographyPackage, "id">),
    };
    config.packages.push(pkg);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "Photography package added successfully",
      data: pkg,
    });
  })
);

/**
 * PUT /services/:id/photography-config/packages/:packageId
 * Update a single photography package (owning Vendor only).
 */
router.put(
  "/packages/:packageId",
  authenticate,
  authorize("VENDOR"),
  validate(updatePhotographyPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const packageId = String(req.params.packageId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.photographyConfig);
    const index = config.packages.findIndex((p) => p.id === packageId);
    if (index === -1) {
      throw new NotFoundError("Photography package not found");
    }

    config.packages[index] = {
      ...config.packages[index],
      ...(req.body as Partial<PhotographyPackage>),
      id: packageId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "Photography package updated successfully",
      data: config.packages[index],
    });
  })
);

/**
 * DELETE /services/:id/photography-config/packages/:packageId
 * Remove a photography package (owning Vendor only).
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

    const config = normalize(service.photographyConfig);
    if (!config.packages.some((p) => p.id === packageId)) {
      throw new NotFoundError("Photography package not found");
    }
    config.packages = config.packages.filter((p) => p.id !== packageId);
    await save(service.id, config);

    res.json({
      success: true,
      message: "Photography package deleted successfully",
      data: { id: packageId },
    });
  })
);

// ============================================
// GALLERY COLLECTION CRUD
// ============================================

/**
 * POST /services/:id/photography-config/galleries
 * Add a sample photo gallery (owning Vendor only).
 */
router.post(
  "/galleries",
  authenticate,
  authorize("VENDOR"),
  validate(photographyGallerySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const body = req.body as {
      title: string;
      category?: string | null;
      coverPhoto?: string | null;
      images: Array<{ url: string; caption?: string | null }>;
    };

    const config = normalize(service.photographyConfig);
    const gallery: PhotographyGallery = {
      id: randomUUID(),
      title: body.title,
      category: body.category ?? null,
      coverPhoto: body.coverPhoto ?? null,
      images: buildGalleryImages(body.images ?? []),
    };
    config.galleries.push(gallery);
    await save(service.id, config);

    res.status(201).json({
      success: true,
      message: "Sample gallery added successfully",
      data: gallery,
    });
  })
);

/**
 * PUT /services/:id/photography-config/galleries/:galleryId
 * Update a sample photo gallery (owning Vendor only).
 */
router.put(
  "/galleries/:galleryId",
  authenticate,
  authorize("VENDOR"),
  validate(updatePhotographyGallerySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const galleryId = String(req.params.galleryId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.photographyConfig);
    const index = config.galleries.findIndex((g) => g.id === galleryId);
    if (index === -1) {
      throw new NotFoundError("Sample gallery not found");
    }

    const body = req.body as {
      title?: string;
      category?: string | null;
      coverPhoto?: string | null;
      images?: Array<{ url: string; caption?: string | null }>;
    };
    const existing = config.galleries[index];

    config.galleries[index] = {
      ...existing,
      ...(body.title !== undefined && { title: body.title }),
      ...(body.category !== undefined && { category: body.category ?? null }),
      ...(body.coverPhoto !== undefined && {
        coverPhoto: body.coverPhoto ?? null,
      }),
      ...(body.images !== undefined && {
        images: buildGalleryImages(body.images),
      }),
      id: galleryId,
    };
    await save(service.id, config);

    res.json({
      success: true,
      message: "Sample gallery updated successfully",
      data: config.galleries[index],
    });
  })
);

/**
 * DELETE /services/:id/photography-config/galleries/:galleryId
 * Remove a sample photo gallery (owning Vendor only).
 */
router.delete(
  "/galleries/:galleryId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const galleryId = String(req.params.galleryId);
    const service = await getOwnedServiceOfType(
      serviceId,
      req.user?.vendorId,
      SERVICE_TYPE
    );

    const config = normalize(service.photographyConfig);
    if (!config.galleries.some((g) => g.id === galleryId)) {
      throw new NotFoundError("Sample gallery not found");
    }
    config.galleries = config.galleries.filter((g) => g.id !== galleryId);
    await save(service.id, config);

    res.json({
      success: true,
      message: "Sample gallery deleted successfully",
      data: { id: galleryId },
    });
  })
);

export default router;
