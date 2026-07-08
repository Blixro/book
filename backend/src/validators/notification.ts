import { z } from "zod";

// ============================================
// NOTIFICATION VALIDATION SCHEMAS  (Tasks 41.4 / 41.5 — Req 20.4 / 20.5)
// ============================================

/** Channels a user can opt in/out of. Mirrors the Prisma NotificationChannel. */
export const notificationChannelEnum = z.enum([
  "IN_APP",
  "EMAIL",
  "SMS",
  "PUSH",
  "WHATSAPP",
]);

/** GET /notifications query (pagination + filters) (Req 20.5). */
export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  // Optional filter to only unread notifications.
  unread: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((v) => v === true || v === "true"),
  // Optional filter by notification type.
  type: z.string().min(1).max(100).optional(),
});

/**
 * POST /notifications/preferences (Req 20.4).
 * Users opt in/out per channel and choose which notification types they want.
 * Both maps are optional and partial — only supplied keys are updated; omitted
 * keys retain their previous value.
 */
export const updatePreferencesSchema = z
  .object({
    // Per-channel opt-in/out, e.g. { "EMAIL": true, "SMS": false }.
    channels: z
      .record(notificationChannelEnum, z.boolean())
      .optional(),
    // Per-type opt-in/out, e.g. { "PAYMENT_REMINDER": false }.
    types: z.record(z.string().min(1).max(100), z.boolean()).optional(),
    // Optional FCM device token registration for push (Req 20.1).
    deviceTokens: z.array(z.string().min(1)).max(20).optional(),
  })
  .refine(
    (data) =>
      data.channels !== undefined ||
      data.types !== undefined ||
      data.deviceTokens !== undefined,
    {
      message:
        "Supply at least one of: channels, types, deviceTokens to update preferences",
    }
  );

/** :id route param for notification endpoints. */
export const notificationIdParamSchema = z.object({
  id: z.string().uuid("A valid notification id is required"),
});

export type ListNotificationsQuery = z.infer<
  typeof listNotificationsQuerySchema
>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
