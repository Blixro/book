import { Router, Response } from "express";
import { Prisma, TransactionType, TransactionStatus } from "@prisma/client";
import { prisma } from "../index";
import {
  authenticate,
  AuthRequest,
  Permission,
  requirePermission,
} from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  NotFoundError,
  ForbiddenError,
  BadRequestError,
  ConflictError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { logger } from "../utils/logger";
import {
  listTransactionsQuerySchema,
  exportTransactionsQuerySchema,
  bookingIdParamSchema,
  releaseMilestoneSchema,
  refundBookingSchema,
} from "../validators/escrow";
import {
  getOrCreateUserWallet,
  getOrCreateVendorWallet,
  toWalletView,
  releaseMilestoneToVendor,
  refundFromEscrow,
  computeCancellationRefund,
  getPaidEscrowAmountForBooking,
  getLockedAmountForBooking,
  roundMoney,
  CancellationPolicy,
} from "../services/escrow.service";
import { createGatewayRefund } from "../services/payment.service";

const router = Router();

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Resolve the escrow wallet that belongs to the authenticated caller, creating
 * it lazily if absent (defensive — wallets are normally provisioned on
 * registration / vendor approval).
 *  - USER   → their personal wallet (userId)
 *  - VENDOR → their vendor wallet (vendorId)
 *  - ADMIN  → must target a specific wallet via ?userId= / ?vendorId=
 */
async function resolveCallerWallet(
  req: AuthRequest
): Promise<{ id: string } & Record<string, unknown>> {
  const user = req.user!;

  if (user.role === "VENDOR") {
    if (!user.vendorId) throw new ForbiddenError("Vendor profile required");
    return getOrCreateVendorWallet(prisma, user.vendorId) as never;
  }

  if (user.role === "USER") {
    return getOrCreateUserWallet(prisma, user.id) as never;
  }

  // ADMIN / SUB_ADMIN: allow targeting a specific wallet for support/ops.
  const vendorId = req.query.vendorId as string | undefined;
  const userId = req.query.userId as string | undefined;
  if (vendorId) {
    const w = await prisma.escrowWallet.findUnique({ where: { vendorId } });
    if (!w) throw new NotFoundError("Wallet not found for vendor");
    return w as never;
  }
  if (userId) {
    const w = await prisma.escrowWallet.findUnique({ where: { userId } });
    if (!w) throw new NotFoundError("Wallet not found for user");
    return w as never;
  }
  throw new BadRequestError(
    "Admins must specify ?vendorId= or ?userId= to view a wallet"
  );
}

/** CSV-escape a single field (RFC 4180): wrap in quotes and double inner quotes. */
function csvField(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** Build a CSV document (header + rows) from escrow transaction rows. */
function buildTransactionsCsv(
  rows: Array<{
    id: string;
    transactionType: string;
    amount: Prisma.Decimal | number;
    status: string;
    fromParty: string | null;
    toParty: string | null;
    bookingId: string | null;
    paymentId: string | null;
    description: string | null;
    createdAt: Date;
    completedAt: Date | null;
  }>
): string {
  const header = [
    "Transaction ID",
    "Type",
    "Amount",
    "Status",
    "From",
    "To",
    "Booking ID",
    "Payment ID",
    "Description",
    "Created At",
    "Completed At",
  ];
  const lines = [header.map(csvField).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.transactionType,
        Number(r.amount).toFixed(2),
        r.status,
        r.fromParty,
        r.toParty,
        r.bookingId,
        r.paymentId,
        r.description,
        r.createdAt.toISOString(),
        r.completedAt ? r.completedAt.toISOString() : "",
      ]
        .map(csvField)
        .join(",")
    );
  }
  // Prepend a UTF-8 BOM so Excel opens non-ASCII (₹) correctly.
  return "\uFEFF" + lines.join("\r\n");
}

/**
 * Build the `EscrowTransactionWhereInput` for the caller's ledger, scoped to
 * their wallet (or all wallets for admins), with optional type/status/booking/
 * date filters shared by the list and export endpoints.
 */
async function buildTransactionWhere(
  req: AuthRequest,
  filters: {
    type?: TransactionType;
    status?: TransactionStatus;
    bookingId?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }
): Promise<Prisma.EscrowTransactionWhereInput> {
  const user = req.user!;
  const where: Prisma.EscrowTransactionWhereInput = {};

  // Scope to the caller's wallet unless they are an admin.
  if (user.role === "VENDOR") {
    if (!user.vendorId) throw new ForbiddenError("Vendor profile required");
    const wallet = await getOrCreateVendorWallet(prisma, user.vendorId);
    where.walletId = wallet.id;
  } else if (user.role === "USER") {
    const wallet = await getOrCreateUserWallet(prisma, user.id);
    where.walletId = wallet.id;
  } else {
    // ADMIN / SUB_ADMIN: optionally narrow to a specific wallet.
    const vendorId = req.query.vendorId as string | undefined;
    const userId = req.query.userId as string | undefined;
    if (vendorId || userId) {
      const wallet = await prisma.escrowWallet.findUnique({
        where: vendorId ? { vendorId } : { userId: userId! },
      });
      if (!wallet) throw new NotFoundError("Wallet not found");
      where.walletId = wallet.id;
    }
  }

  if (filters.type) where.transactionType = filters.type;
  if (filters.status) where.status = filters.status;
  if (filters.bookingId) where.bookingId = filters.bookingId;
  if (filters.dateFrom || filters.dateTo) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (filters.dateFrom) createdAt.gte = filters.dateFrom;
    if (filters.dateTo) createdAt.lte = filters.dateTo;
    where.createdAt = createdAt;
  }

  return where;
}

// ============================================================================
// 31.1  WALLET — GET /escrow/wallet
// ============================================================================

/**
 * GET /escrow/wallet
 * Return the authenticated caller's escrow wallet with the derived
 * `availableBalance` (= balance − lockedBalance) and currency. Admins may
 * inspect any wallet via ?vendorId= / ?userId=.
 */
router.get(
  "/wallet",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const wallet = await resolveCallerWallet(req);
    res.json({
      success: true,
      data: toWalletView(wallet as never),
    });
  })
);

// ============================================================================
// 32  TRANSACTION EXPORT — GET /escrow/transactions/export
// (declared before the generic /transactions route so it matches first)
// ============================================================================

/**
 * GET /escrow/transactions/export?format=csv|pdf
 * Export the caller's (filtered) escrow ledger. CSV is generated with a
 * dependency-free RFC-4180 string builder. PDF export is a documented stub
 * (returns 501) pending a PDF rendering dependency.
 */
router.get(
  "/transactions/export",
  authenticate,
  validateRequest({ query: exportTransactionsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { type, status, bookingId, dateFrom, dateTo, format } =
      req.query as unknown as {
        type?: TransactionType;
        status?: TransactionStatus;
        bookingId?: string;
        dateFrom?: Date;
        dateTo?: Date;
        format: "csv" | "pdf";
      };

    const where = await buildTransactionWhere(req, {
      type,
      status,
      bookingId,
      dateFrom,
      dateTo,
    });

    // Cap export size to avoid unbounded responses; pagination remains on the
    // list endpoint for interactive browsing.
    const rows = await prisma.escrowTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 10000,
    });

    if (format === "pdf") {
      // -------------------------------------------------------------------
      // PDF EXPORT — DEFERRED STUB
      // -------------------------------------------------------------------
      // A production PDF export requires a rendering dependency (e.g.
      // pdfkit / puppeteer) which is intentionally NOT added here to keep the
      // dependency surface small. The data contract is identical to the CSV
      // export; wiring a renderer is the only remaining work. Until then we
      // fail explicitly rather than returning a misleading empty document.
      res.status(501).json({
        success: false,
        message:
          "PDF export is not yet available. Use format=csv for now. " +
          "(PDF rendering will be enabled in a follow-up once a PDF dependency is added.)",
      });
      return;
    }

    const csv = buildTransactionsCsv(rows);
    const filename = `escrow-transactions-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );
    res.send(csv);
  })
);

// ============================================================================
// 32  TRANSACTION TIMELINE — GET /escrow/transactions/booking/:bookingId
// ============================================================================

/**
 * GET /escrow/transactions/booking/:bookingId
 * Chronological escrow timeline for a single booking (deposits → releases →
 * refunds). Access limited to the booking owner, the owning vendor, or admins.
 */
router.get(
  "/transactions/booking/:bookingId",
  authenticate,
  validateRequest({ params: bookingIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookingId = String(req.params.bookingId);
    const user = req.user!;

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        bookingNumber: true,
        userId: true,
        vendorId: true,
        status: true,
      },
    });
    if (!booking) throw new NotFoundError("Booking not found");

    const isOwner = booking.userId === user.id;
    const isVendor = !!user.vendorId && booking.vendorId === user.vendorId;
    const isAdmin = user.role === "ADMIN" || user.role === "SUB_ADMIN";
    if (!isOwner && !isVendor && !isAdmin) {
      throw new ForbiddenError("You do not have access to this booking");
    }

    const txns = await prisma.escrowTransaction.findMany({
      where: { bookingId },
      orderBy: { createdAt: "asc" },
    });

    const [held, paidIn] = await Promise.all([
      getLockedAmountForBooking(prisma, bookingId),
      getPaidEscrowAmountForBooking(prisma, bookingId),
    ]);

    const timeline = txns.map((t) => ({
      id: t.id,
      type: t.transactionType,
      amount: Number(t.amount),
      status: t.status,
      fromParty: t.fromParty,
      toParty: t.toParty,
      description: t.description,
      metadata: t.metadata,
      at: t.completedAt ?? t.createdAt,
      createdAt: t.createdAt,
    }));

    res.json({
      success: true,
      data: {
        booking: {
          id: booking.id,
          bookingNumber: booking.bookingNumber,
          status: booking.status,
        },
        summary: {
          totalPaidIntoEscrow: paidIn,
          currentlyLocked: held,
        },
        timeline,
      },
    });
  })
);

// ============================================================================
// 32  TRANSACTION LIST — GET /escrow/transactions
// ============================================================================

/**
 * GET /escrow/transactions
 * Paginated, filterable list of the caller's escrow ledger entries
 * (Requirement 12.6). Filters: type, status, bookingId, date range.
 *  - USER   → their wallet's transactions
 *  - VENDOR → their wallet's transactions
 *  - ADMIN  → all (optionally narrowed by ?vendorId / ?userId)
 */
router.get(
  "/transactions",
  authenticate,
  validateRequest({ query: listTransactionsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { type, status, bookingId, dateFrom, dateTo, page, limit } =
      req.query as unknown as {
        type?: TransactionType;
        status?: TransactionStatus;
        bookingId?: string;
        dateFrom?: Date;
        dateTo?: Date;
        page: number;
        limit: number;
      };

    const where = await buildTransactionWhere(req, {
      type,
      status,
      bookingId,
      dateFrom,
      dateTo,
    });

    const skip = (page - 1) * limit;
    const [total, transactions] = await Promise.all([
      prisma.escrowTransaction.count({ where }),
      prisma.escrowTransaction.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          booking: {
            select: { id: true, bookingNumber: true, status: true },
          },
        },
      }),
    ]);

    res.json({
      success: true,
      data: transactions.map((t) => ({
        id: t.id,
        walletId: t.walletId,
        type: t.transactionType,
        amount: Number(t.amount),
        status: t.status,
        fromParty: t.fromParty,
        toParty: t.toParty,
        description: t.description,
        metadata: t.metadata,
        booking: t.booking,
        bookingId: t.bookingId,
        paymentId: t.paymentId,
        createdAt: t.createdAt,
        completedAt: t.completedAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  })
);

// ============================================================================
// 31.3  RELEASE TO VENDOR — POST /escrow/release
// ============================================================================

/**
 * POST /escrow/release
 * Manually release a specific PAID milestone's escrowed funds to the vendor,
 * net of platform commission, GST-on-commission and TDS. Restricted to admins
 * (ops/support). The auto-release job (Task 31.4) performs the same operation
 * automatically 48h after the event.
 */
router.post(
  "/release",
  authenticate,
  requirePermission(Permission.MANAGE_ESCROW),
  validate(releaseMilestoneSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { milestoneId, commissionPercentageOverride } = req.body as {
      milestoneId: string;
      commissionPercentageOverride?: number;
    };

    const result = await prisma.$transaction((tx) =>
      releaseMilestoneToVendor(tx, {
        milestoneId,
        actorUserId: req.user!.id,
        commissionPercentageOverride,
      })
    );

    if (!result.released) {
      // Map domain refusal reasons to appropriate HTTP errors.
      if (result.reason === "MILESTONE_NOT_FOUND") {
        throw new NotFoundError("Milestone not found");
      }
      if (result.reason === "ALREADY_RELEASED") {
        throw new ConflictError("This milestone has already been released");
      }
      throw new BadRequestError(
        `Cannot release milestone: ${result.reason ?? "unknown reason"}`
      );
    }

    res.json({
      success: true,
      message: "Milestone funds released to vendor",
      data: result,
    });
  })
);

// ============================================================================
// 31.5  REFUND — POST /escrow/refund
// ============================================================================

/**
 * POST /escrow/refund
 * Refund a (cancelled) booking. The refundable amount is computed from the
 * service's cancellation policy and the lead time before the event, capped at
 * the funds currently locked in escrow for the booking. Unlocks the escrow,
 * records a REFUND ledger entry, issues the gateway refund to the customer's
 * payment method (when the gateway is configured), and notifies the customer.
 * Restricted to admins.
 */
router.post(
  "/refund",
  authenticate,
  requirePermission(Permission.MANAGE_ESCROW),
  validate(refundBookingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { bookingId, reason, amountOverride } = req.body as {
      bookingId: string;
      reason: string;
      amountOverride?: number;
    };

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        service: { select: { policies: true } },
        vendor: { select: { id: true } },
      },
    });
    if (!booking) throw new NotFoundError("Booking not found");

    // Base the refund on what the customer actually paid into escrow.
    const paidAmount = await getPaidEscrowAmountForBooking(prisma, bookingId);
    if (!(paidAmount > 0)) {
      throw new BadRequestError("No escrowed funds to refund for this booking");
    }

    // Resolve the cancellation policy from the service.policies JSON blob.
    const policies =
      (booking.service?.policies as Record<string, unknown> | null) ?? null;
    const cancellationPolicy =
      (policies?.cancellationPolicy as CancellationPolicy | undefined) ?? null;

    const computation = computeCancellationRefund({
      policy: cancellationPolicy,
      paidAmount,
      eventDate: booking.eventDate,
      cancelledAt: booking.cancelledAt ?? new Date(),
    });

    // Determine the amount to refund. An admin may override (capped at the
    // policy-derived amount is NOT enforced — admins can refund up to what is
    // locked, e.g. for goodwill — but never more than the locked funds).
    const lockedFunds = await getLockedAmountForBooking(prisma, bookingId);
    let refundAmount = amountOverride ?? computation.refundAmount;
    refundAmount = roundMoney(Math.min(refundAmount, lockedFunds));

    if (!(refundAmount > 0)) {
      throw new BadRequestError(
        "Computed refund amount is zero (policy / locked funds) — nothing to refund"
      );
    }

    // 1) Atomically unlock escrow + record the REFUND ledger entry.
    const refundResult = await prisma.$transaction(async (tx) => {
      const result = await refundFromEscrow(tx, {
        vendorId: booking.vendorId,
        bookingId: booking.id,
        amount: refundAmount,
        userId: booking.userId,
        reason,
        actorUserId: req.user!.id,
        metadata: {
          policyApplied: computation.policyApplied,
          refundPercentage: computation.refundPercentage,
          daysBeforeEvent: computation.daysBeforeEvent,
          paidAmount: computation.paidAmount,
          cancellationFee: roundMoney(paidAmount - refundAmount),
        },
      });
      if (!result.refunded) {
        throw new BadRequestError(
          `Refund failed: ${result.reason ?? "unknown reason"}`
        );
      }

      // Notify the customer (atomic with the ledger write).
      await tx.notification.create({
        data: {
          userId: booking.userId,
          type: "ESCROW_REFUNDED",
          title: "Refund processed",
          message: `A refund of ₹${refundAmount.toFixed(2)} for booking ${booking.bookingNumber} has been processed to your original payment method.`,
          data: { bookingId: booking.id, amount: refundAmount },
          channels: ["IN_APP"],
        },
      });

      return result;
    });

    // 2) Issue the gateway refund OUTSIDE the DB transaction (external I/O).
    //    The most recent successful payment for the booking carries the
    //    gateway payment id to refund against.
    const lastPaidPayment = await prisma.payment.findFirst({
      where: { bookingId: booking.id, status: "PAID" },
      orderBy: { updatedAt: "desc" },
    });

    let gatewayRefund: Awaited<ReturnType<typeof createGatewayRefund>> | null =
      null;
    try {
      gatewayRefund = await createGatewayRefund({
        gatewayPaymentId: lastPaidPayment?.gatewayPaymentId ?? "",
        amount: refundAmount,
        notes: { bookingId: booking.id, reason },
      });
    } catch (err) {
      // The escrow refund is already recorded; a failed gateway leg is logged
      // for reconciliation rather than rolling back the ledger entry.
      logger.error("Gateway refund failed after escrow unlock", {
        bookingId: booking.id,
        refundAmount,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    res.json({
      success: true,
      message: "Refund processed",
      data: {
        bookingId: booking.id,
        refundAmount,
        cancellationFee: roundMoney(paidAmount - refundAmount),
        policy: computation,
        escrow: refundResult,
        gatewayRefund,
      },
    });
  })
);

export default router;
