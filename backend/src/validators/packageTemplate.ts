import { z } from "zod";
import { VENDOR_TYPES } from "./vendor";

// ============================================================================
// PACKAGE TEMPLATE + VENDOR PACKAGE VALIDATION SCHEMAS
// ----------------------------------------------------------------------------
// Package templates are the admin-curated "blueprints" (Basic → Royal) grouped
// by category / sub-category. Vendors browse them and either:
//   1. apply a template  -> a VendorPackage seeded from the template, or
//   2. add a custom one  -> a VendorPackage with isCustom = true.
// ============================================================================

const TIERS = ["BASIC", "STANDARD", "PREMIUM", "GRAND", "ROYAL"] as const;
const PRICE_UNITS = [
  "FIXED",
  "PER_DAY",
  "PER_NIGHT",
  "PER_PLATE",
  "PER_EVENT",
  "PER_PERSON",
] as const;
const SERVICE_TYPES = VENDOR_TYPES;
const STATUS = ["ACTIVE", "INACTIVE"] as const;

/** A single line item that makes up a package: what's included. */
export const inclusionItemSchema = z.object({
  item: z.string().min(1, "inclusion item label is required").max(120),
  detail: z.string().max(500).optional().default(""),
});

// ---------------------------------------------------------------------------
// Admin: package templates
// ---------------------------------------------------------------------------

export const createPackageTemplateSchema = z.object({
  categoryId: z.string().uuid("categoryId must be a valid UUID"),
  subCategoryId: z.string().uuid("subCategoryId must be a valid UUID").nullish(),
  serviceType: z.enum(SERVICE_TYPES).nullish(),
  name: z.string().min(1, "Template name is required").max(255),
  tier: z.enum(TIERS),
  description: z.string().max(2000).optional(),
  suggestedPrice: z.coerce.number().min(0, "suggestedPrice cannot be negative"),
  priceUnit: z.enum(PRICE_UNITS).optional().default("FIXED"),
  altPrice: z.coerce.number().min(0).nullish(),
  altPriceLabel: z.string().max(120).nullish(),
  capacity: z.string().max(120).optional(),
  duration: z.string().max(120).optional(),
  inclusions: z.array(inclusionItemSchema).min(1, "At least one inclusion is required"),
  highlights: z.array(z.string().max(200)).optional().default([]),
  displayOrder: z.coerce.number().int().min(0).optional().default(0),
  status: z.enum(STATUS).optional().default("ACTIVE"),
});

export const updatePackageTemplateSchema = z
  .object({
    categoryId: z.string().uuid().optional(),
    subCategoryId: z.string().uuid().nullish(),
    serviceType: z.enum(SERVICE_TYPES).nullish(),
    name: z.string().min(1).max(255).optional(),
    tier: z.enum(TIERS).optional(),
    description: z.string().max(2000).nullish(),
    suggestedPrice: z.coerce.number().min(0).optional(),
    priceUnit: z.enum(PRICE_UNITS).optional(),
    altPrice: z.coerce.number().min(0).nullish(),
    altPriceLabel: z.string().max(120).nullish(),
    capacity: z.string().max(120).nullish(),
    duration: z.string().max(120).nullish(),
    inclusions: z.array(inclusionItemSchema).min(1).optional(),
    highlights: z.array(z.string().max(200)).optional(),
    displayOrder: z.coerce.number().int().min(0).optional(),
    status: z.enum(STATUS).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be supplied to update the template",
  });

export const listPackageTemplatesQuerySchema = z.object({
  categoryId: z.string().uuid().optional(),
  subCategoryId: z.string().uuid().optional(),
  serviceType: z.enum(SERVICE_TYPES).optional(),
  tier: z.enum(TIERS).optional(),
  status: z.enum(STATUS).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(200).optional().default(50),
});

export const packageTemplateIdParamSchema = z.object({
  id: z.string().uuid("A valid package template id is required"),
});

// ---------------------------------------------------------------------------
// Vendor: package offerings
// ---------------------------------------------------------------------------

/** POST /vendor/packages/apply-template — copy a template into a vendor offering. */
export const applyTemplateSchema = z.object({
  templateId: z.string().uuid("templateId must be a valid UUID"),
  serviceId: z.string().uuid().nullish(),
  // Optional overrides; when omitted the template's values are copied as-is.
  name: z.string().min(1).max(255).optional(),
  price: z.coerce.number().min(0).optional(),
  priceUnit: z.enum(PRICE_UNITS).optional(),
  description: z.string().max(2000).optional(),
  inclusions: z.array(inclusionItemSchema).optional(),
  status: z.enum(STATUS).optional().default("ACTIVE"),
});

/** POST /vendor/packages — a fully custom vendor package (no template). */
export const createVendorPackageSchema = z.object({
  serviceId: z.string().uuid().nullish(),
  templateId: z.string().uuid().nullish(),
  name: z.string().min(1, "Package name is required").max(255),
  tier: z.enum(TIERS).nullish(),
  description: z.string().max(2000).optional(),
  price: z.coerce.number().min(0, "price cannot be negative"),
  priceUnit: z.enum(PRICE_UNITS).optional().default("FIXED"),
  inclusions: z.array(inclusionItemSchema).min(1, "At least one inclusion is required"),
  status: z.enum(STATUS).optional().default("ACTIVE"),
});

export const updateVendorPackageSchema = z
  .object({
    serviceId: z.string().uuid().nullish(),
    name: z.string().min(1).max(255).optional(),
    tier: z.enum(TIERS).nullish(),
    description: z.string().max(2000).nullish(),
    price: z.coerce.number().min(0).optional(),
    priceUnit: z.enum(PRICE_UNITS).optional(),
    inclusions: z.array(inclusionItemSchema).min(1).optional(),
    status: z.enum(STATUS).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be supplied to update the package",
  });

export const vendorPackageIdParamSchema = z.object({
  id: z.string().uuid("A valid vendor package id is required"),
});

export type CreatePackageTemplateInput = z.infer<typeof createPackageTemplateSchema>;
export type UpdatePackageTemplateInput = z.infer<typeof updatePackageTemplateSchema>;
export type ApplyTemplateInput = z.infer<typeof applyTemplateSchema>;
export type CreateVendorPackageInput = z.infer<typeof createVendorPackageSchema>;
