import { z } from "zod";

// ============================================
// PHOTOGRAPHY SERVICE VALIDATION SCHEMAS
// ============================================
// Photography services have no dedicated relational model; their full domain
// configuration is persisted as a single typed JSON object on the owning
// Service (`photographyConfig` field). The config captures:
//   - packages: bookable shoot packages (pre-wedding, wedding, candid, drone).
//   - equipment: cameras / lenses / drones / lighting the studio provides.
//   - deliveryTimelines: turnaround commitments for edited photos, RAWs, etc.
//   - galleries: sample photo galleries grouped by category.

// Allowed package types (mirrors task 18.1 acceptance criteria).
export const photographyPackageTypeEnum = z.enum([
  "PRE_WEDDING",
  "WEDDING",
  "CANDID",
  "DRONE",
  "MATERNITY",
  "NEWBORN",
  "EVENT",
  "CORPORATE",
  "PRODUCT",
  "FASHION",
  "OTHER",
]);

// A single bookable photography package.
export const photographyPackageSchema = z.object({
  name: z.string().min(2, "Package name must be at least 2 characters"),
  type: photographyPackageTypeEnum,
  description: z.string().optional().nullable(),
  // Duration of coverage in hours (e.g. an 8-hour wedding shoot).
  durationHours: z
    .number()
    .positive("Duration must be greater than zero")
    .max(720, "Duration is unrealistically large"),
  photographerCount: z
    .number()
    .int("Photographer count must be a whole number")
    .min(1, "At least one photographer is required")
    .default(1),
  price: z.number().min(0, "Price cannot be negative"),
  // Concrete deliverables, e.g. "300 edited photos", "1 cinematic film".
  deliverables: z.array(z.string().min(1)).optional().default([]),
  // Optional add-ons included with this package.
  inclusions: z.array(z.string().min(1)).optional().default([]),
});

// A single piece of equipment the studio offers.
export const photographyEquipmentSchema = z.object({
  name: z.string().min(1, "Equipment name is required"),
  category: z
    .enum(["CAMERA", "LENS", "DRONE", "LIGHTING", "AUDIO", "STABILIZER", "OTHER"])
    .default("OTHER"),
  quantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .default(1),
  details: z.string().optional().nullable(),
});

// Delivery timeline commitments (in days). All optional so studios can
// declare only the timelines that apply to their workflow.
export const photographyDeliveryTimelinesSchema = z.object({
  editedPhotosDays: z
    .number()
    .int()
    .min(0, "Timeline cannot be negative")
    .optional(),
  rawPhotosDays: z.number().int().min(0).optional(),
  albumDays: z.number().int().min(0).optional(),
  videoDays: z.number().int().min(0).optional(),
  teaserDays: z.number().int().min(0).optional(),
});

// A sample gallery image.
export const photographyGalleryImageSchema = z.object({
  url: z.string().url("Gallery image must be a valid URL"),
  caption: z.string().optional().nullable(),
});

// A sample photo gallery grouped by category.
export const photographyGallerySchema = z.object({
  title: z.string().min(1, "Gallery title is required"),
  category: z.string().min(1).optional().nullable(),
  coverPhoto: z.string().url("Cover photo must be a valid URL").optional().nullable(),
  images: z.array(photographyGalleryImageSchema).optional().default([]),
});

/**
 * Full photography configuration (PUT replace).
 */
export const photographyConfigSchema = z.object({
  packages: z.array(photographyPackageSchema).optional().default([]),
  equipment: z.array(photographyEquipmentSchema).optional().default([]),
  deliveryTimelines: photographyDeliveryTimelinesSchema.optional().default({}),
  galleries: z.array(photographyGallerySchema).optional().default([]),
});

// Update schema for a single package (PATCH semantics, all fields optional).
export const updatePhotographyPackageSchema = photographyPackageSchema.partial();

// Update schema for a single gallery (PATCH semantics, all fields optional).
export const updatePhotographyGallerySchema = photographyGallerySchema.partial();

export type PhotographyPackageInput = z.infer<typeof photographyPackageSchema>;
export type PhotographyGalleryInput = z.infer<typeof photographyGallerySchema>;
export type PhotographyConfigInput = z.infer<typeof photographyConfigSchema>;
