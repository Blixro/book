import { z } from "zod";

// ============================================
// FOOD MENU VALIDATION SCHEMAS
// ============================================
// Mirrors the Prisma `FoodMenu` model (fields: name, menuType, categories,
// liveCounters, perPlatePrice, minimumOrder, photos). Provides detailed,
// nested validation for the categories -> items structure, live counters,
// per-plate pricing and minimum order quantity.

// Supported menu types (7+). Mirrors design FoodMenu.type union.
export const menuTypeEnum = z.enum([
  "VEG",
  "NON_VEG",
  "JAIN",
  "VEG_EGG",
  "PREMIUM_NON_VEG",
  "CHINESE",
  "CONTINENTAL",
]);

// How an item is presented to guests. Mirrors design MenuItem.servingStyle.
export const servingStyleEnum = z.enum(["BUFFET", "SERVED", "LIVE_COUNTER"]);

/**
 * Single menu item schema. Captures item name, description, photo, dietary
 * tags (e.g. "VEGAN", "GLUTEN_FREE", "CONTAINS_NUTS") and spice level (0-5).
 */
export const menuItemSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Item name is required"),
  description: z.string().optional().nullable(),
  cuisine: z.string().optional(),
  dietaryTags: z.array(z.string()).optional().default([]),
  spiceLevel: z
    .number()
    .int("Spice level must be a whole number")
    .min(0, "Spice level cannot be negative")
    .max(5, "Spice level cannot exceed 5")
    .optional(),
  servingStyle: servingStyleEnum.optional(),
  photo: z.string().url("Item photo must be a valid URL").optional().nullable(),
});

/**
 * Menu category groups items (e.g. "Starters", "Main Course", "Desserts").
 */
export const menuCategorySchema = z.object({
  name: z.string().min(1, "Category name is required"),
  items: z
    .array(menuItemSchema)
    .min(1, "A category must contain at least one item"),
});

/**
 * Live counter schema (chaat, pasta, dosa, etc.). Captures the counter name,
 * the items served at it, an optional add-on price and the staff required.
 */
export const liveCounterSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Live counter name is required"),
  items: z.array(z.string()).optional().default([]),
  price: z
    .number()
    .min(0, "Live counter price cannot be negative")
    .optional(),
  staffRequired: z
    .number()
    .int("Staff required must be a whole number")
    .min(0, "Staff required cannot be negative")
    .optional(),
});

/**
 * Single photo schema for food menu galleries.
 */
export const foodMenuPhotoSchema = z.object({
  id: z.string().optional(),
  url: z.string().url("Photo URL must be a valid URL"),
  thumbnail: z.string().url("Thumbnail must be a valid URL").optional(),
  caption: z.string().optional(),
  order: z.number().int().optional(),
});

/**
 * Create food menu schema.
 *
 * Owns FOOD MENU CREATION + CONFIGURATION. Enforces a nested
 * categories -> items structure, supports live counters, per-plate pricing
 * and minimum order quantity.
 */
export const createFoodMenuSchema = z.object({
  name: z.string().min(2, "Menu name must be at least 2 characters"),
  menuType: menuTypeEnum,

  // Nested categories -> items structure (at least one category required).
  categories: z
    .array(menuCategorySchema)
    .min(1, "A menu must contain at least one category"),

  // Live counters (chaat, pasta, dosa, etc.) are optional.
  liveCounters: z.array(liveCounterSchema).optional().default([]),

  // Per-plate pricing and minimum order quantity.
  perPlatePrice: z.number().positive("Per-plate price must be positive"),
  minimumOrder: z
    .number()
    .int("Minimum order must be a whole number")
    .min(0, "Minimum order cannot be negative")
    .optional()
    .nullable(),

  // Media
  photos: z.array(foodMenuPhotoSchema).optional().default([]),
});

/**
 * Update food menu schema.
 * All fields optional so vendors can patch individual attributes.
 */
export const updateFoodMenuSchema = z.object({
  name: z
    .string()
    .min(2, "Menu name must be at least 2 characters")
    .optional(),
  menuType: menuTypeEnum.optional(),

  categories: z
    .array(menuCategorySchema)
    .min(1, "A menu must contain at least one category")
    .optional(),

  liveCounters: z.array(liveCounterSchema).optional(),

  perPlatePrice: z
    .number()
    .positive("Per-plate price must be positive")
    .optional(),
  minimumOrder: z
    .number()
    .int("Minimum order must be a whole number")
    .min(0, "Minimum order cannot be negative")
    .optional()
    .nullable(),

  photos: z.array(foodMenuPhotoSchema).optional(),
});
