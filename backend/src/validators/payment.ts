import { z } from "zod";

// ============================================
// PAYMENT VALIDATION SCHEMAS  (Tasks 28.2 – 28.4, 29)
// ============================================
// Mirrors the Prisma `Payment` / `PaymentMilestone` models and the Razorpay
// gateway contract. The server NEVER trusts client-supplied amounts — order
// amounts are derived from the milestone/booking in the database. Only the
// identifiers and gateway signatures are accepted from the client.

/**
 * POST /payments/create-order
 * Create a Razorpay order for a specific booking milestone. The amount is
 * resolved server-side from the milestone (plus any late fee / early discount),
 * so it is intentionally NOT accepted from the client.
 */
export const createOrderSchema = z.object({
  bookingId: z.string().uuid("bookingId must be a valid UUID"),
  milestoneId: z.string().uuid("milestoneId must be a valid UUID"),
  currency: z
    .string()
    .length(3, "currency must be a 3-letter ISO code")
    .toUpperCase()
    .optional(),
});

/**
 * POST /payments/verify
 * Verify the Razorpay checkout handshake after the frontend reports success.
 * `paymentId` is OUR internal Payment id (the intent created at order time);
 * the `razorpay*` fields are the gateway's signed handshake values.
 */
export const verifyPaymentSchema = z.object({
  paymentId: z.string().uuid("paymentId must be a valid UUID"),
  razorpayOrderId: z.string().min(1, "razorpayOrderId is required"),
  razorpayPaymentId: z.string().min(1, "razorpayPaymentId is required"),
  razorpaySignature: z.string().min(1, "razorpaySignature is required"),
});

/** POST /payments/:id/refund (admin). */
export const refundPaymentSchema = z.object({
  amount: z.coerce.number().positive("Refund amount must be positive"),
  reason: z.string().min(1, "A refund reason is required").max(500),
});

/** GET /payments query filters (Req 11.6). */
export const listPaymentsQuerySchema = z.object({
  status: z
    .enum(["PENDING", "PARTIAL", "PAID", "REFUNDED", "FAILED"])
    .optional(),
  bookingId: z.string().uuid().optional(),
  milestoneId: z.string().uuid().optional(),
  gateway: z.enum(["RAZORPAY", "PAYU", "STRIPE"]).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

/** GET /payments/:id params. */
export const paymentIdParamSchema = z.object({
  id: z.string().uuid("payment id must be a valid UUID"),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type RefundPaymentInput = z.infer<typeof refundPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
