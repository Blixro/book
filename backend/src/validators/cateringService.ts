import { z } from "zod";

// ============================================
// CATERING SERVICE VALIDATION SCHEMAS
// ============================================
// Catering services reuse a banquet-hall-style menu system but are stored as a
// single typed JSON object on the owning Service (`cateringConfig` field).
// The config captures:
//   - menus: per-plate menus with categorized items and per-plate pricing.
//   - liveCounters: live cooking stations with their own pricing.
//   - beveragePackages: drink packages (mocktails, soft drinks, etc.).
//   - cuisines / dietary options offered.

// Menu type (mirrors banquet FoodMenu.type).
export const cateringMenuTypeEnum = z.enum([
  "VEG",
  "NON_VEG",
  "JAIN",
  "VEG_EGG",
  "PREMIUM_NON_VEG",
  "CHINESE",
  "CONTINENTAL",
  "SOUTH_INDIAN",
  "NORTH_INDIAN",
  "MULTI_CUISINE",
]);

// A single dish within a menu category.
export const cateringMenuItemSchema = z.object({
  name: z.string().min(1, "Item name is required"),
  cuisine: z.string().optional().nullable(),
  dietaryTags: z.array(z.string().min(1)).optional().default([]),
  spiceLevel: z
    .number()
    .int()
    .min(0, "Spice level cannot be negative")
    .max(5, "Spice level cannot exceed 5")
    .optional(),
  servingStyle: z
    .enum(["BUFFET", "SERVED", "LIVE_COUNTER"])
    .default("BUFFET"),
  photo: z.string().url("Item photo must be a valid URL").optional().nullable(),
});

// A named group of menu items (e.g. "Starters", "Main Course", "Desserts").
export const cateringMenuCategorySchema = z.object({
  name: z.string().min(1, "Category name is required"),
  items: z.array(cateringMenuItemSchema).optional().default([]),
});

// A complete per-plate menu.
export const cateringMenuSchema = z.object({
  name: z.string().min(2, "Menu name must be at least 2 characters"),
  type: cateringMenuTypeEnum,
  categories: z.array(cateringMenuCategorySchema).optional().default([]),
  perPlatePrice: z.number().min(0, "Per-plate price cannot be negative"),
  // Minimum number of plates that must be ordered for this menu.
  minimumOrder: z
    .number()
    .int("Minimum order must be a whole number")
    .min(1, "Minimum order must be at least 1")
    .default(1),
  photos: z.array(z.string().url()).optional().default([]),
});

// A live cooking counter.
export const cateringLiveCounterSchema = z.object({
  name: z.string().min(1, "Live counter name is required"),
  items: z.array(z.string().min(1)).optional().default([]),
  // Price per plate / per guest for this counter.
  price: z.number().min(0, "Price cannot be negative"),
  staffRequired: z
    .number()
    .int("Staff count must be a whole number")
    .min(0)
    .default(0),
  minimumOrder: z.number().int().min(0).optional(),
});

// A beverage package.
export const cateringBeveragePackageSchema = z.object({
  name: z.string().min(1, "Beverage package name is required"),
  type: z
    .enum(["SOFT_DRINKS", "MOCKTAILS", "JUICES", "HOT_BEVERAGES", "MIXED"])
    .default("MIXED"),
  items: z.array(z.string().min(1)).optional().default([]),
  pricePerGuest: z.number().min(0, "Price cannot be negative"),
});

/**
 * Full catering configuration (PUT replace).
 */
export const cateringConfigSchema = z.object({
  menus: z.array(cateringMenuSchema).optional().default([]),
  liveCounters: z.array(cateringLiveCounterSchema).optional().default([]),
  beveragePackages: z
    .array(cateringBeveragePackageSchema)
    .optional()
    .default([]),
  cuisines: z.array(z.string().min(1)).optional().default([]),
  dietaryOptions: z.array(z.string().min(1)).optional().default([]),
});

// PATCH schema for a single menu.
export const updateCateringMenuSchema = cateringMenuSchema.partial();

// PATCH schema for a single live counter.
export const updateCateringLiveCounterSchema =
  cateringLiveCounterSchema.partial();

// PATCH schema for a single beverage package.
export const updateCateringBeveragePackageSchema =
  cateringBeveragePackageSchema.partial();

export type CateringMenuInput = z.infer<typeof cateringMenuSchema>;
export type CateringLiveCounterInput = z.infer<
  typeof cateringLiveCounterSchema
>;
export type CateringBeveragePackageInput = z.infer<
  typeof cateringBeveragePackageSchema
>;
export type CateringConfigInput = z.infer<typeof cateringConfigSchema>;
