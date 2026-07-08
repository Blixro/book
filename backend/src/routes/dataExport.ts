/**
 * ============================================================================
 * ADMIN DATA EXPORT ROUTES  (Task 74 — Data export APIs)
 * ============================================================================
 *
 * Admin-only endpoints to export core datasets (users, vendors, bookings,
 * payments) in JSON or CSV for reporting, migration, or compliance. Each export
 * is recorded in the audit log (sensitive data access). Sensitive vendor fields
 * (PAN, bank details) are masked/redacted in exports.
 *
 *   GET /admin/exports/:entity?format=json|csv&limit=&from=&to=
 *     entity ∈ users | vendors | bookings | payments
 *
 * This router is intended to be mounted UNDER an authenticated admin guard.
 * ============================================================================
 */

import { Router, Response } from "express";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { prisma } from "../index";
import { asyncHandler } from "../utils/asyncHandler";
import { AppError } from "../utils/appError";
import { toCsv } from "../utils/csv";
import { exportRateLimiter } from "../middleware/rateLimiter";
import {
  writeAuditLog,
  AuditActions,
  auditContextFromRequest,
} from "../services/audit.service";
import { maskSensitive, decryptField } from "../utils/encryption";

const router = Router();

router.use(authenticate, authorize("SUPER_ADMIN", "ADMIN", "SUB_ADMIN"));

/** Cap on exported rows per request to keep responses bounded. */
const MAX_EXPORT_ROWS = 5000;

type ExportEntity = "users" | "vendors" | "bookings" | "payments";

/** Parse an optional ISO date query param into a Date or undefined. */
function parseDate(value: unknown): Date | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const d = new Date(value);
  return isNaN(d.getTime()) ? undefined : d;
}

/** Load and shape the rows for a given entity (PII masked where relevant). */
async function loadRows(
  entity: ExportEntity,
  opts: { limit: number; from?: Date; to?: Date }
): Promise<Record<string, unknown>[]> {
  const createdAtFilter =
    opts.from || opts.to
      ? { createdAt: { ...(opts.from && { gte: opts.from }), ...(opts.to && { lte: opts.to }) } }
      : {};

  switch (entity) {
    case "users": {
      const users = await prisma.user.findMany({
        where: createdAtFilter,
        take: opts.limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          emailVerified: true,
          phoneVerified: true,
          createdAt: true,
        },
      });
      return users;
    }
    case "vendors": {
      const vendors = await prisma.vendor.findMany({
        where: createdAtFilter,
        take: opts.limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          businessName: true,
          businessTypes: true,
          gstNumber: true,
          panNumber: true,
          status: true,
          rating: true,
          totalBookings: true,
          createdAt: true,
        },
      });
      // Mask PAN (stored encrypted at rest) for the export.
      return vendors.map((v) => ({
        ...v,
        businessTypes: v.businessTypes.join("|"),
        panNumber: maskSensitive(decryptField(v.panNumber)),
        rating: Number(v.rating),
      }));
    }
    case "bookings": {
      const bookings = await prisma.booking.findMany({
        where: createdAtFilter,
        take: opts.limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          bookingNumber: true,
          userId: true,
          vendorId: true,
          serviceType: true,
          status: true,
          paymentStatus: true,
          eventDate: true,
          totalAmount: true,
          createdAt: true,
        },
      });
      return bookings.map((b) => ({ ...b, totalAmount: Number(b.totalAmount) }));
    }
    case "payments": {
      const payments = await prisma.payment.findMany({
        where: createdAtFilter,
        take: opts.limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          orderId: true,
          bookingId: true,
          userId: true,
          vendorId: true,
          amount: true,
          currency: true,
          status: true,
          gateway: true,
          createdAt: true,
        },
      });
      return payments.map((p) => ({ ...p, amount: Number(p.amount) }));
    }
    default:
      throw new AppError("Unsupported export entity", 400);
  }
}

// ---------------------------------------------------------------------------
// GET /admin/exports/:entity
// ---------------------------------------------------------------------------
router.get(
  "/:entity",
  exportRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const entity = req.params.entity as ExportEntity;
    const valid: ExportEntity[] = ["users", "vendors", "bookings", "payments"];
    if (!valid.includes(entity)) {
      throw new AppError(
        `Invalid entity. Must be one of: ${valid.join(", ")}`,
        400
      );
    }

    const format = String(req.query.format || "json").toLowerCase();
    const limit = Math.min(
      Math.max(parseInt(String(req.query.limit || "1000"), 10) || 1000, 1),
      MAX_EXPORT_ROWS
    );
    const from = parseDate(req.query.from);
    const to = parseDate(req.query.to);

    const rows = await loadRows(entity, { limit, from, to });

    await writeAuditLog({
      ...auditContextFromRequest(req),
      action: AuditActions.DATA_EXPORTED,
      entityType: entity.toUpperCase(),
      newValues: { format, count: rows.length, from, to },
    });

    if (format === "csv") {
      const csv = toCsv(rows);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${entity}-export.csv"`
      );
      res.send(csv);
      return;
    }

    res.json({
      success: true,
      entity,
      count: rows.length,
      exportedAt: new Date().toISOString(),
      data: rows,
    });
  })
);

export default router;
