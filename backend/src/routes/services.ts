import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import multer from "multer";
import { ServiceStatus } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createServiceSchema,
  updateServiceSchema,
  updateAmenitiesSchema,
  updatePoliciesSchema,
} from "../validators/service";
import { AppError, NotFoundError, ForbiddenError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { uploadImage } from "../middleware/upload";
import * as s3Service from "../services/s3.service";
import { indexService } from "../services/elasticsearch.service";
import {
  getOrSetServiceDetails,
  invalidateServiceCache,
} from "../services/hotCache";
import roomTypeRoutes from "./roomTypes";
import salonServiceRoutes from "./salonServices";
import banquetHallRoutes from "./banquetHalls";
import foodMenuRoutes from "./foodMenus";
import decorationPackageRoutes from "./decorationPackages";
import photographyServiceRoutes from "./photographyServices";
import cateringServiceRoutes from "./cateringServices";
import djServiceRoutes from "./djServices";
import tentHouseServiceRoutes from "./tentHouseServices";

const router = Router();

// ============================================
// NESTED RESOURCE ROUTES
// ============================================
// Room type management lives under a specific service. The roomTypes
// router uses { mergeParams: true } so it can read the parent `:id` param.
router.use("/:id/room-types", roomTypeRoutes);

// Salon service catalog management lives under a specific service. The
// salonServices router uses { mergeParams: true } so it can read the parent
// `:id` param, and gates mutations to the owning SALON-type service.
router.use("/:id/salon-services", salonServiceRoutes);

// Banquet hall management lives under a specific service. The banquetHalls
// router uses { mergeParams: true } so it can read the parent `:id` param.
router.use("/:id/banquet-halls", banquetHallRoutes);

// Food menu management lives under a specific service. The foodMenus router
// uses { mergeParams: true } so it can read the parent `:id` param, and gates
// mutations to the owning vendor's service.
router.use("/:id/food-menus", foodMenuRoutes);

// Decoration package management lives under a specific service. The
// decorationPackages router uses { mergeParams: true } so it can read the
// parent `:id` param, and gates mutations to the owning vendor's service.
router.use("/:id/decoration-packages", decorationPackageRoutes);

// Photography configuration (packages, equipment, delivery timelines, sample
// galleries) lives under a specific service. The router uses
// { mergeParams: true } and gates mutations to the owning PHOTOGRAPHY service.
router.use("/:id/photography-config", photographyServiceRoutes);

// Catering configuration (per-plate menus, live counters, beverage packages)
// lives under a specific service. The router uses { mergeParams: true } and
// gates mutations to the owning CATERING service.
router.use("/:id/catering-config", cateringServiceRoutes);

// DJ / music configuration (equipment, genres, package + hourly pricing) lives
// under a specific service. The router uses { mergeParams: true } and gates
// mutations to the owning DJ_MUSIC service.
router.use("/:id/dj-config", djServiceRoutes);

// Tent house configuration (tent types + capacities, equipment inventory,
// custom packages) lives under a specific service. The router uses
// { mergeParams: true } and gates mutations to the owning TENT_HOUSE service.
router.use("/:id/tent-config", tentHouseServiceRoutes);


// ============================================
// MEDIA MANAGEMENT CONFIG
// ============================================

// Allowed photo categories for service photos.
const PHOTO_CATEGORIES = [
  "MAIN",
  "GALLERY",
  "AMENITY",
  "ROOM",
  "BATHROOM",
  "VIEW",
] as const;
type PhotoCategory = (typeof PHOTO_CATEGORIES)[number];

// Allowed virtual tour types.
const VIRTUAL_TOUR_TYPES = [
  "360_IMAGE",
  "360_VIDEO",
  "VIRTUAL_WALKTHROUGH",
] as const;
type VirtualTourType = (typeof VIRTUAL_TOUR_TYPES)[number];

// Allowed video mime types for service videos / 360 video tours.
const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-matroska",
  "video/x-msvideo",
  "video/mpeg",
];

// Max video size: 200MB.
const VIDEO_SIZE_LIMIT = 200 * 1024 * 1024;

// Dedicated multer instance (memory storage) for video uploads, since the
// shared upload middleware only permits images and documents.
const uploadVideo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: VIDEO_SIZE_LIMIT },
  fileFilter: (
    _req: Express.Request,
    file: Express.Multer.File,
    cb: multer.FileFilterCallback
  ) => {
    if (ALLOWED_VIDEO_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only video files are allowed"));
    }
  },
});

// Multer instance that accepts either an image (360 photo) or a video for
// virtual tour uploads.
const uploadTourMedia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: VIDEO_SIZE_LIMIT },
  fileFilter: (
    _req: Express.Request,
    file: Express.Multer.File,
    cb: multer.FileFilterCallback
  ) => {
    if (
      s3Service.isImage(file.mimetype) ||
      ALLOWED_VIDEO_TYPES.includes(file.mimetype)
    ) {
      cb(null, true);
    } else {
      cb(new Error("Only image or video files are allowed for virtual tours"));
    }
  },
});

// Shape of the JSON media blob persisted on Service.media.
interface ServicePhoto {
  id: string;
  url: string;
  thumbnail: string;
  category: PhotoCategory;
  order: number;
  caption?: string;
  key: string;
  thumbnailKeys: string[];
}

interface ServiceVideo {
  id: string;
  url: string;
  key: string;
  caption?: string;
  order: number;
  mimeType: string;
  size: number;
}

interface ServiceVirtualTour {
  id: string;
  url: string;
  type: VirtualTourType;
  key: string;
  caption?: string;
}

interface ServiceMedia {
  photos: ServicePhoto[];
  videos: ServiceVideo[];
  virtualTours: ServiceVirtualTour[];
  floorPlans?: unknown[];
}

/**
 * Normalize the (possibly null/partial) media JSON into a fully-shaped object.
 */
function normalizeMedia(raw: unknown): ServiceMedia {
  const media = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    photos: Array.isArray(media.photos) ? (media.photos as ServicePhoto[]) : [],
    videos: Array.isArray(media.videos) ? (media.videos as ServiceVideo[]) : [],
    virtualTours: Array.isArray(media.virtualTours)
      ? (media.virtualTours as ServiceVirtualTour[])
      : [],
    floorPlans: Array.isArray(media.floorPlans)
      ? (media.floorPlans as unknown[])
      : [],
  };
}

/**
 * Load a service and verify the authenticated vendor owns it.
 * Throws when the service is missing or owned by another vendor.
 */
async function loadOwnedService(req: AuthRequest) {
  const id = String(req.params.id);
  const vendorId = req.user?.vendorId;
  if (!vendorId) {
    throw new ForbiddenError("Vendor profile required to manage service media");
  }

  const service = await prisma.service.findUnique({ where: { id } });
  if (!service) {
    throw new NotFoundError("Service not found");
  }
  if (service.vendorId !== vendorId) {
    throw new ForbiddenError("You do not have access to this service");
  }

  return service;
}

// ============================================
// STATUS TRANSITION RULES
// ============================================
// DRAFT    -> ACTIVE | INACTIVE
// ACTIVE   -> INACTIVE | DRAFT
// INACTIVE -> ACTIVE | DRAFT
const ALLOWED_STATUS_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  DRAFT: ["ACTIVE", "INACTIVE"],
  ACTIVE: ["INACTIVE", "DRAFT"],
  INACTIVE: ["ACTIVE", "DRAFT"],
};

function assertValidStatusTransition(
  current: ServiceStatus,
  next: ServiceStatus
): void {
  if (current === next) return;
  const allowed = ALLOWED_STATUS_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new AppError(
      `Invalid status transition from ${current} to ${next}`,
      400
    );
  }
}

// ============================================
// PUBLIC / LIST ENDPOINTS
// ============================================

/**
 * GET /services
 * List services with pagination and filters.
 * Query params: page, limit, category (categoryId), serviceType,
 *               status, vendorId, featured, search
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const {
      page = "1",
      limit = "20",
      category,
      categoryId,
      serviceType,
      status,
      vendorId,
      featured,
      search,
    } = req.query;

    const where: any = {};

    const categoryFilter = category ?? categoryId;
    if (categoryFilter) where.categoryId = String(categoryFilter);
    if (serviceType) where.serviceType = String(serviceType).toUpperCase();
    if (status) where.status = String(status).toUpperCase();
    if (vendorId) where.vendorId = String(vendorId);
    if (featured !== undefined) where.featured = String(featured) === "true";
    if (search) {
      where.name = { contains: String(search), mode: "insensitive" };
    }

    const pageNum = Math.max(parseInt(String(page), 10) || 1, 1);
    const take = Math.max(parseInt(String(limit), 10) || 20, 1);
    const skip = (pageNum - 1) * take;

    const [services, total] = await Promise.all([
      prisma.service.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          subCategory: { select: { id: true, name: true, slug: true } },
          vendor: { select: { id: true, businessName: true, rating: true } },
          _count: {
            select: {
              roomTypes: true,
              banquetHalls: true,
              reviews: true,
            },
          },
        },
        orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
        skip,
        take,
      }),
      prisma.service.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        services,
        total,
        page: pageNum,
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  })
);

/**
 * GET /services/:id
 * Get full details of a single service including related
 * room types and banquet halls when present.
 */
router.get(
  "/:id",
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);

    // Hot-data cache (Task 71.1): service detail pages are read-heavy. The
    // loader runs only on a cache miss and the entry is tagged so updates to
    // this service evict it (Task 71.2).
    const service = await getOrSetServiceDetails(id, () =>
      prisma.service.findUnique({
        where: { id },
        include: {
          category: true,
          subCategory: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              businessAddress: true,
              rating: true,
              status: true,
              totalBookings: true,
            },
          },
          branch: true,
          roomTypes: true,
          banquetHalls: true,
          foodMenus: true,
          decorationPackages: true,
          vendorPackages: {
            where: { status: "ACTIVE" },
            orderBy: { price: "asc" },
          },
          _count: {
            select: { reviews: true, bookings: true },
          },
        },
      })
    );

    if (!service) {
      throw new NotFoundError("Service not found");
    }

    res.json({ success: true, data: service });
  })
);

// ============================================
// VENDOR MUTATION ENDPOINTS
// ============================================

/**
 * POST /services
 * Create a new service (Vendor only). Always created in DRAFT status.
 */
router.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(createServiceSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user?.vendorId;
    if (!vendorId) {
      throw new ForbiddenError("Vendor profile required to create a service");
    }

    const {
      branchId,
      serviceType,
      name,
      description,
      categoryId,
      subCategoryId,
      media,
      amenities,
      pricing,
      availability,
      policies,
    } = req.body;

    // Validate category exists
    const category = await prisma.category.findUnique({
      where: { id: String(categoryId) },
    });
    if (!category) {
      throw new NotFoundError("Category not found");
    }

    // Validate branch ownership when provided
    if (branchId) {
      const branch = await prisma.vendorBranch.findUnique({
        where: { id: String(branchId) },
      });
      if (!branch || branch.vendorId !== vendorId) {
        throw new AppError("Branch not found or does not belong to vendor", 400);
      }
    }

    const service = await prisma.service.create({
      data: {
        vendorId,
        branchId: branchId ?? null,
        serviceType,
        name,
        description: description ?? null,
        categoryId,
        subCategoryId: subCategoryId ?? null,
        status: "DRAFT",
        media: media ?? undefined,
        amenities: amenities ?? undefined,
        pricing: pricing ?? {},
        availability: availability ?? {},
        policies: policies ?? undefined,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        subCategory: { select: { id: true, name: true, slug: true } },
      },
    });

    // Sync to the search index (fire-and-forget; never blocks the write).
    // A DRAFT service is not yet searchable, but indexService handles that by
    // skipping/removing non-searchable services, so this is safe to call.
    void indexService(service.id);

    res.status(201).json({
      success: true,
      message: "Service created successfully",
      data: service,
    });
  })
);

/**
 * PUT /services/:id
 * Update a service (owning Vendor only). Supports status transitions.
 */
router.put(
  "/:id",
  authenticate,
  authorize("VENDOR"),
  validate(updateServiceSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const vendorId = req.user?.vendorId;
    if (!vendorId) {
      throw new ForbiddenError("Vendor profile required to update a service");
    }

    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError("Service not found");
    }
    if (existing.vendorId !== vendorId) {
      throw new ForbiddenError("You do not have access to this service");
    }

    const {
      branchId,
      serviceType,
      name,
      description,
      categoryId,
      subCategoryId,
      status,
      featured,
      media,
      amenities,
      pricing,
      availability,
      policies,
    } = req.body;

    // Validate status transition if a new status is provided
    if (status !== undefined) {
      assertValidStatusTransition(existing.status, status as ServiceStatus);
    }

    // Validate category exists when changing it
    if (categoryId !== undefined) {
      const category = await prisma.category.findUnique({
        where: { id: String(categoryId) },
      });
      if (!category) {
        throw new NotFoundError("Category not found");
      }
    }

    // Validate branch ownership when provided
    if (branchId) {
      const branch = await prisma.vendorBranch.findUnique({
        where: { id: String(branchId) },
      });
      if (!branch || branch.vendorId !== vendorId) {
        throw new AppError("Branch not found or does not belong to vendor", 400);
      }
    }

    const service = await prisma.service.update({
      where: { id },
      data: {
        ...(branchId !== undefined && { branchId: branchId ?? null }),
        ...(serviceType !== undefined && { serviceType }),
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(categoryId !== undefined && { categoryId }),
        ...(subCategoryId !== undefined && { subCategoryId: subCategoryId ?? null }),
        ...(status !== undefined && { status }),
        ...(featured !== undefined && { featured }),
        ...(media !== undefined && { media }),
        ...(amenities !== undefined && { amenities }),
        ...(pricing !== undefined && { pricing }),
        ...(availability !== undefined && { availability }),
        ...(policies !== undefined && { policies }),
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        subCategory: { select: { id: true, name: true, slug: true } },
      },
    });

    // Re-sync to the search index to reflect status/field changes (e.g. an
    // ACTIVE -> INACTIVE transition removes it from search). Fire-and-forget.
    void indexService(service.id);

    // Invalidate hot-data caches for this service (Task 71.2).
    void invalidateServiceCache(service.id, service.vendorId);

    res.json({
      success: true,
      message: "Service updated successfully",
      data: service,
    });
  })
);

/**
 * DELETE /services/:id
 * Soft delete a service (owning Vendor only) by setting status to INACTIVE.
 */
router.delete(
  "/:id",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const vendorId = req.user?.vendorId;
    if (!vendorId) {
      throw new ForbiddenError("Vendor profile required to delete a service");
    }

    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError("Service not found");
    }
    if (existing.vendorId !== vendorId) {
      throw new ForbiddenError("You do not have access to this service");
    }

    const service = await prisma.service.update({
      where: { id },
      data: { status: "INACTIVE" },
    });

    // An INACTIVE service is no longer searchable; remove it from the index.
    void indexService(service.id);

    // Invalidate hot-data caches for this service (Task 71.2).
    void invalidateServiceCache(service.id, service.vendorId);

    res.json({
      success: true,
      message: "Service deleted successfully",
      data: { id: service.id, status: service.status },
    });
  })
);

// ============================================
// MEDIA MANAGEMENT ENDPOINTS (owning Vendor only)
// ============================================

/**
 * POST /services/:id/media/photos
 * Upload one or more photos for a service. Each photo is optimized,
 * thumbnails are generated, and the photo is categorized
 * (MAIN | GALLERY | AMENITY | ROOM | BATHROOM | VIEW).
 * Accepts multipart form field "photos" (one or many files) plus optional
 * body fields: category, caption.
 */
router.post(
  "/:id/media/photos",
  authenticate,
  authorize("VENDOR"),
  uploadImage.array("photos", 25),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const service = await loadOwnedService(req);

    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) {
      throw new AppError("No photos uploaded", 400);
    }

    // Resolve and validate the requested category (defaults to GALLERY).
    const requestedCategory = String(
      req.body.category ?? "GALLERY"
    ).toUpperCase();
    if (!PHOTO_CATEGORIES.includes(requestedCategory as PhotoCategory)) {
      throw new AppError(
        `Invalid photo category. Allowed: ${PHOTO_CATEGORIES.join(", ")}`,
        400
      );
    }
    const category = requestedCategory as PhotoCategory;
    const caption =
      req.body.caption !== undefined ? String(req.body.caption) : undefined;

    const media = normalizeMedia(service.media);

    // Order new photos after any existing ones.
    let order = media.photos.length;

    const newPhotos: ServicePhoto[] = [];
    for (const file of files) {
      const validation = s3Service.validateFile(
        file.mimetype,
        file.size,
        "images"
      );
      if (!validation.valid) {
        throw new AppError(
          `${file.originalname}: ${validation.error}`,
          400
        );
      }

      const result = await s3Service.uploadFile(
        file.buffer,
        file.originalname,
        file.mimetype,
        {
          folder: `services/${service.id}/photos`,
          generateThumbnails: true,
          thumbnailSizes: ["small", "medium", "large"],
          makePublic: true,
        }
      );

      const thumbnails = result.thumbnails ?? {};
      const thumbnailEntry =
        thumbnails.medium ?? thumbnails.small ?? thumbnails.large;

      newPhotos.push({
        id: randomUUID(),
        url: result.url,
        thumbnail: thumbnailEntry?.url ?? result.url,
        category,
        order: order++,
        caption,
        key: result.key,
        thumbnailKeys: Object.values(thumbnails).map((t) => t.key),
      });
    }

    media.photos = [...media.photos, ...newPhotos];

    const updated = await prisma.service.update({
      where: { id: service.id },
      data: { media: media as unknown as object },
    });

    res.status(201).json({
      success: true,
      message: "Photos uploaded successfully",
      data: {
        photos: newPhotos,
        media: updated.media,
      },
    });
  })
);

/**
 * DELETE /services/:id/media/photos/:photoId
 * Remove a photo from the service media JSON and delete the underlying
 * objects (original + thumbnails) from S3.
 */
router.delete(
  "/:id/media/photos/:photoId",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const service = await loadOwnedService(req);
    const photoId = String(req.params.photoId);

    const media = normalizeMedia(service.media);
    const photo = media.photos.find((p) => p.id === photoId);
    if (!photo) {
      throw new NotFoundError("Photo not found");
    }

    // Delete original + thumbnails from S3 (best-effort, ignore missing keys).
    const keysToDelete = [photo.key, ...(photo.thumbnailKeys ?? [])].filter(
      Boolean
    );
    if (keysToDelete.length > 0) {
      try {
        await s3Service.deleteFiles(keysToDelete);
      } catch (err) {
        // Storage cleanup failures should not block removal from the listing.
        console.error("Failed to delete photo objects from S3:", err);
      }
    }

    media.photos = media.photos.filter((p) => p.id !== photoId);

    const updated = await prisma.service.update({
      where: { id: service.id },
      data: { media: media as unknown as object },
    });

    res.json({
      success: true,
      message: "Photo deleted successfully",
      data: { id: photoId, media: updated.media },
    });
  })
);

/**
 * POST /services/:id/media/videos
 * Upload one or more videos for a service. Accepts multipart form field
 * "videos" plus optional body field: caption.
 */
router.post(
  "/:id/media/videos",
  authenticate,
  authorize("VENDOR"),
  uploadVideo.array("videos", 5),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const service = await loadOwnedService(req);

    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) {
      throw new AppError("No videos uploaded", 400);
    }

    const caption =
      req.body.caption !== undefined ? String(req.body.caption) : undefined;

    const media = normalizeMedia(service.media);
    let order = media.videos.length;

    const newVideos: ServiceVideo[] = [];
    for (const file of files) {
      const result = await s3Service.uploadFile(
        file.buffer,
        file.originalname,
        file.mimetype,
        {
          folder: `services/${service.id}/videos`,
          generateThumbnails: false,
          makePublic: true,
        }
      );

      newVideos.push({
        id: randomUUID(),
        url: result.url,
        key: result.key,
        caption,
        order: order++,
        mimeType: result.mimeType,
        size: result.size,
      });
    }

    media.videos = [...media.videos, ...newVideos];

    const updated = await prisma.service.update({
      where: { id: service.id },
      data: { media: media as unknown as object },
    });

    res.status(201).json({
      success: true,
      message: "Videos uploaded successfully",
      data: {
        videos: newVideos,
        media: updated.media,
      },
    });
  })
);

/**
 * POST /services/:id/media/virtual-tours
 * Upload a 360 image / 360 video / virtual walkthrough for a service.
 * Accepts multipart form field "tour" plus body field: type
 * (360_IMAGE | 360_VIDEO | VIRTUAL_WALKTHROUGH).
 */
router.post(
  "/:id/media/virtual-tours",
  authenticate,
  authorize("VENDOR"),
  uploadTourMedia.single("tour"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const service = await loadOwnedService(req);

    if (!req.file) {
      throw new AppError("No virtual tour file uploaded", 400);
    }

    const requestedType = String(req.body.type ?? "").toUpperCase();
    if (!VIRTUAL_TOUR_TYPES.includes(requestedType as VirtualTourType)) {
      throw new AppError(
        `Invalid virtual tour type. Allowed: ${VIRTUAL_TOUR_TYPES.join(", ")}`,
        400
      );
    }
    const type = requestedType as VirtualTourType;
    const caption =
      req.body.caption !== undefined ? String(req.body.caption) : undefined;

    const isImageTour = s3Service.isImage(req.file.mimetype);
    // A 360_IMAGE tour must be an image; 360_VIDEO / walkthrough are videos.
    if (type === "360_IMAGE" && !isImageTour) {
      throw new AppError("A 360_IMAGE tour requires an image file", 400);
    }
    if (type !== "360_IMAGE" && isImageTour) {
      throw new AppError(
        `A ${type} tour requires a video file`,
        400
      );
    }

    const result = await s3Service.uploadFile(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype,
      {
        folder: `services/${service.id}/virtual-tours`,
        generateThumbnails: false,
        makePublic: true,
      }
    );

    const media = normalizeMedia(service.media);
    const newTour: ServiceVirtualTour = {
      id: randomUUID(),
      url: result.url,
      type,
      key: result.key,
      caption,
    };
    media.virtualTours = [...media.virtualTours, newTour];

    const updated = await prisma.service.update({
      where: { id: service.id },
      data: { media: media as unknown as object },
    });

    res.status(201).json({
      success: true,
      message: "Virtual tour uploaded successfully",
      data: {
        virtualTour: newTour,
        media: updated.media,
      },
    });
  })
);

// ============================================
// AMENITY & POLICY MANAGEMENT ENDPOINTS (owning Vendor only)
// ============================================

/**
 * Normalize the persisted policies JSON into a plain object so partial
 * updates can be merged without discarding unrelated policy fields.
 */
function normalizePolicies(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

/**
 * PUT /services/:id/amenities
 * Set / replace the amenity selection for a service. Accepts a list of
 * (predefined) selected amenities plus an optional list of custom amenities.
 * The two lists are merged; custom amenities are flagged and assigned a
 * generated id when one is not supplied.
 */
router.put(
  "/:id/amenities",
  authenticate,
  authorize("VENDOR"),
  validate(updateAmenitiesSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const service = await loadOwnedService(req);

    const { amenities = [], customAmenities = [] } = req.body as {
      amenities?: Array<Record<string, unknown> & { id?: string; custom?: boolean }>;
      customAmenities?: Array<Record<string, unknown> & { id?: string }>;
    };

    // Selected (predefined) amenities keep their flags as provided.
    const selected = amenities.map((a) => ({
      ...a,
      custom: a.custom ?? false,
    }));

    // Custom additions are always flagged custom and given a stable id.
    const custom = customAmenities.map((a) => ({
      ...a,
      id: a.id ?? randomUUID(),
      custom: true,
    }));

    const merged = [...selected, ...custom];

    const updated = await prisma.service.update({
      where: { id: service.id },
      data: { amenities: merged as unknown as object },
    });

    res.json({
      success: true,
      message: "Amenities updated successfully",
      data: { amenities: updated.amenities },
    });
  })
);

/**
 * PUT /services/:id/policies
 * Configure cancellation policy (free window + timeframe-based refund tiers),
 * house rules (check-in/out, conduct), and general service policies. Performs
 * a shallow merge into the existing policies so a partial update does not
 * clear unrelated policy groups.
 */
router.put(
  "/:id/policies",
  authenticate,
  authorize("VENDOR"),
  validate(updatePoliciesSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const service = await loadOwnedService(req);

    const existing = normalizePolicies(service.policies);
    const merged = { ...existing, ...(req.body as Record<string, unknown>) };

    const updated = await prisma.service.update({
      where: { id: service.id },
      data: { policies: merged as unknown as object },
    });

    res.json({
      success: true,
      message: "Policies updated successfully",
      data: { policies: updated.policies },
    });
  })
);

export default router;
