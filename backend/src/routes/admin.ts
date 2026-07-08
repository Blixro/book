import { Router, Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../index";
import {
  authenticate,
  authorize,
  requirePermission,
  Permission,
  AuthRequest,
} from "../middleware/auth";
import { AppError, BadRequestError, NotFoundError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { EmailService } from "../services/email.service";
import { logger } from "../utils/logger";
import {
  refundFromEscrow,
  getLockedAmountForBooking,
} from "../services/escrow.service";

const router = Router();

router.use(authenticate, authorize("SUPER_ADMIN", "ADMIN", "SUB_ADMIN"));

/**
 * Record an admin action in the audit log (Req 14.4). Best-effort: a logging
 * failure must never block the underlying operation.
 */
async function recordAudit(
  req: AuthRequest,
  params: {
    action: string;
    entityType: string;
    entityId?: string | null;
    oldValues?: unknown;
    newValues?: unknown;
  }
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: req.user?.id ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        oldValues: (params.oldValues as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        newValues: (params.newValues as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        ipAddress: req.ip ?? null,
        userAgent: req.headers["user-agent"] ?? null,
      },
    });
  } catch (error) {
    logger.error("Failed to write audit log", error);
  }
}

/** Sum a list of Decimal-ish values into a rounded number. */
function sumDecimal(values: Array<Prisma.Decimal | number | null | undefined>): number {
  const total = values.reduce<number>((acc, v) => acc + Number(v ?? 0), 0);
  return Math.round((total + Number.EPSILON) * 100) / 100;
}

/** Serialize a flat object array to CSV text. */
function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown): string => {
    const s = val == null ? "" : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ];
  return lines.join("\n");
}

router.get(
  "/dashboard",
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const startOfWeek = new Date(startOfDay.getTime() - 6 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const paidWhere = { status: "PAID" as const };

    const [
      totalUsers,
      activeUsers,
      totalVendors,
      activeVendors,
      pendingVendors,
      totalBookings,
      bookingsByStatusRaw,
      totalRevenue,
      revenueToday,
      revenueWeek,
      revenueMonth,
      commissionAgg,
      recentBookings,
      recentPayments,
      pendingPayouts,
      openTickets,
    ] = await Promise.all([
      prisma.user.count({ where: { role: "USER" } }),
      prisma.user.count({ where: { role: "USER", status: "ACTIVE" } }),
      prisma.vendor.count(),
      prisma.vendor.count({ where: { status: "APPROVED" } }),
      prisma.vendor.count({ where: { status: "PENDING" } }),
      prisma.booking.count(),
      prisma.booking.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.payment.aggregate({ where: paidWhere, _sum: { amount: true } }),
      prisma.payment.aggregate({
        where: { ...paidWhere, createdAt: { gte: startOfDay } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { ...paidWhere, createdAt: { gte: startOfWeek } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { ...paidWhere, createdAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      // Commission earned = platform fee on bookings that are confirmed onward.
      prisma.booking.aggregate({
        where: { status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] } },
        _sum: { platformFee: true },
      }),
      prisma.booking.findMany({
        take: 10,
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { name: true, phone: true } },
          vendor: { select: { businessName: true } },
        },
      }),
      prisma.payment.findMany({
        take: 10,
        orderBy: { createdAt: "desc" },
        include: {
          booking: { select: { bookingNumber: true } },
          vendor: { select: { businessName: true } },
        },
      }),
      prisma.settlement.count({ where: { status: "PENDING" } }),
      prisma.supportTicket.count({
        where: { status: { in: ["OPEN", "IN_PROGRESS"] } },
      }),
    ]);

    const bookingsByStatus = bookingsByStatusRaw.reduce<Record<string, number>>(
      (acc, row) => {
        acc[row.status] = row._count._all;
        return acc;
      },
      {}
    );

    res.json({
      success: true,
      data: {
        stats: {
          totalUsers,
          activeUsers,
          totalVendors,
          activeVendors,
          pendingVendors,
          pendingPayouts,
          openTickets,
          totalBookings,
          totalRevenue: sumDecimal([totalRevenue._sum.amount]),
          commissionEarned: sumDecimal([commissionAgg._sum.platformFee]),
        },
        revenue: {
          today: sumDecimal([revenueToday._sum.amount]),
          weekly: sumDecimal([revenueWeek._sum.amount]),
          monthly: sumDecimal([revenueMonth._sum.amount]),
          allTime: sumDecimal([totalRevenue._sum.amount]),
        },
        bookingsByStatus,
        recentBookings,
        recentPayments,
      },
    });
  })
);

router.get(
  "/vendors",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, page = "1", limit = "20" } = req.query;
    const where: any = {};
    if (status) where.status = String(status);

    const vendors = await prisma.vendor.findMany({
      where,
      include: {
        user: { select: { name: true, phone: true, email: true } },
        _count: { select: { bookings: true, reviews: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (parseInt(String(page)) - 1) * parseInt(String(limit)),
      take: parseInt(String(limit)),
    });

    const total = await prisma.vendor.count({ where });

    res.json({ success: true, data: { vendors, total, page: parseInt(String(page)) } });
  })
);

// GET /admin/vendors/pending - paginated list of vendors awaiting approval
router.get(
  "/vendors/pending",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = "1", limit = "20" } = req.query;
    const pageNum = Math.max(parseInt(String(page)) || 1, 1);
    const limitNum = Math.max(parseInt(String(limit)) || 20, 1);

    const where = { status: "PENDING" as const };

    const [vendors, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        include: {
          user: { select: { name: true, phone: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      prisma.vendor.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        vendors,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  })
);

// PUT /admin/vendors/:id/approve - approve a pending vendor
router.put(
  "/vendors/:id/approve",
  requirePermission(Permission.APPROVE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = String(req.params.id);

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      include: { user: { select: { name: true, email: true } } },
    });

    if (!vendor) throw new AppError("Vendor not found", 404);
    if (vendor.status === "APPROVED") {
      throw new AppError("Vendor is already approved", 400);
    }

    // Approve vendor, ensure escrow wallet exists, and record notification atomically.
    const updatedVendor = await prisma.$transaction(async (tx) => {
      const updated = await tx.vendor.update({
        where: { id: vendorId },
        data: {
          status: "APPROVED",
          approvalDate: new Date(),
          rejectionReason: null,
        },
      });

      // Create the vendor escrow wallet if it does not already exist.
      const existingWallet = await tx.escrowWallet.findUnique({
        where: { vendorId },
      });
      if (!existingWallet) {
        await tx.escrowWallet.create({
          data: {
            vendorId,
            balance: 0,
            lockedBalance: 0,
            currency: "INR",
          },
        });
      }

      // Persist an in-app notification for the vendor's user account.
      await tx.notification.create({
        data: {
          userId: updated.userId,
          type: "VENDOR_APPROVED",
          title: "Vendor Account Approved",
          message: `Your vendor account for ${updated.businessName} has been approved. You can now list services and receive bookings.`,
          channels: ["IN_APP", "EMAIL"],
        },
      });

      return updated;
    });

    // Send approval email (best-effort: do not fail the request if email fails).
    if (vendor.user?.email) {
      try {
        await EmailService.sendVendorApprovalEmail(
          vendor.user.email,
          vendor.user.name,
          updatedVendor.businessName
        );
      } catch (error) {
        logger.error("Failed to send vendor approval email", error);
      }
    }

    res.json({ success: true, data: updatedVendor });
  })
);

// PUT /admin/vendors/:id/reject - reject a pending vendor with a reason
router.put(
  "/vendors/:id/reject",
  requirePermission(Permission.APPROVE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = String(req.params.id);
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    if (!reason) {
      throw new AppError("A rejection reason is required", 400);
    }

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      include: { user: { select: { name: true, email: true } } },
    });

    if (!vendor) throw new AppError("Vendor not found", 404);

    const updatedVendor = await prisma.$transaction(async (tx) => {
      const updated = await tx.vendor.update({
        where: { id: vendorId },
        data: {
          status: "REJECTED",
          rejectionReason: reason,
        },
      });

      await tx.notification.create({
        data: {
          userId: updated.userId,
          type: "VENDOR_REJECTED",
          title: "Vendor Application Rejected",
          message: `Your vendor application for ${updated.businessName} was not approved. Reason: ${reason}`,
          channels: ["IN_APP", "EMAIL"],
        },
      });

      return updated;
    });

    // Send rejection email (best-effort).
    if (vendor.user?.email) {
      try {
        await EmailService.sendVendorRejectionEmail(
          vendor.user.email,
          vendor.user.name,
          updatedVendor.businessName,
          reason
        );
      } catch (error) {
        logger.error("Failed to send vendor rejection email", error);
      }
    }

    res.json({ success: true, data: updatedVendor });
  })
);

router.put(
  "/vendors/:id/status",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status } = req.body;
    const vendor = await prisma.vendor.update({
      where: { id: String(req.params.id) },
      data: { status },
    });
    res.json({ success: true, data: vendor });
  })
);

// ============================================================================
// 43.2  VENDOR MANAGEMENT — suspend / activate / featured listings
// ============================================================================

// PUT /admin/vendors/:id/suspend — suspend an approved vendor (Req 14.5).
router.put(
  "/vendors/:id/suspend",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = String(req.params.id);
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { id: true, status: true, businessName: true, userId: true },
    });
    if (!vendor) throw new NotFoundError("Vendor not found");
    if (vendor.status === "SUSPENDED") {
      throw new BadRequestError("Vendor is already suspended");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.vendor.update({
        where: { id: vendorId },
        data: { status: "SUSPENDED" },
      });
      await tx.notification.create({
        data: {
          userId: vendor.userId,
          type: "VENDOR_SUSPENDED",
          title: "Vendor account suspended",
          message: `Your vendor account for ${vendor.businessName} has been suspended.${
            reason ? ` Reason: ${reason}` : ""
          }`,
          channels: ["IN_APP", "EMAIL"],
        },
      });
      return u;
    });

    await recordAudit(req, {
      action: "VENDOR_SUSPENDED",
      entityType: "VENDOR",
      entityId: vendorId,
      oldValues: { status: vendor.status },
      newValues: { status: "SUSPENDED", reason: reason || null },
    });

    res.json({ success: true, data: updated });
  })
);

// PUT /admin/vendors/:id/activate — re-activate a suspended vendor (Req 14.5).
router.put(
  "/vendors/:id/activate",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = String(req.params.id);

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { id: true, status: true, businessName: true, userId: true },
    });
    if (!vendor) throw new NotFoundError("Vendor not found");
    if (vendor.status === "APPROVED") {
      throw new BadRequestError("Vendor is already active");
    }
    if (vendor.status === "PENDING" || vendor.status === "REJECTED") {
      throw new BadRequestError(
        "Only suspended vendors can be re-activated; use the approval flow instead"
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.vendor.update({
        where: { id: vendorId },
        data: { status: "APPROVED" },
      });
      await tx.notification.create({
        data: {
          userId: vendor.userId,
          type: "VENDOR_ACTIVATED",
          title: "Vendor account re-activated",
          message: `Your vendor account for ${vendor.businessName} has been re-activated.`,
          channels: ["IN_APP", "EMAIL"],
        },
      });
      return u;
    });

    await recordAudit(req, {
      action: "VENDOR_ACTIVATED",
      entityType: "VENDOR",
      entityId: vendorId,
      oldValues: { status: vendor.status },
      newValues: { status: "APPROVED" },
    });

    res.json({ success: true, data: updated });
  })
);

// GET /admin/vendors/:id/featured-listings — manage a vendor's promotions.
router.get(
  "/vendors/:id/featured-listings",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = String(req.params.id);
    const listings = await prisma.featuredListing.findMany({
      where: { vendorId },
      include: { service: { select: { id: true, name: true, featured: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: listings });
  })
);

// PUT /admin/featured-listings/:id/status — admin override of a listing's
// status (e.g. CANCELLED for abuse). Keeps the service `featured` flag honest.
router.put(
  "/featured-listings/:id/status",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const listingId = String(req.params.id);
    const { status } = req.body as { status?: string };
    const allowed = ["ACTIVE", "EXPIRED", "CANCELLED"];
    if (!status || !allowed.includes(status)) {
      throw new BadRequestError(`status must be one of: ${allowed.join(", ")}`);
    }

    const listing = await prisma.featuredListing.findUnique({
      where: { id: listingId },
      select: { id: true, serviceId: true, status: true },
    });
    if (!listing) throw new NotFoundError("Featured listing not found");

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.featuredListing.update({
        where: { id: listingId },
        data: { status },
      });
      if (listing.serviceId) {
        // Re-derive the service featured flag from any remaining live listing.
        const now = new Date();
        const live = await tx.featuredListing.count({
          where: {
            serviceId: listing.serviceId,
            status: "ACTIVE",
            startDate: { lte: now },
            endDate: { gte: now },
          },
        });
        await tx.service.update({
          where: { id: listing.serviceId },
          data: { featured: live > 0 },
        });
      }
      return u;
    });

    await recordAudit(req, {
      action: "FEATURED_LISTING_STATUS_CHANGED",
      entityType: "FEATURED_LISTING",
      entityId: listingId,
      oldValues: { status: listing.status },
      newValues: { status },
    });

    res.json({ success: true, data: updated });
  })
);

// GET /admin/vendors/multi-service/pending
// Paginated list of vendors that have requested multi-service capability and
// are awaiting admin review.
router.get(
  "/vendors/multi-service/pending",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = "1", limit = "20" } = req.query;
    const pageNum = Math.max(parseInt(String(page)) || 1, 1);
    const limitNum = Math.max(parseInt(String(limit)) || 20, 1);

    const where = {
      multiServiceRequested: true,
      multiServiceEnabled: false,
    };

    const [vendors, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        include: {
          user: { select: { name: true, phone: true, email: true } },
        },
        orderBy: { multiServiceRequestedAt: "desc" },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      prisma.vendor.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        vendors,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  })
);

// PUT /admin/vendors/:id/multi-service/approve
// Approve a vendor's multi-service capability request. Enables the capability
// (multi_service_enabled = true), clears the pending request flag, and
// notifies the vendor. The vendor may then add additional service types via
// POST /vendors/services/add-type.
router.put(
  "/vendors/:id/multi-service/approve",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = String(req.params.id);

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
    });
    if (!vendor) throw new AppError("Vendor not found", 404);

    if (vendor.status !== "APPROVED") {
      throw new AppError(
        "Only approved vendors can be granted multi-service capability",
        400
      );
    }
    if (vendor.multiServiceEnabled) {
      throw new AppError(
        "Multi-service capability is already enabled for this vendor",
        400
      );
    }

    const updatedVendor = await prisma.$transaction(async (tx) => {
      const updated = await tx.vendor.update({
        where: { id: vendorId },
        data: {
          multiServiceEnabled: true,
          multiServiceRequested: false,
        },
      });

      await tx.notification.create({
        data: {
          userId: updated.userId,
          type: "VENDOR_MULTI_SERVICE_APPROVED",
          title: "Multi-service capability enabled",
          message: `Multi-service capability has been enabled for ${updated.businessName}. You can now add additional service types to your account.`,
          channels: ["IN_APP", "EMAIL"],
        },
      });

      return updated;
    });

    res.json({ success: true, data: updatedVendor });
  })
);

// PUT /admin/vendors/:id/multi-service/reject
// Reject a vendor's multi-service capability request with a reason. Clears the
// pending request flag (leaving multi_service_enabled unchanged) and notifies
// the vendor.
router.put(
  "/vendors/:id/multi-service/reject",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = String(req.params.id);
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    if (!reason) {
      throw new AppError("A rejection reason is required", 400);
    }

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
    });
    if (!vendor) throw new AppError("Vendor not found", 404);

    if (!vendor.multiServiceRequested) {
      throw new AppError(
        "No pending multi-service capability request exists for this vendor",
        400
      );
    }

    const updatedVendor = await prisma.$transaction(async (tx) => {
      const updated = await tx.vendor.update({
        where: { id: vendorId },
        data: {
          multiServiceRequested: false,
        },
      });

      await tx.notification.create({
        data: {
          userId: updated.userId,
          type: "VENDOR_MULTI_SERVICE_REJECTED",
          title: "Multi-service capability request rejected",
          message: `Your multi-service capability request for ${updated.businessName} was not approved. Reason: ${reason}`,
          data: { reason },
          channels: ["IN_APP", "EMAIL"],
        },
      });

      return updated;
    });

    res.json({ success: true, data: updatedVendor });
  })
);

router.get(
  "/vendors/:id",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendor = await prisma.vendor.findUnique({
      where: { id: String(req.params.id) },
      include: {
        user: { select: { name: true, phone: true, email: true } },
        services: { include: { category: true } },
        branches: { include: { staff: true } },
        bookings: {
          take: 20,
          orderBy: { createdAt: "desc" },
          include: { user: { select: { name: true, phone: true } } },
        },
        settlements: { orderBy: { createdAt: "desc" }, take: 10 },
      },
    });
    if (!vendor) throw new AppError("Vendor not found", 404);
    res.json({ success: true, data: vendor });
  })
);

// ============================================================================
// 43.1  USER MANAGEMENT — listing (search + filters), block / unblock
// ============================================================================

router.get(
  "/users",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = "1", limit = "20", search, status, role } = req.query;
    const pageNum = Math.max(parseInt(String(page)) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(String(limit)) || 20, 1), 100);

    const where: Prisma.UserWhereInput = {
      role: role ? (String(role) as Prisma.UserWhereInput["role"]) : "USER",
    };
    if (status) where.status = String(status) as Prisma.UserWhereInput["status"];
    if (search) {
      const term = String(search);
      where.OR = [
        { name: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { phone: { contains: term, mode: "insensitive" } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          createdAt: true,
          _count: { select: { bookings: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        users,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  })
);

// PUT /admin/users/:id/block — block a user account (Req 14.4).
router.put(
  "/users/:id/block",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = String(req.params.id);
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true, role: true },
    });
    if (!user) throw new NotFoundError("User not found");
    if (user.role === "ADMIN") {
      throw new BadRequestError("Admin accounts cannot be blocked");
    }
    if (user.status === "BLOCKED") {
      throw new BadRequestError("User is already blocked");
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { status: "BLOCKED" },
      select: { id: true, name: true, status: true },
    });

    await recordAudit(req, {
      action: "USER_BLOCKED",
      entityType: "USER",
      entityId: userId,
      oldValues: { status: user.status },
      newValues: { status: "BLOCKED", reason: reason || null },
    });

    res.json({ success: true, data: updated });
  })
);

// PUT /admin/users/:id/unblock — restore a blocked user to ACTIVE (Req 14.4).
router.put(
  "/users/:id/unblock",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = String(req.params.id);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    if (!user) throw new NotFoundError("User not found");
    if (user.status === "ACTIVE") {
      throw new BadRequestError("User is already active");
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { status: "ACTIVE" },
      select: { id: true, name: true, status: true },
    });

    await recordAudit(req, {
      action: "USER_UNBLOCKED",
      entityType: "USER",
      entityId: userId,
      oldValues: { status: user.status },
      newValues: { status: "ACTIVE" },
    });

    res.json({ success: true, data: updated });
  })
);

router.put(
  "/users/:id/status",
  requirePermission(Permission.MANAGE_VENDORS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status } = req.body as { status?: string };
    const allowed = ["ACTIVE", "INACTIVE", "BLOCKED", "SUSPENDED"];
    if (!status || !allowed.includes(status)) {
      throw new BadRequestError(
        `status must be one of: ${allowed.join(", ")}`
      );
    }
    const user = await prisma.user.update({
      where: { id: String(req.params.id) },
      data: { status: status as Prisma.UserUpdateInput["status"] },
      select: { id: true, name: true, status: true },
    });
    await recordAudit(req, {
      action: "USER_STATUS_CHANGED",
      entityType: "USER",
      entityId: user.id,
      newValues: { status },
    });
    res.json({ success: true, data: user });
  })
);

router.get(
  "/bookings",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, page = "1", limit = "20" } = req.query;
    const where: any = {};
    if (status) where.status = String(status);

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        user: { select: { name: true, phone: true } },
        vendor: { select: { businessName: true } },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
      skip: (parseInt(String(page)) - 1) * parseInt(String(limit)),
      take: parseInt(String(limit)),
    });

    const total = await prisma.booking.count({ where });
    res.json({ success: true, data: { bookings, total, page: parseInt(String(page)) } });
  })
);

router.get(
  "/payments",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const payments = await prisma.payment.findMany({
      include: {
        booking: { include: { vendor: { select: { businessName: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({ success: true, data: payments });
  })
);

router.get(
  "/payouts",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const payouts = await prisma.settlement.findMany({
      include: { vendor: { select: { businessName: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: payouts });
  })
);

router.put(
  "/payouts/:id/process",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { transferReference } = req.body as { transferReference?: string };
    const payout = await prisma.settlement.update({
      where: { id: String(req.params.id) },
      data: {
        status: "COMPLETED",
        transferredAt: new Date(),
        ...(transferReference ? { transferReference } : {}),
      },
    });
    res.json({ success: true, data: payout });
  })
);

router.get(
  "/commissions",
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    const commissions = await prisma.commissionRule.findMany({
      include: { category: { select: { name: true } } },
    });
    res.json({ success: true, data: commissions });
  })
);

router.post(
  "/commissions",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const commission = await prisma.commissionRule.create({ data: req.body });
    res.status(201).json({ success: true, data: commission });
  })
);

router.put(
  "/commissions/:id",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const commission = await prisma.commissionRule.update({
      where: { id: String(req.params.id) },
      data: req.body,
    });
    res.json({ success: true, data: commission });
  })
);

// NOTE: Platform settings persistence requires a `PlatformSetting` model that
// is not present in the current Prisma schema (out of scope for tasks 42-49 —
// platform configuration). The routes are kept registered and compiling; wire
// them to the model once it is added to the schema + migrated.
router.get(
  "/settings",
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    res.json({ success: true, data: [] });
  })
);

router.put(
  "/settings/:key",
  asyncHandler(async (_req: AuthRequest, _res: Response) => {
    throw new BadRequestError(
      "Platform settings storage is not yet configured"
    );
  })
);

// ============================================================================
// 42.2  REVENUE & BOOKING REPORTS — GET /admin/reports/revenue
// ----------------------------------------------------------------------------
// Date-range revenue report broken down by category and service type, with a
// commission breakdown. Supports CSV export via ?format=csv.
// ============================================================================
router.get(
  "/reports/revenue",
  requirePermission(Permission.VIEW_REPORTS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { startDate, endDate, format } = req.query;
    const start = startDate
      ? new Date(String(startDate))
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(String(endDate)) : new Date();

    // Successful payments in the window, joined to their booking + category so
    // revenue can be attributed to a service type and category.
    const payments = await prisma.payment.findMany({
      where: { status: "PAID", createdAt: { gte: start, lte: end } },
      select: {
        amount: true,
        createdAt: true,
        booking: {
          select: {
            serviceType: true,
            platformFee: true,
            service: { select: { category: { select: { name: true } } } },
          },
        },
      },
    });

    let totalRevenue = 0;
    let totalCommission = 0;
    const byServiceType: Record<string, { revenue: number; bookings: number }> = {};
    const byCategory: Record<string, { revenue: number; bookings: number }> = {};

    for (const p of payments) {
      const amount = Number(p.amount ?? 0);
      const commission = Number(p.booking?.platformFee ?? 0);
      totalRevenue += amount;
      totalCommission += commission;

      const st = p.booking?.serviceType ?? "UNKNOWN";
      byServiceType[st] = byServiceType[st] ?? { revenue: 0, bookings: 0 };
      byServiceType[st].revenue += amount;
      byServiceType[st].bookings += 1;

      const cat = p.booking?.service?.category?.name ?? "UNCATEGORIZED";
      byCategory[cat] = byCategory[cat] ?? { revenue: 0, bookings: 0 };
      byCategory[cat].revenue += amount;
      byCategory[cat].bookings += 1;
    }

    const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    const serviceTypeRows = Object.entries(byServiceType).map(([k, v]) => ({
      serviceType: k,
      revenue: round(v.revenue),
      bookings: v.bookings,
    }));
    const categoryRows = Object.entries(byCategory).map(([k, v]) => ({
      category: k,
      revenue: round(v.revenue),
      bookings: v.bookings,
    }));

    if (String(format).toLowerCase() === "csv") {
      const csv = toCsv(
        serviceTypeRows.map((r) => ({
          serviceType: r.serviceType,
          revenue: r.revenue,
          bookings: r.bookings,
        }))
      );
      res.header("Content-Type", "text/csv");
      res.header(
        "Content-Disposition",
        `attachment; filename="revenue-report.csv"`
      );
      res.send(csv);
      return;
    }

    res.json({
      success: true,
      data: {
        period: { start, end },
        summary: {
          totalRevenue: round(totalRevenue),
          totalCommission: round(totalCommission),
          netToVendors: round(totalRevenue - totalCommission),
          transactions: payments.length,
        },
        byServiceType: serviceTypeRows,
        byCategory: categoryRows,
      },
    });
  })
);

// ============================================================================
// 42.3  VENDOR PERFORMANCE REPORTS — GET /admin/reports/vendors
// ----------------------------------------------------------------------------
// Top vendors by revenue, with ratings, review counts, booking completion
// rates and average quote response time.
// ============================================================================
router.get(
  "/reports/vendors",
  requirePermission(Permission.VIEW_REPORTS),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { startDate, endDate, limit = "20" } = req.query;
    const start = startDate
      ? new Date(String(startDate))
      : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(String(endDate)) : new Date();
    const take = Math.min(Math.max(parseInt(String(limit)) || 20, 1), 100);

    // Revenue per vendor from successful payments in the window.
    const revenueByVendor = await prisma.payment.groupBy({
      by: ["vendorId"],
      where: { status: "PAID", createdAt: { gte: start, lte: end } },
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
      take,
    });

    const vendorIds = revenueByVendor.map((r) => r.vendorId);
    const revenueMap = new Map(
      revenueByVendor.map((r) => [r.vendorId, Number(r._sum.amount ?? 0)])
    );

    const vendors = await prisma.vendor.findMany({
      where: { id: { in: vendorIds.length > 0 ? vendorIds : ["__none__"] } },
      select: {
        id: true,
        businessName: true,
        rating: true,
        status: true,
        _count: { select: { reviews: true } },
      },
    });
    const vendorMap = new Map(vendors.map((v) => [v.id, v]));

    // Booking completion stats + quote response times per listed vendor.
    const rows = await Promise.all(
      vendorIds.map(async (vendorId) => {
        const v = vendorMap.get(vendorId);
        const [totalBookings, completedBookings, cancelledBookings] =
          await Promise.all([
            prisma.booking.count({ where: { vendorId } }),
            prisma.booking.count({ where: { vendorId, status: "COMPLETED" } }),
            prisma.booking.count({ where: { vendorId, status: "CANCELLED" } }),
          ]);

        const completionRate =
          totalBookings > 0
            ? Math.round((completedBookings / totalBookings) * 1000) / 10
            : 0;

        // Average vendor response time: time from a quote request being created
        // to the vendor's first quote on it.
        const respondedRequests = await prisma.quoteRequest.findMany({
          where: {
            vendorId,
            quotes: { some: { issuedBy: "VENDOR" } },
          },
          select: {
            createdAt: true,
            quotes: {
              where: { issuedBy: "VENDOR" },
              orderBy: { createdAt: "asc" },
              take: 1,
              select: { createdAt: true },
            },
          },
        });
        let avgResponseHours: number | null = null;
        if (respondedRequests.length > 0) {
          const totalMs = respondedRequests.reduce((acc, r) => {
            const first = r.quotes[0]?.createdAt;
            return first
              ? acc + (first.getTime() - r.createdAt.getTime())
              : acc;
          }, 0);
          avgResponseHours =
            Math.round((totalMs / respondedRequests.length / 3_600_000) * 10) /
            10;
        }

        return {
          vendorId,
          businessName: v?.businessName ?? "Unknown",
          status: v?.status ?? "UNKNOWN",
          revenue: Math.round((revenueMap.get(vendorId) ?? 0) * 100) / 100,
          rating: Number(v?.rating ?? 0),
          reviewCount: v?._count.reviews ?? 0,
          totalBookings,
          completedBookings,
          cancelledBookings,
          completionRate,
          avgResponseHours,
        };
      })
    );

    res.json({
      success: true,
      data: { period: { start, end }, vendors: rows },
    });
  })
);

router.get(
  "/reports/summary",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(String(startDate)) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(String(endDate)) : new Date();

    const [bookings, revenue, vendors, users] = await Promise.all([
      prisma.booking.findMany({ where: { createdAt: { gte: start, lte: end } } }),
      prisma.payment.aggregate({
        where: { createdAt: { gte: start, lte: end } },
        _sum: { amount: true },
      }),
      prisma.vendor.count(),
      prisma.user.count({ where: { role: "USER" } }),
    ]);

    res.json({
      success: true,
      data: {
        period: { start, end },
        totalBookings: bookings.length,
        totalRevenue: revenue._sum.amount || 0,
        totalVendors: vendors,
        totalUsers: users,
        bookingsByStatus: {
          pending: bookings.filter((b) => b.status === "PENDING").length,
          confirmed: bookings.filter((b) => b.status === "CONFIRMED").length,
          completed: bookings.filter((b) => b.status === "COMPLETED").length,
          cancelled: bookings.filter((b) => b.status === "CANCELLED").length,
        },
      },
    });
  })
);

// ============================================================================
// 43.3  DISPUTE MANAGEMENT — bookings in the DISPUTED state
// ----------------------------------------------------------------------------
// Disputes are modelled as bookings whose status is DISPUTED. Admins review the
// dispute (with its escrow ledger + cancellation history) and resolve it either
// in the customer's favour (refund the locked escrow funds) or the vendor's
// favour (release/hold the funds and close the dispute). Every action is
// recorded in the audit log so the dispute has a full history (Req 14.6).
// ============================================================================

// GET /admin/disputes — paginated list of disputed bookings.
router.get(
  "/disputes",
  requirePermission(Permission.MANAGE_DISPUTES),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = "1", limit = "20" } = req.query;
    const pageNum = Math.max(parseInt(String(page)) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(String(limit)) || 20, 1), 100);

    const where: Prisma.BookingWhereInput = { status: "DISPUTED" };

    const [disputes, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, phone: true, email: true } },
          vendor: { select: { id: true, businessName: true } },
          cancellationRequests: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
        orderBy: { updatedAt: "desc" },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      prisma.booking.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        disputes,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  })
);

// GET /admin/disputes/:id — full dispute detail incl. escrow ledger.
router.get(
  "/disputes/:id",
  requirePermission(Permission.MANAGE_DISPUTES),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookingId = String(req.params.id);
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        vendor: { select: { id: true, businessName: true, userId: true } },
        payments: true,
        escrowTransactions: { orderBy: { createdAt: "desc" } },
        cancellationRequests: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!booking) throw new NotFoundError("Booking not found");

    const lockedAmount = await getLockedAmountForBooking(prisma, bookingId);

    res.json({
      success: true,
      data: { booking, escrow: { lockedAmount } },
    });
  })
);

// POST /admin/disputes/:id/resolve — resolve a dispute for/against the customer.
// body: { resolution: "REFUND_USER" | "RELEASE_VENDOR", refundAmount?, note? }
router.post(
  "/disputes/:id/resolve",
  requirePermission(Permission.MANAGE_DISPUTES),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookingId = String(req.params.id);
    const schema = z.object({
      resolution: z.enum(["REFUND_USER", "RELEASE_VENDOR"]),
      refundAmount: z.number().positive().optional(),
      note: z.string().trim().max(2000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid request");
    }
    const { resolution, refundAmount, note } = parsed.data;

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        status: true,
        userId: true,
        vendorId: true,
        totalAmount: true,
        bookingNumber: true,
      },
    });
    if (!booking) throw new NotFoundError("Booking not found");
    if (booking.status !== "DISPUTED") {
      throw new BadRequestError("Only DISPUTED bookings can be resolved");
    }

    const result = await prisma.$transaction(async (tx) => {
      let refund: { refunded: boolean; amount: number; reason?: string } = {
        refunded: false,
        amount: 0,
      };

      if (resolution === "REFUND_USER") {
        // Refund the customer from the locked escrow funds. Default to the full
        // locked amount when no explicit refundAmount is supplied.
        const locked = await getLockedAmountForBooking(tx, bookingId);
        const amount = refundAmount ?? locked;
        if (amount > 0) {
          refund = await refundFromEscrow(tx, {
            vendorId: booking.vendorId,
            bookingId,
            amount,
            userId: booking.userId,
            reason: note?.trim() || "Dispute resolved in customer's favour",
            actorUserId: req.user?.id ?? null,
            metadata: { kind: "DISPUTE_RESOLUTION", resolution },
          });
          if (!refund.refunded) {
            throw new BadRequestError(
              `Unable to refund: ${refund.reason ?? "unknown error"}`
            );
          }
        }
      }

      // REFUND_USER → booking is cancelled; RELEASE_VENDOR → marked completed so
      // the standard settlement/escrow-release flow can pay the vendor out.
      const newStatus =
        resolution === "REFUND_USER" ? "CANCELLED" : "COMPLETED";

      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: newStatus as Prisma.BookingUpdateInput["status"],
          ...(resolution === "REFUND_USER"
            ? {
                cancellationReason:
                  note?.trim() || "Dispute resolved in customer's favour",
                cancelledAt: new Date(),
                cancelledBy: req.user?.id ?? null,
              }
            : {}),
        },
      });

      // Notify both parties of the resolution.
      const vendor = await tx.vendor.findUnique({
        where: { id: booking.vendorId },
        select: { userId: true },
      });
      const message =
        resolution === "REFUND_USER"
          ? `The dispute on booking ${booking.bookingNumber} was resolved in the customer's favour.`
          : `The dispute on booking ${booking.bookingNumber} was resolved in the vendor's favour.`;
      const notifications: Prisma.NotificationCreateManyInput[] = [
        {
          userId: booking.userId,
          type: "DISPUTE_RESOLVED",
          title: "Dispute resolved",
          message,
          channels: ["IN_APP", "EMAIL"],
        },
      ];
      if (vendor?.userId) {
        notifications.push({
          userId: vendor.userId,
          type: "DISPUTE_RESOLVED",
          title: "Dispute resolved",
          message,
          channels: ["IN_APP", "EMAIL"],
        });
      }
      await tx.notification.createMany({ data: notifications });

      return { updated, refund };
    });

    await recordAudit(req, {
      action: "DISPUTE_RESOLVED",
      entityType: "BOOKING",
      entityId: bookingId,
      oldValues: { status: "DISPUTED" },
      newValues: {
        status: result.updated.status,
        resolution,
        refundedAmount: result.refund.amount,
        note: note?.trim() || null,
      },
    });

    res.json({
      success: true,
      message: "Dispute resolved",
      data: { booking: result.updated, refund: result.refund },
    });
  })
);

// ============================================================================
// 43.4  COMMISSION RULE MANAGEMENT — category / service-type / time-bound rules
// ----------------------------------------------------------------------------
// Validated CRUD over CommissionRule. Rules may target a category, a service
// type, or be global, and may be time-bound via effectiveFrom / effectiveUntil
// (Req 14.7). These sit alongside the legacy /commissions endpoints above and
// add input validation + an audit trail.
// ============================================================================

const commissionRuleSchema = z.object({
  commissionPercentage: z.number().min(0).max(100),
  categoryId: z.string().uuid().optional().nullable(),
  serviceType: z.string().trim().min(1).optional().nullable(),
  minAmount: z.number().min(0).optional().nullable(),
  maxAmount: z.number().min(0).optional().nullable(),
  effectiveFrom: z.coerce.date().optional(),
  effectiveUntil: z.coerce.date().optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

// GET /admin/commission-rules — list with optional category / serviceType filter.
router.get(
  "/commission-rules",
  requirePermission(Permission.MANAGE_COMMISSION),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { categoryId, serviceType, status } = req.query;
    const where: Prisma.CommissionRuleWhereInput = {};
    if (categoryId) where.categoryId = String(categoryId);
    if (serviceType) where.serviceType = String(serviceType);
    if (status) where.status = String(status);

    const rules = await prisma.commissionRule.findMany({
      where,
      include: { category: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: rules });
  })
);

// POST /admin/commission-rules — create a validated rule.
router.post(
  "/commission-rules",
  requirePermission(Permission.MANAGE_COMMISSION),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = commissionRuleSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid request");
    }
    const d = parsed.data;
    if (
      d.minAmount != null &&
      d.maxAmount != null &&
      d.maxAmount < d.minAmount
    ) {
      throw new BadRequestError("maxAmount cannot be less than minAmount");
    }
    if (
      d.effectiveUntil != null &&
      d.effectiveFrom != null &&
      d.effectiveUntil < d.effectiveFrom
    ) {
      throw new BadRequestError("effectiveUntil cannot be before effectiveFrom");
    }

    // Validate the referenced category exists, when supplied.
    if (d.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: d.categoryId },
        select: { id: true },
      });
      if (!category) throw new NotFoundError("Category not found");
    }

    const rule = await prisma.commissionRule.create({
      data: {
        commissionPercentage: new Prisma.Decimal(d.commissionPercentage),
        categoryId: d.categoryId ?? null,
        serviceType: d.serviceType ?? null,
        minAmount: d.minAmount != null ? new Prisma.Decimal(d.minAmount) : null,
        maxAmount: d.maxAmount != null ? new Prisma.Decimal(d.maxAmount) : null,
        effectiveFrom: d.effectiveFrom ?? new Date(),
        effectiveUntil: d.effectiveUntil ?? null,
        status: d.status ?? "ACTIVE",
      },
    });

    await recordAudit(req, {
      action: "COMMISSION_RULE_CREATED",
      entityType: "COMMISSION_RULE",
      entityId: rule.id,
      newValues: d,
    });

    res.status(201).json({ success: true, data: rule });
  })
);

// PUT /admin/commission-rules/:id — update a validated rule.
router.put(
  "/commission-rules/:id",
  requirePermission(Permission.MANAGE_COMMISSION),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const ruleId = String(req.params.id);
    const parsed = commissionRuleSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid request");
    }
    const d = parsed.data;

    const existing = await prisma.commissionRule.findUnique({
      where: { id: ruleId },
    });
    if (!existing) throw new NotFoundError("Commission rule not found");

    if (d.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: d.categoryId },
        select: { id: true },
      });
      if (!category) throw new NotFoundError("Category not found");
    }

    const data: Prisma.CommissionRuleUpdateInput = {};
    if (d.commissionPercentage != null) {
      data.commissionPercentage = new Prisma.Decimal(d.commissionPercentage);
    }
    if (d.categoryId !== undefined) {
      data.category = d.categoryId
        ? { connect: { id: d.categoryId } }
        : { disconnect: true };
    }
    if (d.serviceType !== undefined) data.serviceType = d.serviceType ?? null;
    if (d.minAmount !== undefined) {
      data.minAmount = d.minAmount != null ? new Prisma.Decimal(d.minAmount) : null;
    }
    if (d.maxAmount !== undefined) {
      data.maxAmount = d.maxAmount != null ? new Prisma.Decimal(d.maxAmount) : null;
    }
    if (d.effectiveFrom !== undefined) data.effectiveFrom = d.effectiveFrom;
    if (d.effectiveUntil !== undefined) data.effectiveUntil = d.effectiveUntil ?? null;
    if (d.status !== undefined) data.status = d.status;

    const rule = await prisma.commissionRule.update({
      where: { id: ruleId },
      data,
    });

    await recordAudit(req, {
      action: "COMMISSION_RULE_UPDATED",
      entityType: "COMMISSION_RULE",
      entityId: ruleId,
      oldValues: {
        commissionPercentage: Number(existing.commissionPercentage),
        serviceType: existing.serviceType,
        status: existing.status,
      },
      newValues: d,
    });

    res.json({ success: true, data: rule });
  })
);

router.get(
  "/audit-logs",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    // Filtering + pagination for the admin audit-log viewer (Task 73).
    const {
      action,
      entityType,
      entityId,
      userId,
      from,
      to,
      page: pageRaw,
      limit: limitRaw,
    } = req.query as Record<string, string | undefined>;

    const page = Math.max(parseInt(pageRaw || "1", 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(limitRaw || "50", 10) || 50, 1), 200);
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {};
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (entityId) where.entityId = entityId;
    if (userId) where.userId = userId;

    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;
    if (
      (fromDate && !isNaN(fromDate.getTime())) ||
      (toDate && !isNaN(toDate.getTime()))
    ) {
      where.createdAt = {
        ...(fromDate && !isNaN(fromDate.getTime()) ? { gte: fromDate } : {}),
        ...(toDate && !isNaN(toDate.getTime()) ? { lte: toDate } : {}),
      };
    }

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

export default router;
