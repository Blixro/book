import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { uploadFields } from "../middleware/upload";
import { AppError, ConflictError, ValidationError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  vendorRegistrationSchema,
  vendorProfileUpdateSchema,
  vendorAddServiceTypeSchema,
  vendorMultiServiceRequestSchema,
  vendorBranchCreateSchema,
  vendorBranchUpdateSchema,
  vendorStaffCreateSchema,
  vendorStaffUpdateSchema,
} from "../validators/vendor";
import * as s3Service from "../services/s3.service";
import { encryptField } from "../utils/encryption";
import {
  getOrSetVendorProfile,
  invalidateVendorCache,
} from "../services/hotCache";

const router = Router();

/**
 * Encrypt sensitive vendor fields at rest (Task 78.2). The PAN number is
 * encrypted directly; for bank details (a JSON blob) the account number is
 * encrypted in place while non-sensitive fields (IFSC, holder name) are left
 * readable for display/settlement matching. No-op pass-through when no
 * encryption key is configured (dev).
 */
function encryptBankDetails(
  bankDetails: unknown
): Prisma.InputJsonValue | undefined {
  if (bankDetails === undefined || bankDetails === null) return undefined;
  if (typeof bankDetails !== "object") return bankDetails as Prisma.InputJsonValue;
  const clone = { ...(bankDetails as Record<string, unknown>) };
  if (typeof clone.accountNumber === "string") {
    clone.accountNumber = encryptField(clone.accountNumber);
  }
  return clone as Prisma.InputJsonValue;
}

// Document fields accepted during vendor registration
const VENDOR_DOCUMENT_FIELDS = [
  { name: "gstCertificate", maxCount: 1 },
  { name: "panCard", maxCount: 1 },
  { name: "businessLicense", maxCount: 1 },
] as const;

// Map upload field name -> stored document type
const DOCUMENT_TYPE_MAP: Record<string, string> = {
  gstCertificate: "GST_CERTIFICATE",
  panCard: "PAN_CARD",
  businessLicense: "BUSINESS_LICENSE",
};

interface VendorDocument {
  type: string;
  key: string;
  url: string;
  fileName: string;
  mimeType: string;
  uploadedAt: string;
}

/**
 * POST /vendors/register
 * Register the authenticated user as a vendor.
 *
 * - Validates business details (GST, PAN, registration number) via Zod.
 * - Handles document uploads (GST certificate, PAN card, business license) to S3.
 * - Stores the vendor in PENDING status with a single selected service type.
 * - Notifies all admins to review the registration for approval.
 */
router.post(
  "/register",
  authenticate,
  uploadFields([...VENDOR_DOCUMENT_FIELDS]),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;

    // A user can only register a single vendor account.
    const existingVendor = await prisma.vendor.findUnique({
      where: { userId },
    });
    if (existingVendor) {
      throw new ConflictError("A vendor account already exists for this user");
    }

    // Validate business details.
    const parsed = vendorRegistrationSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError("Vendor registration validation failed", parsed.error.errors);
    }
    const data = parsed.data;

    // Handle document uploads to S3.
    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const documents: VendorDocument[] = [];

    for (const field of VENDOR_DOCUMENT_FIELDS) {
      const file = files[field.name]?.[0];
      if (!file) continue;

      const validation = s3Service.validateFile(
        file.mimetype,
        file.size,
        "documents"
      );
      if (!validation.valid) {
        throw new AppError(
          `${field.name}: ${validation.error || "Invalid document"}`,
          400
        );
      }

      const uploaded = await s3Service.uploadFile(
        file.buffer,
        file.originalname,
        file.mimetype,
        { folder: `vendors/documents/${userId}`, makePublic: false }
      );

      documents.push({
        type: DOCUMENT_TYPE_MAP[field.name],
        key: uploaded.key,
        url: uploaded.url,
        fileName: file.originalname,
        mimeType: uploaded.mimeType,
        uploadedAt: new Date().toISOString(),
      });
    }

    // GST certificate is required when a GST number is provided.
    if (data.gstNumber && !documents.some((d) => d.type === "GST_CERTIFICATE")) {
      throw new AppError(
        "GST certificate document is required when a GST number is provided",
        400
      );
    }

    // Find admins to notify for approval.
    const admins = await prisma.user.findMany({
      where: { role: { in: ["ADMIN", "SUB_ADMIN"] } },
      select: { id: true },
    });

    // Persist the vendor (PENDING) with a single service type, and notify admins.
    const vendor = await prisma.$transaction(async (tx) => {
      const created = await tx.vendor.create({
        data: {
          userId,
          businessName: data.businessName,
          // Single-service selection during registration.
          businessTypes: [data.businessType],
          gstNumber: data.gstNumber,
          panNumber: encryptField(data.panNumber) ?? data.panNumber,
          registrationNumber: data.registrationNumber,
          businessAddress: data.businessAddress,
          serviceAreas: data.serviceAreas,
          bankDetails: encryptBankDetails(data.bankDetails) ?? data.bankDetails,
          documents: documents as unknown as Prisma.InputJsonValue,
          multiServiceEnabled: data.multiServiceEnabled ?? false,
          status: "PENDING",
        },
      });

      // Promote the user to the VENDOR role.
      await tx.user.update({
        where: { id: userId },
        data: { role: "VENDOR" },
      });

      // Create an in-app notification for each admin for approval.
      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "VENDOR_APPROVAL_REQUEST",
            title: "New vendor registration",
            message: `${created.businessName} has registered and is awaiting approval.`,
            data: {
              vendorId: created.id,
              businessName: created.businessName,
              businessType: data.businessType,
            },
            channels: ["IN_APP"],
          })),
        });
      }

      return created;
    });

    res.status(201).json({
      success: true,
      message: "Vendor registration submitted and pending approval",
      data: vendor,
    });
  })
);

/**
 * GET /vendors/profile
 * Returns the authenticated vendor's own profile.
 *
 * Resolves the vendor via the `vendorId` attached to the authenticated user
 * (populated by the `authenticate` middleware). Restricted to the VENDOR role.
 */
router.get(
  "/profile",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      include: {
        branches: true,
        staff: true,
        user: {
          select: { name: true, email: true, phone: true, profilePicture: true },
        },
        _count: { select: { services: true, bookings: true, reviews: true } },
      },
    });

    if (!vendor) throw new AppError("Vendor profile not found", 404);

    res.json({ success: true, data: vendor });
  })
);

/**
 * PUT /vendors/profile
 * Update the authenticated vendor's own profile.
 *
 * Supports partial updates of:
 *  - businessName
 *  - businessAddress
 *  - serviceAreas
 *  - bankDetails (used for settlements/payouts)
 *  - business documents (GST certificate, PAN card, business license) uploaded
 *    as multipart files; uploaded documents are merged into the existing set,
 *    replacing any previous document of the same type.
 *
 * Restricted to the VENDOR role.
 */
router.put(
  "/profile",
  authenticate,
  authorize("VENDOR"),
  uploadFields([...VENDOR_DOCUMENT_FIELDS]),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const existing = await prisma.vendor.findUnique({
      where: { id: vendorId },
    });
    if (!existing) throw new AppError("Vendor profile not found", 404);

    // Validate the editable business details.
    const parsed = vendorProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(
        "Vendor profile validation failed",
        parsed.error.errors
      );
    }
    const data = parsed.data;

    // Handle any business document uploads, merging into the existing set.
    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const newDocuments: VendorDocument[] = [];

    for (const field of VENDOR_DOCUMENT_FIELDS) {
      const file = files[field.name]?.[0];
      if (!file) continue;

      const validation = s3Service.validateFile(
        file.mimetype,
        file.size,
        "documents"
      );
      if (!validation.valid) {
        throw new AppError(
          `${field.name}: ${validation.error || "Invalid document"}`,
          400
        );
      }

      const uploaded = await s3Service.uploadFile(
        file.buffer,
        file.originalname,
        file.mimetype,
        { folder: `vendors/documents/${userId}`, makePublic: false }
      );

      newDocuments.push({
        type: DOCUMENT_TYPE_MAP[field.name],
        key: uploaded.key,
        url: uploaded.url,
        fileName: file.originalname,
        mimeType: uploaded.mimeType,
        uploadedAt: new Date().toISOString(),
      });
    }

    // Build the update payload from provided fields only (partial update).
    const updateData: Prisma.VendorUpdateInput = {};

    if (data.businessName !== undefined) {
      updateData.businessName = data.businessName;
    }
    if (data.businessAddress !== undefined) {
      updateData.businessAddress = data.businessAddress as Prisma.InputJsonValue;
    }
    if (data.serviceAreas !== undefined) {
      updateData.serviceAreas = data.serviceAreas as unknown as Prisma.InputJsonValue;
    }
    if (data.bankDetails !== undefined) {
      updateData.bankDetails = encryptBankDetails(data.bankDetails) as Prisma.InputJsonValue;
    }

    // Merge uploaded documents with existing ones, replacing same-type docs.
    if (newDocuments.length > 0) {
      const current = (existing.documents as unknown as VendorDocument[]) || [];
      const replacedTypes = new Set(newDocuments.map((d) => d.type));
      const retained = current.filter((d) => !replacedTypes.has(d.type));
      updateData.documents = [
        ...retained,
        ...newDocuments,
      ] as unknown as Prisma.InputJsonValue;
    }

    const vendor = await prisma.vendor.update({
      where: { id: vendorId },
      data: updateData,
    });

    // Invalidate the cached public profile so the change is reflected (Task 71.2).
    void invalidateVendorCache(vendorId);

    res.json({
      success: true,
      message: "Vendor profile updated",
      data: vendor,
    });
  })
);

/**
 * GET /vendors
 * Public listing of approved vendors with basic filters.
 */
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const { categoryId, businessType, rating, search } = req.query;

    const where: any = { status: "APPROVED" };

    if (categoryId) {
      where.services = { some: { categoryId: String(categoryId) } };
    }
    if (businessType) {
      where.businessTypes = { has: String(businessType) };
    }
    if (rating) where.rating = { gte: parseFloat(String(rating)) };
    if (search) {
      where.businessName = { contains: String(search), mode: "insensitive" };
    }

    const vendors = await prisma.vendor.findMany({
      where,
      include: {
        services: {
          where: { status: "ACTIVE" },
          include: { category: true },
        },
        user: { select: { name: true, profilePicture: true } },
        _count: { select: { reviews: true, bookings: true } },
      },
      orderBy: [{ rating: "desc" }, { totalBookings: "desc" }],
    });

    res.json({ success: true, data: vendors });
  })
);

/**
 * POST /vendors/services/request-multi-service
 * Multi-service upgrade (step 1): an approved vendor requests the ability to
 * offer more than one service type.
 *
 * A vendor selects a single service type at registration. Offering additional
 * service types is a privileged capability that must be reviewed and enabled
 * by an admin. This endpoint records the vendor's request and notifies admins
 * for review; it does NOT itself enable multi-service.
 *
 * Behaviour:
 *  - Resolves the vendor from the authenticated user (`vendorId`).
 *  - Requires the vendor to exist and be in APPROVED status.
 *  - Rejects when multi-service is already enabled (nothing to request).
 *  - Rejects when a request is already pending.
 *  - Records the request (`multiServiceRequested = true`, timestamp, optional
 *    note) and notifies all admins for review.
 *
 * Restricted to the VENDOR role. Registered before the public `/:id` route so
 * the specific `/services/request-multi-service` path is matched first.
 */
router.post(
  "/services/request-multi-service",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const parsed = vendorMultiServiceRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new ValidationError(
        "Multi-service request validation failed",
        parsed.error.errors
      );
    }
    const { note } = parsed.data;

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
    });
    if (!vendor) throw new AppError("Vendor profile not found", 404);

    // Only approved vendors can request the multi-service capability.
    if (vendor.status !== "APPROVED") {
      throw new AppError(
        "Only approved vendors can request multi-service capability",
        403
      );
    }

    // Multi-service already granted - nothing to request.
    if (vendor.multiServiceEnabled) {
      throw new ConflictError(
        "Multi-service capability is already enabled for this vendor"
      );
    }

    // A request is already awaiting admin review.
    if (vendor.multiServiceRequested) {
      throw new ConflictError(
        "A multi-service capability request is already pending review"
      );
    }

    // Find admins to notify for review.
    const admins = await prisma.user.findMany({
      where: { role: { in: ["ADMIN", "SUB_ADMIN"] } },
      select: { id: true },
    });

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.vendor.update({
        where: { id: vendorId },
        data: {
          multiServiceRequested: true,
          multiServiceRequestedAt: new Date(),
          multiServiceRequestNote: note ?? null,
        },
      });

      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "VENDOR_MULTI_SERVICE_REQUEST",
            title: "Multi-service capability request",
            message: `${result.businessName} has requested multi-service capability and is awaiting review.`,
            data: {
              vendorId: result.id,
              businessName: result.businessName,
              note: note ?? null,
            },
            channels: ["IN_APP"],
          })),
        });
      }

      return result;
    });

    res.status(201).json({
      success: true,
      message: "Multi-service capability request submitted for review",
      data: updated,
    });
  })
);

/**
 * POST /vendors/services/add-type
 * Multi-service upgrade (step 3): allow an approved vendor with multi-service
 * capability enabled to add an additional service type to their account.
 *
 * A vendor selects a single service type at registration. To offer more than
 * one service, the vendor must first request multi-service capability
 * (`POST /vendors/services/request-multi-service`) and have it enabled by an
 * admin. Only then may additional service types be added here.
 *
 * Behaviour:
 *  - Resolves the vendor from the authenticated user (`vendorId`).
 *  - Requires the vendor to exist and be in APPROVED status.
 *  - Requires multi-service capability to be enabled (`multiServiceEnabled`).
 *  - Validates the requested `businessType` is a valid VendorType (Zod).
 *  - Rejects a type already present in `businessTypes`.
 *  - Appends the new type to `businessTypes`.
 *
 * Restricted to the VENDOR role. Registered before the public `/:id` route so
 * the specific `/services/add-type` path is matched first.
 */
router.post(
  "/services/add-type",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    // Validate the requested service type.
    const parsed = vendorAddServiceTypeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(
        "Add service type validation failed",
        parsed.error.errors
      );
    }
    const { businessType } = parsed.data;

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
    });
    if (!vendor) throw new AppError("Vendor profile not found", 404);

    // Only approved vendors can expand into additional services.
    if (vendor.status !== "APPROVED") {
      throw new AppError(
        "Only approved vendors can add additional service types",
        403
      );
    }

    // Multi-service capability must be enabled (admin-approved) first.
    if (!vendor.multiServiceEnabled) {
      throw new AppError(
        "Multi-service capability is not enabled. Request multi-service capability and wait for admin approval before adding additional service types.",
        403
      );
    }

    // Reject duplicate service types.
    if (vendor.businessTypes.includes(businessType)) {
      throw new ConflictError(
        "This service type is already enabled for the vendor"
      );
    }

    const updated = await prisma.vendor.update({
      where: { id: vendorId },
      data: {
        businessTypes: { push: businessType },
      },
    });

    res.json({
      success: true,
      message: "Service type added successfully",
      data: updated,
    });
  })
);

/**
 * Vendor branch management.
 *
 * A vendor may operate multiple branches. These endpoints are scoped to the
 * authenticated vendor (resolved via `req.user.vendorId`) so a vendor can only
 * view and manage their own branches. They are registered before the public
 * `/:id` route so the specific `/branches` paths are matched first.
 */

/**
 * POST /vendors/branches
 * Create a new branch for the authenticated vendor.
 */
router.post(
  "/branches",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const parsed = vendorBranchCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(
        "Branch validation failed",
        parsed.error.errors
      );
    }
    const data = parsed.data;

    const branch = await prisma.vendorBranch.create({
      data: {
        vendorId,
        name: data.name,
        address: data.address as Prisma.InputJsonValue,
        manager: data.manager,
        phone: data.phone,
        email: data.email,
        ...(data.status ? { status: data.status } : {}),
      },
    });

    res.status(201).json({
      success: true,
      message: "Branch created successfully",
      data: branch,
    });
  })
);

/**
 * GET /vendors/branches
 * List all branches owned by the authenticated vendor.
 */
router.get(
  "/branches",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const branches = await prisma.vendorBranch.findMany({
      where: { vendorId },
      orderBy: { createdAt: "asc" },
    });

    res.json({ success: true, data: branches });
  })
);

/**
 * PUT /vendors/branches/:id
 * Update one of the authenticated vendor's own branches (owner only).
 */
router.put(
  "/branches/:id",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const branchId = String(req.params.id);

    const parsed = vendorBranchUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(
        "Branch validation failed",
        parsed.error.errors
      );
    }
    const data = parsed.data;

    // Ensure the branch exists and belongs to the authenticated vendor.
    const existing = await prisma.vendorBranch.findUnique({
      where: { id: branchId },
    });
    if (!existing || existing.vendorId !== vendorId) {
      throw new AppError("Branch not found", 404);
    }

    const updateData: Prisma.VendorBranchUpdateInput = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.address !== undefined) {
      updateData.address = data.address as Prisma.InputJsonValue;
    }
    if (data.manager !== undefined) updateData.manager = data.manager;
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.status !== undefined) updateData.status = data.status;

    const branch = await prisma.vendorBranch.update({
      where: { id: branchId },
      data: updateData,
    });

    res.json({
      success: true,
      message: "Branch updated successfully",
      data: branch,
    });
  })
);

/**
 * DELETE /vendors/branches/:id
 * Delete one of the authenticated vendor's own branches (owner only).
 */
router.delete(
  "/branches/:id",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const branchId = String(req.params.id);

    // Ensure the branch exists and belongs to the authenticated vendor.
    const existing = await prisma.vendorBranch.findUnique({
      where: { id: branchId },
    });
    if (!existing || existing.vendorId !== vendorId) {
      throw new AppError("Branch not found", 404);
    }

    await prisma.vendorBranch.delete({ where: { id: branchId } });

    res.json({
      success: true,
      message: "Branch deleted successfully",
    });
  })
);

/**
 * Vendor staff management.
 *
 * A vendor may manage a team of staff members, each optionally assigned to one
 * of the vendor's branches. These endpoints are scoped to the authenticated
 * vendor (resolved via `req.user.vendorId`) so a vendor can only view and
 * manage their own staff. They are registered before the public `/:id` route
 * so the specific `/staff` paths are matched first.
 */

/**
 * Validates that the provided branch belongs to the authenticated vendor.
 * Throws when the branch does not exist or is owned by another vendor.
 */
async function assertBranchOwnedByVendor(
  branchId: string,
  vendorId: string
): Promise<void> {
  const branch = await prisma.vendorBranch.findUnique({
    where: { id: branchId },
  });
  if (!branch || branch.vendorId !== vendorId) {
    throw new AppError("Branch not found", 404);
  }
}

/**
 * POST /vendors/staff
 * Create a new staff member for the authenticated vendor.
 *
 * Supports assigning the staff member to one of the vendor's branches (the
 * branch is validated to belong to the same vendor) and storing the staff
 * member's certifications and portfolio.
 */
router.post(
  "/staff",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const parsed = vendorStaffCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(
        "Staff validation failed",
        parsed.error.errors
      );
    }
    const data = parsed.data;

    // When a branch is provided, ensure it belongs to this vendor.
    if (data.branchId) {
      await assertBranchOwnedByVendor(data.branchId, vendorId);
    }

    const staff = await prisma.vendorStaff.create({
      data: {
        vendorId,
        name: data.name,
        role: data.role,
        ...(data.branchId ? { branchId: data.branchId } : {}),
        phone: data.phone,
        email: data.email,
        photo: data.photo,
        experience: data.experience,
        ...(data.certifications ? { certifications: data.certifications } : {}),
        ...(data.portfolio
          ? { portfolio: data.portfolio as unknown as Prisma.InputJsonValue }
          : {}),
        ...(data.status ? { status: data.status } : {}),
      },
    });

    res.status(201).json({
      success: true,
      message: "Staff member created successfully",
      data: staff,
    });
  })
);

/**
 * GET /vendors/staff
 * List all staff members belonging to the authenticated vendor.
 */
router.get(
  "/staff",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const staff = await prisma.vendorStaff.findMany({
      where: { vendorId },
      include: { branch: { select: { id: true, name: true } } },
      orderBy: { createdAt: "asc" },
    });

    res.json({ success: true, data: staff });
  })
);

/**
 * PUT /vendors/staff/:id
 * Update one of the authenticated vendor's own staff members (owner only).
 *
 * Supports reassigning the staff member to a different branch (validated to
 * belong to the same vendor) or unassigning via `branchId: null`, and updating
 * stored certifications/portfolio.
 */
router.put(
  "/staff/:id",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const staffId = String(req.params.id);

    const parsed = vendorStaffUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(
        "Staff validation failed",
        parsed.error.errors
      );
    }
    const data = parsed.data;

    // Ensure the staff member exists and belongs to the authenticated vendor.
    const existing = await prisma.vendorStaff.findUnique({
      where: { id: staffId },
    });
    if (!existing || existing.vendorId !== vendorId) {
      throw new AppError("Staff member not found", 404);
    }

    // When assigning to a branch, ensure it belongs to this vendor.
    if (data.branchId) {
      await assertBranchOwnedByVendor(data.branchId, vendorId);
    }

    const updateData: Prisma.VendorStaffUpdateInput = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.role !== undefined) updateData.role = data.role;
    if (data.branchId !== undefined) {
      updateData.branch = data.branchId
        ? { connect: { id: data.branchId } }
        : { disconnect: true };
    }
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.photo !== undefined) updateData.photo = data.photo;
    if (data.experience !== undefined) updateData.experience = data.experience;
    if (data.certifications !== undefined) {
      updateData.certifications = data.certifications;
    }
    if (data.portfolio !== undefined) {
      updateData.portfolio = data.portfolio as unknown as Prisma.InputJsonValue;
    }
    if (data.status !== undefined) updateData.status = data.status;

    const staff = await prisma.vendorStaff.update({
      where: { id: staffId },
      data: updateData,
    });

    res.json({
      success: true,
      message: "Staff member updated successfully",
      data: staff,
    });
  })
);

/**
 * DELETE /vendors/staff/:id
 * Delete one of the authenticated vendor's own staff members (owner only).
 */
router.delete(
  "/staff/:id",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) {
      throw new AppError("No vendor profile exists for this user", 404);
    }

    const staffId = String(req.params.id);

    // Ensure the staff member exists and belongs to the authenticated vendor.
    const existing = await prisma.vendorStaff.findUnique({
      where: { id: staffId },
    });
    if (!existing || existing.vendorId !== vendorId) {
      throw new AppError("Staff member not found", 404);
    }

    await prisma.vendorStaff.delete({ where: { id: staffId } });

    res.json({
      success: true,
      message: "Staff member deleted successfully",
    });
  })
);

/**
 * GET /vendors/:id
 * Public vendor detail.
 */
router.get(
  "/:id",
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    // Cache-aside read of the public vendor profile (Task 71.1). The loader
    // runs only on a miss; the entry is tagged so vendor updates evict it.
    const vendor = await getOrSetVendorProfile(id, () =>
      prisma.vendor.findUnique({
        where: { id },
        include: {
          services: {
            where: { status: "ACTIVE" },
            include: { category: true },
          },
          branches: true,
          user: { select: { name: true, profilePicture: true } },
          reviews: {
            where: { status: "ACTIVE" },
            include: { user: { select: { name: true, profilePicture: true } } },
            orderBy: { createdAt: "desc" },
            take: 20,
          },
          _count: { select: { bookings: true } },
        },
      })
    );

    if (!vendor) throw new AppError("Vendor not found", 404);
    res.json({ success: true, data: vendor });
  })
);

/**
 * GET /vendors/:id/services
 * Public listing of a vendor's active services.
 */
router.get(
  "/:id/services",
  asyncHandler(async (req: Request, res: Response) => {
    const services = await prisma.service.findMany({
      where: { vendorId: String(req.params.id), status: "ACTIVE" },
      include: { category: true },
    });
    res.json({ success: true, data: services });
  })
);

// NOTE: GET /vendors/:id/reviews is served by the dedicated review listing
// sub-router (routes/reviews.ts → `vendorReviews`), which adds pagination,
// sorting (helpfulness / recency / rating), a rating-distribution summary and
// the vendor's response stats (Task 37.2). See routes/index.ts for mounting.

export default router;
