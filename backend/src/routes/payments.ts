import { Router, Request, Response } from "express";
import { Prisma, PaymentStatus, BookingStatus } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  AppError,
  NotFoundError,
  ForbiddenError,
  BadRequestError,
  ConflictError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { logger } from "../utils/logger";
import {
  createOrderSchema,
  verifyPaymentSchema,
  refundPaymentSchema,
  listPaymentsQuerySchema,
  paymentIdParamSchema,
} from "../validators/payment";
import {
  createRazorpayOrder,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  getPublishableKeyId,
  isRazorpayConfigured,
  paiseToRupees,
} from "../services/payment.service";
import { depositToEscrow } from "../services/escrow.service";
import { computePaymentAdjustment } from "../services/milestonePayment.service";
import { rewardReferralOnFirstBooking } from "../services/referral.service";
import {
  writeAuditLog,
  AuditActions,
  auditContextFromRequest,
} from "../services/audit.service";

const router = Router();

// ============================================================================
// TYPES & HELPERS
// ============================================================================

/** Prisma transaction client (or the base client) for atomic operations. */
type Tx = Prisma.TransactionClient;

/** A payment loaded together with the context needed to settle it. */
type PaymentWithContext = Prisma.PaymentGetPayload<{
  include: {
    booking: { include: { paymentMilestones: true; vendor: true } };
    milestone: true;
  };
}>;

const paymentContextInclude = {
  booking: { include: { paymentMilestones: true, vendor: true } },
  milestone: true,
} satisfies Prisma.PaymentInclude;

/** Record an audit-log entry (atomic with the surrounding transaction). */
async function recordHistory(
  tx: Tx,
  params: {
    userId?: string | null;
    bookingId: string;
    action: string;
    oldValues?: unknown;
    newValues?: unknown;
  }
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: params.userId ?? null,
      action: params.action,
      entityType: "PAYMENT",
      entityId: params.bookingId,
      oldValues: (params.oldValues as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      newValues: (params.newValues as Prisma.InputJsonValue) ?? Prisma.JsonNull,
    },
  });
}

/** Create an in-app notification for a user. */
async function notifyUser(
  tx: Tx,
  userId: string,
  payload: { type: string; title: string; message: string; data?: unknown }
): Promise<void> {
  await tx.notification.create({
    data: {
      userId,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      data: (payload.data as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      channels: ["IN_APP"],
    },
  });
}

/**
 * Derive a booking's overall payment status from its milestones:
 *  - every milestone PAID/WAIVED -> PAID
 *  - at least one PAID            -> PARTIAL
 *  - otherwise                    -> PENDING
 */
function deriveBookingPaymentStatus(
  milestones: { status: string }[]
): PaymentStatus {
  if (milestones.length === 0) return "PENDING";
  const settled = milestones.filter(
    (m) => m.status === "PAID" || m.status === "WAIVED"
  ).length;
  const anyPaid = milestones.some((m) => m.status === "PAID");
  if (settled === milestones.length) return "PAID";
  if (anyPaid) return "PARTIAL";
  return "PENDING";
}

/** Load a payment and assert the caller may access it (owner/vendor/admin). */
async function loadPaymentForAccess(
  id: string,
  user: NonNullable<AuthRequest["user"]>
): Promise<PaymentWithContext> {
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: paymentContextInclude,
  });
  if (!payment) throw new NotFoundError("Payment not found");

  const isOwner = payment.userId === user.id;
  const isVendor = !!user.vendorId && payment.vendorId === user.vendorId;
  const isAdmin = user.role === "ADMIN" || user.role === "SUB_ADMIN";
  if (!isOwner && !isVendor && !isAdmin) {
    throw new ForbiddenError("You do not have access to this payment");
  }
  return payment;
}

/**
 * Apply a SUCCESSFUL payment to the domain state inside a transaction. Shared
 * by the synchronous verify endpoint (Task 28.3) and the asynchronous webhook
 * (Task 28.4) so both paths converge on identical, idempotent behaviour:
 *
 *   1. mark the Payment PAID (idempotent — a no-op if already PAID)
 *   2. settle the linked milestone (status PAID + late-fee/early-discount)
 *   3. hold the collected funds in the vendor's escrow wallet
 *   4. recompute the booking payment status (PARTIAL / PAID)
 *   5. confirm the booking when the FIRST milestone is paid (Task 28.3)
 *
 * Returns whether any state actually changed (false == already settled).
 */
async function applySuccessfulPayment(
  tx: Tx,
  payment: PaymentWithContext,
  gateway: {
    gatewayPaymentId?: string | null;
    paymentMethod?: string | null;
    actorUserId?: string | null;
    source: "VERIFY" | "WEBHOOK";
  }
): Promise<{ changed: boolean }> {
  // Idempotency guard: re-read the current status INSIDE the transaction so a
  // concurrent verify + webhook race cannot double-credit escrow or re-confirm.
  const current = await tx.payment.findUnique({
    where: { id: payment.id },
    select: { status: true },
  });
  if (!current || current.status === "PAID" || current.status === "REFUNDED") {
    return { changed: false };
  }

  const paymentDate = new Date();
  const netAmount = Number(payment.amount);

  // 1) Mark the payment PAID and persist the gateway payment id / method.
  const existingMeta =
    (payment.metadata as Record<string, unknown> | null) ?? {};
  await tx.payment.update({
    where: { id: payment.id },
    data: {
      status: "PAID",
      gatewayPaymentId: gateway.gatewayPaymentId ?? payment.gatewayPaymentId,
      paymentMethod: gateway.paymentMethod ?? payment.paymentMethod,
      metadata: {
        ...existingMeta,
        settledAt: paymentDate.toISOString(),
        settledVia: gateway.source,
      } as Prisma.InputJsonValue,
    },
  });

  // 2) Settle the milestone (if this payment targets one), applying the
  //    late-fee / early-discount adjustment as of the payment date.
  let isFirstMilestone = false;
  if (payment.milestone) {
    const milestone = payment.milestone;
    const adjustment = computePaymentAdjustment(
      { amount: Number(milestone.amount) },
      paymentDate,
      milestone.dueDate
    );
    isFirstMilestone = milestone.step === 1;

    await tx.paymentMilestone.update({
      where: { id: milestone.id },
      data: {
        status: "PAID",
        paidAt: paymentDate,
        paymentId: payment.id,
        lateFee: adjustment.lateFee,
        earlyDiscount: adjustment.earlyDiscount,
      },
    });
  }

  // 3) Deposit the collected funds into the vendor escrow wallet (held).
  await depositToEscrow(tx, {
    vendorId: payment.vendorId,
    amount: netAmount,
    bookingId: payment.bookingId,
    paymentId: payment.id,
    description: `Escrow hold for booking ${payment.booking.bookingNumber}`,
    metadata: {
      milestoneId: payment.milestoneId,
      milestoneStep: payment.milestone?.step ?? null,
      source: gateway.source,
    },
  });

  // 4) Recompute the booking payment status from its (now-updated) milestones.
  const milestones = await tx.paymentMilestone.findMany({
    where: { bookingId: payment.bookingId },
    select: { status: true },
  });
  const newPaymentStatus = deriveBookingPaymentStatus(milestones);

  // 5) Confirm the booking when the first milestone is paid (booking advance).
  const shouldConfirm =
    isFirstMilestone && payment.booking.status === "PENDING";

  await tx.booking.update({
    where: { id: payment.bookingId },
    data: {
      paymentStatus: newPaymentStatus,
      ...(shouldConfirm ? { status: "CONFIRMED" as BookingStatus } : {}),
    },
  });

  // 5b) Referral reward (Req 16.2 / Task 47.2): when this confirmation is the
  //     referee's first qualifying booking, credit the referrer's wallet with
  //     5% of the booking total (capped at ₹500). Idempotent + self-guarded:
  //     a no-op when there is no pending referral or it is not the first
  //     booking.
  if (shouldConfirm) {
    await rewardReferralOnFirstBooking(tx, {
      refereeId: payment.userId,
      bookingId: payment.bookingId,
      bookingTotal: Number(payment.booking.totalAmount),
    });
  }

  await recordHistory(tx, {
    userId: gateway.actorUserId ?? payment.userId,
    bookingId: payment.bookingId,
    action: "PAYMENT_SUCCEEDED",
    oldValues: {
      paymentStatus: payment.booking.paymentStatus,
      bookingStatus: payment.booking.status,
    },
    newValues: {
      paymentId: payment.id,
      amount: netAmount,
      milestoneId: payment.milestoneId,
      bookingPaymentStatus: newPaymentStatus,
      bookingStatus: shouldConfirm ? "CONFIRMED" : payment.booking.status,
      confirmedOnFirstMilestone: shouldConfirm,
      source: gateway.source,
    },
  });

  // Notify the customer (and, on confirmation, the vendor).
  await notifyUser(tx, payment.userId, {
    type: "PAYMENT_RECEIVED",
    title: "Payment received",
    message: `We received your payment of ₹${netAmount.toFixed(2)} for booking ${
      payment.booking.bookingNumber
    }.`,
    data: { bookingId: payment.bookingId, paymentId: payment.id },
  });
  if (shouldConfirm && payment.booking.vendor?.userId) {
    await notifyUser(tx, payment.booking.vendor.userId, {
      type: "BOOKING_CONFIRMED",
      title: "Booking confirmed",
      message: `Booking ${payment.booking.bookingNumber} is confirmed — the advance payment was received.`,
      data: { bookingId: payment.bookingId },
    });
  }

  return { changed: true };
}

// ============================================================================
// 28.2  PAYMENT ORDER CREATION
// ============================================================================

/**
 * POST /payments/create-order
 * Create a Razorpay order for a specific booking milestone and persist the
 * matching payment intent. The amount is derived SERVER-SIDE from the milestone
 * (plus any late fee / early discount as of today) — it is never taken from the
 * client. Returns the order details + publishable key id for the checkout.
 */
router.post(
  "/create-order",
  authenticate,
  validate(createOrderSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { bookingId, milestoneId, currency } = req.body as {
      bookingId: string;
      milestoneId: string;
      currency?: string;
    };
    const user = req.user!;

    if (!isRazorpayConfigured()) {
      throw new AppError("Payment gateway is not configured", 503);
    }

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { vendor: { select: { id: true } } },
    });
    if (!booking) throw new NotFoundError("Booking not found");

    // Only the booking owner (or an admin) may initiate a payment.
    const isOwner = booking.userId === user.id;
    const isAdmin = user.role === "ADMIN" || user.role === "SUB_ADMIN";
    if (!isOwner && !isAdmin) {
      throw new ForbiddenError("You cannot pay for this booking");
    }
    if (booking.status === "CANCELLED") {
      throw new ConflictError("Cannot pay for a cancelled booking");
    }

    const milestone = await prisma.paymentMilestone.findUnique({
      where: { id: milestoneId },
    });
    if (!milestone || milestone.bookingId !== bookingId) {
      throw new NotFoundError("Milestone not found for this booking");
    }
    if (milestone.status === "PAID") {
      throw new ConflictError("This milestone has already been paid");
    }
    if (milestone.status === "WAIVED") {
      throw new ConflictError("This milestone has been waived");
    }

    // Resolve the amount payable today: milestone amount +/- adjustment.
    const adjustment = computePaymentAdjustment(
      { amount: Number(milestone.amount) },
      new Date(),
      milestone.dueDate
    );
    const payableAmount = adjustment.netPayable;
    if (!(payableAmount > 0)) {
      throw new BadRequestError("Nothing payable for this milestone");
    }

    // Create the gateway order (amount converted to paise inside the service).
    const order = await createRazorpayOrder({
      amount: payableAmount,
      currency,
      receipt: `${booking.bookingNumber}-M${milestone.step}`,
      notes: {
        bookingId: booking.id,
        bookingNumber: booking.bookingNumber,
        milestoneId: milestone.id,
        milestoneStep: milestone.step,
      },
    });

    // Persist the payment intent. `orderId` (unique) stores the gateway order
    // id so webhooks and verification can resolve the record.
    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        bookingId: booking.id,
        milestoneId: milestone.id,
        userId: booking.userId,
        vendorId: booking.vendorId,
        amount: payableAmount,
        currency: order.currency,
        status: "PENDING",
        gateway: "RAZORPAY",
        gatewayOrderId: order.id,
        metadata: {
          milestoneStep: milestone.step,
          baseAmount: Number(milestone.amount),
          lateFee: adjustment.lateFee,
          earlyDiscount: adjustment.earlyDiscount,
          earlyDiscountPercent: adjustment.earlyDiscountPercent,
          daysLate: adjustment.daysLate,
          daysEarly: adjustment.daysEarly,
          receipt: `${booking.bookingNumber}-M${milestone.step}`,
        },
      },
    });

    // Audit the payment order creation (Task 73 — payment operations).
    void writeAuditLog({
      ...auditContextFromRequest(req),
      action: AuditActions.PAYMENT_ORDER_CREATED,
      entityType: "PAYMENT",
      entityId: payment.id,
      newValues: {
        bookingId: booking.id,
        milestoneId: milestone.id,
        amount: Number(payableAmount),
        orderId: order.id,
      },
    });

    res.status(201).json({
      success: true,
      message: "Payment order created",
      data: {
        paymentId: payment.id,
        keyId: getPublishableKeyId(),
        order: {
          id: order.id,
          amount: order.amount, // paise (what the checkout expects)
          amountInRupees: paiseToRupees(order.amount),
          currency: order.currency,
          receipt: order.receipt,
          status: order.status,
        },
        milestone: {
          id: milestone.id,
          step: milestone.step,
          name: milestone.name,
          baseAmount: Number(milestone.amount),
        },
        adjustment,
      },
    });
  })
);

// ============================================================================
// 28.3  PAYMENT VERIFICATION
// ============================================================================

/**
 * POST /payments/verify
 * Verify the Razorpay checkout handshake reported by the frontend, then settle
 * the payment: mark it PAID, settle the milestone, deposit to escrow, recompute
 * the booking payment status and confirm the booking on the first milestone.
 */
router.post(
  "/verify",
  authenticate,
  validate(verifyPaymentSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { paymentId, razorpayOrderId, razorpayPaymentId, razorpaySignature } =
      req.body as {
        paymentId: string;
        razorpayOrderId: string;
        razorpayPaymentId: string;
        razorpaySignature: string;
      };
    const user = req.user!;

    const payment = await loadPaymentForAccess(paymentId, user);

    // The supplied gateway order id must match the one we created. This stops a
    // valid signature for a DIFFERENT order being replayed against this intent.
    if (payment.gatewayOrderId !== razorpayOrderId) {
      throw new BadRequestError("Order id does not match this payment");
    }

    // SECURITY: verify the HMAC-SHA256 handshake signature before trusting any
    // of the reported values. Never settle a payment on an unverified callback.
    const valid = verifyCheckoutSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });
    if (!valid) {
      logger.warn("Razorpay payment signature verification failed", {
        paymentId,
        razorpayOrderId,
      });
      throw new BadRequestError("Payment signature verification failed");
    }

    // Already settled (e.g. the webhook arrived first) — return idempotently.
    if (payment.status === "PAID") {
      res.json({
        success: true,
        message: "Payment already verified",
        data: { paymentId: payment.id, status: payment.status },
      });
      return;
    }
    if (payment.status === "REFUNDED") {
      throw new ConflictError("Payment has already been refunded");
    }

    await prisma.$transaction((tx) =>
      applySuccessfulPayment(tx, payment, {
        gatewayPaymentId: razorpayPaymentId,
        paymentMethod: "RAZORPAY",
        actorUserId: user.id,
        source: "VERIFY",
      })
    );

    const settled = await prisma.payment.findUnique({
      where: { id: payment.id },
      include: paymentContextInclude,
    });

    // Audit the verified payment (Task 73 — payment operations).
    void writeAuditLog({
      ...auditContextFromRequest(req),
      action: AuditActions.PAYMENT_VERIFIED,
      entityType: "PAYMENT",
      entityId: payment.id,
      newValues: {
        bookingId: settled?.bookingId,
        status: settled?.status,
        gatewayPaymentId: razorpayPaymentId,
      },
    });

    res.json({
      success: true,
      message: "Payment verified and recorded",
      data: {
        paymentId: settled!.id,
        status: settled!.status,
        bookingId: settled!.bookingId,
        bookingStatus: settled!.booking.status,
        bookingPaymentStatus: settled!.booking.paymentStatus,
        milestone: settled!.milestone && {
          id: settled!.milestone.id,
          step: settled!.milestone.step,
          status: settled!.milestone.status,
          lateFee: Number(settled!.milestone.lateFee),
          earlyDiscount: Number(settled!.milestone.earlyDiscount),
        },
      },
    });
  })
);

// ============================================================================
// 28.4  WEBHOOK HANDLING
// ============================================================================

/**
 * POST /payments/webhook
 * Razorpay server-to-server webhook. UNAUTHENTICATED by design (Razorpay has no
 * bearer token), so authenticity rests ENTIRELY on the HMAC-SHA256 signature in
 * the `X-Razorpay-Signature` header verified against the raw request body. We
 * always fail closed on an invalid/missing signature.
 *
 * Handles `payment.captured` (success), `payment.failed`, and refund events,
 * updating database state idempotently. Returns 200 on acknowledged events so
 * Razorpay does not retry; returns 400 only when the signature is invalid.
 */
router.post(
  "/webhook",
  asyncHandler(async (req: Request, res: Response) => {
    const signature = req.headers["x-razorpay-signature"] as
      | string
      | undefined;
    // The raw body buffer is captured by the express.json `verify` hook in
    // index.ts. Fall back to a re-serialization only if it is unavailable.
    const rawBody: Buffer | string =
      (req as Request & { rawBody?: Buffer }).rawBody ??
      JSON.stringify(req.body ?? {});

    if (!verifyWebhookSignature(rawBody, signature)) {
      logger.warn("Razorpay webhook signature verification failed");
      throw new AppError("Invalid webhook signature", 400);
    }

    const event = req.body as {
      event?: string;
      payload?: {
        payment?: { entity?: Record<string, any> };
        refund?: { entity?: Record<string, any> };
      };
    };
    const eventType = event.event;
    logger.info("Razorpay webhook received", { event: eventType });

    const paymentEntity = event.payload?.payment?.entity;
    const refundEntity = event.payload?.refund?.entity;

    // Resolve our payment record by the gateway order id (preferred) or the
    // gateway payment id, depending on what the event carries.
    const resolvePayment = async (
      orderId?: string,
      gatewayPaymentId?: string
    ): Promise<PaymentWithContext | null> => {
      if (orderId) {
        const byOrder = await prisma.payment.findFirst({
          where: { gatewayOrderId: orderId },
          include: paymentContextInclude,
        });
        if (byOrder) return byOrder;
      }
      if (gatewayPaymentId) {
        return prisma.payment.findFirst({
          where: { gatewayPaymentId },
          include: paymentContextInclude,
        });
      }
      return null;
    };

    switch (eventType) {
      case "payment.captured": {
        const payment = await resolvePayment(
          paymentEntity?.order_id,
          paymentEntity?.id
        );
        if (payment && payment.status !== "PAID" && payment.status !== "REFUNDED") {
          await prisma.$transaction((tx) =>
            applySuccessfulPayment(tx, payment, {
              gatewayPaymentId: paymentEntity?.id ?? null,
              paymentMethod: paymentEntity?.method ?? "RAZORPAY",
              source: "WEBHOOK",
            })
          );
        }
        break;
      }

      case "payment.failed": {
        const payment = await resolvePayment(
          paymentEntity?.order_id,
          paymentEntity?.id
        );
        // Only flip intents that are still pending — never override a PAID one.
        if (payment && payment.status === "PENDING") {
          await prisma.$transaction(async (tx) => {
            const existingMeta =
              (payment.metadata as Record<string, unknown> | null) ?? {};
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: "FAILED",
                gatewayPaymentId: paymentEntity?.id ?? payment.gatewayPaymentId,
                metadata: {
                  ...existingMeta,
                  failureReason:
                    paymentEntity?.error_description ??
                    paymentEntity?.error_reason ??
                    "Payment failed at gateway",
                  failedAt: new Date().toISOString(),
                } as Prisma.InputJsonValue,
              },
            });
            await recordHistory(tx, {
              userId: payment.userId,
              bookingId: payment.bookingId,
              action: "PAYMENT_FAILED",
              newValues: {
                paymentId: payment.id,
                gatewayPaymentId: paymentEntity?.id ?? null,
              },
            });
            await notifyUser(tx, payment.userId, {
              type: "PAYMENT_FAILED",
              title: "Payment failed",
              message: `Your payment for booking ${payment.booking.bookingNumber} could not be completed.`,
              data: { bookingId: payment.bookingId, paymentId: payment.id },
            });
          });
        }
        break;
      }

      case "refund.created":
      case "refund.processed":
      case "payment.refunded": {
        const payment = await resolvePayment(
          paymentEntity?.order_id,
          refundEntity?.payment_id ?? paymentEntity?.id
        );
        if (payment && payment.status !== "REFUNDED") {
          const refundAmount = refundEntity?.amount
            ? paiseToRupees(Number(refundEntity.amount))
            : Number(payment.amount);
          await prisma.$transaction(async (tx) => {
            const existingMeta =
              (payment.metadata as Record<string, unknown> | null) ?? {};
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: "REFUNDED",
                metadata: {
                  ...existingMeta,
                  refundId: refundEntity?.id ?? null,
                  refundAmount,
                  refundedAt: new Date().toISOString(),
                } as Prisma.InputJsonValue,
              },
            });
            // Mirror the refund onto the milestone so it can be re-paid.
            if (payment.milestoneId) {
              await tx.paymentMilestone.update({
                where: { id: payment.milestoneId },
                data: { status: "PENDING", paidAt: null, paymentId: null },
              });
            }
            const milestones = await tx.paymentMilestone.findMany({
              where: { bookingId: payment.bookingId },
              select: { status: true },
            });
            await tx.booking.update({
              where: { id: payment.bookingId },
              data: { paymentStatus: deriveBookingPaymentStatus(milestones) },
            });
            await recordHistory(tx, {
              userId: payment.userId,
              bookingId: payment.bookingId,
              action: "PAYMENT_REFUNDED",
              newValues: { paymentId: payment.id, refundAmount },
            });
            await notifyUser(tx, payment.userId, {
              type: "PAYMENT_REFUNDED",
              title: "Payment refunded",
              message: `A refund of ₹${refundAmount.toFixed(2)} was processed for booking ${payment.booking.bookingNumber}.`,
              data: { bookingId: payment.bookingId, paymentId: payment.id },
            });
          });
        }
        break;
      }

      default:
        // Unhandled events are acknowledged (200) without action.
        logger.info("Unhandled Razorpay webhook event", { event: eventType });
    }

    // Acknowledge receipt so Razorpay does not retry.
    res.json({ success: true, received: true });
  })
);

// ============================================================================
// 29  PAYMENT HISTORY & TRACKING
// ============================================================================

/**
 * GET /payments
 * Role-aware payment listing with status / booking / gateway / date filters and
 * pagination (Req 11.6).
 *  - USER  -> their own payments
 *  - VENDOR-> payments for their bookings
 *  - ADMIN -> all payments
 */
router.get(
  "/",
  authenticate,
  validateRequest({ query: listPaymentsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, bookingId, milestoneId, gateway, dateFrom, dateTo, page, limit } =
      req.query as unknown as {
        status?: PaymentStatus;
        bookingId?: string;
        milestoneId?: string;
        gateway?: "RAZORPAY" | "PAYU" | "STRIPE";
        dateFrom?: Date;
        dateTo?: Date;
        page: number;
        limit: number;
      };

    const where: Prisma.PaymentWhereInput = {};
    const user = req.user!;
    if (user.role === "VENDOR") {
      if (!user.vendorId) throw new ForbiddenError("Vendor profile required");
      where.vendorId = user.vendorId;
    } else if (user.role === "USER") {
      where.userId = user.id;
    }

    if (status) where.status = status;
    if (bookingId) where.bookingId = bookingId;
    if (milestoneId) where.milestoneId = milestoneId;
    if (gateway) where.gateway = gateway;
    if (dateFrom || dateTo) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (dateFrom) createdAt.gte = dateFrom;
      if (dateTo) createdAt.lte = dateTo;
      where.createdAt = createdAt;
    }

    const skip = (page - 1) * limit;
    const [total, payments] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        include: {
          booking: {
            select: {
              id: true,
              bookingNumber: true,
              status: true,
              paymentStatus: true,
              totalAmount: true,
            },
          },
          milestone: {
            select: { id: true, step: true, name: true, status: true },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: payments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  })
);

/**
 * GET /payments/:id
 * Full payment detail including the per-milestone payment status for the whole
 * booking and a chronological payment timeline (Req 11.6). Access limited to
 * the payer, the owning vendor, or an admin.
 */
router.get(
  "/:id",
  authenticate,
  validateRequest({ params: paymentIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const payment = await loadPaymentForAccess(
      String(req.params.id),
      req.user!
    );

    // All milestones for the booking, with their current payment status.
    const milestones = payment.booking.paymentMilestones
      .slice()
      .sort((a, b) => a.step - b.step)
      .map((m) => ({
        id: m.id,
        step: m.step,
        name: m.name,
        description: m.description,
        percentage: Number(m.percentage),
        amount: Number(m.amount),
        dueDate: m.dueDate,
        status: m.status,
        paidAt: m.paidAt,
        lateFee: Number(m.lateFee),
        earlyDiscount: Number(m.earlyDiscount),
      }));

    // All payments + escrow transactions for the booking feed the timeline.
    const [bookingPayments, escrowTxns, auditLogs] = await Promise.all([
      prisma.payment.findMany({
        where: { bookingId: payment.bookingId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.escrowTransaction.findMany({
        where: { bookingId: payment.bookingId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.auditLog.findMany({
        where: { entityType: "PAYMENT", entityId: payment.bookingId },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    // Build a chronological timeline from payment, escrow and audit events.
    const timeline = [
      ...bookingPayments.map((p) => ({
        at: p.createdAt,
        type: "ORDER_CREATED",
        description: `Payment order created (₹${Number(p.amount).toFixed(2)})`,
        reference: p.orderId,
        status: p.status,
      })),
      ...bookingPayments
        .filter((p) => p.status === "PAID")
        .map((p) => ({
          at: p.updatedAt,
          type: "PAYMENT_PAID",
          description: `Payment of ₹${Number(p.amount).toFixed(2)} received`,
          reference: p.gatewayPaymentId ?? p.orderId,
          status: p.status,
        })),
      ...bookingPayments
        .filter((p) => p.status === "REFUNDED")
        .map((p) => ({
          at: p.updatedAt,
          type: "PAYMENT_REFUNDED",
          description: `Payment of ₹${Number(p.amount).toFixed(2)} refunded`,
          reference: p.gatewayPaymentId ?? p.orderId,
          status: p.status,
        })),
      ...escrowTxns.map((t) => ({
        at: t.createdAt,
        type: `ESCROW_${t.transactionType}`,
        description: t.description ?? `Escrow ${t.transactionType.toLowerCase()}`,
        reference: t.id,
        status: t.status,
      })),
      ...auditLogs.map((a) => ({
        at: a.createdAt,
        type: a.action,
        description: a.action.replace(/_/g, " ").toLowerCase(),
        reference: a.id,
        status: null as string | null,
      })),
    ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

    res.json({
      success: true,
      data: {
        payment: {
          id: payment.id,
          orderId: payment.orderId,
          gateway: payment.gateway,
          gatewayOrderId: payment.gatewayOrderId,
          gatewayPaymentId: payment.gatewayPaymentId,
          amount: Number(payment.amount),
          currency: payment.currency,
          status: payment.status,
          paymentMethod: payment.paymentMethod,
          metadata: payment.metadata,
          createdAt: payment.createdAt,
          updatedAt: payment.updatedAt,
        },
        booking: {
          id: payment.booking.id,
          bookingNumber: payment.booking.bookingNumber,
          status: payment.booking.status,
          paymentStatus: payment.booking.paymentStatus,
          totalAmount: Number(payment.booking.totalAmount),
        },
        milestones,
        timeline,
      },
    });
  })
);

// ============================================================================
// REFUND (admin-initiated)
// ============================================================================

/**
 * POST /payments/:id/refund
 * Admin-initiated refund record. Marks the payment REFUNDED, resets the linked
 * milestone so it can be re-paid, and recomputes the booking payment status.
 * (The actual gateway refund + escrow reversal is completed in Phase 12.)
 */
router.post(
  "/:id/refund",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: paymentIdParamSchema }),
  validate(refundPaymentSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { amount, reason } = req.body as { amount: number; reason: string };
    const payment = await prisma.payment.findUnique({
      where: { id: String(req.params.id) },
      include: paymentContextInclude,
    });
    if (!payment) throw new NotFoundError("Payment not found");
    if (payment.status === "REFUNDED") {
      throw new ConflictError("Payment has already been refunded");
    }
    if (payment.status !== "PAID") {
      throw new ConflictError("Only a paid payment can be refunded");
    }
    if (amount > Number(payment.amount)) {
      throw new BadRequestError(
        "Refund amount cannot exceed the payment amount"
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existingMeta =
        (payment.metadata as Record<string, unknown> | null) ?? {};
      const result = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "REFUNDED",
          metadata: {
            ...existingMeta,
            refundAmount: amount,
            refundReason: reason,
            refundedAt: new Date().toISOString(),
            refundedBy: req.user!.id,
          } as Prisma.InputJsonValue,
        },
      });
      if (payment.milestoneId) {
        await tx.paymentMilestone.update({
          where: { id: payment.milestoneId },
          data: { status: "PENDING", paidAt: null, paymentId: null },
        });
      }
      const milestones = await tx.paymentMilestone.findMany({
        where: { bookingId: payment.bookingId },
        select: { status: true },
      });
      await tx.booking.update({
        where: { id: payment.bookingId },
        data: { paymentStatus: deriveBookingPaymentStatus(milestones) },
      });
      await recordHistory(tx, {
        userId: req.user!.id,
        bookingId: payment.bookingId,
        action: "PAYMENT_REFUNDED",
        newValues: { paymentId: payment.id, amount, reason },
      });
      await notifyUser(tx, payment.userId, {
        type: "PAYMENT_REFUNDED",
        title: "Payment refunded",
        message: `A refund of ₹${amount.toFixed(2)} was processed for booking ${payment.booking.bookingNumber}.`,
        data: { bookingId: payment.bookingId, paymentId: payment.id },
      });
      return result;
    });

    res.json({ success: true, message: "Payment refunded", data: updated });
  })
);

export default router;
