import { z } from "zod";
import { inclusionItemSchema } from "./packageTemplate";
import { VENDOR_TYPES } from "./vendor";

// ============================================================================
// SERVICE TEMPLATE VALIDATION SCHEMAS
// ----------------------------------------------------------------------------
// Admin-defined service blueprints per category. A vendor picks one when
// creating a service and the whole service form is pre-filled from it; the
// vendor then tweaks / extends the details. See routes/serviceTemplates.ts.
// ============================================================================

const SERVICE_TYPES = VENDOR_TYPES;
const STATUS = ["ACTIVE", "INACTIVE"] as const;

export const createServiceTemplateSchema = z.object({
  categoryId: z.string().uuid("categoryId must be a valid UUID"),
  subCategoryId: z.string().uuid("subCategoryId must be a valid UUID").nullish(),
  serviceType: z.enum(SERVICE_TYPES),
  name: z.string().min(1, "Template name is required").max(255),
  description: z.string().max(4000).optional(),
  icon: z.string().max(16).optional(),
  // Free-form JSON skeletons copied into the new service on apply.
  amenities: z.any().optional(),
  pricing: z.any().optional(),
  policies: z.any().optional(),
  inclusions: z.array(inclusionItemSchema).optional(),
  typeConfig: z.any().optional(),
  highlights: z.array(z.string().max(200)).optional().default([]),
  displayOrder: z.coerce.number().int().min(0).optional().default(0),
  status: z.enum(STATUS).optional().default("ACTIVE"),
});

export const updateServiceTemplateSchema = z
  .object({
    categoryId: z.string().uuid().optional(),
    subCategoryId: z.string().uuid().nullish(),
    serviceType: z.enum(SERVICE_TYPES).optional(),
    name: z.string().min(1).max(255).optional(),
    description: z.string().max(4000).nullish(),
    icon: z.string().max(16).nullish(),
    amenities: z.any().optional(),
    pricing: z.any().optional(),
    policies: z.any().optional(),
    inclusions: z.array(inclusionItemSchema).nullish(),
    typeConfig: z.any().optional(),
    highlights: z.array(z.string().max(200)).optional(),
    displayOrder: z.coerce.number().int().min(0).optional(),
    status: z.enum(STATUS).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be supplied to update the template",
  });

export const listServiceTemplatesQuerySchema = z.object({
  categoryId: z.string().uuid().optional(),
  subCategoryId: z.string().uuid().optional(),
  serviceType: z.enum(SERVICE_TYPES).optional(),
  status: z.enum(STATUS).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(200).optional().default(50),
});

export const serviceTemplateIdParamSchema = z.object({
  id: z.string().uuid("A valid service template id is required"),
});

export type CreateServiceTemplateInput = z.infer<typeof createServiceTemplateSchema>;
export type UpdateServiceTemplateInput = z.infer<typeof updateServiceTemplateSchema>;
