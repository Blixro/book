import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createSalonServiceSchema,
  updateSalonServiceSchema,
  createSalonArtistSchema,
  updateSalonArtistSchema,
  salonHomeServiceSchema,
} from "../validators/salonService";
import { NotFoundError, ForbiddenError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

// Salon service item routes are mounted under
// /services/:id/salon-services, so we need access to the parent `:id`
// (service id) route param.
const router = Router({ mergeParams: true });

// ============================================
// TYPES
// ============================================

type SalonServiceCategory =
  | "BRIDAL"
  | "PARTY"
  | "REGULAR"
  | "HAIR"
  | "MEHENDI"
  | "FACIAL"
  | "NAIL_ART";

interface SalonPriceRange {
  min: number;
  max: number;
}

// Shape of a single salon service item persisted in the Service.salonServices
// JSON array.
interface SalonServiceItem {
  id: string;
  name: string;
  category: SalonServiceCategory;
  description: string | null;
  durationMinutes: number;
  negotiable: boolean;
  price: number | null;
  priceRange: SalonPriceRange | null;
  createdAt: string;
  updatedAt: string;
}

// Shape of a single portfolio entry (before/after photo pair) for an artist.
interface SalonPortfolioItem {
  id: string;
  title: string;
  category: string | null;
  beforePhoto: string | null;
  afterPhoto: string | null;
  description: string | null;
}

// Shape of a single salon artist persisted in the Service.salonArtists JSON
// array. An artist optionally references a VendorStaff record.
interface SalonArtist {
  id: string;
  vendorStaffId: string | null;
  name: string;
  specializations: string[];
  certifications: string[];
  portfolio: SalonPortfolioItem[];
  rating: number;
  createdAt: string;
  updatedAt: string;
}

// Shape of the home-service configuration persisted in the
// Service.salonHomeService JSON object. Describes whether the salon offers
// at-home appointments and the distance-based travel pricing model.
interface SalonHomeServiceConfig {
  homeServiceAvailable: boolean;
  baseHomeCharge: number;
  freeRadiusKm: number;
  perKmCharge: number;
  maxRadiusKm: number;
  updatedAt: string;
}

// ============================================
// HELPERS
// ============================================

/**
 * Pure pricing helper: compute the total home-service charge for a booking at
 * a given travel distance.
 *
 * Pricing model:
 *   - A flat `baseHomeCharge` applies to every home-service booking.
 *   - Travel within `freeRadiusKm` is free; distance beyond it is charged at
 *     `perKmCharge` per km.
 *   - Bookings beyond `maxRadiusKm` are outside the serviceable area and throw.
 *
 * @throws {Error} when distanceKm is negative or exceeds maxRadiusKm.
 */
export function calculateHomeServiceCharge(
  config: SalonHomeServiceConfig,
  distanceKm: number
): number {
  if (distanceKm < 0) {
    throw new Error("Distance cannot be negative");
  }
  if (distanceKm > config.maxRadiusKm) {
    throw new Error(
      `Distance ${distanceKm}km exceeds the maximum serviceable radius of ${config.maxRadiusKm}km`
    );
  }
  const billableKm = Math.max(0, distanceKm - config.freeRadiusKm);
  return config.baseHomeCharge + billableKm * config.perKmCharge;
}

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
 * Load a service and verify it belongs to the authenticated vendor AND is a
 * SALON service. Used to gate all mutating salon-service operations to the
 * owning salon vendor.
 */
async function getOwnedSalonServiceOrThrow(
  serviceId: string,
  vendorId?: string
) {
  if (!vendorId) {
    throw new ForbiddenError(
      "Vendor profile required to manage salon services"
    );
  }
  const service = await getServiceOrThrow(serviceId);
  if (service.vendorId !== vendorId) {
    throw new ForbiddenError("You do not have access to this service");
  }
  if (service.serviceType !== "SALON") {
    throw new ForbiddenError(
      "Salon services can only be managed on SALON services"
    );
  }
  return service;
}

/**
 * Normalize the (possibly null/non-array) salonServices JSON into a typed
 * array of salon service items.
 */
function normalizeItems(raw: unknown): SalonServiceItem[] {
  return Array.isArray(raw) ? (raw as SalonServiceItem[]) : [];
}

/**
 * Persist the updated salon service item list back onto the service.
 */
async function saveItems(serviceId: string, items: SalonServiceItem[]) {
  await prisma.service.update({
    where: { id: serviceId },
    data: { salonServices: items as unknown as Prisma.InputJsonValue },
  });
}

/**
 * Normalize the (possibly null/non-array) salonArtists JSON into a typed array
 * of salon artists.
 */
function normalizeArtists(raw: unknown): SalonArtist[] {
  return Array.isArray(raw) ? (raw as SalonArtist[]) : [];
}

/**
 * Persist the updated salon artist list back onto the service.
 */
async function saveArtists(serviceId: string, artists: SalonArtist[]) {
  await prisma.service.update({
    where: { id: serviceId },
    data: { salonArtists: artists as unknown as Prisma.InputJsonValue },
  });
}

/**
 * Normalize the (possibly null/invalid) salonHomeService JSON into a typed
 * home-service config, or null when no config has been set yet.
 */
function normalizeHomeService(raw: unknown): SalonHomeServiceConfig | null {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as SalonHomeServiceConfig;
  }
  return null;
}

/**
 * Persist the updated home-service config back onto the service.
 */
async function saveHomeService(
  serviceId: string,
  config: SalonHomeServiceConfig
) {
  await prisma.service.update({
    where: { id: serviceId },
    data: { salonHomeService: config as unknown as Prisma.InputJsonValue },
  });
}

/**
 * Map a validated portfolio payload into a persisted portfolio item, assigning
 * a stable id to each entry.
 */
function buildPortfolioItems(
  portfolio: Array<{
    title: string;
    category?: string;
    beforePhoto?: string | null;
    afterPhoto?: string | null;
    description?: string | null;
  }>
): SalonPortfolioItem[] {
  return portfolio.map((p) => ({
    id: randomUUID(),
    title: p.title,
    category: p.category ?? null,
    beforePhoto: p.beforePhoto ?? null,
    afterPhoto: p.afterPhoto ?? null,
    description: p.description ?? null,
  }));
}

// ============================================
// LIST / READ ENDPOINTS (public)
// ============================================

/**
 * GET /services/:id/salon-services
 * List all salon service items for a service.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getServiceOrThrow(serviceId);

    const items = normalizeItems(service.salonServices);
    res.json({ success: true, data: items });
  })
);

// ============================================
// SALON HOME SERVICE CONFIG ENDPOINTS
// ============================================
// Registered before the "/:itemId" and "/artists/:artistId" routes so the
// literal "home-service" segment is not captured as a salon service item id.

/**
 * GET /services/:id/salon-services/home-service
 * Read the home-service configuration for a service (public). Returns null
 * when the salon has not configured home service yet.
 */
router.get(
  "/home-service",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getServiceOrThrow(serviceId);

    const config = normalizeHomeService(service.salonHomeService);
    res.json({ success: true, data: config });
  })
);

/**
 * PUT /services/:id/salon-services/home-service
 * Set/replace the home-service configuration (owning salon Vendor only).
 */
router.put(
  "/home-service",
  authenticate,
  authorize("VENDOR"),
  validate(salonHomeServiceSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedSalonServiceOrThrow(
      serviceId,
      req.user?.vendorId
    );

    const body = req.body;
    const config: SalonHomeServiceConfig = {
      homeServiceAvailable: body.homeServiceAvailable,
      baseHomeCharge: body.baseHomeCharge,
      freeRadiusKm: body.freeRadiusKm,
      perKmCharge: body.perKmCharge,
      maxRadiusKm: body.maxRadiusKm,
      updatedAt: new Date().toISOString(),
    };

    await saveHomeService(service.id, config);

    res.json({
      success: true,
      message: "Salon home service configuration updated successfully",
      data: config,
    });
  })
);

// ============================================
// SALON ARTIST / STAFF PORTFOLIO ENDPOINTS
// ============================================
// Registered before the "/:itemId" routes so the literal "artists" segment is
// not captured as a salon service item id.

/**
 * GET /services/:id/salon-services/artists
 * List all salon artists/portfolios for a service (public).
 */
router.get(
  "/artists",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getServiceOrThrow(serviceId);

    const artists = normalizeArtists(service.salonArtists);
    res.json({ success: true, data: artists });
  })
);

/**
 * GET /services/:id/salon-services/artists/:artistId
 * Get a single salon artist/portfolio (public).
 */
router.get(
  "/artists/:artistId",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const artistId = String(req.params.artistId);

    const service = await getServiceOrThrow(serviceId);
    const artists = normalizeArtists(service.salonArtists);
    const artist = artists.find((a) => a.id === artistId);
    if (!artist) {
      throw new NotFoundError("Salon artist not found");
    }

    res.json({ success: true, data: artist });
  })
);

/**
 * POST /services/:id/salon-services/artists
 * Add a new salon artist/portfolio (owning salon Vendor only).
 */
router.post(
  "/artists",
  authenticate,
  authorize("VENDOR"),
  validate(createSalonArtistSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedSalonServiceOrThrow(
      serviceId,
      req.user?.vendorId
    );

    const body = req.body;
    const now = new Date().toISOString();

    const artist: SalonArtist = {
      id: randomUUID(),
      vendorStaffId: body.vendorStaffId ?? null,
      name: body.name,
      specializations: body.specializations ?? [],
      certifications: body.certifications ?? [],
      portfolio: buildPortfolioItems(body.portfolio ?? []),
      rating: body.rating ?? 0,
      createdAt: now,
      updatedAt: now,
    };

    const artists = normalizeArtists(service.salonArtists);
    artists.push(artist);
    await saveArtists(serviceId, artists);

    res.status(201).json({
      success: true,
      message: "Salon artist added successfully",
      data: artist,
    });
  })
);

/**
 * PUT /services/:id/salon-services/artists/:artistId
 * Update an existing salon artist/portfolio (owning salon Vendor only).
 */
router.put(
  "/artists/:artistId",
  authenticate,
  authorize("VENDOR"),
  validate(updateSalonArtistSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const artistId = String(req.params.artistId);
    const service = await getOwnedSalonServiceOrThrow(
      serviceId,
      req.user?.vendorId
    );

    const artists = normalizeArtists(service.salonArtists);
    const index = artists.findIndex((a) => a.id === artistId);
    if (index === -1) {
      throw new NotFoundError("Salon artist not found");
    }

    const body = req.body;
    const existing = artists[index];

    const updated: SalonArtist = {
      ...existing,
      ...(body.vendorStaffId !== undefined && {
        vendorStaffId: body.vendorStaffId ?? null,
      }),
      ...(body.name !== undefined && { name: body.name }),
      ...(body.specializations !== undefined && {
        specializations: body.specializations,
      }),
      ...(body.certifications !== undefined && {
        certifications: body.certifications,
      }),
      ...(body.portfolio !== undefined && {
        portfolio: buildPortfolioItems(body.portfolio),
      }),
      ...(body.rating !== undefined && { rating: body.rating }),
      updatedAt: new Date().toISOString(),
    };

    artists[index] = updated;
    await saveArtists(serviceId, artists);

    res.json({
      success: true,
      message: "Salon artist updated successfully",
      data: updated,
    });
  })
);

/**
 * DELETE /services/:id/salon-services/artists/:artistId
 * Remove a salon artist/portfolio (owning salon Vendor only).
 */
router.delete(
  "/artists/:artistId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const artistId = String(req.params.artistId);
    const service = await getOwnedSalonServiceOrThrow(
      serviceId,
      req.user?.vendorId
    );

    const artists = normalizeArtists(service.salonArtists);
    const exists = artists.some((a) => a.id === artistId);
    if (!exists) {
      throw new NotFoundError("Salon artist not found");
    }

    const remaining = artists.filter((a) => a.id !== artistId);
    await saveArtists(serviceId, remaining);

    res.json({
      success: true,
      message: "Salon artist deleted successfully",
      data: { id: artistId },
    });
  })
);

/**
 * GET /services/:id/salon-services/:itemId
 * Get a single salon service item.
 */
router.get(
  "/:itemId",
  asyncHandler(async (req: Request, res: Response) => {
    const serviceId = String(req.params.id);
    const itemId = String(req.params.itemId);

    const service = await getServiceOrThrow(serviceId);
    const items = normalizeItems(service.salonServices);
    const item = items.find((i) => i.id === itemId);
    if (!item) {
      throw new NotFoundError("Salon service item not found");
    }

    res.json({ success: true, data: item });
  })
);

// ============================================
// VENDOR MUTATION ENDPOINTS (owning salon vendor only)
// ============================================

/**
 * POST /services/:id/salon-services
 * Add a new salon service item to the catalog (owning Vendor only).
 */
router.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(createSalonServiceSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const service = await getOwnedSalonServiceOrThrow(
      serviceId,
      req.user?.vendorId
    );

    const body = req.body;
    const now = new Date().toISOString();

    const item: SalonServiceItem = {
      id: randomUUID(),
      name: body.name,
      category: body.category,
      description: body.description ?? null,
      durationMinutes: body.durationMinutes,
      negotiable: body.negotiable ?? false,
      price: body.price ?? null,
      priceRange: body.priceRange ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const items = normalizeItems(service.salonServices);
    items.push(item);
    await saveItems(serviceId, items);

    res.status(201).json({
      success: true,
      message: "Salon service item added successfully",
      data: item,
    });
  })
);

/**
 * PUT /services/:id/salon-services/:itemId
 * Update an existing salon service item (owning Vendor only).
 */
router.put(
  "/:itemId",
  authenticate,
  authorize("VENDOR"),
  validate(updateSalonServiceSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const itemId = String(req.params.itemId);
    const service = await getOwnedSalonServiceOrThrow(
      serviceId,
      req.user?.vendorId
    );

    const items = normalizeItems(service.salonServices);
    const index = items.findIndex((i) => i.id === itemId);
    if (index === -1) {
      throw new NotFoundError("Salon service item not found");
    }

    const body = req.body;
    const existing = items[index];

    const updated: SalonServiceItem = {
      ...existing,
      ...(body.name !== undefined && { name: body.name }),
      ...(body.category !== undefined && { category: body.category }),
      ...(body.description !== undefined && {
        description: body.description ?? null,
      }),
      ...(body.durationMinutes !== undefined && {
        durationMinutes: body.durationMinutes,
      }),
      ...(body.negotiable !== undefined && { negotiable: body.negotiable }),
      ...(body.price !== undefined && { price: body.price ?? null }),
      ...(body.priceRange !== undefined && {
        priceRange: body.priceRange ?? null,
      }),
      updatedAt: new Date().toISOString(),
    };

    items[index] = updated;
    await saveItems(serviceId, items);

    res.json({
      success: true,
      message: "Salon service item updated successfully",
      data: updated,
    });
  })
);

/**
 * DELETE /services/:id/salon-services/:itemId
 * Remove a salon service item from the catalog (owning Vendor only).
 */
router.delete(
  "/:itemId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.id);
    const itemId = String(req.params.itemId);
    const service = await getOwnedSalonServiceOrThrow(
      serviceId,
      req.user?.vendorId
    );

    const items = normalizeItems(service.salonServices);
    const exists = items.some((i) => i.id === itemId);
    if (!exists) {
      throw new NotFoundError("Salon service item not found");
    }

    const remaining = items.filter((i) => i.id !== itemId);
    await saveItems(serviceId, remaining);

    res.json({
      success: true,
      message: "Salon service item deleted successfully",
      data: { id: itemId },
    });
  })
);

export default router;
