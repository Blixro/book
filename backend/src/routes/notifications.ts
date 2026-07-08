/**
 * ============================================================================
 * NOTIFICATION CENTER & PREFERENCES ROUTES  (Tasks 41.4 / 41.5 — Req 20.4/20.5)
 * ============================================================================
 *
 * In-app notification center for the authenticated user:
 *   GET    /notifications                 paginated list (+ optional filters)
 *   GET    /notifications/unread-count     unread badge count
 *   PUT    /notifications/:id/read         mark one as read
 *   PUT    /notifications/read-all         mark all as read
 *
 * Notification preferences (Req 20.4):
 *   GET    /notifications/preferences      current per-channel / per-type prefs
 *   POST   /notifications/preferences      opt in/out per channel & type
 *
 * Reads/writes use the Prisma `Notification` model and the `User.preferences`
 * JSON blob. Real-time updates are emitted via the realtime service (stubbed
 * until Phase 27); the unread count is re-emitted whenever it changes.
 * ============================================================================
 */

import { Router, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import { NotFoundError, ForbiddenError } from "../utils/appError";
import {
  listNotificationsQuerySchema,
  updatePreferencesSchema,
  notificationIdParamSchema,
} from "../validators/notification";
import {
  resolvePreferences,
  mergePreferencesIntoUserBlob,
  emitUnreadCount,
} from "../services/notification.service";

const router = Router();

// ============================================================================
// 41.4  IN-APP NOTIFICATION CENTER
// ============================================================================

/**
 * GET /notifications
 * Paginated list of the authenticated user's notifications (newest first),
 * with optional `unread` and `type` filters. Also returns the current unread
 * count so the client can render the badge in a single round-trip.
 */
router.get(
  "/",
  authenticate,
  validateRequest({ query: listNotificationsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page, limit, unread, type } = req.query as unknown as {
      page: number;
      limit: number;
      unread?: boolean;
      type?: string;
    };

    const where: Prisma.NotificationWhereInput = { userId: req.user!.id };
    if (unread) where.read = false;
    if (type) where.type = type;

    const skip = (page - 1) * limit;
    const [total, unreadCount, notifications] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: { userId: req.user!.id, read: false },
      }),
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: notifications,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  })
);

/**
 * GET /notifications/unread-count
 * Lightweight endpoint for the unread badge.
 */
router.get(
  "/unread-count",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const count = await prisma.notification.count({
      where: { userId: req.user!.id, read: false },
    });
    res.json({ success: true, data: { count } });
  })
);

// ============================================================================
// 41.5  NOTIFICATION PREFERENCES  (must precede "/:id/read")
// ============================================================================

/**
 * GET /notifications/preferences
 * Returns the user's resolved notification preferences (defaults merged with
 * any stored overrides).
 */
router.get(
  "/preferences",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { preferences: true },
    });
    if (!user) throw new NotFoundError("User not found");
    res.json({ success: true, data: resolvePreferences(user.preferences) });
  })
);

/**
 * POST /notifications/preferences
 * Opt in/out per channel, choose notification types, and optionally register
 * push device tokens. Partial updates preserve unrelated keys. These prefs are
 * respected during dispatch by the notification service (Req 20.4).
 */
router.post(
  "/preferences",
  authenticate,
  validate(updatePreferencesSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { channels, types, deviceTokens } = req.body as {
      channels?: Record<string, boolean>;
      types?: Record<string, boolean>;
      deviceTokens?: string[];
    };

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { preferences: true },
    });
    if (!user) throw new NotFoundError("User not found");

    const updatedBlob = mergePreferencesIntoUserBlob(user.preferences, {
      channels,
      types,
      deviceTokens,
    });

    const saved = await prisma.user.update({
      where: { id: req.user!.id },
      data: { preferences: updatedBlob as Prisma.InputJsonValue },
      select: { preferences: true },
    });

    res.json({
      success: true,
      message: "Notification preferences updated",
      data: resolvePreferences(saved.preferences),
    });
  })
);

// ============================================================================
// 41.4  MARK AS READ
// ============================================================================

/**
 * PUT /notifications/read-all
 * Mark every unread notification for the user as read.
 */
router.put(
  "/read-all",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const result = await prisma.notification.updateMany({
      where: { userId: req.user!.id, read: false },
      data: { read: true },
    });
    // Re-emit the (now zero) unread count for live badge updates.
    await emitUnreadCount(req.user!.id, prisma);
    res.json({
      success: true,
      message: "All notifications marked as read",
      data: { updated: result.count },
    });
  })
);

/**
 * PUT /notifications/:id/read
 * Mark a single notification as read. Ownership is enforced — a user may only
 * mark their own notifications.
 */
router.put(
  "/:id/read",
  authenticate,
  validateRequest({ params: notificationIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const notification = await prisma.notification.findUnique({
      where: { id },
      select: { id: true, userId: true, read: true },
    });
    if (!notification) throw new NotFoundError("Notification not found");
    if (notification.userId !== req.user!.id) {
      throw new ForbiddenError("You cannot modify this notification");
    }

    if (!notification.read) {
      await prisma.notification.update({
        where: { id },
        data: { read: true },
      });
      await emitUnreadCount(req.user!.id, prisma);
    }

    res.json({ success: true, message: "Notification marked as read" });
  })
);

export default router;
