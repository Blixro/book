import { Router, Response } from "express";
import { Prisma, CancellationRequestStatus } from "@prisma/client";
import { prisma } from "../index";
import {
  authenticate,
  authorize,
  AuthRequest,
  Permission,
  requirePermission,
} from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
  BadRequestError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { logger } from "../utils/logger";
import {
  setCancellationPolicySchema,
  requestCancellationSchema,
  approveCancellationSchema,
  rejectCancellationSchema,
  listCancellationsQuerySchema,
  cancellationIdParamSchema,
  bookingIdParamSchema,
  serviceIdParamSchema,
  RefundRuleInput,
} from "../validators/cancellation";
import {
  computeCancellationRefund,
  refundFromEscrow,
  getPaidEscrowAmountForBooking,
  getLockedAmountForBooking,
  computeCommissionBreakdown,
  resolveCommissionPercentage,
  isVendorTdsExempt,
  roundMoney,
  CancellationPolicy,
} from "../services/escrow.service";
import { createGatewayRefund } from "../services/payment.service";

// ============================================================================
// CANCELLATION & REFUND ROUTES  (Tasks 38.1 – 38.4, Requirements 10.1 – 10.4)
// ----------------------------------------------------------------------------
// `router`              → /cancellations           (policy config + requests)
// `adminCancellations`  → /admin/cancellations      (approve / reject / refund)
//
// Cancellation policies are stored PER SERVICE on `Service.policies.
// cancellationPolicy`. A customer's cancellation request computes the refund +
// fee from that policy and the amount actually held in escrow, creating a
// PENDING `CancellationRequest`. An admin then approves it, which: refunds the
// customer from escrow (and via the payment gateway), releases the retained
// fee to the vendor, and cancels the booking.
// ============================================================================

const router = Router();
const adminCancellations = Router();

type Db = Prisma.TransactionClient;

// ----------------------------------------------------------------------------
// 38.1  POLICY PRESETS
// ----------------------------------------------------------------------------

/**
 * Stored cancellation-policy shape (a superset of escrow.service's
 * `CancellationPolicy` with presentation metadata). The `refundRules` /
 * `freeUntilDays` / `nonRefundable` fields are consumed directly by
 * `computeCancellationRefund`.
 */
interface StoredCancellationPolicy extends CancellationPolicy {
  tier: "FLEXIBLE" | "MODERATE" | "STRICT" | "CUSTOM";
  description?: string;
  updatedAt: string;
  updatedBy: string;
}

/**
 * Build the canonical policy object for a preset tier (Requirement 10.1).
 * Penalties increase with how late the cancellation is relative to the event:
 *   • FLEXIBLE : full refund up to 1 day before; 50% on the final day.
 *   • MODERATE : full refund up to 7 days before; 50% from 3–7 days; 0% under 3.
 *   • STRICT   : full refund up to 30 days before; 50% from 14–30; 0% under 14.
 */
function presetPolicy(
  tier: "FLEXIBLE" | "MODERATE" | "STRICT"
): Pick<CancellationPolicy, "freeUntilDays" | "refundRules"> {
  switch (tier) {
    case "FLEXIBLE":
      return {
        freeUntilDays: 1,
        refundRules: [{ minDaysBefore: 0, maxDaysBefore: 1, refundPercentage: 50 }],
      };
    case "MODERATE":
      return {
        freeUntilDays: 7,
        refundRules: [{ minDaysBefore: 3, maxDaysBefore: 7, refundPercentage: 50 }],
      };
    case "STRICT":
      return {
        freeUntilDays: 30,
        refundRules: [{ minDaysBefore: 14, maxDaysBefore: 30, refundPercentage: 50 }],
      };
  }
}

/** Read the cancellation policy off a service's `policies` JSON (if any). */
function readServicePolicy(
  policies: Prisma.JsonValue | null
): StoredCancellationPolicy | null {
  const obj = (policies as Record<string, unknown> | null) ?? null;
  const cp = obj?.cancellationPolicy as StoredCancellationPolicy | undefined;
  return cp ?? null;
}

/** Map a stored policy to the escrow-service `CancellationPolicy` shape. */
function toRefundPolicy(
  stored: StoredCancellationPolicy | null
): CancellationPolicy | null {
  if (!stored) return null;
  return {
    freeUntilDays: stored.freeUntilDays,
    refundRules: stored.refundRules,
    nonRefundable: stored.nonRefundable,
  };
}

// ----------------------------------------------------------------------------
// ACCESS HELPERS
// ----------------------------------------------------------------------------

/**
 * Load a cancellation request and enforce access: the requesting customer, the
 * booking's vendor, or an admin may view it.
 */
async function loadRequestForCaller(req: AuthRequest, id: string) {
  const request = await prisma.cancellationRequest.findUnique({
    where: { id },
    include: {
      booking: {
        select: {
          id: true,
          bookingNumber: true,
          userId: true,
          vendorId: true,
          serviceId: true,
          status: true,
          eventDate: true,
          totalAmount: true,
        },
      },
      requester: { select: { id: true, name: true } },
    },
  });
  if (!request) throw new NotFoundError("Cancellation request not found");

  const user = req.user!;
  const isOwner = request.requestedBy === user.id || request.booking.userId === user.id;
  const isVendor = !!user.vendorId && request.booking.vendorId === user.vendorId;
  const isAdmin = user.role === "ADMIN" || user.role === "SUB_ADMIN";
  if (!isOwner && !isVendor && !isAdmin) {
    throw new ForbiddenError("You do not have access to this cancellation request");
  }
  return { request, isOwner, isVendor, isAdmin };
}

/**
 * Find the most recent captured (gateway) payment for a booking so a refund can
 * be issued back to the customer's original payment method. Returns null when
 * no gateway-captured payment exists (manual/offline payment).
 */
async function findRefundablePayment(db: Db | typeof prisma, bookingId: string) {
  return db.payment.findFirst({
    where: {
      bookingId,
      status: { in: ["PAID", "PARTIAL"] },
      NOT: { gatewayPaymentId: null },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, gatewayPaymentId: true, gateway: true, amount: true },
  });
}

/**
 * Release any escrow funds still LOCKED for a booking to the vendor (the
 * retained cancellation fee), net of platform commission/GST/TDS. Mirrors the
 * milestone-release ledger so settlement aggregation works unchanged. Returns
 * the net amount credited to the vendor's available balance (0 when nothing was
 * locked).
 */
async function releaseRetainedFeeToVendor(
  tx: Db,
  params: {
    booking: { id: string; vendorId: string; bookingNumber: string; serviceType: string };
    categoryId: string | null;
    actorUserId: string;
  }
): Promise<number> {
  const remaining = await getLockedAmountForBooking(tx, params.booking.id);
  if (!(remaining > 0)) return 0;

  const { percentage } = await resolveCommissionPercentage(tx, {
    categoryId: params.categoryId,
    serviceType: params.booking.serviceType,
    amount: remaining,
  });
  const tdsExempt = await isVendorTdsExempt(tx, params.booking.vendorId);
  const breakdown = computeCommissionBreakdown({
    grossAmount: remaining,
    commissionPercentage: percentage,
    tdsExempt,
  });

  const wallet = await tx.escrowWallet.findUnique({
    where: { vendorId: params.booking.vendorId },
  });
  if (!wallet) return 0;

  const totalOutflow = roundMoney(
    breakdown.commissionAmount + breakdown.gstAmount + breakdown.tdsAmount
  );
  await tx.escrowWallet.update({
    where: { id: wallet.id },
    data: {
      lockedBalance: { decrement: remaining },
      balance: { decrement: totalOutflow },
    },
  });

  const completedAt = new Date();
  await tx.escrowTransaction.create({
    data: {
      walletId: wallet.id,
      bookingId: params.booking.id,
      transactionType: "RELEASE",
      amount: breakdown.netToVendor,
      status: "COMPLETED",
      fromParty: "ESCROW",
      toParty: params.booking.vendorId,
      description: `Cancellation fee retained for booking ${params.booking.bookingNumber}`,
      metadata: {
        cancellationFee: true,
        grossAmount: breakdown.grossAmount,
        commissionPercentage: breakdown.commissionPercentage,
        commissionAmount: breakdown.commissionAmount,
        gstAmount: breakdown.gstAmount,
        tdsAmount: breakdown.tdsAmount,
        tdsExempt: breakdown.tdsExempt,
        netToVendor: breakdown.netToVendor,
        actorUserId: params.actorUserId,
      },
      completedAt,
    },
  });
  await tx.escrowTransaction.create({
    data: {
      walletId: wallet.id,
      bookingId: params.booking.id,
      transactionType: "COMMISSION",
      amount: breakdown.commissionAmount,
      status: "COMPLETED",
      fromParty: params.booking.vendorId,
      toParty: "PLATFORM",
      description: `Platform commission on cancellation fee for booking ${params.booking.bookingNumber}`,
      metadata: {
        cancellationFee: true,
        commissionAmount: breakdown.commissionAmount,
        commissionPercentage: breakdown.commissionPercentage,
        gstAmount: breakdown.gstAmount,
        tdsAmount: breakdown.tdsAmount,
        platformEarnings: breakdown.platformEarnings,
      },
      completedAt,
    },
  });

  return breakdown.netToVendor;
}

// ============================================================================
// 38.1  CONFIGURE A SERVICE'S CANCELLATION POLICY
// ============================================================================

/**
 * PUT /cancellations/policies/:serviceId
 * The owning vendor (or an admin) sets a service's cancellation policy. Preset
 * tiers fill in their refund rules server-side; CUSTOM uses the supplied rules.
 * The policy is merged into the service's `policies` JSON under
 * `cancellationPolicy`.
 */
router.put(
  "/policies/:serviceId",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validateRequest({ params: serviceIdParamSchema }),
  validate(setCancellationPolicySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const serviceId = String(req.params.serviceId);
    const { tier, freeUntilDays, refundRules, nonRefundable, description } =
      req.body as {
        tier: "FLEXIBLE" | "MODERATE" | "STRICT" | "CUSTOM";
        freeUntilDays?: number;
        refundRules?: RefundRuleInput[];
        nonRefundable?: boolean;
        description?: string;
      };

    const service = await prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true, vendorId: true, policies: true },
    });
    if (!service) throw new NotFoundError("Service not found");

    const isAdmin = req.user!.role === "ADMIN" || req.user!.role === "SUB_ADMIN";
    if (!isAdmin && service.vendorId !== req.user!.vendorId) {
      throw new ForbiddenError("You can only configure policies for your own services.");
    }

    // Resolve the effective rules: presets are authoritative; CUSTOM uses input.
    let resolvedFreeUntil = freeUntilDays;
    let resolvedRules = refundRules;
    if (tier !== "CUSTOM") {
      const preset = presetPolicy(tier);
      resolvedFreeUntil = preset.freeUntilDays;
      resolvedRules = preset.refundRules;
    }

    const policy: StoredCancellationPolicy = {
      tier,
      freeUntilDays: nonRefundable ? undefined : resolvedFreeUntil,
      refundRules: nonRefundable ? [] : resolvedRules ?? [],
      nonRefundable: nonRefundable ?? false,
      description,
      updatedAt: new Date().toISOString(),
      updatedBy: req.user!.id,
    };

    const mergedPolicies = {
      ...((service.policies as Record<string, unknown> | null) ?? {}),
      cancellationPolicy: policy,
    };

    const updated = await prisma.service.update({
      where: { id: serviceId },
      data: { policies: mergedPolicies as unknown as Prisma.InputJsonValue },
      select: { id: true, policies: true },
    });

    res.json({
      success: true,
      message: "Cancellation policy updated",
      data: { serviceId: updated.id, cancellationPolicy: policy },
    });
  })
);

/**
 * GET /cancellations/policies/:serviceId
 * Public: fetch a service's configured cancellation policy (or null when none
 * has been configured — callers should treat that as non-refundable/ad hoc).
 */
router.get(
  "/policies/:serviceId",
  validateRequest({ params: serviceIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const service = await prisma.service.findUnique({
      where: { id: String(req.params.serviceId) },
      select: { id: true, policies: true },
    });
    if (!service) throw new NotFoundError("Service not found");
    res.json({
      success: true,
      data: {
        serviceId: service.id,
        cancellationPolicy: readServicePolicy(service.policies),
      },
    });
  })
);

// ============================================================================
// 38.2  REQUEST CANCELLATION — POST /cancellations/bookings/:id/request
// ============================================================================

/**
 * POST /cancellations/bookings/:id/request
 * A customer requests cancellation of their booking. The refund and fee are
 * computed server-side from the service's policy, the amount actually paid into
 * escrow, and the days remaining before the event. A PENDING
 * `CancellationRequest` is created and the vendor is notified (Requirement
 * 10.2). The actual refund is processed later by an admin (38.3).
 */
router.post(
  "/bookings/:id/request",
  authenticate,
  validateRequest({ params: bookingIdParamSchema }),
  validate(requestCancellationSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookingId = String(req.params.id);
    const { reason } = req.body as { reason: string };

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        bookingNumber: true,
        userId: true,
        vendorId: true,
        eventDate: true,
        status: true,
        service: { select: { policies: true } },
        vendor: { select: { userId: true } },
      },
    });
    if (!booking) throw new NotFoundError("Booking not found");
    if (booking.userId !== req.user!.id) {
      throw new ForbiddenError("You can only cancel your own bookings.");
    }
    if (["COMPLETED", "CANCELLED"].includes(booking.status)) {
      throw new ConflictError(`Cannot cancel a ${booking.status} booking.`);
    }

    // Block duplicate open requests.
    const open = await prisma.cancellationRequest.findFirst({
      where: { bookingId, status: { in: ["PENDING", "APPROVED"] } },
    });
    if (open) {
      throw new ConflictError(
        "A cancellation request for this booking is already in progress."
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const paidAmount = await getPaidEscrowAmountForBooking(tx, bookingId);
      const policy = toRefundPolicy(readServicePolicy(booking.service.policies));

      const computation = computeCancellationRefund({
        policy,
        paidAmount,
        eventDate: booking.eventDate,
        cancelledAt: new Date(),
      });

      const request = await tx.cancellationRequest.create({
        data: {
          bookingId,
          requestedBy: req.user!.id,
          reason,
          refundAmount: computation.refundAmount,
          cancellationFee: computation.cancellationFee,
          netRefund: computation.refundAmount,
          status: "PENDING",
        },
      });

      if (booking.vendor?.userId) {
        await tx.notification.create({
          data: {
            userId: booking.vendor.userId,
            type: "CANCELLATION_REQUESTED",
            title: "Cancellation requested",
            message: `Booking ${booking.bookingNumber} has a cancellation request. Computed refund: ₹${computation.refundAmount.toFixed(2)} (fee ₹${computation.cancellationFee.toFixed(2)}).`,
            data: { cancellationId: request.id, bookingId },
            channels: ["IN_APP"],
          },
        });
      }

      return { request, computation };
    });

    res.status(201).json({
      success: true,
      message: "Cancellation requested and pending approval",
      data: {
        ...result.request,
        computation: result.computation,
      },
    });
  })
);

// ============================================================================
// LISTINGS / DETAIL
// ============================================================================

/**
 * GET /cancellations
 * Paginated cancellation requests scoped to the caller:
 *  - USER   → requests they raised
 *  - VENDOR → requests against their bookings
 *  - ADMIN  → all requests (optionally filtered by status / bookingId)
 */
router.get(
  "/",
  authenticate,
  validateRequest({ query: listCancellationsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, bookingId, page, limit } = req.query as unknown as {
      status?: CancellationRequestStatus;
      bookingId?: string;
      page: number;
      limit: number;
    };

    const user = req.user!;
    const where: Prisma.CancellationRequestWhereInput = {};
    if (status) where.status = status;
    if (bookingId) where.bookingId = bookingId;

    if (user.role === "USER") {
      where.requestedBy = user.id;
    } else if (user.role === "VENDOR") {
      if (!user.vendorId) throw new ForbiddenError("Vendor profile required");
      where.booking = { vendorId: user.vendorId };
    }

    const skip = (page - 1) * limit;
    const [total, requests] = await Promise.all([
      prisma.cancellationRequest.count({ where }),
      prisma.cancellationRequest.findMany({
        where,
        include: {
          booking: {
            select: { bookingNumber: true, eventDate: true, status: true },
          },
          requester: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: requests,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

/** GET /cancellations/:id — full detail (owner / vendor / admin). */
router.get(
  "/:id",
  authenticate,
  validateRequest({ params: cancellationIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { request } = await loadRequestForCaller(req, String(req.params.id));
    res.json({ success: true, data: request });
  })
);

// ============================================================================
// 38.4  REFUND RECEIPT — GET /cancellations/:id/refund-receipt
// ============================================================================

/**
 * GET /cancellations/:id/refund-receipt
 * Generate a refund receipt for a PROCESSED cancellation, assembled from the
 * cancellation record and the escrow REFUND ledger entry (Requirement 10.3).
 */
router.get(
  "/:id/refund-receipt",
  authenticate,
  validateRequest({ params: cancellationIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { request } = await loadRequestForCaller(req, String(req.params.id));
    if (request.status !== "PROCESSED") {
      throw new BadRequestError(
        `A refund receipt is only available once the cancellation is PROCESSED (current status: ${request.status}).`
      );
    }

    const refundTxn = await prisma.escrowTransaction.findFirst({
      where: {
        bookingId: request.bookingId,
        transactionType: "REFUND",
        status: "COMPLETED",
      },
      orderBy: { createdAt: "desc" },
    });

    const meta = (refundTxn?.metadata as Record<string, unknown> | null) ?? {};

    res.json({
      success: true,
      data: {
        documentType: "REFUND_RECEIPT",
        cancellationId: request.id,
        bookingNumber: request.booking.bookingNumber,
        status: request.status,
        refundAmount: roundMoney(Number(request.netRefund)),
        cancellationFee: roundMoney(Number(request.cancellationFee)),
        processedAt: request.processedAt,
        escrowTransactionId: refundTxn?.id ?? null,
        gateway: {
          issued: meta.gatewayIssued ?? false,
          refundId: meta.gatewayRefundId ?? null,
          status: meta.gatewayStatus ?? null,
        },
        generatedAt: new Date(),
      },
    });
  })
);

// ============================================================================
// 38.3 / 38.4  ADMIN APPROVE + PROCESS REFUND
// ============================================================================

/**
 * PUT /admin/cancellations/:id/approve
 * Admin approves a PENDING cancellation and processes the refund:
 *   1. Refund the customer from escrow (REFUND ledger entry), capped at the
 *      funds still locked for the booking.
 *   2. Issue the gateway refund to the original payment method (gracefully
 *      skipped + reconciled later when the gateway is not configured).
 *   3. Release the retained cancellation fee (remaining locked funds) to the
 *      vendor, net of commission.
 *   4. Cancel the booking and mark the request PROCESSED.
 * Restricted to admins (MANAGE_ESCROW).
 */
adminCancellations.put(
  "/:id/approve",
  authenticate,
  requirePermission(Permission.MANAGE_ESCROW),
  validateRequest({ params: cancellationIdParamSchema }),
  validate(approveCancellationSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const { note, refundSpeed } = req.body as {
      note?: string;
      refundSpeed: "normal" | "optimum";
    };

    const request = await prisma.cancellationRequest.findUnique({
      where: { id },
      include: {
        booking: {
          select: {
            id: true,
            bookingNumber: true,
            userId: true,
            vendorId: true,
            serviceType: true,
            status: true,
            serviceId: true,
            service: { select: { categoryId: true } },
            vendor: { select: { userId: true } },
          },
        },
      },
    });
    if (!request) throw new NotFoundError("Cancellation request not found");
    if (request.status !== "PENDING") {
      throw new ConflictError(
        `Only PENDING cancellation requests can be approved (current status: ${request.status}).`
      );
    }
    if (["COMPLETED", "CANCELLED"].includes(request.booking.status)) {
      throw new ConflictError(
        `The booking is already ${request.booking.status}; cannot process the refund.`
      );
    }

    const payment = await findRefundablePayment(prisma, request.booking.id);

    // 1–3) Atomic internal state: escrow refund + fee release + booking cancel.
    const internal = await prisma.$transaction(async (tx) => {
      const locked = await getLockedAmountForBooking(tx, request.booking.id);
      const desiredRefund = roundMoney(Number(request.netRefund));
      const refundToProcess = Math.min(desiredRefund, locked);

      let escrowRefundTxnId: string | null = null;
      if (refundToProcess > 0) {
        const refund = await refundFromEscrow(tx, {
          vendorId: request.booking.vendorId,
          bookingId: request.booking.id,
          amount: refundToProcess,
          userId: request.booking.userId,
          reason: request.reason,
          paymentId: payment?.id ?? null,
          actorUserId: req.user!.id,
          metadata: {
            cancellationId: request.id,
            cancellationFee: roundMoney(Number(request.cancellationFee)),
          },
        });
        if (!refund.refunded) {
          throw new ConflictError(
            `Unable to refund from escrow: ${refund.reason ?? "unknown error"}`
          );
        }
        escrowRefundTxnId = refund.transactionId ?? null;
      }

      // Release the retained fee (whatever remains locked) to the vendor.
      const vendorNet = await releaseRetainedFeeToVendor(tx, {
        booking: {
          id: request.booking.id,
          vendorId: request.booking.vendorId,
          bookingNumber: request.booking.bookingNumber,
          serviceType: request.booking.serviceType,
        },
        categoryId: request.booking.service?.categoryId ?? null,
        actorUserId: req.user!.id,
      });

      // Cancel the booking + set the appropriate payment status.
      const paidAmount = await getPaidEscrowAmountForBooking(tx, request.booking.id);
      const paymentStatus =
        refundToProcess <= 0
          ? undefined
          : refundToProcess >= paidAmount
            ? "REFUNDED"
            : "PARTIAL";

      await tx.booking.update({
        where: { id: request.booking.id },
        data: {
          status: "CANCELLED",
          cancellationReason: request.reason,
          cancelledAt: new Date(),
          cancelledBy: req.user!.id,
          ...(paymentStatus ? { paymentStatus } : {}),
        },
      });

      // Mark the request APPROVED (it becomes PROCESSED after the gateway leg).
      await tx.cancellationRequest.update({
        where: { id: request.id },
        data: {
          status: "APPROVED",
          approvedBy: req.user!.id,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: "CANCELLATION_APPROVED",
          entityType: "CancellationRequest",
          entityId: request.id,
          newValues: {
            refundToProcess,
            vendorNet,
            note,
          },
        },
      });

      return { refundToProcess, vendorNet, escrowRefundTxnId };
    });

    // 4) Gateway refund OUTSIDE the DB transaction (external I/O). Failure does
    //    NOT reverse the internal refund — it is recorded for reconciliation.
    let gatewayIssued = false;
    let gatewayRefundId: string | null = null;
    let gatewayStatus: string | null = null;
    let gatewayError: string | null = null;

    if (internal.refundToProcess > 0 && payment?.gatewayPaymentId) {
      try {
        const gw = await createGatewayRefund({
          gatewayPaymentId: payment.gatewayPaymentId,
          amount: internal.refundToProcess,
          speed: refundSpeed,
          notes: {
            bookingId: request.booking.id,
            cancellationId: request.id,
          },
        });
        gatewayIssued = gw.issued;
        gatewayRefundId = gw.refundId ?? null;
        gatewayStatus = gw.status ?? null;
      } catch (err) {
        gatewayError = err instanceof Error ? err.message : String(err);
        logger.error("Gateway refund failed during cancellation approval", {
          cancellationId: request.id,
          bookingId: request.booking.id,
          amount: internal.refundToProcess,
          error: gatewayError,
        });
      }
    }

    // 5) Finalise: record gateway result on the escrow refund txn + mark
    //    PROCESSED, and notify both parties.
    const finalised = await prisma.$transaction(async (tx) => {
      if (internal.escrowRefundTxnId) {
        const existing = await tx.escrowTransaction.findUnique({
          where: { id: internal.escrowRefundTxnId },
          select: { metadata: true },
        });
        await tx.escrowTransaction.update({
          where: { id: internal.escrowRefundTxnId },
          data: {
            metadata: {
              ...((existing?.metadata as Record<string, unknown> | null) ?? {}),
              gatewayIssued,
              gatewayRefundId,
              gatewayStatus,
              gatewayError,
            } as Prisma.InputJsonValue,
          },
        });
      }

      const updated = await tx.cancellationRequest.update({
        where: { id: request.id },
        data: { status: "PROCESSED", processedAt: new Date() },
      });

      // Notify the customer.
      await tx.notification.create({
        data: {
          userId: request.booking.userId,
          type: "CANCELLATION_PROCESSED",
          title: "Cancellation processed",
          message: `Booking ${request.booking.bookingNumber} has been cancelled. A refund of ₹${internal.refundToProcess.toFixed(2)} has been ${gatewayIssued ? "issued to your original payment method" : "credited (gateway reconciliation pending)"}.`,
          data: {
            cancellationId: request.id,
            refundAmount: internal.refundToProcess,
            gatewayRefundId,
          },
          channels: ["IN_APP"],
        },
      });

      // Notify the vendor of the retained fee + cancellation.
      if (request.booking.vendor?.userId) {
        await tx.notification.create({
          data: {
            userId: request.booking.vendor.userId,
            type: "CANCELLATION_PROCESSED",
            title: "Booking cancelled",
            message: `Booking ${request.booking.bookingNumber} was cancelled. Retained fee released to your wallet: ₹${internal.vendorNet.toFixed(2)}.`,
            data: { cancellationId: request.id, vendorNet: internal.vendorNet },
            channels: ["IN_APP"],
          },
        });
      }

      return updated;
    });

    res.json({
      success: true,
      message: gatewayError
        ? "Cancellation processed; gateway refund failed and is pending reconciliation"
        : "Cancellation approved and refund processed",
      data: {
        ...finalised,
        refund: {
          amount: internal.refundToProcess,
          gatewayIssued,
          gatewayRefundId,
          gatewayStatus,
          gatewayError,
        },
        vendorNetRetained: internal.vendorNet,
      },
    });
  })
);

// ============================================================================
// 38.3  ADMIN REJECT — PUT /admin/cancellations/:id/reject
// ============================================================================

/**
 * PUT /admin/cancellations/:id/reject
 * Admin rejects a PENDING cancellation request. No funds move; the booking is
 * unchanged and the customer is notified of the reason.
 */
adminCancellations.put(
  "/:id/reject",
  authenticate,
  requirePermission(Permission.MANAGE_ESCROW),
  validateRequest({ params: cancellationIdParamSchema }),
  validate(rejectCancellationSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const { reason } = req.body as { reason: string };

    const request = await prisma.cancellationRequest.findUnique({
      where: { id },
      include: { booking: { select: { userId: true, bookingNumber: true } } },
    });
    if (!request) throw new NotFoundError("Cancellation request not found");
    if (request.status !== "PENDING") {
      throw new ConflictError(
        `Only PENDING cancellation requests can be rejected (current status: ${request.status}).`
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.cancellationRequest.update({
        where: { id },
        data: { status: "REJECTED", approvedBy: req.user!.id, processedAt: new Date() },
      });
      await tx.notification.create({
        data: {
          userId: request.booking.userId,
          type: "CANCELLATION_REJECTED",
          title: "Cancellation request rejected",
          message: `Your cancellation request for booking ${request.booking.bookingNumber} was rejected: ${reason}`,
          data: { cancellationId: id, reason },
          channels: ["IN_APP"],
        },
      });
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: "CANCELLATION_REJECTED",
          entityType: "CancellationRequest",
          entityId: id,
          newValues: { reason },
        },
      });
      return u;
    });

    res.json({
      success: true,
      message: "Cancellation request rejected",
      data: updated,
    });
  })
);

export { adminCancellations };
export default router;
