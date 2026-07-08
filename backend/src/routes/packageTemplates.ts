import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  createPackageTemplateSchema,
  updatePackageTemplateSchema,
  listPackageTemplatesQuerySchema,
  packageTemplateIdParamSchema,
  applyTemplateSchema,
  createVendorPackageSchema,
  updateVendorPackageSchema,
  vendorPackageIdParamSchema,
} from "../validators/packageTemplate";
import {
  AppError,
  NotFoundError,
  BadRequestError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

/**
 * ============================================================================
 * PACKAGE TEMPLATES  +  VENDOR PACKAGES
 * ----------------------------------------------------------------------------
 * Two collaborating concepts:
 *
 *   PackageTemplate  (admin-managed catalogue)
 *     - Tier blueprints (BASIC → ROYAL) grouped by category / sub-category.
 *     - Carry a suggested price + default inclusions (e.g. "Premium Banquet").
 *     - Admin CRUD lives at  /admin/package-templates.
 *     - Browsable (read-only) by everyone at  /package-templates.
 *
 *   VendorPackage    (vendor's own published offering)
 *     - A vendor either APPLIES a template (copies it, then overrides price /
 *       inclusions) or AUTHORS a custom package when no template fits.
 *     - Managed at  /vendor/packages  (VENDOR only).
 * ============================================================================
 */

// Default include for template reads (joins the owning category / sub-category).
const TEMPLATE_INCLUDE = {
  category: { select: { id: true, name: true, slug: true, icon: true } },
  subCategory: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.PackageTemplateInclude;

// ============================================================================
// ADMIN ROUTER  — mounted at /admin/package-templates
// ============================================================================

export const adminPackageTemplates = Router();

/**
 * POST /admin/package-templates
 * Create a package template (tier blueprint) for a category / sub-category.
 */
adminPackageTemplates.post(
  "/",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validate(createPackageTemplateSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;

    // Validate the parent category exists.
    const category = await prisma.category.findUnique({
      where: { id: String(body.categoryId) },
    });
    if (!category) throw new NotFoundError("Category not found");

    // If a sub-category is supplied, it must belong to the same category.
    if (body.subCategoryId) {
      const subCategory = await prisma.subCategory.findUnique({
        where: { id: String(body.subCategoryId) },
      });
      if (!subCategory) throw new NotFoundError("Sub-category not found");
      if (subCategory.categoryId !== category.id) {
        throw new BadRequestError(
          "Sub-category does not belong to the supplied category"
        );
      }
    }

    const template = await prisma.packageTemplate.create({
      data: {
        categoryId: String(body.categoryId),
        subCategoryId: (body.subCategoryId as string | null) ?? null,
        serviceType: (body.serviceType as never) ?? null,
        name: String(body.name),
        tier: body.tier as never,
        description: (body.description as string | undefined) ?? null,
        suggestedPrice: new Prisma.Decimal(body.suggestedPrice as number),
        priceUnit: (body.priceUnit as never) ?? "FIXED",
        altPrice:
          body.altPrice != null ? new Prisma.Decimal(body.altPrice as number) : null,
        altPriceLabel: (body.altPriceLabel as string | null) ?? null,
        capacity: (body.capacity as string | undefined) ?? null,
        duration: (body.duration as string | undefined) ?? null,
        inclusions: body.inclusions as Prisma.InputJsonValue,
        highlights: (body.highlights as string[]) ?? [],
        displayOrder: (body.displayOrder as number) ?? 0,
        status: (body.status as string) ?? "ACTIVE",
        createdBy: req.user?.id ?? null,
      },
      include: TEMPLATE_INCLUDE,
    });

    res.status(201).json({
      success: true,
      message: "Package template created",
      data: template,
    });
  })
);

/**
 * PUT /admin/package-templates/:id
 * Update a package template.
 */
adminPackageTemplates.put(
  "/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: packageTemplateIdParamSchema }),
  validate(updatePackageTemplateSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const existing = await prisma.packageTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Package template not found");

    const body = req.body as Record<string, unknown>;

    // When changing category / sub-category, re-validate the relationship.
    const nextCategoryId =
      (body.categoryId as string | undefined) ?? existing.categoryId;
    if (body.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: String(body.categoryId) },
      });
      if (!category) throw new NotFoundError("Category not found");
    }
    if (body.subCategoryId) {
      const subCategory = await prisma.subCategory.findUnique({
        where: { id: String(body.subCategoryId) },
      });
      if (!subCategory) throw new NotFoundError("Sub-category not found");
      if (subCategory.categoryId !== nextCategoryId) {
        throw new BadRequestError(
          "Sub-category does not belong to the supplied category"
        );
      }
    }

    const data: Prisma.PackageTemplateUpdateInput = {};
    if (body.categoryId !== undefined)
      data.category = { connect: { id: String(body.categoryId) } };
    if (body.subCategoryId !== undefined)
      data.subCategory = body.subCategoryId
        ? { connect: { id: String(body.subCategoryId) } }
        : { disconnect: true };
    if (body.serviceType !== undefined) data.serviceType = body.serviceType as never;
    if (body.name !== undefined) data.name = String(body.name);
    if (body.tier !== undefined) data.tier = body.tier as never;
    if (body.description !== undefined)
      data.description = (body.description as string | null) ?? null;
    if (body.suggestedPrice !== undefined)
      data.suggestedPrice = new Prisma.Decimal(body.suggestedPrice as number);
    if (body.priceUnit !== undefined) data.priceUnit = body.priceUnit as never;
    if (body.altPrice !== undefined)
      data.altPrice =
        body.altPrice != null ? new Prisma.Decimal(body.altPrice as number) : null;
    if (body.altPriceLabel !== undefined)
      data.altPriceLabel = (body.altPriceLabel as string | null) ?? null;
    if (body.capacity !== undefined)
      data.capacity = (body.capacity as string | null) ?? null;
    if (body.duration !== undefined)
      data.duration = (body.duration as string | null) ?? null;
    if (body.inclusions !== undefined)
      data.inclusions = body.inclusions as Prisma.InputJsonValue;
    if (body.highlights !== undefined) data.highlights = body.highlights as string[];
    if (body.displayOrder !== undefined)
      data.displayOrder = body.displayOrder as number;
    if (body.status !== undefined) data.status = String(body.status);

    const template = await prisma.packageTemplate.update({
      where: { id },
      data,
      include: TEMPLATE_INCLUDE,
    });

    res.json({ success: true, message: "Package template updated", data: template });
  })
);

/**
 * GET /admin/package-templates
 * List all templates (any status) for administration.
 */
adminPackageTemplates.get(
  "/",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ query: listPackageTemplatesQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const q = req.query as unknown as {
      categoryId?: string;
      subCategoryId?: string;
      serviceType?: string;
      tier?: string;
      status?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.PackageTemplateWhereInput = {};
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.subCategoryId) where.subCategoryId = q.subCategoryId;
    if (q.serviceType) where.serviceType = q.serviceType as never;
    if (q.tier) where.tier = q.tier as never;
    if (q.status) where.status = q.status;

    const skip = (q.page - 1) * q.limit;
    const [total, templates] = await Promise.all([
      prisma.packageTemplate.count({ where }),
      prisma.packageTemplate.findMany({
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

/**
 * DELETE /admin/package-templates/:id
 * Soft-deactivate a template (status -> INACTIVE). Vendor packages already
 * derived from it are unaffected.
 */
adminPackageTemplates.delete(
  "/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: packageTemplateIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const existing = await prisma.packageTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Package template not found");

    await prisma.packageTemplate.update({
      where: { id },
      data: { status: "INACTIVE" },
    });

    res.json({ success: true, message: "Package template deactivated" });
  })
);

// ============================================================================
// PUBLIC / BROWSE ROUTER  — mounted at /package-templates
// ============================================================================

const packageTemplateRoutes = Router();

/**
 * GET /package-templates
 * Browse ACTIVE templates (storefront / vendor catalogue). Filterable by
 * category, sub-category, service type and tier.
 */
packageTemplateRoutes.get(
  "/",
  validateRequest({ query: listPackageTemplatesQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const q = req.query as unknown as {
      categoryId?: string;
      subCategoryId?: string;
      serviceType?: string;
      tier?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.PackageTemplateWhereInput = { status: "ACTIVE" };
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.subCategoryId) where.subCategoryId = q.subCategoryId;
    if (q.serviceType) where.serviceType = q.serviceType as never;
    if (q.tier) where.tier = q.tier as never;

    const templates = await prisma.packageTemplate.findMany({
      where,
      include: TEMPLATE_INCLUDE,
      orderBy: [{ categoryId: "asc" }, { displayOrder: "asc" }],
    });

    res.json({ success: true, data: templates, meta: { total: templates.length } });
  })
);

/**
 * GET /package-templates/:id
 * Template detail.
 */
packageTemplateRoutes.get(
  "/:id",
  validateRequest({ params: packageTemplateIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const template = await prisma.packageTemplate.findUnique({
      where: { id },
      include: TEMPLATE_INCLUDE,
    });
    if (!template) throw new NotFoundError("Package template not found");
    res.json({ success: true, data: template });
  })
);

export default packageTemplateRoutes;

// ============================================================================
// VENDOR ROUTER  — mounted at /vendor/packages
// ============================================================================

export const vendorPackages = Router();

/** Resolve the authenticated vendor's id (must be an approved vendor account). */
function requireVendorId(req: AuthRequest): string {
  const vendorId = req.user?.vendorId;
  if (!vendorId) {
    throw new AppError("Only vendors can manage packages", 403);
  }
  return vendorId;
}

/** If a serviceId is supplied, assert it belongs to the calling vendor. */
async function assertOwnedService(
  vendorId: string,
  serviceId?: string | null
): Promise<void> {
  if (!serviceId) return;
  const service = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!service) throw new NotFoundError("Service not found");
  if (service.vendorId !== vendorId) {
    throw new AppError("Service does not belong to you", 403);
  }
}

/**
 * GET /vendor/packages
 * List the calling vendor's packages.
 */
vendorPackages.get(
  "/",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const packages = await prisma.vendorPackage.findMany({
      where: { vendorId },
      include: {
        template: { select: { id: true, name: true, tier: true } },
        service: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: packages, meta: { total: packages.length } });
  })
);

/**
 * POST /vendor/packages/apply-template
 * Copy an ACTIVE template into a new VendorPackage, applying any overrides.
 */
vendorPackages.post(
  "/apply-template",
  authenticate,
  authorize("VENDOR"),
  validate(applyTemplateSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const body = req.body as {
      templateId: string;
      serviceId?: string | null;
      name?: string;
      price?: number;
      priceUnit?: string;
      description?: string;
      inclusions?: { item: string; detail: string }[];
      status?: string;
    };

    const template = await prisma.packageTemplate.findUnique({
      where: { id: body.templateId },
    });
    if (!template || template.status !== "ACTIVE") {
      throw new NotFoundError("Active package template not found");
    }

    await assertOwnedService(vendorId, body.serviceId);

    const pkg = await prisma.vendorPackage.create({
      data: {
        vendorId,
        serviceId: body.serviceId ?? null,
        templateId: template.id,
        name: body.name ?? template.name,
        tier: template.tier,
        description: body.description ?? template.description,
        // Vendor may set their own price; default to the template's suggestion.
        price: new Prisma.Decimal(body.price ?? Number(template.suggestedPrice)),
        priceUnit: (body.priceUnit as never) ?? template.priceUnit,
        inclusions:
          (body.inclusions as Prisma.InputJsonValue) ??
          (template.inclusions as Prisma.InputJsonValue),
        isCustom: false,
        status: body.status ?? "ACTIVE",
      },
    });

    res.status(201).json({
      success: true,
      message: "Package created from template",
      data: pkg,
    });
  })
);

/**
 * POST /vendor/packages
 * Author a fully custom package (used when no template fits).
 */
vendorPackages.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate(createVendorPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const body = req.body as {
      serviceId?: string | null;
      templateId?: string | null;
      name: string;
      tier?: string | null;
      description?: string;
      price: number;
      priceUnit?: string;
      inclusions: { item: string; detail: string }[];
      status?: string;
    };

    await assertOwnedService(vendorId, body.serviceId);

    const pkg = await prisma.vendorPackage.create({
      data: {
        vendorId,
        serviceId: body.serviceId ?? null,
        templateId: body.templateId ?? null,
        name: body.name,
        tier: (body.tier as never) ?? null,
        description: body.description ?? null,
        price: new Prisma.Decimal(body.price),
        priceUnit: (body.priceUnit as never) ?? "FIXED",
        inclusions: body.inclusions as Prisma.InputJsonValue,
        isCustom: !body.templateId,
        status: body.status ?? "ACTIVE",
      },
    });

    res.status(201).json({
      success: true,
      message: "Vendor package created",
      data: pkg,
    });
  })
);

/**
 * PUT /vendor/packages/:id
 * Update one of the calling vendor's packages.
 */
vendorPackages.put(
  "/:id",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ params: vendorPackageIdParamSchema }),
  validate(updateVendorPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const id = String(req.params.id);

    const existing = await prisma.vendorPackage.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Package not found");
    if (existing.vendorId !== vendorId) {
      throw new AppError("Package does not belong to you", 403);
    }

    const body = req.body as Record<string, unknown>;
    if (body.serviceId !== undefined) {
      await assertOwnedService(vendorId, body.serviceId as string | null);
    }

    const data: Prisma.VendorPackageUpdateInput = {};
    if (body.serviceId !== undefined)
      data.service = body.serviceId
        ? { connect: { id: String(body.serviceId) } }
        : { disconnect: true };
    if (body.name !== undefined) data.name = String(body.name);
    if (body.tier !== undefined) data.tier = (body.tier as never) ?? null;
    if (body.description !== undefined)
      data.description = (body.description as string | null) ?? null;
    if (body.price !== undefined)
      data.price = new Prisma.Decimal(body.price as number);
    if (body.priceUnit !== undefined) data.priceUnit = body.priceUnit as never;
    if (body.inclusions !== undefined)
      data.inclusions = body.inclusions as Prisma.InputJsonValue;
    if (body.status !== undefined) data.status = String(body.status);

    const pkg = await prisma.vendorPackage.update({ where: { id }, data });
    res.json({ success: true, message: "Package updated", data: pkg });
  })
);

/**
 * DELETE /vendor/packages/:id
 * Soft-deactivate one of the calling vendor's packages.
 */
vendorPackages.delete(
  "/:id",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ params: vendorPackageIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = requireVendorId(req);
    const id = String(req.params.id);

    const existing = await prisma.vendorPackage.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Package not found");
    if (existing.vendorId !== vendorId) {
      throw new AppError("Package does not belong to you", 403);
    }

    await prisma.vendorPackage.update({
      where: { id },
      data: { status: "INACTIVE" },
    });

    res.json({ success: true, message: "Package deactivated" });
  })
);
