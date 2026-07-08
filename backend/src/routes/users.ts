import { Router, Response } from "express";
import { randomUUID, randomBytes } from "crypto";
import { prisma } from "../index";
import { authenticate, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { uploadImage } from "../middleware/upload";
import { asyncHandler } from "../utils/asyncHandler";
import { AppError } from "../utils/appError";
import { AuthService } from "../services/auth.service";
import * as s3Service from "../services/s3.service";
import { exportRateLimiter } from "../middleware/rateLimiter";
import { logger } from "../utils/logger";
import { maskSensitive, decryptField } from "../utils/encryption";
import {
  writeAuditLog,
  AuditActions,
  auditContextFromRequest,
} from "../services/audit.service";
import {
  updateProfileSchema,
  changePasswordSchema,
  updatePreferencesSchema,
  createAddressSchema,
  updateAddressSchema,
  UpdateProfileInput,
  ChangePasswordInput,
  UpdatePreferencesInput,
  CreateAddressInput,
  UpdateAddressInput,
} from "./users.validators";

const router = Router();

// Base API descriptor (public) — confirms the router is mounted and lists the
// resource. Concrete endpoints below are individually authenticated.
router.get("/", (_req, res) => {
  res.json({ success: true, resource: "users" });
});

// Fields returned to the client for a user profile (never expose passwordHash/tokens)
const profileSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  emailVerified: true,
  phoneVerified: true,
  profilePicture: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ============================================
// Preferences & address helpers
// ============================================

interface NotificationChannelToggles {
  IN_APP?: boolean;
  EMAIL?: boolean;
  SMS?: boolean;
  PUSH?: boolean;
  WHATSAPP?: boolean;
}

interface NotificationPreferences {
  channels: NotificationChannelToggles;
  types: Record<string, NotificationChannelToggles>;
}

interface UserPreferences {
  language: string;
  currency: string;
  notifications: NotificationPreferences;
}

interface StoredAddress {
  id: string;
  label?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  landmark?: string;
  latitude?: number;
  longitude?: number;
  isDefault: boolean;
}

// Sensible defaults applied when a user has never set preferences.
const DEFAULT_PREFERENCES: UserPreferences = {
  language: "en",
  currency: "INR",
  notifications: {
    channels: { IN_APP: true, EMAIL: true, SMS: true, PUSH: true, WHATSAPP: false },
    types: {},
  },
};

/**
 * Merge stored preferences (untyped Json) onto the defaults so callers always
 * receive a fully-populated, predictable shape.
 */
function mergePreferences(stored: unknown): UserPreferences {
  const base: UserPreferences = {
    language: DEFAULT_PREFERENCES.language,
    currency: DEFAULT_PREFERENCES.currency,
    notifications: {
      channels: { ...DEFAULT_PREFERENCES.notifications.channels },
      types: { ...DEFAULT_PREFERENCES.notifications.types },
    },
  };

  if (!stored || typeof stored !== "object") {
    return base;
  }

  const s = stored as Partial<UserPreferences>;
  if (typeof s.language === "string") base.language = s.language;
  if (typeof s.currency === "string") base.currency = s.currency;
  if (s.notifications && typeof s.notifications === "object") {
    if (s.notifications.channels && typeof s.notifications.channels === "object") {
      base.notifications.channels = {
        ...base.notifications.channels,
        ...s.notifications.channels,
      };
    }
    if (s.notifications.types && typeof s.notifications.types === "object") {
      base.notifications.types = { ...s.notifications.types };
    }
  }

  return base;
}

/**
 * Normalize the stored addresses Json value into a typed array.
 */
function parseAddresses(stored: unknown): StoredAddress[] {
  if (!Array.isArray(stored)) {
    return [];
  }
  return stored.filter(
    (a): a is StoredAddress => !!a && typeof a === "object" && typeof (a as StoredAddress).id === "string"
  );
}

// ============================================
// Routes
// ============================================

/**
 * Get the authenticated user's profile
 * GET /api/users/profile
 */
router.get(
  "/profile",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        ...profileSelect,
        _count: { select: { bookings: true, reviews: true } },
      },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    res.json({ success: true, data: user });
  })
);

/**
 * Update the authenticated user's profile
 * PUT /api/users/profile
 */
router.put(
  "/profile",
  authenticate,
  validate(updateProfileSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { name, email, phone } = req.body as UpdateProfileInput;

    // Ensure email/phone uniqueness when they are being changed
    if (email) {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing && existing.id !== req.user!.id) {
        throw new AppError("Email already in use", 409);
      }
    }

    if (phone) {
      const existing = await prisma.user.findUnique({ where: { phone } });
      if (existing && existing.id !== req.user!.id) {
        throw new AppError("Phone number already in use", 409);
      }
    }

    const data: { name?: string; email?: string; phone?: string; emailVerified?: boolean; phoneVerified?: boolean } = {};
    if (name !== undefined) data.name = name;
    if (email !== undefined) {
      data.email = email;
      data.emailVerified = false; // Re-verification required after change
    }
    if (phone !== undefined) {
      data.phone = phone;
      data.phoneVerified = false; // Re-verification required after change
    }

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data,
      select: profileSelect,
    });

    res.json({ success: true, data: user });
  })
);

/**
 * Upload / replace the authenticated user's profile picture
 * POST /api/users/profile/picture
 */
router.post(
  "/profile/picture",
  authenticate,
  uploadImage.single("profilePicture"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.file) {
      throw new AppError("No image uploaded", 400);
    }

    const validation = s3Service.validateFile(
      req.file.mimetype,
      req.file.size,
      "images"
    );
    if (!validation.valid) {
      throw new AppError(validation.error || "Invalid image", 400);
    }

    // Remove the previous profile picture (best-effort) before storing the new one
    const current = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { profilePicture: true },
    });

    const uploadResult = await s3Service.uploadFile(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype,
      {
        folder: `users/${req.user!.id}/profile`,
        generateThumbnails: true,
        thumbnailSizes: ["small", "medium"],
        makePublic: false,
      }
    );

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { profilePicture: uploadResult.key },
      select: profileSelect,
    });

    if (current?.profilePicture && current.profilePicture !== uploadResult.key) {
      try {
        await s3Service.deleteFile(current.profilePicture);
      } catch {
        // Ignore cleanup failures - the new picture is already saved
      }
    }

    res.json({
      success: true,
      data: {
        user,
        upload: {
          key: uploadResult.key,
          url: uploadResult.url,
          thumbnails: uploadResult.thumbnails,
        },
      },
    });
  })
);

/**
 * Change the authenticated user's password
 * POST /api/users/profile/change-password
 */
router.post(
  "/profile/change-password",
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { currentPassword, newPassword } = req.body as ChangePasswordInput;

    await AuthService.changePassword(req.user!.id, currentPassword, newPassword);

    res.json({
      success: true,
      message: "Password changed successfully. Please log in again.",
    });
  })
);

/**
 * Deactivate the authenticated user's account
 * POST /api/users/profile/deactivate
 */
router.post(
  "/profile/deactivate",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        status: "INACTIVE",
        refreshToken: null, // Invalidate active sessions
      },
    });

    res.json({
      success: true,
      message: "Account deactivated successfully",
    });
  })
);

// ============================================
// Preferences & notification settings
// ============================================

/**
 * Get the authenticated user's preferences (language, currency, notifications)
 * GET /api/users/preferences
 */
router.get(
  "/preferences",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { preferences: true },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    res.json({ success: true, data: mergePreferences(user.preferences) });
  })
);

/**
 * Update the authenticated user's preferences. Partial updates are merged with
 * the existing values so callers can change a single field (e.g. one channel).
 * PUT /api/users/preferences
 */
router.put(
  "/preferences",
  authenticate,
  validate(updatePreferencesSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body as UpdatePreferencesInput;

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { preferences: true },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    const current = mergePreferences(user.preferences);

    const updated: UserPreferences = {
      language: body.language ?? current.language,
      currency: body.currency ?? current.currency,
      notifications: {
        channels: {
          ...current.notifications.channels,
          ...(body.notifications?.channels ?? {}),
        },
        types: {
          ...current.notifications.types,
          ...(body.notifications?.types ?? {}),
        },
      },
    };

    await prisma.user.update({
      where: { id: req.user!.id },
      data: { preferences: updated as object },
    });

    res.json({ success: true, data: updated });
  })
);

// ============================================
// Address management
// ============================================

/**
 * List the authenticated user's saved addresses
 * GET /api/users/addresses
 */
router.get(
  "/addresses",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { addresses: true },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    res.json({ success: true, data: parseAddresses(user.addresses) });
  })
);

/**
 * Add a new address to the authenticated user
 * POST /api/users/addresses
 */
router.post(
  "/addresses",
  authenticate,
  validate(createAddressSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const input = req.body as CreateAddressInput;

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { addresses: true },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    const addresses = parseAddresses(user.addresses);

    const newAddress: StoredAddress = {
      id: randomUUID(),
      label: input.label,
      line1: input.line1,
      line2: input.line2,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      country: input.country ?? "India",
      landmark: input.landmark,
      latitude: input.latitude,
      longitude: input.longitude,
      // First address is always default; otherwise honour the flag.
      isDefault: addresses.length === 0 ? true : input.isDefault ?? false,
    };

    // Ensure only one default address remains.
    const next = newAddress.isDefault
      ? addresses.map((a) => ({ ...a, isDefault: false }))
      : addresses;
    next.push(newAddress);

    await prisma.user.update({
      where: { id: req.user!.id },
      data: { addresses: next as object[] },
    });

    res.status(201).json({ success: true, data: newAddress });
  })
);

/**
 * Update an existing address by id
 * PUT /api/users/addresses/:id
 */
router.put(
  "/addresses/:id",
  authenticate,
  validate(updateAddressSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const addressId = String(req.params.id);
    const input = req.body as UpdateAddressInput;

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { addresses: true },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    const addresses = parseAddresses(user.addresses);
    const index = addresses.findIndex((a) => a.id === addressId);

    if (index === -1) {
      throw new AppError("Address not found", 404);
    }

    const existing = addresses[index];
    const updatedAddress: StoredAddress = {
      ...existing,
      ...(input.label !== undefined && { label: input.label }),
      ...(input.line1 !== undefined && { line1: input.line1 }),
      ...(input.line2 !== undefined && { line2: input.line2 }),
      ...(input.city !== undefined && { city: input.city }),
      ...(input.state !== undefined && { state: input.state }),
      ...(input.pincode !== undefined && { pincode: input.pincode }),
      ...(input.country !== undefined && { country: input.country }),
      ...(input.landmark !== undefined && { landmark: input.landmark }),
      ...(input.latitude !== undefined && { latitude: input.latitude }),
      ...(input.longitude !== undefined && { longitude: input.longitude }),
      isDefault: input.isDefault ?? existing.isDefault,
    };

    let next = addresses.map((a, i) => (i === index ? updatedAddress : a));

    // If this address became the default, unset the others.
    if (input.isDefault === true) {
      next = next.map((a) => (a.id === addressId ? a : { ...a, isDefault: false }));
    }

    await prisma.user.update({
      where: { id: req.user!.id },
      data: { addresses: next as object[] },
    });

    res.json({ success: true, data: updatedAddress });
  })
);

/**
 * Delete an address by id
 * DELETE /api/users/addresses/:id
 */
router.delete(
  "/addresses/:id",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const addressId = String(req.params.id);

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { addresses: true },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    const addresses = parseAddresses(user.addresses);
    const target = addresses.find((a) => a.id === addressId);

    if (!target) {
      throw new AppError("Address not found", 404);
    }

    let next = addresses.filter((a) => a.id !== addressId);

    // If we removed the default, promote the first remaining address.
    if (target.isDefault && next.length > 0 && !next.some((a) => a.isDefault)) {
      next = next.map((a, i) => (i === 0 ? { ...a, isDefault: true } : a));
    }

    await prisma.user.update({
      where: { id: req.user!.id },
      data: { addresses: next as object[] },
    });

    res.json({ success: true, message: "Address deleted successfully" });
  })
);

// ============================================
// GDPR / data privacy (Task 79)
// ============================================

/**
 * Right to data portability — export ALL of the authenticated user's personal
 * data as a downloadable JSON document.
 * GET /api/users/me/data-export
 *
 * Secret/auth fields are stripped and sensitive vendor fields (PAN, bank
 * details) are decrypted-then-masked so the user can confirm what we hold
 * without exposing the full secret in a portable document.
 */
router.get(
  "/me/data-export",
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

/**
 * Right to be forgotten — anonymize the authenticated user's PII and deactivate
 * the account while preserving financial/booking records that must be retained
 * for legal/accounting reasons (de-linked from a real identity).
 * DELETE /api/users/me
 *
 * Blocked when the user has active or disputed bookings to protect both parties.
 */
router.delete(
  "/me",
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

    // Block deletion when there are in-flight bookings that still require
    // settlement, to protect both parties.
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
    const anonId = randomBytes(6).toString("hex");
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
      userId,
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
