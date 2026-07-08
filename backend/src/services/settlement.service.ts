/**
 * ============================================================================
 * VENDOR SETTLEMENT SERVICE  (Phase 33 — Requirements 13.1 – 13.5)
 * ============================================================================
 *
 * A "settlement" pays a vendor their accumulated NET earnings (the money that
 * has already been RELEASED from escrow against completed/delivered bookings)
 * out to their bank account. This module owns the settlement domain logic:
 *
 *   • Calculation        — computeSettlementForPeriod   (Task 33.1 / 13.1-13.2)
 *   • Request lifecycle   — createSettlementRequest      (Task 33.2 / 13.3)
 *   • Processing/transfer — processSettlement helpers     (Task 33.3 / 13.4)
 *   • Statements / TDS    — buildSettlementStatement, ... (Task 33.4 / 13.5)
 *
 * ----------------------------------------------------------------------------
 * WHERE THE MONEY COMES FROM  (canonical model)
 * ----------------------------------------------------------------------------
 * When a milestone is delivered, `escrow.service.releaseMilestoneToVendor`
 * moves funds out of the locked pool and credits the vendor's *available*
 * (withdrawable) balance with the NET payout (gross − commission − GST − TDS).
 * Each such RELEASE writes an immutable `EscrowTransaction` whose metadata
 * carries the full breakdown:
 *
 *   { grossAmount, commissionAmount, gstAmount, tdsAmount, netToVendor, ... }
 *
 * A settlement therefore AGGREGATES the vendor's RELEASE ledger entries for the
 * settlement period (i.e. the completed bookings whose funds were released) and
 * reports:
 *
 *   totalRevenue   = Σ grossAmount      (gross value of the completed bookings)
 *   totalCommission= Σ commissionAmount (platform commission deducted)
 *   tdsAmount      = Σ tdsAmount        (TDS withheld — 1% of commission)
 *   gstAmount      = Σ gstAmount        (GST on commission — 18%)
 *   netAmount      = Σ netToVendor      (the amount actually payable to bank)
 *
 * The net payable is drawn from the vendor's *available* escrow balance when
 * the settlement is processed (a WITHDRAWAL ledger entry + balance decrement).
 *
 * Releases already attached to a non-FAILED settlement are EXCLUDED so a given
 * payout can never be settled twice. FAILED / rejected settlements free their
 * releases for inclusion in a future settlement.
 * ============================================================================
 */

import { Prisma, PrismaClient } from "@prisma/client";
import { config } from "../config";
import { logger } from "../utils/logger";
import { roundMoney, TDS_RATE, GST_RATE } from "./escrow.service";

/** Minimal Prisma client surface this service needs (real client or a tx). */
type PrismaLike = Prisma.TransactionClient | PrismaClient;

/** Settlement statuses that "reserve" their underlying releases. */
const ACTIVE_SETTLEMENT_STATUSES: Prisma.EnumSettlementStatusFilter["in"] = [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
];

// ============================================================================
// 33.1  SETTLEMENT CALCULATION  (Requirements 13.1 / 13.2)
// ============================================================================

export interface SettlementLineItem {
  /** The originating RELEASE escrow-transaction id. */
  transactionId: string;
  /** The booking the released funds belong to. */
  bookingId: string | null;
  /** Human-friendly booking number, when resolvable. */
  bookingNumber?: string | null;
  /** Gross value released for the booking/milestone. */
  grossAmount: number;
  /** Platform commission deducted. */
  commissionAmount: number;
  /** GST charged on the commission. */
  gstAmount: number;
  /** TDS withheld. */
  tdsAmount: number;
  /** Net amount credited to the vendor (payable). */
  netAmount: number;
  /** When the release happened. */
  releasedAt: Date;
}

export interface SettlementComputation {
  vendorId: string;
  periodStart: Date | null;
  periodEnd: Date;
  /** Number of release entries (≈ completed-booking milestones) aggregated. */
  releaseCount: number;
  /** Unique bookings represented in this settlement. */
  bookingIds: string[];
  /** The release transaction ids consumed by this settlement. */
  transactionIds: string[];
  /** Σ grossAmount — gross revenue of the settled bookings. */
  totalRevenue: number;
  /** Σ commissionAmount — total platform commission deducted. */
  totalCommission: number;
  /** Σ tdsAmount — total TDS withheld (1% of commission). */
  tdsAmount: number;
  /** Σ gstAmount — total GST on commission (18%). */
  gstAmount: number;
  /** Σ netToVendor — net amount payable to the vendor's bank. */
  netAmount: number;
  /** Per-booking/milestone breakdown for statements. */
  lineItems: SettlementLineItem[];
}

/** Safely pull a numeric field out of an EscrowTransaction.metadata blob. */
function metaNumber(
  metadata: Prisma.JsonValue | null,
  key: string,
  fallback: number
): number {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const v = (metadata as Record<string, unknown>)[key];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) {
      return Number(v);
    }
  }
  return fallback;
}

/**
 * Resolve the set of RELEASE escrow-transaction ids that are ALREADY attached
 * to a non-FAILED settlement for this vendor, so they are not settled twice.
 */
async function getAlreadySettledTransactionIds(
  tx: PrismaLike,
  vendorId: string
): Promise<Set<string>> {
  const prior = await tx.settlement.findMany({
    where: { vendorId, status: { in: ACTIVE_SETTLEMENT_STATUSES } },
    select: { transactions: true },
  });
  const consumed = new Set<string>();
  for (const s of prior) {
    for (const id of s.transactions) consumed.add(id);
  }
  return consumed;
}

/**
 * Aggregate a vendor's settle-able RELEASE ledger entries for a period into a
 * full settlement breakdown (Requirement 13.1 / 13.2). Pure aggregation — does
 * NOT mutate any state; safe to call for both the live request and a preview.
 *
 * The TDS / GST totals are taken from each release's recorded breakdown (so a
 * settlement always reconciles exactly with the escrow ledger). Where a legacy
 * release predates the metadata, TDS/GST are reconstructed from the commission
 * using the canonical rates as a defensive fallback.
 */
export async function computeSettlementForPeriod(
  tx: PrismaLike,
  params: {
    vendorId: string;
    periodStart?: Date | null;
    periodEnd?: Date | null;
  }
): Promise<SettlementComputation> {
  const periodEnd = params.periodEnd ?? new Date();
  const periodStart = params.periodStart ?? null;

  // The vendor's escrow wallet holds (and the ledger records) all releases.
  const wallet = await tx.escrowWallet.findUnique({
    where: { vendorId: params.vendorId },
    select: { id: true },
  });

  const empty: SettlementComputation = {
    vendorId: params.vendorId,
    periodStart,
    periodEnd,
    releaseCount: 0,
    bookingIds: [],
    transactionIds: [],
    totalRevenue: 0,
    totalCommission: 0,
    tdsAmount: 0,
    gstAmount: 0,
    netAmount: 0,
    lineItems: [],
  };

  if (!wallet) return empty;

  const createdAt: Prisma.DateTimeFilter = { lte: periodEnd };
  if (periodStart) createdAt.gte = periodStart;

  const releases = await tx.escrowTransaction.findMany({
    where: {
      walletId: wallet.id,
      transactionType: "RELEASE",
      status: "COMPLETED",
      createdAt,
    },
    orderBy: { createdAt: "asc" },
    include: {
      booking: { select: { bookingNumber: true } },
    },
  });

  if (releases.length === 0) return empty;

  const alreadySettled = await getAlreadySettledTransactionIds(
    tx,
    params.vendorId
  );

  let totalRevenue = 0;
  let totalCommission = 0;
  let tdsAmount = 0;
  let gstAmount = 0;
  let netAmount = 0;
  const bookingIds = new Set<string>();
  const transactionIds: string[] = [];
  const lineItems: SettlementLineItem[] = [];

  for (const r of releases) {
    if (alreadySettled.has(r.id)) continue;

    const net = metaNumber(r.metadata, "netToVendor", Number(r.amount));
    const gross = metaNumber(r.metadata, "grossAmount", net);
    const commission = metaNumber(r.metadata, "commissionAmount", 0);
    // Prefer the recorded GST/TDS; reconstruct from commission if absent.
    const gst = metaNumber(
      r.metadata,
      "gstAmount",
      roundMoney(commission * GST_RATE)
    );
    const tds = metaNumber(
      r.metadata,
      "tdsAmount",
      roundMoney(commission * TDS_RATE)
    );

    totalRevenue = roundMoney(totalRevenue + gross);
    totalCommission = roundMoney(totalCommission + commission);
    gstAmount = roundMoney(gstAmount + gst);
    tdsAmount = roundMoney(tdsAmount + tds);
    netAmount = roundMoney(netAmount + net);

    if (r.bookingId) bookingIds.add(r.bookingId);
    transactionIds.push(r.id);

    lineItems.push({
      transactionId: r.id,
      bookingId: r.bookingId,
      bookingNumber: r.booking?.bookingNumber ?? null,
      grossAmount: roundMoney(gross),
      commissionAmount: roundMoney(commission),
      gstAmount: roundMoney(gst),
      tdsAmount: roundMoney(tds),
      netAmount: roundMoney(net),
      releasedAt: r.completedAt ?? r.createdAt,
    });
  }

  return {
    vendorId: params.vendorId,
    periodStart,
    periodEnd,
    releaseCount: transactionIds.length,
    bookingIds: Array.from(bookingIds),
    transactionIds,
    totalRevenue,
    totalCommission,
    tdsAmount,
    gstAmount,
    netAmount,
    lineItems,
  };
}

/**
 * Rebuild the per-booking line items for an EXISTING settlement from its stored
 * RELEASE transaction ids (used by the detail / statement endpoints). Reads the
 * immutable ledger so the breakdown always reconciles with what was recorded.
 */
export async function getReleaseLineItems(
  tx: PrismaLike,
  transactionIds: string[]
): Promise<SettlementLineItem[]> {
  if (transactionIds.length === 0) return [];

  const releases = await tx.escrowTransaction.findMany({
    where: { id: { in: transactionIds } },
    orderBy: { createdAt: "asc" },
    include: { booking: { select: { bookingNumber: true } } },
  });

  return releases.map((r) => {
    const net = metaNumber(r.metadata, "netToVendor", Number(r.amount));
    const gross = metaNumber(r.metadata, "grossAmount", net);
    const commission = metaNumber(r.metadata, "commissionAmount", 0);
    const gst = metaNumber(
      r.metadata,
      "gstAmount",
      roundMoney(commission * GST_RATE)
    );
    const tds = metaNumber(
      r.metadata,
      "tdsAmount",
      roundMoney(commission * TDS_RATE)
    );
    return {
      transactionId: r.id,
      bookingId: r.bookingId,
      bookingNumber: r.booking?.bookingNumber ?? null,
      grossAmount: roundMoney(gross),
      commissionAmount: roundMoney(commission),
      gstAmount: roundMoney(gst),
      tdsAmount: roundMoney(tds),
      netAmount: roundMoney(net),
      releasedAt: r.completedAt ?? r.createdAt,
    };
  });
}

// ============================================================================
// 33.3  BANK TRANSFER (RazorpayX / similar)  —  GRACEFUL STUB
// ============================================================================

export interface BankTransferParams {
  settlementId: string;
  vendorId: string;
  /** Net amount to pay out, in rupees. */
  amount: number;
  bankDetails: {
    accountNumber: string;
    ifsc: string;
    accountHolder: string;
    bankName?: string;
  };
  /** Optional reconciliation notes echoed onto the transfer. */
  notes?: Record<string, string | number>;
}

export interface BankTransferResult {
  /** Whether a REAL payout was issued via the provider (false = simulated). */
  issued: boolean;
  /** The provider/internal transfer reference recorded on the settlement. */
  reference: string;
  /** Provider transfer status (e.g. "processing", "SIMULATED"). */
  status: string;
  /** Which provider handled (or simulated) the transfer. */
  provider: "RAZORPAYX" | "SIMULATED";
}

/** Whether RazorpayX payout credentials are configured. */
export function isBankTransferConfigured(): boolean {
  return Boolean(
    config.razorpayX.accountNumber &&
      config.razorpayX.keyId &&
      config.razorpayX.keySecret
  );
}

/**
 * Initiate a bank transfer of the vendor's net settlement amount.
 *
 * REAL INTEGRATION (when RazorpayX is configured) — the remaining wiring is a
 * single call to the RazorpayX Payouts API:
 *   POST https://api.razorpay.com/v1/payouts
 *     account_number : config.razorpayX.accountNumber  (source virtual account)
 *     fund_account    : { bank_account: { name, ifsc, account_number } }
 *     amount          : rupeesToPaise(amount)
 *     currency        : "INR"
 *     mode            : config.razorpayX.mode  (IMPS | NEFT | RTGS)
 *     purpose         : "payout"
 *   → returns a payout id used as the transfer reference; the terminal
 *     `payout.processed` / `payout.reversed` webhook then flips the settlement
 *     to COMPLETED / FAILED.
 *
 * GRACEFUL FALLBACK (default / dev / staging) — when payouts are NOT
 * configured we DO NOT throw. We return a deterministic *simulated* reference
 * so the settlement workflow completes end-to-end. The escrow ledger (the
 * WITHDRAWAL entry) remains the source of truth and the bank leg is reconciled
 * out-of-band. This mirrors the gateway-refund stub in payment.service.ts.
 */
export async function initiateVendorBankTransfer(
  params: BankTransferParams
): Promise<BankTransferResult> {
  const amount = roundMoney(params.amount);
  if (!(amount > 0)) {
    throw new Error("Bank transfer amount must be greater than zero");
  }

  if (!isBankTransferConfigured()) {
    // ---------------------------------------------------------------------
    // SIMULATED TRANSFER — payouts not configured.
    // ---------------------------------------------------------------------
    const reference = `SIM-XFER-${params.settlementId.slice(0, 8)}-${Date.now()}`;
    logger.warn(
      "Bank payout not configured — recording a SIMULATED transfer for settlement",
      { settlementId: params.settlementId, vendorId: params.vendorId, amount }
    );
    return {
      issued: false,
      reference,
      status: "SIMULATED",
      provider: "SIMULATED",
    };
  }

  // -----------------------------------------------------------------------
  // REAL PAYOUT PATH — credentials present.
  // -----------------------------------------------------------------------
  // The RazorpayX Payouts API is intentionally not invoked here to avoid an
  // un-reviewed external money-movement call and an extra runtime dependency.
  // The integration point is documented above; until it is wired we surface a
  // clear, catchable error so the caller marks the settlement FAILED (instead
  // of silently claiming a payout that never happened).
  throw new Error(
    "RazorpayX payout integration is configured but not yet wired. " +
      "Provide a manual transferReference to record an out-of-band payout, " +
      "or complete the RazorpayX Payouts API integration in " +
      "initiateVendorBankTransfer()."
  );
}

// ============================================================================
// 33.4  STATEMENTS & TDS CERTIFICATES  (Requirement 13.5)
// ============================================================================

export interface SettlementRecordView {
  id: string;
  vendorId: string;
  amount: number;
  commissionAmount: number;
  tdsAmount: number;
  gstAmount: number;
  netAmount: number;
  bookings: string[];
  transactions: string[];
  status: string;
  bankDetails: unknown;
  transferReference: string | null;
  transferredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Shape a raw Prisma settlement row into a numeric, API-friendly view. */
export function toSettlementView(s: {
  id: string;
  vendorId: string;
  amount: Prisma.Decimal | number;
  commissionAmount: Prisma.Decimal | number;
  tdsAmount: Prisma.Decimal | number;
  gstAmount: Prisma.Decimal | number;
  netAmount: Prisma.Decimal | number;
  bookings: string[];
  transactions: string[];
  status: string;
  bankDetails: Prisma.JsonValue;
  transferReference: string | null;
  transferredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): SettlementRecordView {
  return {
    id: s.id,
    vendorId: s.vendorId,
    amount: roundMoney(Number(s.amount)),
    commissionAmount: roundMoney(Number(s.commissionAmount)),
    tdsAmount: roundMoney(Number(s.tdsAmount)),
    gstAmount: roundMoney(Number(s.gstAmount)),
    netAmount: roundMoney(Number(s.netAmount)),
    bookings: s.bookings,
    transactions: s.transactions,
    status: s.status,
    bankDetails: maskBankDetails(s.bankDetails),
    transferReference: s.transferReference,
    transferredAt: s.transferredAt,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

/**
 * Mask a stored bank-account number for display (PII minimisation): keep only
 * the last 4 digits. The full number is never returned by the API.
 */
export function maskBankDetails(details: Prisma.JsonValue): unknown {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return details;
  }
  const d = { ...(details as Record<string, unknown>) };
  const acc = d.accountNumber;
  if (typeof acc === "string" && acc.length > 4) {
    d.accountNumber = `${"X".repeat(acc.length - 4)}${acc.slice(-4)}`;
  }
  return d;
}

export interface SettlementStatement {
  documentType: "SETTLEMENT_STATEMENT";
  settlementId: string;
  status: string;
  vendor: { id: string; businessName: string; gstNumber: string | null };
  period: { from: Date | null; to: Date };
  summary: {
    totalRevenue: number;
    totalCommission: number;
    gstOnCommission: number;
    gstRatePercent: number;
    tdsWithheld: number;
    tdsRatePercent: number;
    netPayable: number;
    bookingCount: number;
    releaseCount: number;
  };
  lineItems: SettlementLineItem[];
  payout: {
    bankAccount: unknown;
    transferReference: string | null;
    transferredAt: Date | null;
  };
  generatedAt: Date;
}

export interface TdsCertificate {
  documentType: "TDS_CERTIFICATE";
  settlementId: string;
  financialYear: string;
  vendor: {
    id: string;
    businessName: string;
    pan: string | null;
    gstNumber: string | null;
  };
  deductor: { name: string; tan: string };
  commissionBaseAmount: number;
  tdsRatePercent: number;
  tdsAmount: number;
  section: string;
  issuedAt: Date;
}

/**
 * Derive the Indian financial year (Apr 1 – Mar 31) label for a date, e.g.
 * "2025-26" for any date between 2025-04-01 and 2026-03-31.
 */
export function indianFinancialYear(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 = Jan
  const startYear = month >= 3 ? year : year - 1; // Apr (month 3) onwards
  const endYear = (startYear + 1) % 100;
  return `${startYear}-${String(endYear).padStart(2, "0")}`;
}
