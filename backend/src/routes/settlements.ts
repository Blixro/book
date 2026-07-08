import { Router, Response } from "express";
import { Prisma, SettlementStatus } from "@prisma/client";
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
  BadRequestError,
  ConflictError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { logger } from "../utils/logger";
import {
  requestSettlementSchema,
  listSettlementsQuerySchema,
  settlementIdParamSchema,
  processSettlementSchema,
  rejectSettlementSchema,
  settlementDocumentQuerySchema,
  bankDetailsSchema,
} from "../validators/settlement";
import {
  computeSettlementForPeriod,
  getReleaseLineItems,
  initiateVendorBankTransfer,
  isBankTransferConfigured,
  toSettlementView,
  maskBankDetails,
  indianFinancialYear,
  SettlementStatement,
  TdsCertificate,
} from "../services/settlement.service";
import {
  getOrCreateVendorWallet,
  toWalletView,
  roundMoney,
  TDS_RATE,
  GST_RATE,
} from "../services/escrow.service";

// ============================================================================
// SETTLEMENT ROUTES  (Tasks 33.1 – 33.4, Requirements 13.1 – 13.5)
// ----------------------------------------------------------------------------
// `router`          → vendor / shared endpoints, mounted at /settlements
// `adminSettlements` → admin processing endpoints, mounted at /admin/settlements
// ============================================================================

const router = Router();
const adminSettlements = Router();

// ----------------------------------------------------------------------------
// SHARED HELPERS
// ----------------------------------------------------------------------------

/** A bank-details object as stored on a vendor / supplied for a payout. */
interface StoredBankDetails {
  accountNumber: string;
  ifsc: string;
  accountHolder: string;
  bankName?: string;
}

/**
 * Load a settlement and enforce access: the OWNING vendor or an admin/sub-admin
 * may view it. Returns the raw Prisma row (callers shape it as needed).
 */
async function loadSettlementForCaller(req: AuthRequest, id: string) {
  const settlement = await prisma.settlement.findUnique({
    where: { id },
    include: {
      vendor: {
        select: { id: true, businessName: true, gstNumber: true, panNumber: true },
      },
    },
  });
  if (!settlement) throw new NotFoundError("Settlement not found");

  const user = req.user!;
  const isOwner = !!user.vendorId && settlement.vendorId === user.vendorId;
  const isAdmin = user.role === "ADMIN" || user.role === "SUB_ADMIN";
  if (!isOwner && !isAdmin) {
    throw new ForbiddenError("You do not have access to this settlement");
  }
  return settlement;
}

/**
 * Validate that a stored/supplied bank-details object carries everything a
 * payout requires. Vendor on-file details are JSON, so they are re-checked
 * with the same Zod schema used for client input.
 */
function ensureValidBankDetails(raw: unknown): StoredBankDetails {
  const parsed = bankDetailsSchema.safeParse(raw);
  if (!parsed.success) {
    throw new BadRequestError(
      "Bank details are missing or invalid. Provide complete bankDetails " +
        "(accountNumber, ifsc, accountHolder) in the request, or update your " +
        "vendor profile bank details first."
    );
  }
  return parsed.data;
}

// ============================================================================
// 33.1  SETTLEMENT PREVIEW — GET /settlements/preview   (declared before /:id)
// ============================================================================

/**
 * GET /settlements/preview?periodStart=&periodEnd=
 * Compute (WITHOUT creating) the settle-able amount for the authenticated
 * vendor: aggregated revenue, commission, GST, TDS and net payable for their
 * un-settled released funds. Lets a vendor see exactly what a settlement
 * request will contain (Requirement 13.1 / 13.2).
 */
router.get(
  "/preview",
  authenticate,
  authorize("VENDOR"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) throw new ForbiddenError("Vendor profile required");

    const periodStart = req.query.periodStart
      ? new Date(String(req.query.periodStart))
      : null;
    const periodEnd = req.query.periodEnd
      ? new Date(String(req.query.periodEnd))
      : null;

    const computation = await computeSettlementForPeriod(prisma, {
      vendorId,
      periodStart,
      periodEnd,
    });

    const wallet = await getOrCreateVendorWallet(prisma, vendorId);
    const walletView = toWalletView(wallet as never);

    res.json({
      success: true,
      data: {
        ...computation,
        availableBalance: walletView.availableBalance,
        canRequest:
          computation.netAmount > 0 &&
          computation.netAmount <= walletView.availableBalance + 1e-6,
        rates: { tdsRatePercent: TDS_RATE * 100, gstRatePercent: GST_RATE * 100 },
      },
    });
  })
);

// ============================================================================
// 33.2  REQUEST SETTLEMENT — POST /settlements/request
// ============================================================================

/**
 * POST /settlements/request
 * A vendor requests settlement of their available (released) escrow funds for a
 * period. The amount is derived server-side (never trusted from the client):
 * the eligible RELEASE ledger entries are aggregated into revenue / commission
 * / GST / TDS / net payable, a PENDING settlement is created, and the bank
 * details are snapshotted onto it for the admin to process (Requirement 13.3).
 */
router.post(
  "/request",
  authenticate,
  authorize("VENDOR"),
  validate(requestSettlementSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) throw new ForbiddenError("Vendor profile required");

    const { periodStart, periodEnd, bankDetails, saveBankDetails, note } =
      req.body as {
        periodStart?: Date;
        periodEnd?: Date;
        bankDetails?: StoredBankDetails;
        saveBankDetails?: boolean;
        note?: string;
      };

    const result = await prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({
        where: { id: vendorId },
        select: { id: true, userId: true, bankDetails: true, businessName: true },
      });
      if (!vendor) throw new NotFoundError("Vendor not found");

      // Resolve & validate the payout bank details (override > on-file).
      const effectiveBank = ensureValidBankDetails(
        bankDetails ?? vendor.bankDetails
      );

      // Aggregate the eligible released funds for the period.
      const computation = await computeSettlementForPeriod(tx, {
        vendorId,
        periodStart: periodStart ?? null,
        periodEnd: periodEnd ?? null,
      });

      if (computation.releaseCount === 0 || !(computation.netAmount > 0)) {
        throw new BadRequestError(
          "No settle-able funds for this period. Settlements draw from released " +
            "escrow funds for completed bookings; nothing is currently available."
        );
      }

      // The net payable must be covered by the vendor's available balance.
      const wallet = await getOrCreateVendorWallet(tx, vendorId);
      const available = Math.max(
        0,
        roundMoney(Number(wallet.balance) - Number(wallet.lockedBalance))
      );
      if (computation.netAmount > available + 1e-6) {
        throw new ConflictError(
          `Net payable (₹${computation.netAmount.toFixed(2)}) exceeds available ` +
            `balance (₹${available.toFixed(2)}). Some funds may already be in a ` +
            `pending settlement.`
        );
      }

      // Persist updated on-file bank details when the vendor opted in.
      if (saveBankDetails && bankDetails) {
        await tx.vendor.update({
          where: { id: vendorId },
          data: { bankDetails: effectiveBank as unknown as Prisma.InputJsonValue },
        });
      }

      // Create the PENDING settlement snapshot.
      const settlement = await tx.settlement.create({
        data: {
          vendorId,
          amount: computation.totalRevenue,
          commissionAmount: computation.totalCommission,
          tdsAmount: computation.tdsAmount,
          gstAmount: computation.gstAmount,
          netAmount: computation.netAmount,
          bookings: computation.bookingIds,
          transactions: computation.transactionIds,
          status: "PENDING",
          bankDetails: {
            ...effectiveBank,
            ...(note ? { vendorNote: note } : {}),
            periodStart: computation.periodStart,
            periodEnd: computation.periodEnd,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      // Notify the vendor that the request was submitted for approval.
      await tx.notification.create({
        data: {
          userId: vendor.userId,
          type: "SETTLEMENT_REQUESTED",
          title: "Settlement requested",
          message: `Your settlement request for ₹${computation.netAmount.toFixed(
            2
          )} (net) has been submitted and is pending admin approval.`,
          data: { settlementId: settlement.id, netAmount: computation.netAmount },
          channels: ["IN_APP"],
        },
      });

      return { settlement, computation };
    });

    res.status(201).json({
      success: true,
      message: "Settlement requested and pending approval",
      data: {
        ...toSettlementView(result.settlement),
        lineItems: result.computation.lineItems,
      },
    });
  })
);

// ============================================================================
// 33.4  SETTLEMENT HISTORY — GET /settlements
// ============================================================================

/**
 * GET /settlements
 * Paginated settlement history (Requirement 13.5).
 *  - VENDOR → only their own settlements
 *  - ADMIN  → all settlements, optionally narrowed by ?vendorId / ?status
 * Filterable by created-at date range.
 */
router.get(
  "/",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validateRequest({ query: listSettlementsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, vendorId, dateFrom, dateTo, page, limit } =
      req.query as unknown as {
        status?: SettlementStatus;
        vendorId?: string;
        dateFrom?: Date;
        dateTo?: Date;
        page: number;
        limit: number;
      };

    const user = req.user!;
    const where: Prisma.SettlementWhereInput = {};

    if (user.role === "VENDOR") {
      if (!user.vendorId) throw new ForbiddenError("Vendor profile required");
      where.vendorId = user.vendorId;
    } else if (vendorId) {
      where.vendorId = vendorId;
    }

    if (status) where.status = status;
    if (dateFrom || dateTo) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (dateFrom) createdAt.gte = dateFrom;
      if (dateTo) createdAt.lte = dateTo;
      where.createdAt = createdAt;
    }

    const skip = (page - 1) * limit;
    const [total, settlements] = await Promise.all([
      prisma.settlement.count({ where }),
      prisma.settlement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: settlements.map((s) => toSettlementView(s)),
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
// 33.4  SETTLEMENT DETAIL — GET /settlements/:id
// ============================================================================

/**
 * GET /settlements/:id
 * Full settlement detail including the per-booking line-item breakdown rebuilt
 * from the immutable escrow ledger. Access: owning vendor or admin.
 */
router.get(
  "/:id",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validateRequest({ params: settlementIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const settlement = await loadSettlementForCaller(req, String(req.params.id));
    const lineItems = await getReleaseLineItems(prisma, settlement.transactions);

    res.json({
      success: true,
      data: {
        ...toSettlementView(settlement),
        vendor: {
          id: settlement.vendor.id,
          businessName: settlement.vendor.businessName,
          gstNumber: settlement.vendor.gstNumber,
        },
        lineItems,
      },
    });
  })
);

// ============================================================================
// 33.4  SETTLEMENT STATEMENT — GET /settlements/:id/statement
// ============================================================================

/**
 * GET /settlements/:id/statement?format=json|pdf
 * A formal settlement statement: vendor + period header, the revenue /
 * commission / GST / TDS / net summary, the per-booking line items, and the
 * payout details (Requirement 13.5).
 *
 * JSON is fully supported. PDF is a documented DEFERRED stub (501) pending a
 * PDF rendering dependency — the JSON contract is the data source a renderer
 * would consume, so only the rendering step remains.
 */
router.get(
  "/:id/statement",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validateRequest({
    params: settlementIdParamSchema,
    query: settlementDocumentQuerySchema,
  }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { format } = req.query as unknown as { format: "json" | "pdf" };
    const settlement = await loadSettlementForCaller(req, String(req.params.id));
    const lineItems = await getReleaseLineItems(prisma, settlement.transactions);

    const bank = settlement.bankDetails as Record<string, unknown> | null;
    const periodFrom =
      bank && typeof bank.periodStart === "string"
        ? new Date(bank.periodStart)
        : null;
    const periodTo =
      bank && typeof bank.periodEnd === "string"
        ? new Date(bank.periodEnd)
        : settlement.createdAt;

    const statement: SettlementStatement = {
      documentType: "SETTLEMENT_STATEMENT",
      settlementId: settlement.id,
      status: settlement.status,
      vendor: {
        id: settlement.vendor.id,
        businessName: settlement.vendor.businessName,
        gstNumber: settlement.vendor.gstNumber,
      },
      period: { from: periodFrom, to: periodTo },
      summary: {
        totalRevenue: roundMoney(Number(settlement.amount)),
        totalCommission: roundMoney(Number(settlement.commissionAmount)),
        gstOnCommission: roundMoney(Number(settlement.gstAmount)),
        gstRatePercent: GST_RATE * 100,
        tdsWithheld: roundMoney(Number(settlement.tdsAmount)),
        tdsRatePercent: TDS_RATE * 100,
        netPayable: roundMoney(Number(settlement.netAmount)),
        bookingCount: settlement.bookings.length,
        releaseCount: settlement.transactions.length,
      },
      lineItems,
      payout: {
        bankAccount: maskBankDetails(settlement.bankDetails),
        transferReference: settlement.transferReference,
        transferredAt: settlement.transferredAt,
      },
      generatedAt: new Date(),
    };

    if (format === "pdf") {
      // PDF EXPORT — DEFERRED STUB (see escrow transactions export for rationale).
      res.status(501).json({
        success: false,
        message:
          "PDF statements are not yet available. Use format=json for now. " +
          "(PDF rendering will be enabled in a follow-up once a PDF dependency " +
          "is added; the JSON statement is the exact data contract.)",
      });
      return;
    }

    res.json({ success: true, data: statement });
  })
);

// ============================================================================
// 33.4  TDS CERTIFICATE — GET /settlements/:id/tds-certificate
// ============================================================================

/**
 * GET /settlements/:id/tds-certificate?format=json|pdf
 * A TDS certificate evidencing the tax withheld on the platform commission for
 * the settlement (Requirement 13.5). JSON is fully supported; PDF (the
 * stamped Form-16A-style document) is a documented deferred stub.
 */
router.get(
  "/:id/tds-certificate",
  authenticate,
  authorize("VENDOR", "ADMIN", "SUB_ADMIN"),
  validateRequest({
    params: settlementIdParamSchema,
    query: settlementDocumentQuerySchema,
  }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { format } = req.query as unknown as { format: "json" | "pdf" };
    const settlement = await loadSettlementForCaller(req, String(req.params.id));

    const tdsAmount = roundMoney(Number(settlement.tdsAmount));
    if (!(tdsAmount > 0)) {
      throw new BadRequestError(
        "No TDS was withheld for this settlement, so no certificate is available."
      );
    }

    const certificate: TdsCertificate = {
      documentType: "TDS_CERTIFICATE",
      settlementId: settlement.id,
      financialYear: indianFinancialYear(settlement.createdAt),
      vendor: {
        id: settlement.vendor.id,
        businessName: settlement.vendor.businessName,
        pan: settlement.vendor.panNumber ?? null,
        gstNumber: settlement.vendor.gstNumber,
      },
      deductor: {
        name: process.env.PLATFORM_LEGAL_NAME || "Apna Demand",
        // The platform's TAN (Tax Deduction Account Number). Sourced from env in
        // production; a placeholder is used until configured.
        tan: process.env.PLATFORM_TAN || "TAN-NOT-CONFIGURED",
      },
      commissionBaseAmount: roundMoney(Number(settlement.commissionAmount)),
      tdsRatePercent: TDS_RATE * 100,
      tdsAmount,
      section: "194-O / 194-H (commission)",
      issuedAt: new Date(),
    };

    if (format === "pdf") {
      res.status(501).json({
        success: false,
        message:
          "PDF TDS certificates are not yet available. Use format=json for now. " +
          "(PDF rendering will be enabled in a follow-up once a PDF dependency " +
          "is added; the JSON certificate is the exact data contract.)",
      });
      return;
    }

    res.json({ success: true, data: certificate });
  })
);

// ============================================================================
// 33.3  PROCESS SETTLEMENT — PUT /admin/settlements/:id/process
// ============================================================================

/**
 * PUT /admin/settlements/:id/process
 * Admin approves and processes a PENDING settlement:
 *   1. Move it to PROCESSING and DEBIT the net payable from the vendor's escrow
 *      wallet (a COMPLETED WITHDRAWAL ledger entry), atomically.
 *   2. Initiate the bank transfer — RazorpayX/similar when configured, a
 *      graceful SIMULATED transfer otherwise, or skip the automated transfer
 *      when an admin supplies a manual `transferReference`.
 *   3. On success → COMPLETED (store transferReference + transferredAt, notify
 *      the vendor). On transfer failure → reverse the debit and mark FAILED.
 * Restricted to admins (MANAGE_ESCROW).
 */
adminSettlements.put(
  "/:id/process",
  authenticate,
  requirePermission(Permission.MANAGE_ESCROW),
  validateRequest({ params: settlementIdParamSchema }),
  validate(processSettlementSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const { transferReference } = req.body as { transferReference?: string };

    const existing = await prisma.settlement.findUnique({
      where: { id },
      include: { vendor: { select: { id: true, userId: true } } },
    });
    if (!existing) throw new NotFoundError("Settlement not found");
    if (existing.status !== "PENDING") {
      throw new ConflictError(
        `Only PENDING settlements can be processed (current status: ${existing.status}).`
      );
    }

    const netAmount = roundMoney(Number(existing.netAmount));
    const bank = ensureValidBankDetails(existing.bankDetails);

    // 1) Atomically debit the wallet + record the WITHDRAWAL and move to
    //    PROCESSING. Guard that the available balance still covers the payout.
    const debit = await prisma.$transaction(async (tx) => {
      const wallet = await getOrCreateVendorWallet(tx, existing.vendorId);
      const available = Math.max(
        0,
        roundMoney(Number(wallet.balance) - Number(wallet.lockedBalance))
      );
      if (netAmount > available + 1e-6) {
        throw new ConflictError(
          `Net payable (₹${netAmount.toFixed(2)}) exceeds the vendor's available ` +
            `balance (₹${available.toFixed(2)}).`
        );
      }

      const updatedWallet = await tx.escrowWallet.update({
        where: { id: wallet.id },
        data: { balance: { decrement: netAmount } },
      });

      const withdrawal = await tx.escrowTransaction.create({
        data: {
          walletId: wallet.id,
          transactionType: "WITHDRAWAL",
          amount: netAmount,
          status: "COMPLETED",
          fromParty: "ESCROW",
          toParty: `BANK:${bank.accountHolder}`,
          description: `Settlement payout ${existing.id}`,
          metadata: {
            settlementId: existing.id,
            netAmount,
            actorUserId: req.user!.id,
          },
          completedAt: new Date(),
        },
      });

      await tx.settlement.update({
        where: { id: existing.id },
        data: { status: "PROCESSING" },
      });

      return {
        withdrawalId: withdrawal.id,
        availableAfter: Math.max(
          0,
          roundMoney(
            Number(updatedWallet.balance) - Number(updatedWallet.lockedBalance)
          )
        ),
      };
    });

    // 2) Attempt the bank transfer OUTSIDE the DB transaction (external I/O).
    let reference = transferReference ?? null;
    let transferStatus = transferReference ? "MANUAL" : null;
    let issued = !!transferReference;
    let transferError: string | null = null;

    if (!transferReference) {
      try {
        const transfer = await initiateVendorBankTransfer({
          settlementId: existing.id,
          vendorId: existing.vendorId,
          amount: netAmount,
          bankDetails: bank,
          notes: { settlementId: existing.id },
        });
        reference = transfer.reference;
        transferStatus = transfer.status;
        issued = transfer.issued;
      } catch (err) {
        transferError = err instanceof Error ? err.message : String(err);
        logger.error("Bank transfer failed during settlement processing", {
          settlementId: existing.id,
          netAmount,
          error: transferError,
        });
      }
    }

    // 3a) Transfer failed → reverse the debit and mark the settlement FAILED.
    if (transferError) {
      await prisma.$transaction(async (tx) => {
        const wallet = await getOrCreateVendorWallet(tx, existing.vendorId);
        await tx.escrowWallet.update({
          where: { id: wallet.id },
          data: { balance: { increment: netAmount } },
        });
        await tx.escrowTransaction.update({
          where: { id: debit.withdrawalId },
          data: {
            status: "FAILED",
            description: `Settlement payout ${existing.id} (reversed: transfer failed)`,
          },
        });
        await tx.settlement.update({
          where: { id: existing.id },
          data: { status: "FAILED" },
        });
        await tx.notification.create({
          data: {
            userId: existing.vendor.userId,
            type: "SETTLEMENT_FAILED",
            title: "Settlement failed",
            message: `Your settlement payout of ₹${netAmount.toFixed(
              2
            )} could not be completed. The amount has been returned to your wallet.`,
            data: { settlementId: existing.id, error: transferError },
            channels: ["IN_APP"],
          },
        });
      });

      throw new BadRequestError(
        `Bank transfer failed; the payout was reversed to the vendor wallet. ${transferError}`
      );
    }

    // 3b) Transfer succeeded (or simulated / manual) → finalise as COMPLETED.
    const completed = await prisma.$transaction(async (tx) => {
      const settlement = await tx.settlement.update({
        where: { id: existing.id },
        data: {
          status: "COMPLETED",
          transferReference: reference,
          transferredAt: new Date(),
        },
      });

      await tx.notification.create({
        data: {
          userId: existing.vendor.userId,
          type: "SETTLEMENT_COMPLETED",
          title: "Settlement processed",
          message: `Your settlement payout of ₹${netAmount.toFixed(
            2
          )} has been processed${
            issued ? "" : " (recorded; bank transfer pending reconciliation)"
          }. Reference: ${reference}.`,
          data: {
            settlementId: existing.id,
            netAmount,
            transferReference: reference,
          },
          channels: ["IN_APP"],
        },
      });

      return settlement;
    });

    res.json({
      success: true,
      message: issued
        ? "Settlement processed and bank transfer initiated"
        : transferStatus === "MANUAL"
          ? "Settlement processed with a manually-recorded transfer"
          : "Settlement processed (simulated transfer — payout reconciled out-of-band)",
      data: {
        ...toSettlementView(completed),
        transfer: {
          issued,
          status: transferStatus,
          reference,
          configured: isBankTransferConfigured(),
        },
        walletAvailableBalance: debit.availableAfter,
      },
    });
  })
);

// ============================================================================
// 33.2  REJECT SETTLEMENT — PUT /admin/settlements/:id/reject
// ============================================================================

/**
 * PUT /admin/settlements/:id/reject
 * Admin rejects a PENDING settlement. No wallet debit ever occurred, so the
 * settlement is simply marked FAILED and the underlying releases become
 * eligible for a future settlement again (FAILED settlements do not reserve
 * their releases). The vendor is notified with the reason.
 */
adminSettlements.put(
  "/:id/reject",
  authenticate,
  requirePermission(Permission.MANAGE_ESCROW),
  validateRequest({ params: settlementIdParamSchema }),
  validate(rejectSettlementSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const { reason } = req.body as { reason: string };

    const existing = await prisma.settlement.findUnique({
      where: { id },
      include: { vendor: { select: { userId: true } } },
    });
    if (!existing) throw new NotFoundError("Settlement not found");
    if (existing.status !== "PENDING") {
      throw new ConflictError(
        `Only PENDING settlements can be rejected (current status: ${existing.status}).`
      );
    }

    const settlement = await prisma.$transaction(async (tx) => {
      const updated = await tx.settlement.update({
        where: { id },
        data: {
          status: "FAILED",
          bankDetails: {
            ...((existing.bankDetails as Record<string, unknown> | null) ?? {}),
            rejectionReason: reason,
            rejectedBy: req.user!.id,
            rejectedAt: new Date().toISOString(),
          } as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.notification.create({
        data: {
          userId: existing.vendor.userId,
          type: "SETTLEMENT_REJECTED",
          title: "Settlement request rejected",
          message: `Your settlement request was rejected: ${reason}. The funds remain in your wallet and can be requested again.`,
          data: { settlementId: id, reason },
          channels: ["IN_APP"],
        },
      });

      return updated;
    });

    res.json({
      success: true,
      message: "Settlement request rejected",
      data: toSettlementView(settlement),
    });
  })
);

export { adminSettlements };
export default router;
