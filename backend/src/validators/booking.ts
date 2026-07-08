import { z } from "zod";

// ============================================
// BOOKING VALIDATION SCHEMAS  (Tasks 26.x / 27.x)
// ============================================
// Mirrors the Prisma `Booking`, `BookingService` and `PaymentMilestone`
// models. Pricing inputs (baseAmount / taxPercent / platformFeePercent) are
// optional because the engine can also derive the base amount itself for
// hotels (room-pricing engine) — see routes/bookings.ts.

export const bookingTypeEnum = z.enum([
  "INSTANT",
  "REQUEST",
  "QUOTE_BASED",
  "PACKAGE",
]);

export const bookingResourceTypeEnum = z.enum([
  "SERVICE",
  "BANQUET_HALL",
  "ROOM_TYPE",
]);

/**
 * Flexible, JSON-based customization payload (Req 5.7). Common selections are
 * typed for safety; service-specific extras are accepted via `customFields`
 * and any additional keys (`.passthrough()`), so each service type can store
 * its own custom shape without a schema change.
 */
export const bookingCustomizationSchema = z
  .object({
    // Hotel selections
    roomTypeId: z.string().uuid().optional(),
    checkIn: z.coerce.date().optional(),
    checkOut: z.coerce.date().optional(),
    rooms: z.coerce
      .number()
      .int("Room count must be a whole number")
      .positive("Room count must be positive")
      .optional(),

    // Banquet selections
    hallId: z.string().uuid().optional(),
    foodMenuIds: z.array(z.string().uuid()).optional(),
    decorationPackageId: z.string().uuid().optional(),

    // Cross-service add-ons
    additionalServiceIds: z.array(z.string().uuid()).optional(),

    // Arbitrary, service-type-specific custom fields.
    customFields: z.record(z.any()).optional(),
  })
  .passthrough();

/** A line item for PACKAGE bookings (multiple services in one booking). */
export const packageServiceSchema = z.object({
  serviceId: z.string().uuid("serviceId must be a valid UUID"),
  serviceName: z.string().min(1).max(255).optional(),
  amount: z.coerce.number().min(0, "amount cannot be negative"),
  customizations: bookingCustomizationSchema.optional(),
});

export const createBookingSchema = z
  .object({
    vendorId: z.string().uuid("vendorId must be a valid UUID"),
    serviceId: z.string().uuid("serviceId must be a valid UUID"),
    bookingType: bookingTypeEnum,

    eventType: z.string().min(1).max(100).optional(),
    eventDate: z.coerce.date({
      errorMap: () => ({ message: "A valid event date is required" }),
    }),
    eventEndDate: z.coerce.date().optional(),
    eventTime: z.string().min(1).max(50).optional(),
    guestCount: z.coerce
      .number()
      .int("Guest count must be a whole number")
      .positive("Guest count must be positive")
      .optional(),

    // Resource being booked (defaults inferred from service type in the route).
    resourceType: bookingResourceTypeEnum.optional(),
    resourceId: z.string().uuid().optional(),
    quantity: z.coerce.number().int().positive().optional(),

    // Pricing inputs (optional — derived for hotels via room-pricing engine).
    baseAmount: z.coerce.number().min(0).optional(),
    discountAmount: z.coerce.number().min(0).optional(),
    taxPercent: z.coerce.number().min(0).max(100).optional(),
    platformFeePercent: z.coerce.number().min(0).max(100).optional(),
    applyDynamicPricing: z.boolean().optional(),
    occupancyPercent: z.coerce.number().min(0).max(100).optional(),

    paymentMethod: z.string().min(1).max(50).optional(),
    specialRequests: z.string().max(2000).optional(),

    // Customization storage (Req 5.7).
    customizations: bookingCustomizationSchema.optional(),

    // Quote linkage for QUOTE_BASED bookings.
    quoteId: z.string().uuid().optional(),

    // Package line items for PACKAGE bookings.
    packageServices: z.array(packageServiceSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.eventEndDate && data.eventEndDate < data.eventDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["eventEndDate"],
        message: "Event end date cannot be before the event date",
      });
    }
    if (data.bookingType === "PACKAGE") {
      if (!data.packageServices || data.packageServices.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["packageServices"],
          message: "PACKAGE bookings require at least one package service",
        });
      }
    }
  });

/** PUT /bookings/:id/modify (Req 5.8). All fields optional. */
export const modifyBookingSchema = z
  .object({
    eventDate: z.coerce.date().optional(),
    eventEndDate: z.coerce.date().nullable().optional(),
    eventTime: z.string().min(1).max(50).optional(),
    guestCount: z.coerce.number().int().positive().optional(),
    resourceType: bookingResourceTypeEnum.optional(),
    resourceId: z.string().uuid().nullable().optional(),
    quantity: z.coerce.number().int().positive().optional(),

    // Allow re-pricing inputs to be supplied on modification.
    baseAmount: z.coerce.number().min(0).optional(),
    discountAmount: z.coerce.number().min(0).optional(),
    taxPercent: z.coerce.number().min(0).max(100).optional(),
    platformFeePercent: z.coerce.number().min(0).max(100).optional(),

    customizations: bookingCustomizationSchema.optional(),
    specialRequests: z.string().max(2000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be supplied to modify the booking",
  });

/** PUT /bookings/:id/status (Req 5.4). */
export const updateBookingStatusSchema = z.object({
  status: z.enum(["CONFIRMED", "IN_PROGRESS", "COMPLETED"]),
  note: z.string().max(500).optional(),
});

/** POST /bookings/:id/reject (Req 5.5). */
export const rejectBookingSchema = z.object({
  reason: z.string().min(1, "A rejection reason is required").max(500),
});

/** POST /bookings/:id/accept (Req 5.5). */
export const acceptBookingSchema = z.object({
  note: z.string().max(500).optional(),
});

/** POST /bookings/:id/cancel. */
export const cancelBookingSchema = z.object({
  reason: z.string().min(1, "A cancellation reason is required").max(500),
});

/** POST /bookings/check-availability (Req 6.1). */
export const checkAvailabilitySchema = z
  .object({
    serviceId: z.string().uuid(),
    eventDate: z.coerce.date(),
    eventEndDate: z.coerce.date().optional(),
    resourceType: bookingResourceTypeEnum.optional(),
    resourceId: z.string().uuid().optional(),
    quantity: z.coerce.number().int().positive().optional(),
    guestCount: z.coerce.number().int().positive().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.eventEndDate && data.eventEndDate < data.eventDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["eventEndDate"],
        message: "Event end date cannot be before the event date",
      });
    }
  });

/** GET /bookings query filters (Req 5.6). */
export const listBookingsQuerySchema = z.object({
  status: z
    .enum([
      "PENDING",
      "CONFIRMED",
      "IN_PROGRESS",
      "COMPLETED",
      "CANCELLED",
      "DISPUTED",
    ])
    .optional(),
  bookingType: bookingTypeEnum.optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ModifyBookingInput = z.infer<typeof modifyBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
