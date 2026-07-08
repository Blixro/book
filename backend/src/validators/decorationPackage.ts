import { z } from "zod";

// ============================================
// DECORATION PACKAGE VALIDATION SCHEMAS
// ============================================
// Mirrors the Prisma `DecorationPackage` model (fields: name, tier,
// description, inclusions [String array], price [Decimal], photos [Json],
// setupTime [Int, minutes]). Supports the 4 decoration tiers and free-form
// inclusions such as flowers, lighting, stage setup and entry gate.

// Supported decoration tiers. Mirrors design DecorationPackage.tier union.
export const decorationTierEnum = z.enum([
  "BASIC",
  "STANDARD",
  "PREMIUM",
  "LUXURY",
]);

/**
 * Single photo schema for decoration package galleries.
 */
export const decorationPhotoSchema = z.object({
  id: z.string().optional(),
  url: z.string().url("Photo URL must be a valid URL"),
  thumbnail: z.string().url("Thumbnail must be a valid URL").optional(),
  caption: z.string().optional(),
  order: z.number().int().optional(),
});

/**
 * Create decoration package schema.
 *
 * Owns DECORATION PACKAGE CREATION + CONFIGURATION. Enforces a tier
 * selection, a list of inclusions (e.g. flowers, lighting, stage setup,
 * entry gate), a positive price, optional setup time (in minutes) and
 * multiple photos per package.
 */
export const createDecorationPackageSchema = z.object({
  name: z.string().min(2, "Package name must be at least 2 characters"),
  tier: decorationTierEnum,
  description: z.string().optional().nullable(),

  // Inclusions list (flowers, lighting, stage setup, entry gate, etc.).
  inclusions: z
    .array(z.string().min(1, "Inclusion cannot be empty"))
    .min(1, "A package must contain at least one inclusion"),

  // Pricing
  price: z.number().positive("Price must be positive"),

  // Setup time requirement in minutes.
  setupTime: z
    .number()
    .int("Setup time must be a whole number of minutes")
    .min(0, "Setup time cannot be negative")
    .optional()
    .nullable(),

  // Media (multiple photos per package).
  photos: z.array(decorationPhotoSchema).optional().default([]),
});

/**
 * Update decoration package schema.
 * All fields optional so vendors can patch individual attributes.
 */
export const updateDecorationPackageSchema = z.object({
  name: z
    .string()
    .min(2, "Package name must be at least 2 characters")
    .optional(),
  tier: decorationTierEnum.optional(),
  description: z.string().optional().nullable(),

  inclusions: z
    .array(z.string().min(1, "Inclusion cannot be empty"))
    .min(1, "A package must contain at least one inclusion")
    .optional(),

  price: z.number().positive("Price must be positive").optional(),

  setupTime: z
    .number()
    .int("Setup time must be a whole number of minutes")
    .min(0, "Setup time cannot be negative")
    .optional()
    .nullable(),

  photos: z.array(decorationPhotoSchema).optional(),
});
