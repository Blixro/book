import { z } from "zod";

// ============================================
// TENT HOUSE SERVICE VALIDATION SCHEMAS
// ============================================
// Tent house services are stored as a single typed JSON object on the owning
// Service (`tentHouseConfig` field). The config captures:
//   - tentTypes: bookable tent / pandal types with their capacities.
//   - inventory: rentable equipment (chairs, tables, cutlery, AC, fans).
//   - customPackages: vendor-defined bundles combining tents + inventory.

// Tent type classification.
export const tentTypeEnum = z.enum([
  "SHAMIANA",
  "PANDAL",
  "GERMAN_HANGAR",
  "DOME",
  "CANOPY",
  "MARQUEE",
  "RAJASTHANI",
  "OTHER",
]);

// A single bookable tent type with capacity + pricing.
export const tentTypeSchema = z.object({
  name: z.string().min(2, "Tent name must be at least 2 characters"),
  type: tentTypeEnum,
  description: z.string().optional().nullable(),
  // Guest capacity range the tent comfortably accommodates.
  capacity: z
    .object({
      minimum: z.number().int().min(0),
      maximum: z.number().int().min(1),
    })
    .refine((c) => c.maximum >= c.minimum, {
      message: "Maximum capacity cannot be less than minimum capacity",
      path: ["maximum"],
    }),
  // Footprint in square feet, when applicable.
  areaSqFt: z.number().min(0).optional().nullable(),
  price: z.number().min(0, "Price cannot be negative"),
  photos: z.array(z.string().url()).optional().default([]),
});

// Inventory item category.
export const tentInventoryCategoryEnum = z.enum([
  "CHAIRS",
  "TABLES",
  "CUTLERY",
  "AC",
  "FANS",
  "FLOORING",
  "LIGHTING",
  "STAGE",
  "SOFA",
  "CROCKERY",
  "OTHER",
]);

// A single rentable inventory line item.
export const tentInventoryItemSchema = z.object({
  name: z.string().min(1, "Inventory item name is required"),
  category: tentInventoryCategoryEnum.default("OTHER"),
  // Total units the vendor owns / can supply.
  totalQuantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(0, "Quantity cannot be negative"),
  // Rental price per unit.
  unitPrice: z.number().min(0, "Unit price cannot be negative"),
  unit: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
});

// A vendor-defined custom package combining tents + inventory.
export const tentCustomPackageSchema = z.object({
  name: z.string().min(2, "Package name must be at least 2 characters"),
  description: z.string().optional().nullable(),
  // Recommended guest capacity for the package.
  guestCapacity: z.number().int().min(1).optional().nullable(),
  inclusions: z.array(z.string().min(1)).optional().default([]),
  price: z.number().min(0, "Price cannot be negative"),
});

/**
 * Full tent house configuration (PUT replace).
 */
export const tentHouseConfigSchema = z.object({
  tentTypes: z.array(tentTypeSchema).optional().default([]),
  inventory: z.array(tentInventoryItemSchema).optional().default([]),
  customPackages: z.array(tentCustomPackageSchema).optional().default([]),
});

// PATCH schema for a single tent type.
export const updateTentTypeSchema = tentTypeSchema.partial();

// PATCH schema for a single inventory item.
export const updateTentInventoryItemSchema = tentInventoryItemSchema.partial();

// PATCH schema for a single custom package.
export const updateTentCustomPackageSchema = tentCustomPackageSchema.partial();

export type TentTypeInput = z.infer<typeof tentTypeSchema>;
export type TentInventoryItemInput = z.infer<typeof tentInventoryItemSchema>;
export type TentCustomPackageInput = z.infer<typeof tentCustomPackageSchema>;
export type TentHouseConfigInput = z.infer<typeof tentHouseConfigSchema>;
