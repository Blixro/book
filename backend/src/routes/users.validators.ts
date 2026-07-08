import { z } from "zod";

/**
 * Validation schemas for the user profile (CRUD) endpoints.
 *
 * Kept in a standalone module (no DB / server imports) so they can be unit
 * tested in isolation and reused by the route handlers.
 */

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(255).optional(),
    email: z.string().trim().email("Invalid email address").max(255).optional(),
    phone: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s()]{7,20}$/, "Invalid phone number")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(128, "New password is too long"),
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from the current password",
    path: ["newPassword"],
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ============================================
// Preferences & notification settings
// ============================================

/**
 * Notification channels supported by the platform. Mirrors the
 * `NotificationChannel` enum defined in prisma/schema.prisma.
 */
export const NOTIFICATION_CHANNELS = [
  "IN_APP",
  "EMAIL",
  "SMS",
  "PUSH",
  "WHATSAPP",
] as const;

/**
 * Per-channel opt-in/out toggles. Every channel is optional so callers can
 * update a single channel without resending the full object.
 */
const channelTogglesSchema = z
  .object({
    IN_APP: z.boolean().optional(),
    EMAIL: z.boolean().optional(),
    SMS: z.boolean().optional(),
    PUSH: z.boolean().optional(),
    WHATSAPP: z.boolean().optional(),
  })
  .strict();

/**
 * Notification preferences: master per-channel toggles plus per-notification
 * type overrides (e.g. { BOOKING_CONFIRMED: { EMAIL: false } }).
 */
export const notificationPreferencesSchema = z
  .object({
    channels: channelTogglesSchema.optional(),
    types: z.record(z.string().min(1).max(64), channelTogglesSchema).optional(),
  })
  .strict();

export const updatePreferencesSchema = z
  .object({
    language: z
      .string()
      .trim()
      .regex(/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/, "Invalid language code")
      .optional(),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, "Currency must be a 3-letter ISO code")
      .transform((v) => v.toUpperCase())
      .optional(),
    notifications: notificationPreferencesSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one preference field must be provided",
  });

// ============================================
// Address management
// ============================================

/**
 * Shared address field definitions reused by the create / update schemas.
 */
const addressBaseShape = {
  label: z.string().trim().max(50).optional(),
  line1: z.string().trim().min(1, "Address line 1 is required").max(255),
  line2: z.string().trim().max(255).optional(),
  city: z.string().trim().min(1, "City is required").max(100),
  state: z.string().trim().min(1, "State is required").max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^[0-9]{4,10}$/, "Invalid postal code"),
  country: z.string().trim().min(2).max(100).optional(),
  landmark: z.string().trim().max(255).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  isDefault: z.boolean().optional(),
};

export const createAddressSchema = z.object(addressBaseShape).strict();

export const updateAddressSchema = z
  .object({
    label: addressBaseShape.label,
    line1: z.string().trim().min(1).max(255).optional(),
    line2: addressBaseShape.line2,
    city: z.string().trim().min(1).max(100).optional(),
    state: z.string().trim().min(1).max(100).optional(),
    pincode: addressBaseShape.pincode.optional(),
    country: addressBaseShape.country,
    landmark: addressBaseShape.landmark,
    latitude: addressBaseShape.latitude,
    longitude: addressBaseShape.longitude,
    isDefault: addressBaseShape.isDefault,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
export type NotificationPreferencesInput = z.infer<typeof notificationPreferencesSchema>;
export type CreateAddressInput = z.infer<typeof createAddressSchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;
