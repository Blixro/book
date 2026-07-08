/**
 * ============================================================================
 * REFERRAL PROGRAM SERVICE  (Task 47 — Req 16.1 – 16.3)
 * ============================================================================
 *
 * Word-of-mouth growth loop:
 *
 *   1. Every user owns a stable, unique REFERRAL CODE (Req 16.1). The code is
 *      generated deterministically-but-uniquely on first request and reused on
 *      subsequent reads.
 *
 *   2. A new user may apply a referral code at (or shortly after) sign-up,
 *      creating a PENDING `Referral` linking the referrer → referee.
 *
 *   3. On the referee's FIRST completed/confirmed booking the referrer earns a
 *      reward of 5% of the booking total, capped at ₹500 (Req 16.2), credited
 *      to the referrer's escrow wallet. The reward is paid exactly once.
 *
 *   4. A tracking dashboard summarises a user's referrals and earnings
 *      (Req 16.3).
 *
 * The wallet credit reuses the escrow wallet primitives so referral rewards
 * live in the same ledger the rest of the platform settles against.
 * ============================================================================
 */

import { Prisma } from "@prisma/client";
import type { PrismaLike } from "./escrow.service";
import { getOrCreateUserWallet, roundMoney } from "./escrow.service";

/** Reward policy (Req 16.2): 5% of the referee's first booking, capped at ₹500. */
export const REFERRAL_REWARD_PERCENTAGE = 5;
export const REFERRAL_REWARD_MAX = 500;

/** Referral lifecycle (mirrors the Prisma `ReferralStatus` enum). */
export const REFERRAL_STATUS = {
  PENDING: "PENDING",
  COMPLETED: "COMPLETED",
  EXPIRED: "EXPIRED",
} as const;

/** Characters used for human-friendly, unambiguous referral codes. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I,L,O,0,1

/** Generate a random N-char referral code from the unambiguous alphabet. */
function randomCode(length = 8): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

/**
 * Compute the reward for a referee's first booking: 5% of the total, capped at
 * ₹500, never negative. Pure & deterministic.
 */
export function computeReferralReward(bookingTotal: number): number {
  const pct = roundMoney((Number(bookingTotal) * REFERRAL_REWARD_PERCENTAGE) / 100);
  return Math.max(0, Math.min(pct, REFERRAL_REWARD_MAX));
}

/**
 * Resolve a user's referral code, generating and persisting a fresh unique one
 * on first use (Req 16.1). The code is stored on a self-referral marker row:
 * a `Referral` whose referrer == referee with status PENDING acts as the
 * canonical "code holder" so the unique `referralCode` column enforces global
 * uniqueness without a schema change.
 *
 * Returns the stable code for the user (idempotent across calls).
 */
export async function getOrCreateReferralCode(
  db: PrismaLike,
  userId: string
): Promise<string> {
  // A user's own code lives on their self-referral holder row.
  const existing = await db.referral.findFirst({
    where: { referrerId: userId, refereeId: userId },
    select: { referralCode: true },
  });
  if (existing) return existing.referralCode;

  // Generate a unique code (retry on the rare collision).
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomCode(8);
    const clash = await db.referral.findUnique({
      where: { referralCode: code },
      select: { id: true },
    });
    if (clash) continue;
    try {
      await db.referral.create({
        data: {
          referrerId: userId,
          refereeId: userId, // self-row marks code ownership
          referralCode: code,
          status: REFERRAL_STATUS.PENDING,
        },
      });
      return code;
    } catch (err) {
      // Unique-constraint race: another request created the row/code first.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const now = await db.referral.findFirst({
          where: { referrerId: userId, refereeId: userId },
          select: { referralCode: true },
        });
        if (now) return now.referralCode;
        continue;
      }
      throw err;
    }
  }
  throw new Error("Unable to generate a unique referral code");
}

/**
 * Find the user who owns a referral code (the code holder's self-row). Returns
 * the referrer's user id, or null when the code is unknown.
 */
export async function resolveReferrerByCode(
  db: PrismaLike,
  code: string
): Promise<string | null> {
  const holder = await db.referral.findUnique({
    where: { referralCode: code.trim().toUpperCase() },
    select: { referrerId: true, refereeId: true },
  });
  if (!holder) return null;
  // Only the self-row is the canonical code holder.
  return holder.referrerId === holder.refereeId ? holder.referrerId : null;
}

/**
 * Apply a referral code for a new referee, creating the PENDING referral edge
 * (Req 16.1). Guards: a user cannot refer themselves and can only be referred
 * once. Returns the created referral, or a structured reason when skipped.
 */
export async function applyReferralCode(
  db: PrismaLike,
  params: { code: string; refereeId: string }
): Promise<
  | { applied: true; referralId: string; referrerId: string }
  | { applied: false; reason: string }
> {
  const referrerId = await resolveReferrerByCode(db, params.code);
  if (!referrerId) return { applied: false, reason: "INVALID_CODE" };
  if (referrerId === params.refereeId) {
    return { applied: false, reason: "SELF_REFERRAL" };
  }

  // A referee can only be referred once (across any referrer).
  const already = await db.referral.findFirst({
    where: { refereeId: params.refereeId, NOT: { referrerId: params.refereeId } },
    select: { id: true },
  });
  if (already) return { applied: false, reason: "ALREADY_REFERRED" };

  // Generate a unique edge code (distinct from the holder code).
  let edgeCode = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = `${params.code.trim().toUpperCase()}-${randomCode(4)}`;
    const clash = await db.referral.findUnique({
      where: { referralCode: candidate },
      select: { id: true },
    });
    if (!clash) {
      edgeCode = candidate;
      break;
    }
  }
  if (!edgeCode) return { applied: false, reason: "CODE_GENERATION_FAILED" };

  const referral = await db.referral.create({
    data: {
      referrerId,
      refereeId: params.refereeId,
      referralCode: edgeCode,
      status: REFERRAL_STATUS.PENDING,
    },
  });

  return { applied: true, referralId: referral.id, referrerId };
}

/**
 * Reward the referrer when the referee completes their FIRST booking
 * (Req 16.2). Idempotent: the reward is credited exactly once (guarded by the
 * referral's `rewardCredited` flag). MUST run inside the caller's transaction
 * (e.g. the booking-confirmation transaction) so the credit and the booking
 * state move together.
 *
 * Returns the credited amount (0 when nothing was credited).
 */
export async function rewardReferralOnFirstBooking(
  db: PrismaLike,
  params: { refereeId: string; bookingId: string; bookingTotal: number }
): Promise<{ credited: boolean; amount: number; reason?: string }> {
  // Find the pending referral edge for this referee (excluding the self-row).
  const referral = await db.referral.findFirst({
    where: {
      refereeId: params.refereeId,
      status: REFERRAL_STATUS.PENDING,
      rewardCredited: false,
      NOT: { referrerId: params.refereeId },
    },
  });
  if (!referral) return { credited: false, amount: 0, reason: "NO_PENDING_REFERRAL" };

  // Ensure this is genuinely the referee's FIRST qualifying booking. Any other
  // confirmed/completed booking predating this one disqualifies the reward.
  const priorQualifying = await db.booking.count({
    where: {
      userId: params.refereeId,
      id: { not: params.bookingId },
      status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] },
    },
  });
  if (priorQualifying > 0) {
    return { credited: false, amount: 0, reason: "NOT_FIRST_BOOKING" };
  }

  const amount = computeReferralReward(params.bookingTotal);
  if (!(amount > 0)) {
    // Mark complete with zero reward so we don't re-evaluate endlessly.
    await db.referral.update({
      where: { id: referral.id },
      data: {
        status: REFERRAL_STATUS.COMPLETED,
        rewardAmount: new Prisma.Decimal(0),
        rewardCredited: true,
        bookingId: params.bookingId,
      },
    });
    return { credited: false, amount: 0, reason: "ZERO_REWARD" };
  }

  // Credit the referrer's escrow wallet (available, unlocked funds) and record
  // a ledger entry so the reward is reconcilable.
  const wallet = await getOrCreateUserWallet(db, referral.referrerId);
  await db.escrowWallet.update({
    where: { id: wallet.id },
    data: { balance: { increment: amount } },
  });
  await db.escrowTransaction.create({
    data: {
      walletId: wallet.id,
      bookingId: params.bookingId,
      transactionType: "DEPOSIT",
      amount: new Prisma.Decimal(amount),
      status: "COMPLETED",
      fromParty: "PLATFORM",
      toParty: referral.referrerId,
      description: "Referral reward credited",
      metadata: {
        kind: "REFERRAL_REWARD",
        referralId: referral.id,
        refereeId: params.refereeId,
        bookingId: params.bookingId,
      } as Prisma.InputJsonValue,
      completedAt: new Date(),
    },
  });

  await db.referral.update({
    where: { id: referral.id },
    data: {
      status: REFERRAL_STATUS.COMPLETED,
      rewardAmount: new Prisma.Decimal(amount),
      rewardCredited: true,
      bookingId: params.bookingId,
    },
  });

  // Notify the referrer of their reward.
  await db.notification.create({
    data: {
      userId: referral.referrerId,
      type: "REFERRAL_REWARD",
      title: "Referral reward credited",
      message: `You earned ₹${amount.toFixed(2)} because someone you referred made their first booking. The reward is now in your wallet.`,
      data: { referralId: referral.id, amount, bookingId: params.bookingId },
      channels: ["IN_APP", "EMAIL"],
    },
  });

  return { credited: true, amount };
}
