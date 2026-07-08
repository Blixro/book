import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  createServiceTemplateSchema,
  updateServiceTemplateSchema,
  listServiceTemplatesQuerySchema,
  serviceTemplateIdParamSchema,
} from "../validators/serviceTemplate";
import { NotFoundError, BadRequestError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

/**
 * ============================================================================
 * SERVICE TEMPLATES
 * ----------------------------------------------------------------------------
 * Admin-curated service blueprints grouped by category. The vendor service-
 * creation flow is:
 *
 *   1. Vendor opens "Add Service" and chooses a category.
 *      → GET /service-templates?categoryId=...  lists the matching templates.
 *   2. Vendor selects a template.
 *      → GET /service-templates/:id/prefill  returns a ready-to-edit Service
 *        payload (description, amenities, pricing skeleton, policies, type
 *        config) plus the template's package tiers.
 *   3. The form is pre-filled; the vendor edits / adds details and submits the
 *      normal POST /services. Nothing here mutates a Service directly, so the
 *      vendor keeps full control over the final values.
 *
 * Admin CRUD lives at /admin/service-templates; browse is public.
 * ============================================================================
 */

const TEMPLATE_INCLUDE = {
  category: { select: { id: true, name: true, slug: true, icon: true } },
  subCategory: { select: { id: true, name: true, slug: true } },
  packageTemplates: {
    where: { status: "ACTIVE" },
    orderBy: { displayOrder: "asc" },
  },
} satisfies Prisma.ServiceTemplateInclude;

// ============================================================================
// ADMIN ROUTER  — mounted at /admin/service-templates
// ============================================================================

export const adminServiceTemplates = Router();

adminServiceTemplates.post(
  "/",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validate(createServiceTemplateSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;

    const category = await prisma.category.findUnique({
      where: { id: String(body.categoryId) },
    });
    if (!category) throw new NotFoundError("Category not found");

    if (body.subCategoryId) {
      const sub = await prisma.subCategory.findUnique({
        where: { id: String(body.subCategoryId) },
      });
      if (!sub) throw new NotFoundError("Sub-category not found");
      if (sub.categoryId !== category.id) {
        throw new BadRequestError(
          "Sub-category does not belong to the supplied category"
        );
      }
    }

    const template = await prisma.serviceTemplate.create({
      data: {
        categoryId: String(body.categoryId),
        subCategoryId: (body.subCategoryId as string | null) ?? null,
        serviceType: body.serviceType as never,
        name: String(body.name),
        description: (body.description as string | undefined) ?? null,
        icon: (body.icon as string | undefined) ?? null,
        amenities: (body.amenities as Prisma.InputJsonValue) ?? Prisma.DbNull,
        pricing: (body.pricing as Prisma.InputJsonValue) ?? Prisma.DbNull,
        policies: (body.policies as Prisma.InputJsonValue) ?? Prisma.DbNull,
        inclusions: (body.inclusions as Prisma.InputJsonValue) ?? Prisma.DbNull,
        typeConfig: (body.typeConfig as Prisma.InputJsonValue) ?? Prisma.DbNull,
        highlights: (body.highlights as string[]) ?? [],
        displayOrder: (body.displayOrder as number) ?? 0,
        status: (body.status as string) ?? "ACTIVE",
        createdBy: req.user?.id ?? null,
      },
      include: TEMPLATE_INCLUDE,
    });

    res.status(201).json({
      success: true,
      message: "Service template created",
      data: template,
    });
  })
);

adminServiceTemplates.put(
  "/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: serviceTemplateIdParamSchema }),
  validate(updateServiceTemplateSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const existing = await prisma.serviceTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Service template not found");

    const body = req.body as Record<string, unknown>;
    const nextCategoryId =
      (body.categoryId as string | undefined) ?? existing.categoryId;
    if (body.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: String(body.categoryId) },
      });
      if (!category) throw new NotFoundError("Category not found");
    }
    if (body.subCategoryId) {
      const sub = await prisma.subCategory.findUnique({
        where: { id: String(body.subCategoryId) },
      });
      if (!sub) throw new NotFoundError("Sub-category not found");
      if (sub.categoryId !== nextCategoryId) {
        throw new BadRequestError(
          "Sub-category does not belong to the supplied category"
        );
      }
    }

    const data: Prisma.ServiceTemplateUpdateInput = {};
    if (body.categoryId !== undefined)
      data.category = { connect: { id: String(body.categoryId) } };
    if (body.subCategoryId !== undefined)
      data.subCategory = body.subCategoryId
        ? { connect: { id: String(body.subCategoryId) } }
        : { disconnect: true };
    if (body.serviceType !== undefined) data.serviceType = body.serviceType as never;
    if (body.name !== undefined) data.name = String(body.name);
    if (body.description !== undefined)
      data.description = (body.description as string | null) ?? null;
    if (body.icon !== undefined) data.icon = (body.icon as string | null) ?? null;
    if (body.amenities !== undefined)
      data.amenities = (body.amenities as Prisma.InputJsonValue) ?? Prisma.DbNull;
    if (body.pricing !== undefined)
      data.pricing = (body.pricing as Prisma.InputJsonValue) ?? Prisma.DbNull;
    if (body.policies !== undefined)
      data.policies = (body.policies as Prisma.InputJsonValue) ?? Prisma.DbNull;
    if (body.inclusions !== undefined)
      data.inclusions = (body.inclusions as Prisma.InputJsonValue) ?? Prisma.DbNull;
    if (body.typeConfig !== undefined)
      data.typeConfig = (body.typeConfig as Prisma.InputJsonValue) ?? Prisma.DbNull;
    if (body.highlights !== undefined) data.highlights = body.highlights as string[];
    if (body.displayOrder !== undefined)
      data.displayOrder = body.displayOrder as number;
    if (body.status !== undefined) data.status = String(body.status);

    const template = await prisma.serviceTemplate.update({
      where: { id },
      data,
      include: TEMPLATE_INCLUDE,
    });

    res.json({ success: true, message: "Service template updated", data: template });
  })
);

adminServiceTemplates.get(
  "/",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ query: listServiceTemplatesQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const q = req.query as unknown as {
      categoryId?: string;
      subCategoryId?: string;
      serviceType?: string;
      status?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.ServiceTemplateWhereInput = {};
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.subCategoryId) where.subCategoryId = q.subCategoryId;
    if (q.serviceType) where.serviceType = q.serviceType as never;
    if (q.status) where.status = q.status;

    const skip = (q.page - 1) * q.limit;
    const [total, templates] = await Promise.all([
      prisma.serviceTemplate.count({ where }),
      prisma.serviceTemplate.findMany({
        where,
        include: TEMPLATE_INCLUDE,
        orderBy: [{ categoryId: "asc" }, { displayOrder: "asc" }],
        skip,
        take: q.limit,
      }),
    ]);

    res.json({
      success: true,
      data: templates,
      pagination: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages: Math.ceil(total / q.limit),
      },
    });
  })
);

adminServiceTemplates.delete(
  "/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: serviceTemplateIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const existing = await prisma.serviceTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Service template not found");

    await prisma.serviceTemplate.update({
      where: { id },
      data: { status: "INACTIVE" },
    });

    res.json({ success: true, message: "Service template deactivated" });
  })
);

// ============================================================================
// PUBLIC / BROWSE ROUTER  — mounted at /service-templates
// ============================================================================

const serviceTemplateRoutes = Router();

/** GET /service-templates — browse ACTIVE templates (vendor catalogue). */
serviceTemplateRoutes.get(
  "/",
  validateRequest({ query: listServiceTemplatesQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const q = req.query as unknown as {
      categoryId?: string;
      subCategoryId?: string;
      serviceType?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.ServiceTemplateWhereInput = { status: "ACTIVE" };
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.subCategoryId) where.subCategoryId = q.subCategoryId;
    if (q.serviceType) where.serviceType = q.serviceType as never;

    const templates = await prisma.serviceTemplate.findMany({
      where,
      include: TEMPLATE_INCLUDE,
      orderBy: [{ categoryId: "asc" }, { displayOrder: "asc" }],
    });

    res.json({ success: true, data: templates, meta: { total: templates.length } });
  })
);

/** GET /service-templates/:id — template detail (with package tiers). */
serviceTemplateRoutes.get(
  "/:id",
  validateRequest({ params: serviceTemplateIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const template = await prisma.serviceTemplate.findUnique({
      where: { id },
      include: TEMPLATE_INCLUDE,
    });
    if (!template) throw new NotFoundError("Service template not found");
    res.json({ success: true, data: template });
  })
);

/**
 * GET /service-templates/:id/prefill
 * Returns a ready-to-edit Service draft payload derived from the template.
 * The vendor's "Add Service" form binds to this so all fields arrive
 * pre-populated; the vendor edits and POSTs to /services as usual.
 */
serviceTemplateRoutes.get(
  "/:id/prefill",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validateRequest({ params: serviceTemplateIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const template = await prisma.serviceTemplate.findUnique({
      where: { id },
      include: TEMPLATE_INCLUDE,
    });
    if (!template) throw new NotFoundError("Service template not found");
    if (template.status !== "ACTIVE") {
      throw new BadRequestError("This template is not active");
    }

    // Shape a Service-creation payload. Vendor-specific fields (vendorId,
    // branchId, media) are intentionally left for the vendor to fill.
    const prefill = {
      fromTemplateId: template.id,
      serviceType: template.serviceType,
      categoryId: template.categoryId,
      subCategoryId: template.subCategoryId,
      name: template.name,
      description: template.description,
      status: "DRAFT",
      amenities: template.amenities ?? null,
      pricing: template.pricing ?? null,
      policies: template.policies ?? null,
      // Route the type config into the correct Service column.
      photographyConfig:
        template.serviceType === "PHOTOGRAPHY" ? template.typeConfig ?? null : null,
      cateringConfig:
        template.serviceType === "CATERING" ? template.typeConfig ?? null : null,
      djConfig: template.serviceType === "DJ_MUSIC" ? template.typeConfig ?? null : null,
      tentHouseConfig:
        template.serviceType === "TENT_HOUSE" ? template.typeConfig ?? null : null,
      // Starter package tiers the vendor can keep / edit / remove.
      suggestedPackages: template.packageTemplates.map((p) => ({
        templateId: p.id,
        name: p.name,
        tier: p.tier,
        description: p.description,
        price: Number(p.suggestedPrice),
        priceUnit: p.priceUnit,
        altPrice: p.altPrice != null ? Number(p.altPrice) : null,
        altPriceLabel: p.altPriceLabel,
        capacity: p.capacity,
        duration: p.duration,
        inclusions: p.inclusions,
        highlights: p.highlights,
      })),
      highlights: template.highlights,
    };

    res.json({ success: true, data: prefill });
  })
);

export default serviceTemplateRoutes;
