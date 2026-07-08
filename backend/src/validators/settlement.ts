import { z } from "zod";

// ============================================================================
// SETTLEMENT VALIDATION SCHEMAS  (Tasks 33.1 – 33.4, Requirements 13.1 – 13.5)
// ============================================================================
//
// Mirrors the Prisma `Settlement` model. As with the escrow / payment modules,
// the server NEVER trusts client-supplied money amounts: the settlement amount,
// commission, TDS, GST and net payable are ALWAYS derived server-side from the
// vendor's released (available) escrow funds for the settlement period. The
// only money-shaped value a client may send is an OPTIONAL admin manual
// transfer reference (when a payout was made out-of-band).
// ----------------------------------------------------------------------------

/** Settlement status (mirror of the Prisma `SettlementStatus` enum). */
export const settlementStatusEnum = z.enum([
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);

/**
 * Indian bank account details for a payout. Validated defensively:
 *  - accountNumber : 9–18 digits (covers all Indian bank account formats)
 *  - ifsc          : the canonical IFSC pattern (4 letters, 0, 6 alphanumerics)
 *  - accountHolder : non-empty name on the account
 *  - bankName      : optional, human-friendly bank label
 */
export const bankDetailsSchema = z.object({
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{9,18}$/, "accountNumber must be 9–18 digits"),
  ifsc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "ifsc must be a valid IFSC code"),
  accountHolder: z
    .string()
    .trim()
    .min(1, "accountHolder is required")
    .max(120),
  bankName: z.string().trim().max(120).optional(),
});

/**
 * POST /settlements/request — a vendor requests settlement of their available
 * (released) escrow funds. The amount is NOT accepted from the client; it is
 * aggregated from the vendor's eligible RELEASE ledger entries in the period.
 *
 *  - periodStart / periodEnd : OPTIONAL window. When omitted, the period spans
 *    from the vendor's first un-settled release up to "now".
 *  - bankDetails             : OPTIONAL override. When omitted the vendor's
 *    on-file `bankDetails` are snapshotted onto the settlement.
 *  - saveBankDetails         : when true (and bankDetails supplied) the vendor's
 *    on-file bank details are updated to the supplied ones for future payouts.
 *  - note                    : optional free-text note for the admin reviewer.
 */
export const requestSettlementSchema = z
  .object({
    periodStart: z.coerce.date().optional(),
    periodEnd: z.coerce.date().optional(),
    bankDetails: bankDetailsSchema.optional(),
    saveBankDetails: z.coerce.boolean().optional().default(false),
    note: z.string().trim().max(1000).optional(),
  })
  .refine(
    (data) =>
      !data.periodStart ||
      !data.periodEnd ||
      data.periodEnd.getTime() >= data.periodStart.getTime(),
    {
      message: "periodEnd must be on or after periodStart",
      path: ["periodEnd"],
    }
  );

/**
 * GET /settlements — list/filter settlements.
 *  - Vendors implicitly see only their own settlements (vendorId is ignored).
 *  - Admins may narrow to a single vendor via `vendorId` and/or by `status`.
 */
export const listSettlementsQuerySchema = z.object({
  status: settlementStatusEnum.optional(),
  vendorId: z.string().uuid().optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

/** Path param: a settlement id. */
export const settlementIdParamSchema = z.object({
  id: z.string().uuid("settlement id must be a valid UUID"),
});

/**
 * PUT /admin/settlements/:id/process — admin approves and processes a PENDING
 * settlement: deduct the net payable from the vendor's escrow wallet and
 * initiate the bank transfer (RazorpayX / similar, gracefully stubbed when not
 * configured).
 *  - transferReference : OPTIONAL. Supply when the payout was made manually /
 *    out-of-band so it is recorded against the settlement (the processor will
 *    skip the automated transfer and mark the settlement COMPLETED).
 */
export const processSettlementSchema = z.object({
  transferReference: z.string().trim().min(1).max(120).optional(),
});

/**
 * PUT /admin/settlements/:id/reject — admin rejects a PENDING settlement (it
 * never debits the wallet; the underlying releases become eligible again).
 */
export const rejectSettlementSchema = z.object({
  reason: z.string().trim().min(1, "A rejection reason is required").max(500),
});

/**
 * Query for statement / TDS-certificate documents. JSON is always available;
 * PDF is a documented deferred stub (returns 501) pending a PDF dependency.
 */
export const settlementDocumentQuerySchema = z.object({
  format: z.enum(["json", "pdf"]).optional().default("json"),
});

export type BankDetailsInput = z.infer<typeof bankDetailsSchema>;
export type RequestSettlementInput = z.infer<typeof requestSettlementSchema>;
export type ListSettlementsQuery = z.infer<typeof listSettlementsQuerySchema>;
export type ProcessSettlementInput = z.infer<typeof processSettlementSchema>;
export type RejectSettlementInput = z.infer<typeof rejectSettlementSchema>;
export type SettlementDocumentQuery = z.infer<
  typeof settlementDocumentQuerySchema
>;
