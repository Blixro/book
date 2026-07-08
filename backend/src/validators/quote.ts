import { z } from "zod";

// ============================================================================
// QUOTE REQUEST & NEGOTIATION VALIDATION SCHEMAS  (Tasks 35.1 – 35.5)
// ============================================================================
// Mirrors the Prisma `QuoteRequest` and `Quote` models. A user raises a
// QuoteRequest; the vendor responds with a versioned Quote; either party may
// counter (creating a new version); finally a quote is accepted and converted
// into a QUOTE_BASED booking.

// ----------------------------------------------------------------------------
// 35.1  Quote request creation
// ----------------------------------------------------------------------------

/** POST /quotes/request — a user asks a vendor to quote for an event. */
export const requestQuoteSchema = z.object({
  vendorId: z.string().uuid("vendorId must be a valid UUID"),
  serviceId: z.string().uuid("serviceId must be a valid UUID"),
  eventType: z.string().min(1).max(100).optional(),
  eventDate: z.coerce.date({
    errorMap: () => ({ message: "A valid event date is required" }),
  }),
  guestCount: z.coerce
    .number()
    .int("Guest count must be a whole number")
    .positive("Guest count must be positive")
    .optional(),
  budget: z.coerce.number().min(0, "Budget cannot be negative").optional(),
  requirements: z.string().max(5000).optional(),
});

// ----------------------------------------------------------------------------
// 35.2 / 35.3  Itemized quote + counter-offer
// ----------------------------------------------------------------------------

/** A single itemized line of a quote. `total` is always derived server-side. */
export const quoteItemSchema = z.object({
  name: z.string().min(1, "Item name is required").max(255),
  description: z.string().max(1000).optional(),
  quantity: z.coerce.number().positive("Quantity must be positive"),
  unitPrice: z.coerce.number().min(0, "Unit price cannot be negative"),
});

/**
 * Shared shape for a vendor's first quote (35.2) and any counter-offer (35.3).
 * Subtotal / taxes / total are computed by the route from the line items, the
 * discount and the tax percentage — never trusted from the client.
 */
const quoteBodyShape = {
  items: z
    .array(quoteItemSchema)
    .min(1, "A quote must contain at least one line item"),
  discount: z.coerce.number().min(0, "Discount cannot be negative").optional(),
  taxPercent: z.coerce
    .number()
    .min(0, "Tax percent cannot be negative")
    .max(100, "Tax percent cannot exceed 100")
    .optional(),
  notes: z.string().max(2000).optional(),
  /** Explicit validity expiry for the quote. Takes precedence over days. */
  validUntil: z.coerce.date().optional(),
  /** Validity window in days from now (used when `validUntil` is absent). */
  validityDays: z.coerce.number().int().positive().max(365).optional(),
};

export const submitQuoteSchema = z.object(quoteBodyShape);
export const counterQuoteSchema = z.object(quoteBodyShape);

// ----------------------------------------------------------------------------
// 35.4  Quote acceptance
// ----------------------------------------------------------------------------

/**
 * POST /quotes/requests/:id/accept — accept a quote and convert it to a
 * booking. When `quoteId` is omitted the latest ACTIVE quote issued by the
 * counterparty is accepted.
 */
export const acceptQuoteSchema = z.object({
  quoteId: z.string().uuid().optional(),
  eventTime: z.string().min(1).max(50).optional(),
  paymentMethod: z.string().min(1).max(50).optional(),
  specialRequests: z.string().max(2000).optional(),
  /** Platform fee percentage layered onto the negotiated total. Default 0 so
   *  the booking total equals the agreed quote total. */
  platformFeePercent: z.coerce.number().min(0).max(100).optional(),
});

// ----------------------------------------------------------------------------
// 35.5  Listing & retrieval
// ----------------------------------------------------------------------------

export const quoteRequestStatusEnum = z.enum([
  "PENDING",
  "QUOTED",
  "NEGOTIATING",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
]);

/** GET /quotes/requests query filters. */
export const listQuoteRequestsQuerySchema = z.object({
  status: quoteRequestStatusEnum.optional(),
  vendorId: z.string().uuid().optional(),
  serviceId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

/** Route param: a quote-request id. */
export const quoteRequestIdParamSchema = z.object({
  id: z.string().uuid("A valid quote request id is required"),
});

export type RequestQuoteInput = z.infer<typeof requestQuoteSchema>;
export type SubmitQuoteInput = z.infer<typeof submitQuoteSchema>;
export type CounterQuoteInput = z.infer<typeof counterQuoteSchema>;
export type AcceptQuoteInput = z.infer<typeof acceptQuoteSchema>;
export type ListQuoteRequestsQuery = z.infer<
  typeof listQuoteRequestsQuerySchema
>;
