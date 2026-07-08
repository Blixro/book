import { z } from "zod";

// ============================================================================
// SUPPORT TICKET VALIDATORS  (Task 49 — Req 19.1 – 19.3)
// ============================================================================

/** Ticket categories (Req 19.1). */
export const TICKET_CATEGORIES = [
  "BOOKING",
  "PAYMENT",
  "TECHNICAL",
  "GENERAL",
] as const;

/** Ticket priorities (mirrors the Prisma `TicketPriority` enum). */
export const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

/** Ticket statuses (mirrors the Prisma `TicketStatus` enum). */
export const TICKET_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
] as const;

const attachmentList = z
  .array(z.string().url())
  .max(10, "A maximum of 10 attachments is allowed")
  .optional();

// ----------------------------------------------------------------------------
// 49.1  Ticket creation
// ----------------------------------------------------------------------------

export const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(5000),
  category: z.enum(TICKET_CATEGORIES),
  priority: z.enum(TICKET_PRIORITIES).default("MEDIUM"),
  bookingId: z.string().uuid().optional(),
  attachments: attachmentList,
});

export const ticketIdParamSchema = z.object({ id: z.string().uuid() });

export const listTicketsQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ----------------------------------------------------------------------------
// 49.2  Admin listing / assignment / workflow
// ----------------------------------------------------------------------------

export const adminListTicketsQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assignedTo: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  /** Free-text search over ticket number / subject. */
  search: z.string().trim().min(1).max(120).optional(),
  /** When "true", only unassigned tickets. */
  unassigned: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const assignTicketSchema = z.object({
  /** Support staff (ADMIN / SUB_ADMIN) user id to assign, or null to unassign. */
  assignedTo: z.string().uuid().nullable(),
});

export const updateTicketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
  /** Optional resolution / status-change note added to the thread. */
  note: z.string().trim().max(2000).optional(),
});

// ----------------------------------------------------------------------------
// 49.3  Ticket communication
// ----------------------------------------------------------------------------

export const createMessageSchema = z.object({
  message: z.string().trim().min(1).max(5000),
  attachments: attachmentList,
  /** Staff-only internal note (hidden from the customer). Ignored for users. */
  internal: z.coerce.boolean().optional(),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type CreateMessageInput = z.infer<typeof createMessageSchema>;
