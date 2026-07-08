import { z } from "zod";

/**
 * ============================================================================
 * CHAT VALIDATORS  (Task 70 — live chat support)
 * ============================================================================
 * Zod schemas for the booking chat endpoints. Attachments are S3 URLs produced
 * by the existing /upload endpoints (the chat API stores references only, never
 * raw file bytes), mirroring the support-ticket message contract.
 * ============================================================================
 */

/** Max length of a single chat message body. */
const MAX_MESSAGE_LENGTH = 4000;
/** Max attachments allowed on a single message. */
const MAX_ATTACHMENTS = 10;

/** :bookingId route param. */
export const bookingIdParamSchema = z.object({
  bookingId: z.string().uuid("A valid booking id is required"),
});

/** :roomId route param. */
export const roomIdParamSchema = z.object({
  roomId: z.string().uuid("A valid chat room id is required"),
});

/** Body for posting a new chat message. Either text or attachments required. */
export const sendMessageSchema = z
  .object({
    message: z
      .string()
      .trim()
      .max(MAX_MESSAGE_LENGTH, `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`)
      .optional()
      .default(""),
    attachments: z
      .array(z.string().url("Each attachment must be a valid URL"))
      .max(MAX_ATTACHMENTS, `At most ${MAX_ATTACHMENTS} attachments are allowed`)
      .optional()
      .default([]),
  })
  .refine(
    (v) => (v.message && v.message.length > 0) || (v.attachments && v.attachments.length > 0),
    { message: "A message must contain text or at least one attachment", path: ["message"] }
  );

/** Query for listing messages (cursor + limit pagination). */
export const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  before: z.string().datetime().optional(),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;
