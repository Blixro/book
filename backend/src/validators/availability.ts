import { z } from "zod";

// ============================================================================
// AVAILABILITY VALIDATORS  (Task 48 — Req 6.1 – 6.2)
// ============================================================================

/** Bookable resource granularities a block / check can target. */
export const RESOURCE_TYPES = ["SERVICE", "BANQUET_HALL", "ROOM_TYPE"] as const;

/** A time string in 24h HH:MM form (e.g. "09:30", "18:00"). */
const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM (24h) format");

/**
 * Create an availability block. Either a DATE block (a specific date or date
 * range, optionally time-bound) or a RECURRING_WEEKLY block (a weekday that
 * repeats within an active window). The vendor owns the target service.
 */
export const createBlockSchema = z
  .object({
    serviceId: z.string().uuid(),
    resourceType: z.enum(RESOURCE_TYPES).default("SERVICE"),
    resourceId: z.string().uuid().optional(),
    /** Block kind: a one-off/date-range, or a repeating weekday. */
    kind: z.enum(["DATE", "RECURRING_WEEKLY"]).default("DATE"),
    /** For DATE blocks: the (start) date being blocked. */
    startDate: z.coerce.date(),
    /** For DATE blocks: optional inclusive end date (defaults to startDate). */
    endDate: z.coerce.date().optional(),
    /** For RECURRING_WEEKLY: 0=Sunday … 6=Saturday. */
    weekday: z.coerce.number().int().min(0).max(6).optional(),
    /** Optional time-slot bounds (partial-day block). */
    startTime: timeString.optional(),
    endTime: timeString.optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.kind === "RECURRING_WEEKLY" && val.weekday === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["weekday"],
        message: "weekday is required for RECURRING_WEEKLY blocks",
      });
    }
    if (val.endDate && val.endDate.getTime() < val.startDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "endDate cannot be before startDate",
      });
    }
    if (val.startTime && val.endTime && val.endTime <= val.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "endTime must be after startTime",
      });
    }
  });

export const blockIdParamSchema = z.object({ id: z.string().uuid() });

export const serviceIdParamSchema = z.object({ serviceId: z.string().uuid() });

export const calendarQuerySchema = z
  .object({
    from: z.coerce.date(),
    to: z.coerce.date(),
    resourceType: z.enum(RESOURCE_TYPES).optional(),
    resourceId: z.string().uuid().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.to.getTime() < val.from.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["to"],
        message: "`to` cannot be before `from`",
      });
    }
  });

export const listBlocksQuerySchema = z.object({
  serviceId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const checkAvailabilitySchema = z.object({
  serviceId: z.string().uuid(),
  resourceType: z.enum(RESOURCE_TYPES).default("SERVICE"),
  resourceId: z.string().uuid().optional(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().optional(),
  /** Rooms requested for ROOM_TYPE inventory checks. */
  quantity: z.coerce.number().int().min(1).default(1),
  /** Buffer days to pad either side of the requested range (turnaround). */
  bufferDays: z.coerce.number().int().min(0).max(30).default(0),
  /** Exclude a booking from conflict detection (e.g. when rescheduling). */
  excludeBookingId: z.string().uuid().optional(),
});

export type CreateBlockInput = z.infer<typeof createBlockSchema>;
export type CheckAvailabilityInput = z.infer<typeof checkAvailabilitySchema>;
