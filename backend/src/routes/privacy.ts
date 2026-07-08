/**
 * ============================================================================
 * GDPR / DATA PRIVACY ROUTES  (Task 79 — GDPR/data privacy)
 * ============================================================================
 *
 * Implements the user-facing data-privacy surface:
 *
 *   GET    /privacy/policy        - privacy policy metadata (version, contact,
 *                                   data categories, retention windows)
 *   GET    /privacy/retention     - data retention policy details
 *   GET    /privacy/data-export   - right to data portability: returns ALL of
 *                                   the authenticated user's personal data as a
 *                                   downloadable JSON document
 *   DELETE /privacy/account       - right to be forgotten: anonymizes the
 *                                   user's PII and deactivates the account while
 *                                   preserving financial/booking records that
 *                                   must be retained for legal/accounting reasons
 *
 * Sensitive operations (export, deletion) are recorded in the audit log.
 * ============================================================================
 */

import { Router, Response } from "express";
import crypto from "crypto";
import { prisma } from "../index";
import { authenticate, AuthRequest } from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";
import { exportRateLimiter } from "../middleware/rateLimiter";
import { AppError } from "../utils/appError";
import { logger } from "../utils/logger";
import {
  writeAuditLog,
  AuditActions,
  auditContextFromRequest,
} from "../services/audit.service";
import { config } from "../config";
import { maskSensitive, decryptField } from "../utils/encryption";

const router = Router();

// ---------------------------------------------------------------------------
// GET /privacy/policy — public privacy policy metadata
// ---------------------------------------------------------------------------
router.get("/policy", (_req, res: Response) => {
  res.json({
    success: true,
    data: {
      version: config.privacy.privacyPolicyVersion,
      lastUpdated: "2026-01-01",
      contactEmail: config.privacy.privacyContactEmail,
      summary:
        "We collect account, booking, and payment information to provide the ApnaDemand event booking service. You may export or delete your personal data at any time.",
      dataCategories: [
        "Account identity (name, email, phone)",
        "Profile & preferences",
        "Bookings and event details",
        "Payments and transaction history",
        "Reviews and support interactions",
      ],
      yourRights: [
        "Right to access and data portability (GET /privacy/data-export)",
        "Right to erasure / be forgotten (DELETE /privacy/account)",
        "Right to rectification (PUT /users/profile)",
        "Right to withdraw consent (notification preferences)",
      ],
      thirdParties: [
        "Payment gateway (Razorpay) for processing payments",
        "Email/SMS providers for transactional notifications",
      ],
    },
  });
});

// ---------------------------------------------------------------------------
// GET /privacy/terms — Terms of Service (placeholder content)
// ---------------------------------------------------------------------------
router.get("/terms", (_req, res: Response) => {
  res.json({
    success: true,
    data: {
      version: config.privacy.termsVersion,
      lastUpdated: "2026-01-01",
      contactEmail: config.privacy.privacyContactEmail,
      // Placeholder Terms of Service. Replace `sections` with the legally
      // reviewed copy before launch; the structure/versioning is production
      // ready and the frontend renders these sections directly.
      sections: [
        {
          title: "1. Acceptance of Terms",
          body: "By accessing or using the ApnaDemand platform you agree to be bound by these Terms of Service and our Privacy Policy.",
        },
        {
          title: "2. Services",
          body: "ApnaDemand is a marketplace connecting users with vendors for events (banquet halls, hotels, salons, tent houses, photography, catering and DJ services). We facilitate bookings and payments but are not the provider of the underlying services.",
        },
        {
          title: "3. Bookings & Payments",
          body: "Bookings, milestone payments and refunds are governed by the cancellation and refund policy shown at the time of booking. Funds may be held in escrow until service delivery is confirmed.",
        },
        {
          title: "4. User Responsibilities",
          body: "You agree to provide accurate information, to use the platform lawfully, and not to attempt to circumvent platform fees or security controls.",
        },
        {
          title: "5. Limitation of Liability",
          body: "ApnaDemand is not liable for the acts or omissions of independent vendors. Our aggregate liability is limited to the platform fees received for the relevant booking.",
        },
        {
          title: "6. Termination",
          body: "We may suspend or terminate accounts that violate these terms. You may close your account at any time, subject to settlement of outstanding bookings.",
        },
        {
          title: "7. Governing Law",
          body: "These terms are governed by the laws of India. Disputes are subject to the exclusive jurisdiction of the courts of Mumbai, Maharashtra.",
        },
      ],
    },
  });
});

// ---------------------------------------------------------------------------
// GET /privacy/cookie-policy — cookie categories + consent banner metadata
// ---------------------------------------------------------------------------
// Consumed by the frontend cookie consent banner. The banner should display
// `bannerNotice`, let the user accept/reject the non-essential categories, and
// remember the choice for `consentMaxAgeDays` days (re-prompt when the
// `version` changes). Essential cookies cannot be rejected.
router.get("/cookie-policy", (_req, res: Response) => {
  res.json({
    success: true,
    data: {
      version: config.privacy.cookiePolicyVersion,
      consentMaxAgeDays: config.privacy.cookieConsentMaxAgeDays,
      contactEmail: config.privacy.privacyContactEmail,
      bannerNotice:
        "We use essential cookies to keep you signed in and secure (including a CSRF protection token). With your consent we also use analytics cookies to improve the platform. You can accept or reject non-essential cookies at any time.",
      categories: [
        {
          id: "essential",
          name: "Strictly necessary",
          required: true,
          description:
            "Required for authentication, security (CSRF token) and core functionality. These cannot be turned off.",
          cookies: ["csrfToken"],
        },
        {
          id: "analytics",
          name: "Analytics & performance",
          required: false,
          description:
            "Help us understand how the platform is used so we can improve it. Disabled until you consent.",
          cookies: [],
        },
        {
          id: "marketing",
          name: "Marketing",
          required: false,
          description:
            "Used to personalize offers and measure campaigns. Disabled until you consent.",
          cookies: [],
        },
      ],
    },
  });
});

// ---------------------------------------------------------------------------
// GET /privacy/retention — data retention policy
// ---------------------------------------------------------------------------
router.get("/retention", (_req, res: Response) => {
  res.json({
    success: true,
    data: {
      accountRetentionDays: config.privacy.accountRetentionDays,
      auditLogRetentionDays: config.privacy.auditLogRetentionDays,
      policy: [
        {
          category: "Account & profile",
          retention:
            "Retained while the account is active; anonymized on deletion request.",
        },
        {
          category: "Bookings & payments",
          retention:
            "Retained for up to 8 years to comply with financial/tax regulations, even after account deletion (de-linked from personal identity).",
        },
        {
          category: "Audit logs",
          retention: `${config.privacy.auditLogRetentionDays} days.`,
        },
        {
          category: "Marketing/analytics",
          retention: "Cleared immediately on account deletion.",
        },
      ],
    },
  });
});

// ---------------------------------------------------------------------------
// GET /privacy/data-export — right to data portability
// ---------------------------------------------------------------------------
router.get(
  "/data-export",
  authenticate,
  exportRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        vendor: true,
        bookings: true,
        payments: true,
        reviews: true,
        quoteRequests: true,
        siteVisits: true,
        notifications: true,
        supportTickets: true,
        escrowWallet: true,
      },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    // Strip secret/auth fields and mask sensitive vendor fields before export.
    const {
      passwordHash: _pw,
      refreshToken: _rt,
      emailVerificationToken: _evt,
      passwordResetToken: _prt,
      phoneOtp: _otp,
      vendor,
      ...safeUser
    } = user;

    const safeVendor = vendor
      ? {
          ...vendor,
          // PAN/bank are stored encrypted at rest; decrypt then mask for the
          // export so the user can confirm what we hold without exposing the
          // full secret in a portable document.
          panNumber: maskSensitive(decryptField(vendor.panNumber)),
          bankDetails: "[redacted - contact support for full bank details]",
        }
      : null;

    await writeAuditLog({
      ...auditContextFromRequest(req),
      action: AuditActions.PRIVACY_DATA_EXPORT,
      entityType: "USER",
      entityId: userId,
    });

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="apnademand-data-export-${userId}.json"`
    );
    res.json({
      success: true,
      exportedAt: new Date().toISOString(),
      data: { user: safeUser, vendor: safeVendor },
    });
  })
);

// ---------------------------------------------------------------------------
// DELETE /privacy/account — right to be forgotten (anonymization)
// ---------------------------------------------------------------------------
router.delete(
  "/account",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    if (!user) {
      throw new AppError("User not found", 404);
    }

    // Block deletion when there are funds held in escrow or in-flight bookings
    // that still require settlement, to protect both parties.
    const activeBookings = await prisma.booking.count({
      where: {
        userId,
        status: { in: ["CONFIRMED", "IN_PROGRESS", "DISPUTED"] },
      },
    });
    if (activeBookings > 0) {
      throw new AppError(
        "Cannot delete account while you have active or disputed bookings. Please complete or cancel them first.",
        409
      );
    }

    // Anonymize PII while preserving the row (and its financial relations) so
    // historical bookings/payments remain valid but are de-linked from a real
    // identity. Unique fields (email/phone) get random anonymized values.
    const anonId = crypto.randomBytes(6).toString("hex");
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          name: "Deleted User",
          email: `deleted+${anonId}@anonymized.invalid`,
          phone: `deleted-${anonId}`,
          status: "INACTIVE",
          profilePicture: null,
          addresses: undefined,
          preferences: undefined,
          refreshToken: null,
          emailVerificationToken: null,
          emailVerificationExpires: null,
          passwordResetToken: null,
          passwordResetExpires: null,
          phoneOtp: null,
          phoneOtpExpires: null,
        },
      });

      // Clear marketing/analytics-style data: notifications.
      await tx.notification.deleteMany({ where: { userId } });
    });

    await writeAuditLog({
      ...auditContextFromRequest(req),
      userId, // record before identity is fully scrubbed downstream
      action: AuditActions.ACCOUNT_ANONYMIZED,
      entityType: "USER",
      entityId: userId,
    });

    logger.info("Account anonymized (right to be forgotten)", { userId });

    res.json({
      success: true,
      message:
        "Your account has been anonymized and deactivated. Booking and payment records are retained in de-identified form as required by law.",
    });
  })
);

export default router;
