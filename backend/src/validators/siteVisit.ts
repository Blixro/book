import { z } from "zod";

// ============================================================================
// SITE VISIT VALIDATION SCHEMAS  (Tasks 36.1 – 36.4, Requirements 7.1 – 7.4)
// ----------------------------------------------------------------------------
// A site visit lets a prospective customer schedule an in-person visit to a
// vendor's venue/service before booking. The customer proposes one or more
// preferred slots; the vendor confirms exactly one; the visit then flows
// through a small lifecycle (REQUESTED → CONFIRMED → COMPLETED / NO_SHOW /
// CANCELLED) and finally captures post-visit feedback used for lead scoring.
//
// The Prisma `SiteVisit` model exposes three JSON columns we shape here:
//   • preferredSlots → the full REQUEST payload (slots + preferences +
//                      requirements + contact + an append-only history log)
//   • confirmedSlot  → the single slot the vendor confirmed + meeting details
//   • feedback       → the post-visit feedback + computed lead score
// ----------------------------------------------------------------------------

/** Site-visit status (mirror of the Prisma `SiteVisitStatus` enum). */
export const siteVisitStatusEnum = z.enum([
  "REQUESTED",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
]);

/**
 * A single proposed visit slot. `date` is the calendar day of the visit and
 * `timeRange` is a human-friendly window (e.g. "10:00 AM - 12:00 PM"). We keep
 * the time as a free string (matching design.md's `VisitSlot.timeRange`) so
 * vendors can offer flexible windows rather than rigid minute-precise slots.
 */
export const visitSlotSchema = z.object({
  date: z.coerce.date({ invalid_type_error: "slot date must be a valid date" }),
  timeRange: z
    .string()
    .trim()
    .min(1, "timeRange is required")
    .max(60, "timeRange is too long"),
});

/** Optional contact the vendor should use to coordinate the visit. */
export const visitContactSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{6,20}$/, "phone must be a valid contact number")
    .optional(),
});

/**
 * POST /site-visits — a user requests a site visit and proposes 1..5 preferred
 * slots. Optional preferences/requirements are captured for the vendor.
 *  - serviceId  : the service the visit is for (the vendor is derived from it)
 *  - bookingId  : optional link to an existing booking the visit relates to
 *  - preferredSlots : 1..5 proposed slots (the vendor picks one to confirm)
 *  - purpose / requirements / guestCount / contact : optional visit context
 */
export const createSiteVisitSchema = z.object({
  serviceId: z.string().uuid("serviceId must be a valid UUID"),
  bookingId: z.string().uuid("bookingId must be a valid UUID").optional(),
  preferredSlots: z
    .array(visitSlotSchema)
    .min(1, "Propose at least one preferred slot")
    .max(5, "Propose at most five preferred slots"),
  purpose: z.string().trim().max(200).optional(),
  requirements: z.string().trim().max(1000).optional(),
  guestCount: z.coerce.number().int().positive().max(100000).optional(),
  contact: visitContactSchema.optional(),
});

/**
 * PUT /site-visits/:id/confirm — the vendor confirms exactly one of the
 * proposed slots and supplies the meeting address + contact for the customer.
 *  - slotIndex  : index into the proposed `preferredSlots.slots` array, OR
 *  - slot       : an explicit slot object (used when the vendor offers a new
 *                 mutually-agreed window not in the original proposals)
 * Exactly one of `slotIndex` / `slot` must be provided.
 */
export const confirmSiteVisitSchema = z
  .object({
    slotIndex: z.coerce.number().int().min(0).optional(),
    slot: visitSlotSchema.optional(),
    meetingAddress: z.string().trim().max(500).optional(),
    contactName: z.string().trim().max(120).optional(),
    contactPhone: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s()]{6,20}$/, "contactPhone must be a valid number")
      .optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.slotIndex !== undefined || d.slot !== undefined, {
    message: "Provide either slotIndex or an explicit slot to confirm",
    path: ["slotIndex"],
  });

/**
 * PUT /site-visits/:id/status — drive a status transition. Used for marking a
 * visit COMPLETED / NO_SHOW / CANCELLED (and re-confirming). Allowed
 * transitions are enforced in the route handler.
 */
export const updateSiteVisitStatusSchema = z.object({
  status: siteVisitStatusEnum,
  note: z.string().trim().max(500).optional(),
});

/**
 * PUT /site-visits/:id/reschedule — either party proposes new slots. Resets
 * the visit to REQUESTED (awaiting a fresh confirmation) and records the
 * change in the visit history.
 */
export const rescheduleSiteVisitSchema = z.object({
  preferredSlots: z
    .array(visitSlotSchema)
    .min(1, "Propose at least one new slot")
    .max(5, "Propose at most five slots"),
  reason: z.string().trim().max(500).optional(),
});

/**
 * POST /site-visits/:id/feedback — post-visit feedback. Captures a 1–5 rating,
 * an optional comment and the customer's interest in booking (used for lead
 * scoring). Submitting feedback marks the visit COMPLETED if it was CONFIRMED.
 */
export const siteVisitFeedbackSchema = z.object({
  rating: z.coerce
    .number()
    .int("rating must be a whole number")
    .min(1, "rating must be between 1 and 5")
    .max(5, "rating must be between 1 and 5"),
  comment: z.string().trim().max(2000).optional(),
  interestedInBooking: z.coerce.boolean(),
});

/** GET /site-visits — list/filter query. */
export const listSiteVisitsQuerySchema = z.object({
  status: siteVisitStatusEnum.optional(),
  serviceId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

/** Path param: a site-visit id. */
export const siteVisitIdParamSchema = z.object({
  id: z.string().uuid("site visit id must be a valid UUID"),
});

export type CreateSiteVisitInput = z.infer<typeof createSiteVisitSchema>;
export type ConfirmSiteVisitInput = z.infer<typeof confirmSiteVisitSchema>;
export type UpdateSiteVisitStatusInput = z.infer<
  typeof updateSiteVisitStatusSchema
>;
export type RescheduleSiteVisitInput = z.infer<
  typeof rescheduleSiteVisitSchema
>;
export type SiteVisitFeedbackInput = z.infer<typeof siteVisitFeedbackSchema>;
export type ListSiteVisitsQuery = z.infer<typeof listSiteVisitsQuerySchema>;
export type VisitSlotInput = z.infer<typeof visitSlotSchema>;
