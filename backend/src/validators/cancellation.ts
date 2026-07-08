import { z } from "zod";

// ============================================================================
// CANCELLATION & REFUND VALIDATION SCHEMAS
// (Tasks 38.1 – 38.4, Requirements 10.1 – 10.4)
// ----------------------------------------------------------------------------
// Cancellation policies are configured PER SERVICE and stored on the service's
// `policies.cancellationPolicy` JSON. A policy is one of three preset tiers
// (FLEXIBLE / MODERATE / STRICT) or a CUSTOM tier with explicit refund rules.
// Each rule maps a "days before the event" window to a refund percentage; the
// escrow service's `computeCancellationRefund` consumes this shape directly.
//
// As everywhere in the money path, refund amounts and fees are NEVER trusted
// from the client — they are derived server-side from the configured policy,
// the amount actually paid into escrow, and the days remaining before the
// event.
// ----------------------------------------------------------------------------

/** Cancellation-request status (mirror of `CancellationRequestStatus`). */
export const cancellationStatusEnum = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "PROCESSED",
]);

/** Policy tier presets plus a CUSTOM escape hatch. */
export const policyTierEnum = z.enum([
  "FLEXIBLE",
  "MODERATE",
  "STRICT",
  "CUSTOM",
]);

/**
 * A single refund rule tier: when the cancellation happens with
 * `daysBeforeEvent` in the half-open window [minDaysBefore, maxDaysBefore),
 * the customer is refunded `refundPercentage` of the amount paid.
 * Matches `RefundRuleTier` in escrow.service.ts.
 */
export const refundRuleSchema = z
  .object({
    minDaysBefore: z.coerce.number().int().min(0).max(3650),
    maxDaysBefore: z.coerce.number().int().min(1).max(36500),
    refundPercentage: z.coerce.number().min(0).max(100),
  })
  .refine((r) => r.maxDaysBefore > r.minDaysBefore, {
    message: "maxDaysBefore must be greater than minDaysBefore",
    path: ["maxDaysBefore"],
  });

/**
 * PUT /cancellations/policies/:serviceId — configure a service's cancellation
 * policy. For preset tiers (FLEXIBLE / MODERATE / STRICT) the refund rules are
 * filled in server-side; for CUSTOM the caller supplies `refundRules` (and may
 * set a free-cancellation window or mark the policy non-refundable).
 */
export const setCancellationPolicySchema = z
  .object({
    tier: policyTierEnum,
    /** Days before the event within which cancellation is fully refundable. */
    freeUntilDays: z.coerce.number().int().min(0).max(3650).optional(),
    /** Explicit refund tiers — REQUIRED (and only used) when tier = CUSTOM. */
    refundRules: z.array(refundRuleSchema).max(10).optional(),
    /** When true the booking is non-refundable regardless of timing. */
    nonRefundable: z.coerce.boolean().optional(),
    /** Optional human-readable description shown to customers. */
    description: z.string().trim().max(1000).optional(),
  })
  .refine(
    (d) =>
      d.tier !== "CUSTOM" ||
      d.nonRefundable === true ||
      (d.refundRules && d.refundRules.length > 0),
    {
      message:
        "CUSTOM policies require at least one refundRule (or nonRefundable: true)",
      path: ["refundRules"],
    }
  );

/**
 * POST /cancellations/bookings/:id/request — a user requests cancellation of a
 * booking. The refund and fee are computed server-side from the policy; the
 * client only supplies the reason.
 */
export const requestCancellationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "A cancellation reason is required")
    .max(1000),
});

/** PUT /admin/cancellations/:id/approve — admin approves + processes refund. */
export const approveCancellationSchema = z.object({
  /** Optional admin note recorded against the cancellation. */
  note: z.string().trim().max(1000).optional(),
  /**
   * Optional refund speed hint forwarded to the gateway ("normal" | "optimum").
   * Defaults to "normal".
   */
  refundSpeed: z.enum(["normal", "optimum"]).optional().default("normal"),
});

/** PUT /admin/cancellations/:id/reject — admin rejects a pending request. */
export const rejectCancellationSchema = z.object({
  reason: z.string().trim().min(1, "A rejection reason is required").max(500),
});

/** GET /cancellations — list/filter query. */
export const listCancellationsQuerySchema = z.object({
  status: cancellationStatusEnum.optional(),
  bookingId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

/** Path param: a cancellation-request id. */
export const cancellationIdParamSchema = z.object({
  id: z.string().uuid("cancellation id must be a valid UUID"),
});

/** Path param: a booking id. */
export const bookingIdParamSchema = z.object({
  id: z.string().uuid("booking id must be a valid UUID"),
});

/** Path param: a service id (policy configuration). */
export const serviceIdParamSchema = z.object({
  serviceId: z.string().uuid("serviceId must be a valid UUID"),
});

export type SetCancellationPolicyInput = z.infer<
  typeof setCancellationPolicySchema
>;
export type RequestCancellationInput = z.infer<
  typeof requestCancellationSchema
>;
export type ApproveCancellationInput = z.infer<
  typeof approveCancellationSchema
>;
export type RejectCancellationInput = z.infer<typeof rejectCancellationSchema>;
export type ListCancellationsQuery = z.infer<
  typeof listCancellationsQuerySchema
>;
export type RefundRuleInput = z.infer<typeof refundRuleSchema>;
