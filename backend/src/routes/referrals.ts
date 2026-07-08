import { Router, Response } from "express";
import { z } from "zod";
import { prisma } from "../index";
import { authenticate, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import { BadRequestError } from "../utils/appError";
import {
  getOrCreateReferralCode,
  applyReferralCode,
  REFERRAL_STATUS,
  REFERRAL_REWARD_PERCENTAGE,
  REFERRAL_REWARD_MAX,
} from "../services/referral.service";

// ============================================================================
// REFERRAL ROUTES  (Task 47 — Req 16.1 – 16.3)
// ----------------------------------------------------------------------------
// Mounted at /referrals. Every authenticated user can fetch their unique
// referral code, apply someone else's code, and view a tracking dashboard of
// the people they have referred and the rewards they have earned.
// ============================================================================

const router = Router();

const applyReferralSchema = z.object({
  code: z.string().trim().min(4).max(32),
});

// ============================================================================
// 47.1  GET /referrals/code — the caller's unique referral code
// ============================================================================

/**
 * GET /referrals/code
 * Returns (creating on first use) the authenticated user's stable referral
 * code plus a shareable summary of the reward policy (Req 16.1).
 */
router.get(
  "/code",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;
    const code = await getOrCreateReferralCode(prisma, userId);

    res.json({
      success: true,
      data: {
        code,
        reward: {
          percentage: REFERRAL_REWARD_PERCENTAGE,
          maxAmount: REFERRAL_REWARD_MAX,
          description: `Earn ${REFERRAL_REWARD_PERCENTAGE}% (up to ₹${REFERRAL_REWARD_MAX}) when a friend you refer completes their first booking.`,
        },
      },
    });
  })
);

// ============================================================================
// 47.2  POST /referrals/apply — apply a code as a new referee
// ============================================================================

/**
 * POST /referrals/apply
 * Apply another user's referral code to the authenticated account, creating the
 * PENDING referral edge. The reward is credited later, automatically, on the
 * referee's first booking (see referral.service.rewardReferralOnFirstBooking).
 */
router.post(
  "/apply",
  authenticate,
  validate(applyReferralSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;
    const { code } = req.body as { code: string };

    const result = await applyReferralCode(prisma, { code, refereeId: userId });
    if (!result.applied) {
      const messages: Record<string, string> = {
        INVALID_CODE: "That referral code is not valid",
        SELF_REFERRAL: "You cannot refer yourself",
        ALREADY_REFERRED: "Your account has already used a referral code",
        CODE_GENERATION_FAILED: "Could not apply the code, please try again",
      };
      throw new BadRequestError(messages[result.reason] ?? "Could not apply referral code");
    }

    res.status(201).json({
      success: true,
      message: "Referral code applied. Your friend earns a reward on your first booking.",
      data: { referralId: result.referralId },
    });
  })
);

// ============================================================================
// 47.3  GET /referrals — tracking dashboard
// ============================================================================

/**
 * GET /referrals
 * The authenticated user's referral dashboard (Req 16.3): everyone they have
 * referred, each referral's status, and aggregate earned/pending rewards.
 */
router.get(
  "/",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;

    // Referrals MADE by this user, excluding their own code-holder self-row.
    const referrals = await prisma.referral.findMany({
      where: { referrerId: userId, NOT: { refereeId: userId } },
      include: {
        referee: { select: { id: true, name: true, createdAt: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const totalReferred = referrals.length;
    const completed = referrals.filter(
      (r) => r.status === REFERRAL_STATUS.COMPLETED
    ).length;
    const pending = referrals.filter(
      (r) => r.status === REFERRAL_STATUS.PENDING
    ).length;
    const totalEarned = referrals.reduce(
      (sum, r) => sum + (r.rewardCredited ? Number(r.rewardAmount ?? 0) : 0),
      0
    );

    const code = await getOrCreateReferralCode(prisma, userId);

    res.json({
      success: true,
      data: {
        code,
        summary: {
          totalReferred,
          completed,
          pending,
          totalEarned: Math.round((totalEarned + Number.EPSILON) * 100) / 100,
        },
        referrals: referrals.map((r) => ({
          id: r.id,
          referee: r.referee
            ? { id: r.referee.id, name: r.referee.name }
            : null,
          status: r.status,
          rewardAmount: r.rewardAmount ? Number(r.rewardAmount) : 0,
          rewardCredited: r.rewardCredited,
          bookingId: r.bookingId,
          createdAt: r.createdAt,
        })),
      },
    });
  })
);

export default router;
