import { z } from "zod";

// ============================================
// DJ & MUSIC SERVICE VALIDATION SCHEMAS
// ============================================
// DJ / music services are stored as a single typed JSON object on the owning
// Service (`djConfig` field). The config captures:
//   - equipment: speakers, lights, stage setup, etc.
//   - genres: music genre specializations.
//   - packages: bundled offerings with package-based pricing.
//   - hourlyRate: optional hourly pricing for à la carte bookings.

// Equipment category.
export const djEquipmentCategoryEnum = z.enum([
  "SPEAKERS",
  "LIGHTS",
  "STAGE_SETUP",
  "MIXER",
  "MICROPHONE",
  "SUBWOOFER",
  "SMOKE_MACHINE",
  "LED_WALL",
  "OTHER",
]);

// A single equipment line item.
export const djEquipmentSchema = z.object({
  name: z.string().min(1, "Equipment name is required"),
  category: djEquipmentCategoryEnum.default("OTHER"),
  quantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .default(1),
  specification: z.string().optional().nullable(),
});

// A bundled DJ package with package-based pricing.
export const djPackageSchema = z.object({
  name: z.string().min(2, "Package name must be at least 2 characters"),
  description: z.string().optional().nullable(),
  // Duration of the booking covered by the package, in hours.
  durationHours: z
    .number()
    .positive("Duration must be greater than zero")
    .max(72, "Duration is unrealistically large"),
  price: z.number().min(0, "Price cannot be negative"),
  // Equipment / services bundled into this package.
  inclusions: z.array(z.string().min(1)).optional().default([]),
  // Genres emphasised by this package (subset of the studio's genres).
  genres: z.array(z.string().min(1)).optional().default([]),
});

/**
 * Full DJ configuration (PUT replace).
 *
 * Pricing supports two complementary models:
 *   - package-based: via the `packages` array.
 *   - hourly: via the optional `hourlyRate`.
 * At least one pricing model must be present so the listing is bookable.
 */
export const djConfigSchema = z
  .object({
    equipment: z.array(djEquipmentSchema).optional().default([]),
    genres: z.array(z.string().min(1)).optional().default([]),
    packages: z.array(djPackageSchema).optional().default([]),
    hourlyRate: z
      .number()
      .min(0, "Hourly rate cannot be negative")
      .optional()
      .nullable(),
    minimumHours: z
      .number()
      .int("Minimum hours must be a whole number")
      .min(1, "Minimum hours must be at least 1")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const hasPackages = (data.packages?.length ?? 0) > 0;
    const hasHourly = data.hourlyRate !== undefined && data.hourlyRate !== null;
    if (!hasPackages && !hasHourly) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Provide at least one pricing model: a package or an hourly rate",
        path: ["packages"],
      });
    }
  });

// PATCH schema for a single package.
export const updateDjPackageSchema = djPackageSchema.partial();

export type DjEquipmentInput = z.infer<typeof djEquipmentSchema>;
export type DjPackageInput = z.infer<typeof djPackageSchema>;
export type DjConfigInput = z.infer<typeof djConfigSchema>;
