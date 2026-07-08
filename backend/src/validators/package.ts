import { z } from "zod";

// ============================================
// PACKAGE VALIDATION SCHEMAS  (Tasks 40.1 / 40.2 / 40.3 — Req 6.3 / 6.4 / 6.5)
// ============================================

/** A single service line within a package. */
export const packageServiceLineSchema = z.object({
  serviceId: z.string().uuid("serviceId must be a valid UUID"),
  serviceName: z.string().min(1).max(255).optional(),
  /** Individual (standalone) price of this service. */
  amount: z.coerce.number().min(0, "amount cannot be negative"),
  vendorId: z.string().uuid().optional(),
  customizations: z.record(z.any()).optional(),
});

/**
 * POST /admin/packages (Req 6.3) — pre-built package management.
 * Admin defines a bundle of services and an explicit discount %; the final
 * price is calculated from the base total and the discount.
 */
export const createPrebuiltPackageSchema = z.object({
  name: z.string().min(1, "Package name is required").max(255),
  description: z.string().max(2000).optional(),
  services: z
    .array(packageServiceLineSchema)
    .min(2, "A package must contain at least two services"),
  discountPercentage: z.coerce
    .number()
    .min(0, "Discount cannot be negative")
    .max(100, "Discount cannot exceed 100%")
    .optional()
    .default(0),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

/** PUT /admin/packages/:id — update a pre-built package (all fields optional). */
export const updatePrebuiltPackageSchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    description: z.string().max(2000).nullable().optional(),
    services: z.array(packageServiceLineSchema).min(2).optional(),
    discountPercentage: z.coerce.number().min(0).max(100).optional(),
    status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be supplied to update the package",
  });

/**
 * POST /packages/custom (Req 6.4) — custom package builder.
 * The user selects multiple services and an event date; the system checks
 * availability for all of them and computes the bundle discount (5%–15%).
 */
export const buildCustomPackageSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  services: z
    .array(packageServiceLineSchema)
    .min(2, "A custom package must contain at least two services"),
  eventDate: z.coerce.date({
    errorMap: () => ({ message: "A valid event date is required" }),
  }),
  eventEndDate: z.coerce.date().optional(),
  guestCount: z.coerce.number().int().positive().optional(),
  /** Persist the built package as a reusable CUSTOM package (default true). */
  persist: z.boolean().optional().default(true),
});

/**
 * POST /packages/:id/book (Req 6.5) — package booking flow.
 * Creates a single booking from a (pre-built or custom) package, with separate
 * booking_services line items and unified milestone payments.
 */
export const bookPackageSchema = z.object({
  eventDate: z.coerce.date({
    errorMap: () => ({ message: "A valid event date is required" }),
  }),
  eventEndDate: z.coerce.date().optional(),
  eventType: z.string().min(1).max(100).optional(),
  eventTime: z.string().min(1).max(50).optional(),
  guestCount: z.coerce.number().int().positive().optional(),
  specialRequests: z.string().max(2000).optional(),
  paymentMethod: z.string().min(1).max(50).optional(),
  // Optional pricing overrides (GST / platform fee). Defaults applied by engine.
  taxPercent: z.coerce.number().min(0).max(100).optional(),
  platformFeePercent: z.coerce.number().min(0).max(100).optional(),
});

/** :id param for package routes. */
export const packageIdParamSchema = z.object({
  id: z.string().uuid("A valid package id is required"),
});

/** GET /packages list query. */
export const listPackagesQuerySchema = z.object({
  type: z.enum(["PRE_BUILT", "CUSTOM"]).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "DRAFT"]).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

export type CreatePrebuiltPackageInput = z.infer<
  typeof createPrebuiltPackageSchema
>;
export type BuildCustomPackageInput = z.infer<typeof buildCustomPackageSchema>;
export type BookPackageInput = z.infer<typeof bookPackageSchema>;
