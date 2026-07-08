/**
 * ============================================================================
 * ESCROW WALLET SERVICE  (Phase 12 — Requirement 12.x / 13.1)
 * ============================================================================
 *
 * The platform holds customer payments in escrow against a booking until the
 * service is delivered, at which point funds are released to the vendor (less
 * commission, GST on commission, and TDS). This module owns the complete
 * escrow lifecycle:
 *
 *   • Wallet provisioning      — getOrCreate{User,Vendor}Wallet (Task 31.1)
 *   • Deposit / lock funds     — depositToEscrow                 (Task 31.2)
 *   • Release to vendor        — releaseMilestoneToVendor        (Task 31.3)
 *   • Auto-release scheduling  — see jobs/escrowAutoRelease.job  (Task 31.4)
 *   • Refund to customer       — refundFromEscrow                (Task 31.5)
 *   • Reporting helpers        — see routes/escrow.ts            (Task 32)
 *
 * ----------------------------------------------------------------------------
 * BALANCE MODEL  (canonical — matches design.md "available_balance" column)
 * ----------------------------------------------------------------------------
 *  - `balance`          : TOTAL funds currently held in the wallet
 *                         (locked-but-undelivered + free-to-withdraw).
 *  - `lockedBalance`    : the portion locked/held against undelivered bookings.
 *  - `availableBalance` : DERIVED = balance − lockedBalance. The withdrawable
 *                         (settle-able) amount. It is computed on read (the
 *                         database stores only `balance` and `lockedBalance`).
 *
 *  Lifecycle effect on a VENDOR wallet (amount M for one milestone):
 *    deposit  : balance += M ; lockedBalance += M     → available unchanged
 *    release  : lockedBalance −= M ; balance −= (commission + gst + tds)
 *               → available increases by the vendor's NET payout
 *    refund   : lockedBalance −= R ; balance −= R      → available unchanged
 *
 *  Invariants preserved by every mutation below:
 *    balance >= 0 , lockedBalance >= 0 , lockedBalance <= balance
 *
 * ----------------------------------------------------------------------------
 * ATOMICITY
 * ----------------------------------------------------------------------------
 * Every balance mutation is paired with its ledger `EscrowTransaction` inside
 * the SAME Prisma transaction (`tx`) so the wallet balances can NEVER drift
 * from the immutable transaction ledger. Callers that already own a
 * transaction pass it through; the convenience wrappers open one for callers
 * that do not.
 *
 * Amounts are in rupees (major units), matching the rest of the domain, and
 * are rounded to 2 decimal places (paise precision) at every step.
 * ============================================================================
 */

import { Prisma, PrismaClient } from "@prisma/client";

/** Minimal Prisma client surface this service needs (real client or a tx). */
export type PrismaLike = Prisma.TransactionClient | PrismaClient;

// ============================================================================
// TAX / COMMISSION CONSTANTS
// ============================================================================

/**
 * TDS (Tax Deducted at Source) rate applied when releasing funds to a vendor.
 * Per the platform's tax policy (Task 31.3) this is 1% computed on the PLATFORM
 * COMMISSION for vendors that do not hold a TDS exemption.
 *
 * NOTE: Indian e-commerce operators may alternatively be required to deduct TDS
 * under section 194-O on the GROSS payout. The base is centralised in
 * `computeCommissionBreakdown` and can be switched by changing `TDS_BASE`.
 */
export const TDS_RATE = 0.01; // 1%

/**
 * GST rate charged on the PLATFORM COMMISSION (the platform's taxable service
 * fee). Defaults to 18% as per current GST slabs for such services.
 */
export const GST_RATE = 0.18; // 18%

/**
 * The base on which TDS is computed. The platform policy (per task brief) uses
 * the commission as the base; switch to "GROSS" to compute TDS on the gross
 * milestone payout (section 194-O style) without touching call sites.
 */
const TDS_BASE: "COMMISSION" | "GROSS" = "COMMISSION";

/**
 * Fallback commission percentage used ONLY when no matching `CommissionRule`
 * is configured for a booking's category / service type. Kept conservative.
 */
export const DEFAULT_COMMISSION_PERCENTAGE = 10; // 10%

/** Round a rupee amount to 2 decimal places (paise precision). */
export function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

// ============================================================================
// WALLET PROVISIONING  (Task 31.1)
// ============================================================================

/**
 * Resolve (or lazily create) a VENDOR's escrow wallet within a transaction.
 * Vendors normally get a wallet on approval; this is a defensive fallback so
 * deposits/releases never fail on a missing wallet.
 */
export async function getOrCreateVendorWallet(
  tx: PrismaLike,
  vendorId: string,
  currency = "INR"
) {
  const existing = await tx.escrowWallet.findUnique({ where: { vendorId } });
  if (existing) return existing;
  return tx.escrowWallet.create({
    data: { vendorId, balance: 0, lockedBalance: 0, currency },
  });
}

/**
 * Resolve (or lazily create) a USER's escrow wallet within a transaction.
 * Users get a wallet on registration; this is a defensive fallback (e.g. for
 * accounts created before wallets were provisioned, or via data import).
 */
export async function getOrCreateUserWallet(
  tx: PrismaLike,
  userId: string,
  currency = "INR"
) {
  const existing = await tx.escrowWallet.findUnique({ where: { userId } });
  if (existing) return existing;
  return tx.escrowWallet.create({
    data: { userId, balance: 0, lockedBalance: 0, currency },
  });
}

/**
 * Shape a raw wallet row into an API-friendly view that includes the DERIVED
 * `availableBalance` (= balance − lockedBalance). Used by GET /escrow/wallet.
 */
export interface WalletView {
  id: string;
  userId: string | null;
  vendorId: string | null;
  ownerType: "USER" | "VENDOR";
  currency: string;
  balance: number;
  lockedBalance: number;
  availableBalance: number;
  createdAt: Date;
  updatedAt: Date;
}

export function toWalletView(wallet: {
  id: string;
  userId: string | null;
  vendorId: string | null;
  currency: string;
  balance: Prisma.Decimal | number;
  lockedBalance: Prisma.Decimal | number;
  createdAt: Date;
  updatedAt: Date;
}): WalletView {
  const balance = roundMoney(Number(wallet.balance));
  const lockedBalance = roundMoney(Number(wallet.lockedBalance));
  return {
    id: wallet.id,
    userId: wallet.userId,
    vendorId: wallet.vendorId,
    ownerType: wallet.vendorId ? "VENDOR" : "USER",
    currency: wallet.currency,
    balance,
    lockedBalance,
    // DERIVED: the withdrawable portion. Clamped at 0 to defend against any
    // rounding drift (the invariant lockedBalance <= balance should hold).
    availableBalance: Math.max(0, roundMoney(balance - lockedBalance)),
    createdAt: wallet.createdAt,
    updatedAt: wallet.updatedAt,
  };
}

// ============================================================================
// DEPOSIT / LOCK FUNDS  (Task 31.2)
// ============================================================================

export interface EscrowDepositParams {
  /** Vendor whose escrow wallet receives the held funds. */
  vendorId: string;
  /** Amount collected from the customer, in rupees. */
  amount: number;
  /** Booking the funds are held against. */
  bookingId: string;
  /** Originating payment record. */
  paymentId: string;
  /** Optional human-readable description for the ledger entry. */
  description?: string;
  /** Optional structured metadata (e.g. milestone id / step). */
  metadata?: Prisma.InputJsonValue;
}

export interface EscrowDepositResult {
  walletId: string;
  transactionId: string;
  lockedBalance: number;
  balance: number;
  availableBalance: number;
}

/**
 * Deposit collected milestone funds into the vendor's escrow wallet and LOCK
 * them against the booking, recording a COMPLETED `DEPOSIT` ledger entry.
 *
 * Balance effect (canonical model): balance += amount ; lockedBalance += amount
 * (the funds are now held — available balance is unchanged).
 *
 * MUST be called inside the same transaction as the payment/milestone update
 * that triggers it so the ledger can never drift from the payment state.
 */
export async function depositToEscrow(
  tx: PrismaLike,
  params: EscrowDepositParams
): Promise<EscrowDepositResult> {
  const amount = roundMoney(params.amount);
  if (!(amount > 0)) {
    throw new Error("Escrow deposit amount must be greater than zero");
  }

  const wallet = await getOrCreateVendorWallet(tx, params.vendorId);

  // Hold the funds: credited to the wallet total AND locked, so they are owed
  // to the vendor but not yet withdrawable until the booking is delivered.
  const updated = await tx.escrowWallet.update({
    where: { id: wallet.id },
    data: {
      balance: { increment: amount },
      lockedBalance: { increment: amount },
    },
  });

  const transaction = await tx.escrowTransaction.create({
    data: {
      walletId: wallet.id,
      bookingId: params.bookingId,
      paymentId: params.paymentId,
      transactionType: "DEPOSIT",
      amount,
      status: "COMPLETED",
      fromParty: "USER",
      toParty: "ESCROW",
      description: params.description ?? "Milestone payment held in escrow",
      metadata: params.metadata ?? Prisma.JsonNull,
      completedAt: new Date(),
    },
  });

  return {
    walletId: updated.id,
    transactionId: transaction.id,
    lockedBalance: roundMoney(Number(updated.lockedBalance)),
    balance: roundMoney(Number(updated.balance)),
    availableBalance: Math.max(
      0,
      roundMoney(Number(updated.balance) - Number(updated.lockedBalance))
    ),
  };
}

// ============================================================================
// COMMISSION / TDS / GST MATH  (Task 31.3 — Requirement 13.1)
// ============================================================================

export interface CommissionBreakdown {
  /** Gross amount being released (the milestone / settlement amount). */
  grossAmount: number;
  /** Commission percentage that was applied. */
  commissionPercentage: number;
  /** Platform commission = grossAmount × commissionPercentage%. */
  commissionAmount: number;
  /** GST charged on the commission = commissionAmount × GST_RATE. */
  gstAmount: number;
  /** TDS withheld (0 when the vendor is exempt). */
  tdsAmount: number;
  /** Whether TDS was waived because the vendor holds an exemption. */
  tdsExempt: boolean;
  /** Net amount transferred to the vendor's available balance. */
  netToVendor: number;
  /** Total amount the platform retains (commission + GST). */
  platformEarnings: number;
}

/**
 * Pure, deterministic commission/tax computation for a release. Centralises ALL
 * of the financial arithmetic so it is unit-testable and identical across the
 * milestone-release and auto-release paths.
 *
 * Worked example (gross ₹10,000 · commission 10% · GST 18% · TDS 1%, no exemption):
 *   commission = 10,000 × 10%        = ₹1,000.00
 *   gst        = 1,000  × 18%        =   ₹180.00   (GST on the commission)
 *   tds        = 1,000  × 1%         =    ₹10.00   (TDS on the commission base)
 *   netToVendor= 10,000 − 1,000 − 180 − 10        = ₹8,810.00
 *   platform   = commission + gst    = ₹1,180.00  (TDS is remitted to govt)
 */
export function computeCommissionBreakdown(params: {
  grossAmount: number;
  commissionPercentage: number;
  tdsExempt?: boolean;
}): CommissionBreakdown {
  const grossAmount = roundMoney(params.grossAmount);
  const commissionPercentage = Number(params.commissionPercentage);
  const tdsExempt = params.tdsExempt ?? false;

  // 1) Platform commission on the gross release amount.
  const commissionAmount = roundMoney(
    (grossAmount * commissionPercentage) / 100
  );

  // 2) GST is charged on the platform commission (the platform's service fee).
  const gstAmount = roundMoney(commissionAmount * GST_RATE);

  // 3) TDS is withheld on the configured base (commission by policy) unless the
  //    vendor holds a valid TDS exemption certificate.
  const tdsBaseAmount = TDS_BASE === "GROSS" ? grossAmount : commissionAmount;
  const tdsAmount = tdsExempt ? 0 : roundMoney(tdsBaseAmount * TDS_RATE);

  // 4) The vendor receives the gross minus commission, GST-on-commission and
  //    the withheld TDS. Clamp at 0 to defend against pathological inputs.
  const netToVendor = Math.max(
    0,
    roundMoney(grossAmount - commissionAmount - gstAmount - tdsAmount)
  );

  // The platform keeps the commission plus the GST it collected; the TDS is not
  // platform income — it is remitted to the tax authority on the vendor's behalf.
  const platformEarnings = roundMoney(commissionAmount + gstAmount);

  return {
    grossAmount,
    commissionPercentage,
    commissionAmount,
    gstAmount,
    tdsAmount,
    tdsExempt,
    netToVendor,
    platformEarnings,
  };
}

/**
 * Resolve the applicable commission percentage for a booking from the
 * `CommissionRule` table, honouring category / service-type targeting,
 * effective-date windows and optional min/max amount bands.
 *
 * Resolution order (most specific first):
 *   1. a rule matching BOTH the booking's categoryId AND serviceType
 *   2. a rule matching the categoryId
 *   3. a rule matching the serviceType
 *   4. a generic active rule (no category / service type)
 * Within each tier the most recently effective rule wins. Falls back to
 * DEFAULT_COMMISSION_PERCENTAGE when nothing matches.
 */
export async function resolveCommissionPercentage(
  tx: PrismaLike,
  params: {
    categoryId?: string | null;
    serviceType?: string | null;
    amount?: number;
    at?: Date;
  }
): Promise<{ percentage: number; ruleId: string | null }> {
  const at = params.at ?? new Date();
  const amount = params.amount;

  const candidates = await tx.commissionRule.findMany({
    where: {
      status: "ACTIVE",
      effectiveFrom: { lte: at },
      OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: at } }],
    },
    orderBy: { effectiveFrom: "desc" },
  });

  // Filter to rules whose amount band (if any) contains the release amount.
  const withinBand = candidates.filter((rule) => {
    if (amount === undefined) return true;
    if (rule.minAmount !== null && amount < Number(rule.minAmount)) {
      return false;
    }
    if (rule.maxAmount !== null && amount > Number(rule.maxAmount)) {
      return false;
    }
    return true;
  });

  const matchesCategory = (r: (typeof withinBand)[number]) =>
    !!params.categoryId && r.categoryId === params.categoryId;
  const matchesServiceType = (r: (typeof withinBand)[number]) =>
    !!params.serviceType && r.serviceType === params.serviceType;

  // Tier 1: category AND service type.
  const both = withinBand.find(
    (r) => matchesCategory(r) && matchesServiceType(r)
  );
  // Tier 2: category only.
  const byCategory = withinBand.find(
    (r) => matchesCategory(r) && !r.serviceType
  );
  // Tier 3: service type only.
  const byServiceType = withinBand.find(
    (r) => matchesServiceType(r) && !r.categoryId
  );
  // Tier 4: generic active rule.
  const generic = withinBand.find((r) => !r.categoryId && !r.serviceType);

  const chosen = both ?? byCategory ?? byServiceType ?? generic ?? null;

  return {
    percentage: chosen
      ? Number(chosen.commissionPercentage)
      : DEFAULT_COMMISSION_PERCENTAGE,
    ruleId: chosen?.id ?? null,
  };
}

// ============================================================================
// RELEASE TO VENDOR  (Task 31.3 — Requirement 12.3 / 13.1)
// ============================================================================

export interface ReleaseMilestoneParams {
  /** The milestone to release. Must be PAID (its funds are held in escrow). */
  milestoneId: string;
  /** Optional actor (admin/system) recorded on the ledger metadata. */
  actorUserId?: string | null;
  /**
   * Optional explicit commission percentage override (e.g. negotiated rate).
   * When omitted the rate is resolved from the CommissionRule table.
   */
  commissionPercentageOverride?: number;
}

export interface ReleaseResult {
  released: boolean;
  reason?: string;
  milestoneId: string;
  bookingId?: string;
  breakdown?: CommissionBreakdown;
  releaseTransactionId?: string;
  commissionTransactionId?: string;
  walletAvailableBalance?: number;
}

/**
 * Release ONE paid milestone's escrowed funds to the vendor, net of platform
 * commission, GST-on-commission and TDS. Records a RELEASE transaction (net to
 * vendor) and a COMMISSION transaction (platform take + tax detail), and moves
 * the wallet balances atomically.
 *
 * Idempotent & safe:
 *   - re-reads the milestone INSIDE the transaction
 *   - refuses to release a milestone that is not PAID
 *   - refuses to double-release (guards on an existing RELEASE ledger entry)
 *
 * MUST be invoked inside a Prisma transaction (`tx`).
 */
export async function releaseMilestoneToVendor(
  tx: PrismaLike,
  params: ReleaseMilestoneParams
): Promise<ReleaseResult> {
  // Load the milestone together with the booking + service (for commission
  // targeting) and the vendor (for the TDS-exemption flag).
  const milestone = await tx.paymentMilestone.findUnique({
    where: { id: params.milestoneId },
    include: {
      booking: {
        include: {
          service: { select: { categoryId: true, serviceType: true } },
          vendor: { select: { id: true, userId: true, businessName: true } },
        },
      },
    },
  });

  if (!milestone) {
    return { released: false, reason: "MILESTONE_NOT_FOUND", milestoneId: params.milestoneId };
  }

  // Only PAID milestones hold funds in escrow that can be released.
  if (milestone.status !== "PAID") {
    return {
      released: false,
      reason: `MILESTONE_NOT_PAID(${milestone.status})`,
      milestoneId: milestone.id,
      bookingId: milestone.bookingId,
    };
  }

  // Idempotency guard: never release the same milestone twice.
  const alreadyReleased = await tx.escrowTransaction.findFirst({
    where: {
      bookingId: milestone.bookingId,
      transactionType: "RELEASE",
      metadata: { path: ["milestoneId"], equals: milestone.id },
    },
  });
  if (alreadyReleased) {
    return {
      released: false,
      reason: "ALREADY_RELEASED",
      milestoneId: milestone.id,
      bookingId: milestone.bookingId,
    };
  }

  const booking = milestone.booking;
  const vendorId = booking.vendorId;
  const grossAmount = roundMoney(Number(milestone.amount));

  // Resolve the commission percentage (override > CommissionRule > default).
  let commissionPercentage = params.commissionPercentageOverride;
  let ruleId: string | null = null;
  if (commissionPercentage === undefined) {
    const resolved = await resolveCommissionPercentage(tx, {
      categoryId: booking.service?.categoryId,
      serviceType: booking.service?.serviceType ?? booking.serviceType,
      amount: grossAmount,
      at: new Date(),
    });
    commissionPercentage = resolved.percentage;
    ruleId = resolved.ruleId;
  }

  // Determine TDS exemption from the vendor record (bankDetails / flags). The
  // exemption is read defensively so a missing field simply means "not exempt".
  const tdsExempt = await isVendorTdsExempt(tx, vendorId);

  const breakdown = computeCommissionBreakdown({
    grossAmount,
    commissionPercentage,
    tdsExempt,
  });

  // Ensure the vendor wallet exists, then move balances atomically:
  //   unlock the full gross amount, and remove commission + GST + TDS from the
  //   wallet total (they leave to the platform / tax authority). The remainder
  //   becomes available (withdrawable) for the vendor.
  const wallet = await getOrCreateVendorWallet(tx, vendorId);
  const totalOutflow = roundMoney(
    breakdown.commissionAmount + breakdown.gstAmount + breakdown.tdsAmount
  );

  const updatedWallet = await tx.escrowWallet.update({
    where: { id: wallet.id },
    data: {
      lockedBalance: { decrement: grossAmount },
      balance: { decrement: totalOutflow },
    },
  });

  const completedAt = new Date();

  // Ledger: net payout to the vendor (ESCROW -> vendor).
  const releaseTxn = await tx.escrowTransaction.create({
    data: {
      walletId: wallet.id,
      bookingId: booking.id,
      transactionType: "RELEASE",
      amount: breakdown.netToVendor,
      status: "COMPLETED",
      fromParty: "ESCROW",
      toParty: vendorId,
      description: `Milestone ${milestone.step} payout for booking ${booking.bookingNumber}`,
      metadata: {
        milestoneId: milestone.id,
        milestoneStep: milestone.step,
        grossAmount: breakdown.grossAmount,
        commissionPercentage: breakdown.commissionPercentage,
        commissionAmount: breakdown.commissionAmount,
        gstAmount: breakdown.gstAmount,
        tdsAmount: breakdown.tdsAmount,
        tdsExempt: breakdown.tdsExempt,
        netToVendor: breakdown.netToVendor,
        commissionRuleId: ruleId,
        actorUserId: params.actorUserId ?? null,
      },
      completedAt,
    },
  });

  // Ledger: platform commission + tax detail (vendor -> PLATFORM).
  const commissionTxn = await tx.escrowTransaction.create({
    data: {
      walletId: wallet.id,
      bookingId: booking.id,
      transactionType: "COMMISSION",
      amount: breakdown.commissionAmount,
      status: "COMPLETED",
      fromParty: vendorId,
      toParty: "PLATFORM",
      description: `Platform commission (${breakdown.commissionPercentage}%) for milestone ${milestone.step}`,
      metadata: {
        milestoneId: milestone.id,
        milestoneStep: milestone.step,
        commissionAmount: breakdown.commissionAmount,
        commissionPercentage: breakdown.commissionPercentage,
        gstRate: GST_RATE,
        gstAmount: breakdown.gstAmount,
        tdsRate: TDS_RATE,
        tdsBase: TDS_BASE,
        tdsAmount: breakdown.tdsAmount,
        tdsExempt: breakdown.tdsExempt,
        platformEarnings: breakdown.platformEarnings,
        commissionRuleId: ruleId,
      },
      completedAt,
    },
  });

  // Notify the vendor that funds are available.
  if (booking.vendor?.userId) {
    await tx.notification.create({
      data: {
        userId: booking.vendor.userId,
        type: "ESCROW_RELEASED",
        title: "Funds released",
        message: `₹${breakdown.netToVendor.toFixed(2)} for booking ${booking.bookingNumber} (milestone ${milestone.step}) has been released to your wallet.`,
        data: {
          bookingId: booking.id,
          milestoneId: milestone.id,
          netToVendor: breakdown.netToVendor,
        },
        channels: ["IN_APP"],
      },
    });
  }

  return {
    released: true,
    milestoneId: milestone.id,
    bookingId: booking.id,
    breakdown,
    releaseTransactionId: releaseTxn.id,
    commissionTransactionId: commissionTxn.id,
    walletAvailableBalance: Math.max(
      0,
      roundMoney(
        Number(updatedWallet.balance) - Number(updatedWallet.lockedBalance)
      )
    ),
  };
}

/**
 * Read a vendor's TDS-exemption flag. Stored on the vendor's `bankDetails` JSON
 * (or a future dedicated column) as `tdsExempt: true`. Defensive: any
 * missing/!==true value is treated as "not exempt".
 */
export async function isVendorTdsExempt(
  tx: PrismaLike,
  vendorId: string
): Promise<boolean> {
  const vendor = await tx.vendor.findUnique({
    where: { id: vendorId },
    select: { bankDetails: true },
  });
  const bank = (vendor?.bankDetails as Record<string, unknown> | null) ?? null;
  return bank?.tdsExempt === true;
}

// ============================================================================
// REFUND FROM ESCROW  (Task 31.5 — Requirement 12.5 / 10.3)
// ============================================================================

export interface RefundFromEscrowParams {
  /** Vendor whose escrow wallet currently holds the locked funds. */
  vendorId: string;
  /** Booking being (partly) refunded. */
  bookingId: string;
  /** Amount to unlock and refund, in rupees. */
  amount: number;
  /** User receiving the refund (customer). */
  userId: string;
  /** Reason for the refund (cancellation note). */
  reason: string;
  /** Optional payment to associate / drive the gateway refund. */
  paymentId?: string | null;
  /** Optional actor recorded on the ledger metadata. */
  actorUserId?: string | null;
  /** Optional extra metadata (e.g. cancellation breakdown). */
  metadata?: Record<string, unknown>;
}

export interface RefundResult {
  refunded: boolean;
  reason?: string;
  amount: number;
  transactionId?: string;
  lockedBalance?: number;
  balance?: number;
}

/**
 * Unlock funds from escrow and record a REFUND transaction back to the
 * customer. Balance effect: lockedBalance −= amount ; balance −= amount (the
 * money leaves the escrow wallet entirely and is returned to the customer's
 * payment method by the caller / gateway).
 *
 * Guards: the refund cannot exceed the amount currently LOCKED for the booking
 * (i.e. funds that were deposited and not yet released or already refunded).
 *
 * MUST be invoked inside a Prisma transaction (`tx`). The actual gateway refund
 * is performed by the route handler (see routes/escrow.ts) so this primitive
 * stays free of external I/O and fully atomic.
 */
export async function refundFromEscrow(
  tx: PrismaLike,
  params: RefundFromEscrowParams
): Promise<RefundResult> {
  const amount = roundMoney(params.amount);
  if (!(amount > 0)) {
    return { refunded: false, reason: "NON_POSITIVE_AMOUNT", amount };
  }

  // How much is still locked for this booking? Deposits add to the locked
  // pool; releases and prior refunds draw it down.
  const lockedForBooking = await getLockedAmountForBooking(tx, params.bookingId);
  if (amount > lockedForBooking + 1e-6) {
    return {
      refunded: false,
      reason: "EXCEEDS_LOCKED_FUNDS",
      amount,
    };
  }

  const wallet = await getOrCreateVendorWallet(tx, params.vendorId);

  const updated = await tx.escrowWallet.update({
    where: { id: wallet.id },
    data: {
      lockedBalance: { decrement: amount },
      balance: { decrement: amount },
    },
  });

  const transaction = await tx.escrowTransaction.create({
    data: {
      walletId: wallet.id,
      bookingId: params.bookingId,
      paymentId: params.paymentId ?? null,
      transactionType: "REFUND",
      amount,
      status: "COMPLETED",
      fromParty: "ESCROW",
      toParty: params.userId,
      description: `Refund for booking cancellation: ${params.reason}`,
      metadata: {
        reason: params.reason,
        actorUserId: params.actorUserId ?? null,
        ...(params.metadata ?? {}),
      } as Prisma.InputJsonValue,
      completedAt: new Date(),
    },
  });

  return {
    refunded: true,
    amount,
    transactionId: transaction.id,
    lockedBalance: roundMoney(Number(updated.lockedBalance)),
    balance: roundMoney(Number(updated.balance)),
  };
}

/**
 * Compute how much of a booking's escrowed funds are still LOCKED (deposited
 * but neither released nor refunded). Derived from the immutable ledger so it
 * is always consistent with the transaction history.
 */
export async function getLockedAmountForBooking(
  tx: PrismaLike,
  bookingId: string
): Promise<number> {
  const txns = await tx.escrowTransaction.findMany({
    where: { bookingId, status: "COMPLETED" },
    select: { transactionType: true, amount: true, metadata: true },
  });

  let locked = 0;
  for (const t of txns) {
    if (t.transactionType === "DEPOSIT") {
      locked += Number(t.amount);
    } else if (t.transactionType === "REFUND") {
      // A refund unlocks (removes) the refunded amount from the locked pool.
      locked -= Number(t.amount);
    } else if (t.transactionType === "RELEASE") {
      // A release unlocks the GROSS milestone amount (recorded in metadata);
      // the `amount` field stores only the NET payout, so use the gross here.
      const meta = (t.metadata as Record<string, unknown> | null) ?? {};
      const gross = Number(meta.grossAmount ?? t.amount);
      locked -= gross;
    }
  }
  return Math.max(0, roundMoney(locked));
}

// ============================================================================
// CANCELLATION REFUND POLICY  (Task 31.5 — Requirement 10.3)
// ============================================================================

export interface RefundRuleTier {
  minDaysBefore: number;
  maxDaysBefore: number;
  refundPercentage: number;
}

export interface CancellationPolicy {
  freeUntilDays?: number;
  refundRules?: RefundRuleTier[];
  nonRefundable?: boolean;
}

export interface RefundComputation {
  paidAmount: number;
  daysBeforeEvent: number;
  refundPercentage: number;
  refundAmount: number;
  cancellationFee: number;
  policyApplied: string;
}

/**
 * Compute the refundable amount for a cancellation based on the service's
 * cancellation policy and how far before the event the cancellation occurs.
 *
 * Policy precedence:
 *   1. nonRefundable           → 0% refund
 *   2. within freeUntilDays    → 100% refund (free-cancellation window)
 *   3. matching refundRule     → that tier's refundPercentage
 *   4. no matching rule        → 0% refund (outside all windows)
 *
 * `paidAmount` is the amount the customer has actually paid into escrow for the
 * booking (so we never refund more than was collected). The cancellation fee is
 * the non-refunded remainder.
 */
export function computeCancellationRefund(params: {
  policy: CancellationPolicy | null | undefined;
  paidAmount: number;
  eventDate: Date;
  cancelledAt?: Date;
}): RefundComputation {
  const paidAmount = roundMoney(params.paidAmount);
  const cancelledAt = params.cancelledAt ?? new Date();

  // Whole days between cancellation and the event (floored, never negative).
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysBeforeEvent = Math.max(
    0,
    Math.floor(
      (params.eventDate.getTime() - cancelledAt.getTime()) / msPerDay
    )
  );

  const policy = params.policy ?? {};
  let refundPercentage = 0;
  let policyApplied = "NO_REFUND";

  if (policy.nonRefundable) {
    refundPercentage = 0;
    policyApplied = "NON_REFUNDABLE";
  } else if (
    policy.freeUntilDays !== undefined &&
    daysBeforeEvent >= policy.freeUntilDays
  ) {
    // Cancelling early enough to fall inside the free-cancellation window.
    refundPercentage = 100;
    policyApplied = `FREE_UNTIL_${policy.freeUntilDays}_DAYS`;
  } else if (policy.refundRules && policy.refundRules.length > 0) {
    // Find the tier whose [minDaysBefore, maxDaysBefore) window contains the
    // current lead time. Prefer the most generous matching tier.
    const matching = policy.refundRules
      .filter(
        (r) =>
          daysBeforeEvent >= r.minDaysBefore &&
          daysBeforeEvent < r.maxDaysBefore
      )
      .sort((a, b) => b.refundPercentage - a.refundPercentage)[0];
    if (matching) {
      refundPercentage = matching.refundPercentage;
      policyApplied = `TIER_${matching.minDaysBefore}_${matching.maxDaysBefore}`;
    }
  }

  const refundAmount = roundMoney((paidAmount * refundPercentage) / 100);
  const cancellationFee = roundMoney(paidAmount - refundAmount);

  return {
    paidAmount,
    daysBeforeEvent,
    refundPercentage,
    refundAmount,
    cancellationFee,
    policyApplied,
  };
}

/**
 * Sum the amount a customer has actually paid into escrow for a booking (the
 * total of COMPLETED DEPOSIT transactions). Used as the refund base.
 */
export async function getPaidEscrowAmountForBooking(
  tx: PrismaLike,
  bookingId: string
): Promise<number> {
  const deposits = await tx.escrowTransaction.aggregate({
    where: { bookingId, transactionType: "DEPOSIT", status: "COMPLETED" },
    _sum: { amount: true },
  });
  return roundMoney(Number(deposits._sum.amount ?? 0));
}
