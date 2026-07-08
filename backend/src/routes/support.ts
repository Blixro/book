import { Router, Response } from "express";
import { Prisma, TicketPriority, TicketStatus } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { EmailService } from "../services/email.service";
import { logger } from "../utils/logger";
import {
  createTicketSchema,
  ticketIdParamSchema,
  listTicketsQuerySchema,
  adminListTicketsQuerySchema,
  assignTicketSchema,
  updateTicketStatusSchema,
  createMessageSchema,
} from "../validators/support";

// ============================================================================
// SUPPORT TICKET ROUTES  (Task 49 — Req 19.1 – 19.3)
// ----------------------------------------------------------------------------
// Mounted at /support. A helpdesk built on the SupportTicket + TicketMessage
// models:
//
//   • 49.1  POST /support/tickets — any authenticated user (customer or vendor)
//            opens a ticket with a category (BOOKING / PAYMENT / TECHNICAL /
//            GENERAL) and priority. Each ticket gets a unique, human-readable
//            ticket number.
//   • 49.2  Admin listing + filtering, assignment to support staff, and status
//            workflow (OPEN → IN_PROGRESS → RESOLVED → CLOSED) with response /
//            resolution SLA timestamps.
//   • 49.3  Threaded messaging within a ticket, file attachments, staff-only
//            INTERNAL notes, and email/in-app notifications on updates.
// ============================================================================

const router = Router();

// Forward status transitions allowed in the helpdesk workflow (Req 19.2). A
// ticket may also be re-opened from RESOLVED/CLOSED back to IN_PROGRESS.
const STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  OPEN: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["RESOLVED", "CLOSED", "OPEN"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: ["IN_PROGRESS"],
};

/** Whether a role is platform support staff (admin / sub-admin). */
function isStaff(role: string): boolean {
  return role === "ADMIN" || role === "SUB_ADMIN";
}

/** Generate a unique, human-readable ticket number (e.g. TKT-LK3F8A-9Q2C). */
function generateTicketNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TKT-${ts}-${rand}`;
}

/** Best-effort email + in-app notification helper (never fails the request). */
async function notifyUser(
  userId: string,
  payload: {
    type: string;
    title: string;
    message: string;
    data?: Record<string, unknown>;
  }
): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        data: (payload.data as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        channels: ["IN_APP", "EMAIL"],
      },
    });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (user?.email) {
      await EmailService.sendNotificationEmail(
        user.email,
        payload.title,
        `<p>${payload.message}</p>`
      );
    }
  } catch (error) {
    logger.error("Failed to send support notification", error);
  }
}

// ============================================================================
// 49.1  CREATE A TICKET — POST /support/tickets
// ============================================================================

router.post(
  "/tickets",
  authenticate,
  validate(createTicketSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;
    const body = req.body as {
      subject: string;
      description: string;
      category: string;
      priority: TicketPriority;
      bookingId?: string;
      attachments?: string[];
    };

    // If the ticket references a booking, ensure the caller is a party to it.
    if (body.bookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: body.bookingId },
        select: { userId: true, vendor: { select: { userId: true } } },
      });
      if (!booking) throw new NotFoundError("Referenced booking not found");
      const isParty =
        booking.userId === userId ||
        booking.vendor?.userId === userId ||
        isStaff(req.user!.role);
      if (!isParty) {
        throw new ForbiddenError(
          "You can only raise a ticket for your own booking"
        );
      }
    }

    const ticket = await prisma.supportTicket.create({
      data: {
        ticketNumber: generateTicketNumber(),
        userId,
        bookingId: body.bookingId ?? null,
        subject: body.subject,
        description: body.description,
        category: body.category,
        priority: body.priority,
        status: "OPEN",
        // Persist the opening message as the first thread entry so the whole
        // conversation lives in one place (Req 19.3).
        messages: {
          create: {
            senderId: userId,
            senderRole: req.user!.role,
            message: body.description,
            attachments: body.attachments ?? [],
            internal: false,
          },
        },
      },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });

    res.status(201).json({
      success: true,
      message: "Support ticket created",
      data: ticket,
    });
  })
);

// ============================================================================
// 49.1  LIST MY TICKETS — GET /support/tickets
// ============================================================================

router.get(
  "/tickets",
  authenticate,
  validateRequest({ query: listTicketsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;
    const { status, category, priority, page, limit } = req.query as unknown as {
      status?: TicketStatus;
      category?: string;
      priority?: TicketPriority;
      page: number;
      limit: number;
    };

    const where: Prisma.SupportTicketWhereInput = { userId };
    if (status) where.status = status;
    if (category) where.category = category;
    if (priority) where.priority = priority;

    const skip = (page - 1) * limit;
    const [total, tickets] = await Promise.all([
      prisma.supportTicket.count({ where }),
      prisma.supportTicket.findMany({
        where,
        include: { _count: { select: { messages: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: tickets,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

// ============================================================================
// 49.2  ADMIN LISTING / FILTERING — GET /support/admin/tickets
// ============================================================================

router.get(
  "/admin/tickets",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ query: adminListTicketsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const {
      status,
      category,
      priority,
      assignedTo,
      userId,
      search,
      unassigned,
      page,
      limit,
    } = req.query as unknown as {
      status?: TicketStatus;
      category?: string;
      priority?: TicketPriority;
      assignedTo?: string;
      userId?: string;
      search?: string;
      unassigned?: boolean;
      page: number;
      limit: number;
    };

    const where: Prisma.SupportTicketWhereInput = {};
    if (status) where.status = status;
    if (category) where.category = category;
    if (priority) where.priority = priority;
    if (userId) where.userId = userId;
    if (unassigned) where.assignedTo = null;
    else if (assignedTo) where.assignedTo = assignedTo;
    if (search) {
      where.OR = [
        { ticketNumber: { contains: search, mode: "insensitive" } },
        { subject: { contains: search, mode: "insensitive" } },
      ];
    }

    const skip = (page - 1) * limit;
    const [total, tickets] = await Promise.all([
      prisma.supportTicket.count({ where }),
      prisma.supportTicket.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
          _count: { select: { messages: true } },
        },
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: tickets,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

// ============================================================================
// TICKET DETAIL — GET /support/tickets/:id
// ============================================================================

router.get(
  "/tickets/:id",
  authenticate,
  validateRequest({ params: ticketIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const ticketId = String(req.params.id);
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        messages: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!ticket) throw new NotFoundError("Ticket not found");

    const staff = isStaff(req.user!.role);
    if (!staff && ticket.userId !== req.user!.id) {
      throw new ForbiddenError("You do not have access to this ticket");
    }

    // Customers never see staff-only INTERNAL notes (Req 19.3).
    const messages = staff
      ? ticket.messages
      : ticket.messages.filter((m) => !m.internal);

    res.json({ success: true, data: { ...ticket, messages } });
  })
);

// ============================================================================
// 49.2  ASSIGNMENT — PUT /support/tickets/:id/assign
// ============================================================================

router.put(
  "/tickets/:id/assign",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: ticketIdParamSchema, body: assignTicketSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const ticketId = String(req.params.id);
    const { assignedTo } = req.body as { assignedTo: string | null };

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) throw new NotFoundError("Ticket not found");

    // When assigning to a staff member, validate they exist and are staff.
    if (assignedTo) {
      const agent = await prisma.user.findUnique({
        where: { id: assignedTo },
        select: { role: true },
      });
      if (!agent || !isStaff(agent.role)) {
        throw new ConflictError(
          "Tickets can only be assigned to support staff (ADMIN / SUB_ADMIN)"
        );
      }
    }

    const updated = await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        assignedTo,
        // Picking up an OPEN ticket moves it into progress automatically.
        ...(assignedTo && ticket.status === "OPEN"
          ? { status: "IN_PROGRESS" as TicketStatus }
          : {}),
      },
    });

    res.json({
      success: true,
      message: assignedTo ? "Ticket assigned" : "Ticket unassigned",
      data: updated,
    });
  })
);

// ============================================================================
// 49.2  STATUS WORKFLOW — PUT /support/tickets/:id/status
// ============================================================================

router.put(
  "/tickets/:id/status",
  authenticate,
  authorize("ADMIN", "SUB_ADMIN"),
  validateRequest({ params: ticketIdParamSchema, body: updateTicketStatusSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const ticketId = String(req.params.id);
    const { status, note } = req.body as { status: TicketStatus; note?: string };

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) throw new NotFoundError("Ticket not found");

    if (ticket.status === status) {
      throw new ConflictError(`Ticket is already ${status}`);
    }
    const allowed = STATUS_TRANSITIONS[ticket.status] ?? [];
    if (!allowed.includes(status)) {
      throw new ConflictError(
        `Cannot transition a ${ticket.status} ticket to ${status}`
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status,
          // Stamp resolution time on first resolve; clear on re-open.
          ...(status === "RESOLVED" ? { resolvedAt: new Date() } : {}),
          ...(status === "IN_PROGRESS" && ticket.status === "RESOLVED"
            ? { resolvedAt: null }
            : {}),
        },
      });

      // Record the status change as an internal note in the thread.
      await tx.ticketMessage.create({
        data: {
          ticketId,
          senderId: req.user!.id,
          senderRole: req.user!.role,
          message:
            note?.trim() ||
            `Ticket status changed from ${ticket.status} to ${status}.`,
          attachments: [],
          internal: true,
        },
      });

      return u;
    });

    // Notify the ticket owner about the status change (Req 19.3).
    await notifyUser(ticket.userId, {
      type: "SUPPORT_TICKET_UPDATED",
      title: `Your ticket ${ticket.ticketNumber} is now ${status}`,
      message:
        note?.trim() ||
        `Your support ticket "${ticket.subject}" status changed to ${status}.`,
      data: { ticketId, status },
    });

    res.json({
      success: true,
      message: "Ticket status updated",
      data: updated,
    });
  })
);

// ============================================================================
// 49.3  TICKET COMMUNICATION — POST /support/tickets/:id/messages
// ============================================================================

router.post(
  "/tickets/:id/messages",
  authenticate,
  validateRequest({ params: ticketIdParamSchema, body: createMessageSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const ticketId = String(req.params.id);
    const body = req.body as {
      message: string;
      attachments?: string[];
      internal?: boolean;
    };

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) throw new NotFoundError("Ticket not found");

    const staff = isStaff(req.user!.role);
    if (!staff && ticket.userId !== req.user!.id) {
      throw new ForbiddenError("You do not have access to this ticket");
    }
    if (ticket.status === "CLOSED") {
      throw new ConflictError(
        "This ticket is closed. Re-open it before adding messages."
      );
    }

    // Internal notes are a staff-only feature; ignore the flag for customers.
    const internal = staff ? body.internal === true : false;

    const result = await prisma.$transaction(async (tx) => {
      const message = await tx.ticketMessage.create({
        data: {
          ticketId,
          senderId: req.user!.id,
          senderRole: req.user!.role,
          message: body.message,
          attachments: body.attachments ?? [],
          internal,
        },
      });

      // Track the first staff response for SLA reporting (Req 19.2), and bump
      // an OPEN ticket into IN_PROGRESS on the first public staff reply.
      const ticketPatch: Prisma.SupportTicketUpdateInput = {};
      if (staff && !internal) {
        if (!ticket.firstResponseAt) ticketPatch.firstResponseAt = new Date();
        if (ticket.status === "OPEN") ticketPatch.status = "IN_PROGRESS";
      }
      if (Object.keys(ticketPatch).length > 0) {
        await tx.supportTicket.update({
          where: { id: ticketId },
          data: ticketPatch,
        });
      }

      return message;
    });

    // Notify the other party on a public message (Req 19.3).
    if (!internal) {
      if (staff) {
        await notifyUser(ticket.userId, {
          type: "SUPPORT_TICKET_REPLY",
          title: `New reply on ticket ${ticket.ticketNumber}`,
          message: `Support replied to your ticket "${ticket.subject}".`,
          data: { ticketId },
        });
      } else if (ticket.assignedTo) {
        await notifyUser(ticket.assignedTo, {
          type: "SUPPORT_TICKET_REPLY",
          title: `New customer reply on ticket ${ticket.ticketNumber}`,
          message: `The customer replied to ticket "${ticket.subject}".`,
          data: { ticketId },
        });
      }
    }

    res.status(201).json({
      success: true,
      message: "Message added",
      data: result,
    });
  })
);

export default router;
