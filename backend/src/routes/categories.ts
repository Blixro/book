import { Router, Request, Response } from "express";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { 
  createCategorySchema, 
  updateCategorySchema,
  createSubCategorySchema,
  updateSubCategorySchema 
} from "../validators/category";
import { AppError, NotFoundError, ConflictError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

// ============================================
// PUBLIC CATEGORY ENDPOINTS
// ============================================

/**
 * GET /categories
 * Get all categories with optional filtering
 * Query params: status, includeSubcategories
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const { status, includeSubcategories } = req.query;

    // Build where clause
    const where: any = {};
    if (status) {
      where.status = String(status).toUpperCase();
    }

    // Fetch categories
    const categories = await prisma.category.findMany({
      where,
      include: {
        subCategories: includeSubcategories === "true" 
          ? { orderBy: { displayOrder: "asc" } }
          : false,
        _count: {
          select: {
            services: true,
            subCategories: true,
          },
        },
      },
      orderBy: { displayOrder: "asc" },
    });

    res.json({ 
      success: true, 
      data: categories,
      meta: {
        total: categories.length,
      },
    });
  })
);

/**
 * GET /categories/:id
 * Get a specific category by ID
 */
router.get(
  "/:id",
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);

    const category = await prisma.category.findUnique({
      where: { id },
      include: {
        subCategories: {
          orderBy: { displayOrder: "asc" },
        },
        _count: {
          select: {
            services: true,
            subCategories: true,
          },
        },
      },
    });

    if (!category) {
      throw new NotFoundError("Category not found");
    }

    res.json({ success: true, data: category });
  })
);

/**
 * GET /categories/slug/:slug
 * Get a category by slug
 */
router.get(
  "/slug/:slug",
  asyncHandler(async (req: Request, res: Response) => {
    const slug = String(req.params.slug);

    const category = await prisma.category.findUnique({
      where: { slug },
      include: {
        subCategories: {
          orderBy: { displayOrder: "asc" },
        },
        _count: {
          select: {
            services: true,
            subCategories: true,
          },
        },
      },
    });

    if (!category) {
      throw new NotFoundError("Category not found");
    }

    res.json({ success: true, data: category });
  })
);

// ============================================
// ADMIN CATEGORY ENDPOINTS
// ============================================

/**
 * POST /admin/categories
 * Create a new category (Admin only)
 */
router.post(
  "/admin/categories",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validate(createCategorySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { name, slug, description, icon, displayOrder, status } = req.body;

    // Check if slug already exists
    const existing = await prisma.category.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new ConflictError("Category with this slug already exists");
    }

    // Create category
    const category = await prisma.category.create({
      data: {
        name,
        slug,
        description,
        icon,
        displayOrder: displayOrder ?? 0,
        status: status ?? "ACTIVE",
      },
      include: {
        _count: {
          select: {
            services: true,
            subCategories: true,
          },
        },
      },
    });

    res.status(201).json({ 
      success: true, 
      message: "Category created successfully",
      data: category 
    });
  })
);

/**
 * PUT /admin/categories/:id
 * Update an existing category (Admin only)
 */
router.put(
  "/admin/categories/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validate(updateCategorySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const { name, slug, description, icon, displayOrder, status } = req.body;

    // Check if category exists
    const existing = await prisma.category.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundError("Category not found");
    }

    // Check if slug is being changed and if it conflicts
    if (slug && slug !== existing.slug) {
      const slugConflict = await prisma.category.findUnique({
        where: { slug },
      });

      if (slugConflict) {
        throw new ConflictError("Category with this slug already exists");
      }
    }

    // Update category
    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(slug !== undefined && { slug }),
        ...(description !== undefined && { description }),
        ...(icon !== undefined && { icon }),
        ...(displayOrder !== undefined && { displayOrder }),
        ...(status !== undefined && { status }),
      },
      include: {
        subCategories: {
          orderBy: { displayOrder: "asc" },
        },
        _count: {
          select: {
            services: true,
            subCategories: true,
          },
        },
      },
    });

    res.json({ 
      success: true, 
      message: "Category updated successfully",
      data: category 
    });
  })
);

/**
 * DELETE /admin/categories/:id
 * Delete a category (Admin only)
 */
router.delete(
  "/admin/categories/:id",
  authenticate,
  authorize("ADMIN"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);

    // Check if category exists
    const existing = await prisma.category.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            services: true,
            subCategories: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundError("Category not found");
    }

    // Check if category has services or subcategories
    if (existing._count.services > 0) {
      throw new AppError(
        `Cannot delete category with ${existing._count.services} associated services. Please reassign or delete services first.`,
        400
      );
    }

    if (existing._count.subCategories > 0) {
      throw new AppError(
        `Cannot delete category with ${existing._count.subCategories} subcategories. Please delete subcategories first.`,
        400
      );
    }

    // Delete category
    await prisma.category.delete({
      where: { id },
    });

    res.json({ 
      success: true, 
      message: "Category deleted successfully" 
    });
  })
);

// ============================================
// SUBCATEGORY ENDPOINTS
// ============================================

/**
 * GET /categories/:categoryId/subcategories
 * Get all subcategories for a category
 */
router.get(
  "/:categoryId/subcategories",
  asyncHandler(async (req: Request, res: Response) => {
    const categoryId = String(req.params.categoryId);
    const { status } = req.query;

    // Check if category exists
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      throw new NotFoundError("Category not found");
    }

    // Build where clause
    const where: any = { categoryId };
    if (status) {
      where.status = String(status).toUpperCase();
    }

    // Fetch subcategories
    const subCategories = await prisma.subCategory.findMany({
      where,
      include: {
        _count: {
          select: {
            services: true,
          },
        },
      },
      orderBy: { displayOrder: "asc" },
    });

    res.json({ 
      success: true, 
      data: subCategories,
      meta: {
        categoryId,
        total: subCategories.length,
      },
    });
  })
);

/**
 * POST /admin/categories/:categoryId/subcategories
 * Create a new subcategory (Admin only)
 */
router.post(
  "/admin/categories/:categoryId/subcategories",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validate(createSubCategorySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const categoryId = String(req.params.categoryId);
    const { name, slug, description, displayOrder, status } = req.body;

    // Check if category exists
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      throw new NotFoundError("Category not found");
    }

    // Check if slug already exists within this category
    const existing = await prisma.subCategory.findUnique({
      where: { 
        categoryId_slug: {
          categoryId,
          slug,
        },
      },
    });

    if (existing) {
      throw new ConflictError("SubCategory with this slug already exists in this category");
    }

    // Create subcategory
    const subCategory = await prisma.subCategory.create({
      data: {
        categoryId,
        name,
        slug,
        description,
        displayOrder: displayOrder ?? 0,
        status: status ?? "ACTIVE",
      },
      include: {
        category: true,
        _count: {
          select: {
            services: true,
          },
        },
      },
    });

    res.status(201).json({ 
      success: true, 
      message: "SubCategory created successfully",
      data: subCategory 
    });
  })
);

/**
 * PUT /admin/categories/:categoryId/subcategories/:id
 * Update a subcategory (Admin only)
 */
router.put(
  "/admin/categories/:categoryId/subcategories/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validate(updateSubCategorySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const categoryId = String(req.params.categoryId);
    const id = String(req.params.id);
    const { name, slug, description, displayOrder, status } = req.body;

    // Check if subcategory exists
    const existing = await prisma.subCategory.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundError("SubCategory not found");
    }

    // Verify subcategory belongs to the category
    if (existing.categoryId !== categoryId) {
      throw new AppError("SubCategory does not belong to this category", 400);
    }

    // Check if slug is being changed and if it conflicts
    if (slug && slug !== existing.slug) {
      const slugConflict = await prisma.subCategory.findUnique({
        where: { 
          categoryId_slug: {
            categoryId,
            slug,
          },
        },
      });

      if (slugConflict) {
        throw new ConflictError("SubCategory with this slug already exists in this category");
      }
    }

    // Update subcategory
    const subCategory = await prisma.subCategory.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(slug !== undefined && { slug }),
        ...(description !== undefined && { description }),
        ...(displayOrder !== undefined && { displayOrder }),
        ...(status !== undefined && { status }),
      },
      include: {
        category: true,
        _count: {
          select: {
            services: true,
          },
        },
      },
    });

    res.json({ 
      success: true, 
      message: "SubCategory updated successfully",
      data: subCategory 
    });
  })
);

/**
 * DELETE /admin/categories/:categoryId/subcategories/:id
 * Delete a subcategory (Admin only)
 */
router.delete(
  "/admin/categories/:categoryId/subcategories/:id",
  authenticate,
  authorize("ADMIN"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const categoryId = String(req.params.categoryId);
    const id = String(req.params.id);

    // Check if subcategory exists
    const existing = await prisma.subCategory.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            services: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundError("SubCategory not found");
    }

    // Verify subcategory belongs to the category
    if (existing.categoryId !== categoryId) {
      throw new AppError("SubCategory does not belong to this category", 400);
    }

    // Check if subcategory has services
    if (existing._count.services > 0) {
      throw new AppError(
        `Cannot delete subcategory with ${existing._count.services} associated services. Please reassign or delete services first.`,
        400
      );
    }

    // Delete subcategory
    await prisma.subCategory.delete({
      where: { id },
    });

    res.json({ 
      success: true, 
      message: "SubCategory deleted successfully" 
    });
  })
);

export default router;
