/**
 * ============================================================================
 * PACKAGES ROUTES  (Tasks 40.1 / 40.2 / 40.3 — Requirements 6.3 / 6.4 / 6.5)
 * ============================================================================
 *
 * Service packages let customers book several services together at a bundle
 * discount. Two flavours exist:
 *
 *   - PRE_BUILT (Req 6.3): curated by an admin with an explicit discount %.
 *       POST/PUT/GET/DELETE  /admin/packages           (admin only)
 *
 *   - CUSTOM   (Req 6.4): assembled by a user from multiple services. The
 *     builder checks availability for every service on the chosen date and
 *     applies an automatic bundle discount (5%–15% by service count), showing
 *     the savings vs. booking each service individually.
 *       POST  /packages/custom
 *
 * Either kind can then be BOOKED (Req 6.5) into a SINGLE booking with one
 * booking number, one `booking_services` row per service, and a unified
 * milestone payment plan computed on the package total:
 *       POST  /packages/:id/book
 *
 * Public/listing endpoints:
 *       GET   /packages            list (defaults to active pre-built)
 *       GET   /packages/:id        package detail
 *
 * NOTE ON MULTI-VENDOR PACKAGES: the `bookings` table carries a single
 * `vendorId` / `serviceId` (the umbrella booking header). For packages spanning
 * multiple vendors, the FIRST service is recorded as the booking's primary
 * service/vendor while every service (across vendors) is captured as a separate
 * `booking_services` line. Each distinct vendor is notified.
 * ============================================================================
 */

import { Router, Response } from "express";
import { Prisma, PackageType } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  NotFoundError,
  BadRequestError,
  ConflictError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  createPrebuiltPackageSchema,
  updatePrebuiltPackageSchema,
  buildCustomPackageSchema,
  bookPackageSchema,
  packageIdParamSchema,
  listPackagesQuerySchema,
} from "../validators/package";
import {
  pricePrebuiltPackage,
  priceCustomPackage,
  type PackageServiceLine,
} from "../services/packagePricing.service";
import { computeBookingPricing } from "../services/bookingPricing.service";
import { buildMilestonePlan } from "../services/milestonePayment.service";
import {
  assertEventDateInFuture,
  assertValidDateRange,
  checkAvailability,
  toUtcMidnight,
  type PrismaLike,
} from "../services/bookingValidation.service";
import { dispatchNotification } from "../services/notification.service";
import { logger } from "../utils/logger";

// ============================================================================
// HELPERS
// ============================================================================

/** Generate a unique, human-readable booking number (matches bookings.ts). */
function generateBookingNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BK${ts}${rand}`;
}

interface ResolvedService {
  serviceId: string;
  serviceName: string;
  serviceType: string;
  vendorId: string;
  vendorUserId: string;
  vendorStatus: string;
  amount: number;
  customizations?: unknown;
}

/**
 * Load every service referenced by a package, asserting each exists, is ACTIVE
 * and belongs to an APPROVED vendor. Returns the resolved services in the
 * order supplied (so index 0 is the package's primary service).
 */
async function resolvePackageServices(
  db: PrismaLike,
  lines: PackageServiceLine[]
): Promise<ResolvedService[]> {
  const ids = lines.map((l) => l.serviceId);
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length !== ids.length) {
    throw new BadRequestError("A package cannot contain duplicate services");
  }

  const services = await db.service.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      name: true,
      serviceType: true,
      status: true,
      vendorId: true,
      vendor: { select: { status: true, userId: true } },
    },
  });

  const byId = new Map(services.map((s) => [s.id, s]));
  const resolved: ResolvedService[] = [];

  for (const line of lines) {
    const svc = byId.get(line.serviceId);
    if (!svc) {
      throw new NotFoundError(`Service not found: ${line.serviceId}`);
    }
    if (svc.status !== "ACTIVE") {
      throw new ConflictError(`Service "${svc.name}" is not available`);
    }
    if (svc.vendor.status !== "APPROVED") {
      throw new ConflictError(
        `The vendor for "${svc.name}" is not approved`
      );
    }
    resolved.push({
      serviceId: svc.id,
      serviceName: line.serviceName ?? svc.name,
      serviceType: svc.serviceType,
      vendorId: svc.vendorId,
      vendorUserId: svc.vendor.userId,
      vendorStatus: svc.vendor.status,
      amount: Math.max(Number(line.amount) || 0, 0),
      customizations: line.customizations,
    });
  }

  return resolved;
}

interface ServiceAvailability {
  serviceId: string;
  serviceName: string;
  available: boolean;
  reasons: string[];
}

/**
 * Check date availability for every service in a package. Each service is
 * treated as a whole-service exclusive booking for the date (SERVICE resource).
 */
async function checkPackageAvailability(
  db: PrismaLike,
  services: { serviceId: string; serviceName: string; serviceType: string }[],
  startDate: Date,
  endDate: Date | null
): Promise<{ allAvailable: boolean; services: ServiceAvailability[] }> {
  const report: ServiceAvailability[] = [];
  for (const s of services) {
    const result = await checkAvailability(db, {
      serviceId: s.serviceId,
      serviceType: s.serviceType,
      startDate,
      endDate,
      resourceType: "SERVICE",
      resourceId: null,
      quantity: 1,
    });
    report.push({
      serviceId: s.serviceId,
      serviceName: s.serviceName,
      available: result.available,
      reasons: result.reasons,
    });
  }
  return {
    allAvailable: report.every((r) => r.available),
    services: report,
  };
}

/** Coerce the stored package `services` JSON into typed line items. */
function readPackageServiceLines(servicesJson: Prisma.JsonValue): PackageServiceLine[] {
  if (!Array.isArray(servicesJson)) return [];
  return servicesJson
    .map((raw) => {
      const o = (raw ?? {}) as Record<string, unknown>;
      return {
        serviceId: String(o.serviceId ?? ""),
        serviceName:
          o.serviceName !== undefined && o.serviceName !== null
            ? String(o.serviceName)
            : undefined,
        amount: Math.max(Number(o.amount) || 0, 0),
        vendorId:
          o.vendorId !== undefined && o.vendorId !== null
            ? String(o.vendorId)
            : undefined,
        customizations: o.customizations,
      } as PackageServiceLine;
    })
    .filter((l) => l.serviceId.length > 0);
}

/** Serialize resolved services into the package `services` JSON shape. */
function toServicesJson(services: ResolvedService[]): Prisma.InputJsonValue {
  return services.map((s) => ({
    serviceId: s.serviceId,
    serviceName: s.serviceName,
    serviceType: s.serviceType,
    vendorId: s.vendorId,
    amount: s.amount,
    ...(s.customizations !== undefined
      ? { customizations: s.customizations }
      : {}),
  })) as Prisma.InputJsonValue;
}

// ============================================================================
// 40.1  PRE-BUILT PACKAGE MANAGEMENT (ADMIN)  — mounted at /admin/packages
// ============================================================================

export const adminPackages = Router();

/**
 * POST /admin/packages (Req 6.3)
 * Create a pre-built package: a bundle of services with an explicit discount %.
 * The base price (sum of service prices) and final price (after discount) are
 * computed and persisted.
 */
adminPackages.post(
  "/",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validate(createPrebuiltPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as {
      name: string;
      description?: string;
      services: PackageServiceLine[];
      discountPercentage: number;
      status: "ACTIVE" | "INACTIVE";
    };

    // Validate referenced services exist / are bookable.
    const resolved = await resolvePackageServices(prisma, body.services);

    // Price the bundle (base total + discount -> final price).
    const pricing = pricePrebuiltPackage(resolved, body.discountPercentage);

    const pkg = await prisma.package.create({
      data: {
        name: body.name,
        description: body.description ?? null,
        type: PackageType.PRE_BUILT,
        services: toServicesJson(resolved),
        basePrice: pricing.basePrice,
        discountPercentage: pricing.discountPercentage,
        finalPrice: pricing.finalPrice,
        createdBy: req.user!.id,
        status: body.status,
      },
    });

    res.status(201).json({
      success: true,
      message: "Package created",
      data: { ...pkg, pricing },
    });
  })
);

/**
 * PUT /admin/packages/:id (Req 6.3)
 * Update a pre-built package. Recomputes base/final price when services or the
 * discount change.
 */
adminPackages.put(
  "/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: packageIdParamSchema }),
  validate(updatePrebuiltPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const existing = await prisma.package.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Package not found");
    if (existing.type !== PackageType.PRE_BUILT) {
      throw new ConflictError("Only pre-built packages can be managed here");
    }

    const body = req.body as {
      name?: string;
      description?: string | null;
      services?: PackageServiceLine[];
      discountPercentage?: number;
      status?: "ACTIVE" | "INACTIVE";
    };

    const data: Prisma.PackageUpdateInput = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.description !== undefined) data.description = body.description;
    if (body.status !== undefined) data.status = body.status;

    // Recompute pricing when services and/or the discount change.
    const servicesChanged = body.services !== undefined;
    const discountChanged = body.discountPercentage !== undefined;
    if (servicesChanged || discountChanged) {
      const lines = servicesChanged
        ? body.services!
        : readPackageServiceLines(existing.services);
      const resolved = await resolvePackageServices(prisma, lines);
      const discount = discountChanged
        ? body.discountPercentage!
        : Number(existing.discountPercentage ?? 0);
      const pricing = pricePrebuiltPackage(resolved, discount);
      data.services = toServicesJson(resolved);
      data.basePrice = pricing.basePrice;
      data.discountPercentage = pricing.discountPercentage;
      data.finalPrice = pricing.finalPrice;
    }

    const pkg = await prisma.package.update({ where: { id }, data });
    res.json({ success: true, message: "Package updated", data: pkg });
  })
);

/**
 * GET /admin/packages (Req 6.3)
 * List all packages (any type/status) for administration.
 */
adminPackages.get(
  "/",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ query: listPackagesQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { type, status, page, limit } = req.query as unknown as {
      type?: PackageType;
      status?: string;
      page: number;
      limit: number;
    };
    const where: Prisma.PackageWhereInput = {};
    if (type) where.type = type;
    if (status) where.status = status;

    const skip = (page - 1) * limit;
    const [total, packages] = await Promise.all([
      prisma.package.count({ where }),
      prisma.package.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: packages,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

/**
 * DELETE /admin/packages/:id (Req 6.3)
 * Soft-deactivate a pre-built package (status -> INACTIVE).
 */
adminPackages.delete(
  "/:id",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: packageIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const existing = await prisma.package.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Package not found");
    await prisma.package.update({
      where: { id },
      data: { status: "INACTIVE" },
    });
    res.json({ success: true, message: "Package deactivated" });
  })
);

// ============================================================================
// PUBLIC / USER ROUTER  — mounted at /packages
// ============================================================================

const router = Router();

/**
 * GET /packages (Req 6.3)
 * List packages. Defaults to ACTIVE pre-built packages for the storefront; the
 * `type`/`status` filters allow broader queries.
 */
router.get(
  "/",
  authenticate,
  validateRequest({ query: listPackagesQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { type, status, page, limit } = req.query as unknown as {
      type?: PackageType;
      status?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.PackageWhereInput = {
      type: type ?? PackageType.PRE_BUILT,
      status: status ?? "ACTIVE",
    };

    const skip = (page - 1) * limit;
    const [total, packages] = await Promise.all([
      prisma.package.count({ where }),
      prisma.package.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: packages,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

/**
 * POST /packages/custom (Req 6.4)
 * Custom package builder. The user picks multiple services and an event date;
 * the system checks availability for ALL of them, computes the bundle discount
 * (5%–15% by service count) and the savings vs. booking individually. When
 * `persist` is true (default) the package is stored as a reusable CUSTOM
 * package the user can then book.
 *
 * IMPORTANT: this endpoint is defined BEFORE GET /:id so "/custom" is not
 * captured by the id param route.
 */
router.post(
  "/custom",
  authenticate,
  validate(buildCustomPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as {
      name?: string;
      description?: string;
      services: PackageServiceLine[];
      eventDate: Date;
      eventEndDate?: Date;
      guestCount?: number;
      persist: boolean;
    };

    assertEventDateInFuture(body.eventDate);
    assertValidDateRange(body.eventDate, body.eventEndDate);

    // Validate the services and price the custom bundle.
    const resolved = await resolvePackageServices(prisma, body.services);
    const pricing = priceCustomPackage(resolved);

    // Availability for every service on the selected date (Req 6.4).
    const availability = await checkPackageAvailability(
      prisma,
      resolved,
      body.eventDate,
      body.eventEndDate ?? null
    );

    let saved = null;
    // Persist as a reusable CUSTOM package only when every service is available.
    if (body.persist && availability.allAvailable) {
      saved = await prisma.package.create({
        data: {
          name: body.name ?? "Custom Package",
          description: body.description ?? null,
          type: PackageType.CUSTOM,
          services: toServicesJson(resolved),
          basePrice: pricing.basePrice,
          discountPercentage: pricing.discountPercentage,
          finalPrice: pricing.finalPrice,
          createdBy: req.user!.id,
          status: "ACTIVE",
        },
      });
    }

    res.status(200).json({
      success: true,
      message: availability.allAvailable
        ? "Custom package built"
        : "Some services are unavailable on the selected date",
      data: {
        package: saved,
        pricing: {
          ...pricing,
          // Explicit savings framing vs booking each service individually.
          individualTotal: pricing.basePrice,
          packagePrice: pricing.finalPrice,
          youSave: pricing.savings,
          discountPercentage: pricing.discountPercentage,
        },
        availability,
        eventDate: body.eventDate,
      },
    });
  })
);

/**
 * GET /packages/:id (Req 6.3)
 * Package detail (pre-built or custom). Custom packages are only visible to
 * their creator or an admin.
 */
router.get(
  "/:id",
  authenticate,
  validateRequest({ params: packageIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const pkg = await prisma.package.findUnique({ where: { id } });
    if (!pkg) throw new NotFoundError("Package not found");

    const isAdmin = ["ADMIN", "SUB_ADMIN"].includes(req.user!.role);
    if (
      pkg.type === PackageType.CUSTOM &&
      pkg.createdBy !== req.user!.id &&
      !isAdmin
    ) {
      throw new NotFoundError("Package not found");
    }

    res.json({ success: true, data: pkg });
  })
);

/**
 * POST /packages/:id/book (Req 6.5)
 * Package booking flow. Creates a SINGLE booking from the package with one
 * booking number, separate `booking_services` rows for each service, and a
 * unified milestone payment plan computed on the package total.
 */
router.post(
  "/:id/book",
  authenticate,
  authorize("USER"),
  validateRequest({ params: packageIdParamSchema }),
  validate(bookPackageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const userId = req.user!.id;
    const body = req.body as {
      eventDate: Date;
      eventEndDate?: Date;
      eventType?: string;
      eventTime?: string;
      guestCount?: number;
      specialRequests?: string;
      paymentMethod?: string;
      taxPercent?: number;
      platformFeePercent?: number;
    };

    const pkg = await prisma.package.findUnique({ where: { id } });
    if (!pkg) throw new NotFoundError("Package not found");
    if (pkg.status !== "ACTIVE") {
      throw new ConflictError("This package is not available for booking");
    }
    // Custom packages can only be booked by their creator.
    if (pkg.type === PackageType.CUSTOM && pkg.createdBy !== userId) {
      throw new NotFoundError("Package not found");
    }

    assertEventDateInFuture(body.eventDate);
    assertValidDateRange(body.eventDate, body.eventEndDate);

    const lines = readPackageServiceLines(pkg.services);
    if (lines.length < 2) {
      throw new BadRequestError("Package has no bookable services");
    }
    const resolved = await resolvePackageServices(prisma, lines);
    const primary = resolved[0];

    // Pricing: base = sum of service prices; the package discount is recorded
    // as the booking discount, then GST + platform fee are layered on top.
    const basePrice = resolved.reduce((s, r) => s + r.amount, 0);
    const discountAmount = Math.max(
      basePrice - Number(pkg.finalPrice),
      0
    );
    const pricing = computeBookingPricing({
      baseAmount: basePrice,
      discountAmount,
      taxPercent: body.taxPercent,
      platformFeePercent: body.platformFeePercent,
    });

    // Distinct vendors involved (for notifications).
    const vendorUserIds = Array.from(
      new Set(resolved.map((r) => r.vendorUserId))
    );

    // Build the unified milestone plan on the package total.
    const plan = buildMilestonePlan({
      totalAmount: pricing.totalAmount,
      eventDate: body.eventDate,
      bookingDate: new Date(),
      serviceType: primary.serviceType,
    });

    // Create everything atomically; retry once on the rare booking-number clash.
    let created;
    for (let attempt = 0; attempt < 3; attempt++) {
      const bookingNumber = generateBookingNumber();
      try {
        created = await prisma.$transaction(async (tx) => {
          // Re-check availability for every service inside the transaction.
          const availability = await checkPackageAvailability(
            tx,
            resolved,
            body.eventDate,
            body.eventEndDate ?? null
          );
          if (!availability.allAvailable) {
            const blocked = availability.services
              .filter((s) => !s.available)
              .map((s) => s.serviceName)
              .join(", ");
            throw new ConflictError(
              `These services are not available on the selected date: ${blocked}`
            );
          }

          const booking = await tx.booking.create({
            data: {
              bookingNumber,
              userId,
              vendorId: primary.vendorId,
              serviceId: primary.serviceId,
              serviceType: primary.serviceType as Prisma.BookingCreateInput["serviceType"],
              bookingType: "PACKAGE",
              status: "PENDING",
              eventType: body.eventType ?? null,
              eventDate: body.eventDate,
              eventTime: body.eventTime ?? null,
              guestCount: body.guestCount ?? null,
              baseAmount: pricing.baseAmount,
              discountAmount: pricing.discountAmount,
              taxAmount: pricing.taxAmount,
              platformFee: pricing.platformFee,
              totalAmount: pricing.totalAmount,
              paymentMethod: body.paymentMethod ?? null,
              paymentStatus: "PENDING",
              specialRequests: body.specialRequests ?? null,
            },
          });

          // One booking_services row per package service (Req 6.5).
          await tx.bookingService.createMany({
            data: resolved.map((r) => ({
              bookingId: booking.id,
              serviceId: r.serviceId,
              serviceName: r.serviceName,
              amount: r.amount,
              customizations:
                (r.customizations as Prisma.InputJsonValue) ?? Prisma.JsonNull,
            })),
          });

          // Unified milestone payment plan (Req 6.5).
          await tx.paymentMilestone.createMany({
            data: plan.milestones.map((m) => ({
              bookingId: booking.id,
              step: m.step,
              name: m.name,
              description: m.description,
              percentage: m.percentage,
              amount: m.amount,
              dueDate: new Date(m.dueDate),
              status: "PENDING" as const,
            })),
          });

          // Reserve the date for every distinct service in the package.
          for (const r of resolved) {
            await tx.availabilityBlock.create({
              data: {
                serviceId: r.serviceId,
                resourceType: "SERVICE",
                resourceId: null,
                startDate: toUtcMidnight(body.eventDate),
                endDate: toUtcMidnight(body.eventEndDate ?? body.eventDate),
                reason: `Package booking ${bookingNumber}`,
                bookingId: booking.id,
                createdBy: userId,
              },
            });
          }

          // Audit log entry for the package booking.
          await tx.auditLog.create({
            data: {
              userId,
              action: "PACKAGE_BOOKING_CREATED",
              entityType: "BOOKING",
              entityId: booking.id,
              newValues: {
                packageId: pkg.id,
                packageType: pkg.type,
                serviceCount: resolved.length,
                totalAmount: pricing.totalAmount,
              } as Prisma.InputJsonValue,
            },
          });

          return booking;
        });
        break; // success
      } catch (err) {
        // Retry only on a booking-number unique-constraint collision.
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002" &&
          attempt < 2
        ) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      throw new ConflictError("Could not create the package booking, try again");
    }

    // Notify the customer (confirmation) and each distinct vendor. Failures
    // here must not roll back the (already committed) booking.
    try {
      await dispatchNotification({
        userId,
        type: "PACKAGE_BOOKING_CONFIRMATION",
        data: {
          bookingId: created.id,
          bookingNumber: created.bookingNumber,
          packageName: pkg.name,
          serviceCount: resolved.length,
          eventDate: body.eventDate,
          totalAmount: pricing.totalAmount,
        },
      });
      for (const vendorUserId of vendorUserIds) {
        await dispatchNotification({
          userId: vendorUserId,
          type: "BOOKING_STATUS_UPDATE",
          channels: ["IN_APP"],
          title: "New package booking received",
          message: `You have a new package booking (${created.bookingNumber}).`,
          data: {
            bookingId: created.id,
            bookingNumber: created.bookingNumber,
            status: "PENDING",
          },
        });
      }
    } catch (err) {
      logger.warn("Package booking notifications failed (ignored)", {
        bookingId: created.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    const full = await prisma.booking.findUnique({
      where: { id: created.id },
      include: {
        bookingServices: true,
        paymentMilestones: { orderBy: { step: "asc" } },
        vendor: { select: { id: true, businessName: true } },
        service: { select: { id: true, name: true, serviceType: true } },
      },
    });

    res.status(201).json({
      success: true,
      message: "Package booked successfully",
      data: { ...full, pricingBreakdown: pricing, milestonePlan: plan },
    });
  })
);

export default router;
