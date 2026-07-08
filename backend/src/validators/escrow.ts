import { z } from "zod";

// ============================================================================
// ESCROW VALIDATION SCHEMAS  (Tasks 31.x – 32, Requirements 12.x / 13.1 / 10.3)
// ============================================================================
// Mirrors the Prisma `EscrowWallet` / `EscrowTransaction` models. As with the
// payment module, the server NEVER trusts client-supplied money amounts for
// releases — release amounts are derived from the milestone held in escrow.

/** Transaction types exposed for filtering (mirror of the Prisma enum). */
export const transactionTypeEnum = z.enum([
  "DEPOSIT",
  "RELEASE",
  "HOLD",
  "REFUND",
  "WITHDRAWAL",
  "COMMISSION",
]);

/** Transaction status (mirror of the Prisma enum). */
export const transactionStatusEnum = z.enum([
  "PENDING",
  "COMPLETED",
  "FAILED",
]);

/**
 * GET /escrow/transactions — list / filter the caller's escrow ledger.
 * Supports filtering by type, status and a created-at date range, plus
 * pagination (Task 32, Requirement 12.6).
 */
export const listTransactionsQuerySchema = z.object({
  type: transactionTypeEnum.optional(),
  status: transactionStatusEnum.optional(),
  bookingId: z.string().uuid().optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

/**
 * GET /escrow/transactions/export — same filters as the list, plus the export
 * format. PDF is currently a documented stub (see route handler); CSV is fully
 * supported with a dependency-free string builder.
 */
export const exportTransactionsQuerySchema = z.object({
  type: transactionTypeEnum.optional(),
  status: transactionStatusEnum.optional(),
  bookingId: z.string().uuid().optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  format: z.enum(["csv", "pdf"]).optional().default("csv"),
});

/** Path param: a booking id (for the per-booking transaction timeline). */
export const bookingIdParamSchema = z.object({
  bookingId: z.string().uuid("bookingId must be a valid UUID"),
});

/**
 * POST /escrow/release — admin-triggered release of a specific PAID milestone's
 * escrowed funds to the vendor. The amount is NOT accepted from the client; it
 * is the milestone amount held in escrow. An optional commission override lets
 * an admin apply a negotiated rate.
 */
export const releaseMilestoneSchema = z.object({
  milestoneId: z.string().uuid("milestoneId must be a valid UUID"),
  commissionPercentageOverride: z
    .coerce.number()
    .min(0, "commission must be >= 0")
    .max(100, "commission must be <= 100")
    .optional(),
});

/**
 * POST /escrow/refund — admin-triggered refund of a (cancelled) booking. The
 * refundable amount is computed server-side from the service's cancellation
 * policy unless `amountOverride` is supplied (capped at the locked funds).
 */
export const refundBookingSchema = z.object({
  bookingId: z.string().uuid("bookingId must be a valid UUID"),
  reason: z.string().min(1, "A refund reason is required").max(500),
  amountOverride: z.coerce.number().positive().optional(),
});

export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type ExportTransactionsQuery = z.infer<
  typeof exportTransactionsQuerySchema
>;
export type ReleaseMilestoneInput = z.infer<typeof releaseMilestoneSchema>;
export type RefundBookingInput = z.infer<typeof refundBookingSchema>;
