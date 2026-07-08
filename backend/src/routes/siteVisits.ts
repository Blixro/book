import { Router, Response } from "express";
import { Prisma, SiteVisitStatus } from "@prisma/client";
import { prisma } from "../index";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
  BadRequestError,
} from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import {
  createSiteVisitSchema,
  confirmSiteVisitSchema,
  updateSiteVisitStatusSchema,
  rescheduleSiteVisitSchema,
  siteVisitFeedbackSchema,
  listSiteVisitsQuerySchema,
  siteVisitIdParamSchema,
  VisitSlotInput,
} from "../validators/siteVisit";

// ============================================================================
// SITE VISIT ROUTES  (Tasks 36.1 – 36.4, Requirements 7.1 – 7.4)
// ----------------------------------------------------------------------------
// Mounted at /site-visits. A user proposes preferred slots, the owning vendor
// confirms one (sharing the meeting address + contact), the visit moves through
// its lifecycle, and the user submits post-visit feedback that drives a simple
// lead score the vendor can use to prioritise follow-up.
// ============================================================================

const router = Router();

// Base API descriptor (public) — confirms the router is mounted.
router.get("/", (_req, res) => {
  res.json({ success: true, resource: "site-visits" });
});

// ----------------------------------------------------------------------------
// PERSISTED JSON SHAPES (see validators/siteVisit.ts for the rationale)
// ----------------------------------------------------------------------------

interface StoredSlot {
  date: string; // ISO timestamp
  timeRange: string;
}

interface VisitHistoryEntry {
  at: string; // ISO timestamp
  by: string; // user id of the actor
  actorRole: "USER" | "VENDOR" | "ADMIN";
  action: string; // e.g. REQUESTED, CONFIRMED, RESCHEDULED, STATUS:COMPLETED
  note?: string;
}

/** The full request payload persisted on `SiteVisit.preferredSlots`. */
interface PreferredSlotsPayload {
  slots: StoredSlot[];
  purpose?: string;
  requirements?: string;
  guestCount?: number;
  contact?: { name?: string; phone?: string };
  history: VisitHistoryEntry[];
}

/** The confirmed-slot payload persisted on `SiteVisit.confirmedSlot`. */
interface ConfirmedSlotPayload extends StoredSlot {
  confirmedBy: "VENDOR";
  confirmedAt: string;
  meetingAddress?: string;
  contact?: { name?: string; phone?: string };
  note?: string;
}

/** The post-visit feedback persisted on `SiteVisit.feedback`. */
interface FeedbackPayload {
  rating: number;
  comment?: string;
  interestedInBooking: boolean;
  leadScore: number;
  submittedAt: string;
}

// ----------------------------------------------------------------------------
// HELPERS
// ----------------------------------------------------------------------------

/**
 * Forward status transitions allowed for a site visit (Requirement 7.3).
 * Terminal states (COMPLETED / NO_SHOW / CANCELLED) accept no further changes.
 */
const SITE_VISIT_TRANSITIONS: Record<SiteVisitStatus, SiteVisitStatus[]> = {
  REQUESTED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "NO_SHOW", "CANCELLED"],
  COMPLETED: [],
  NO_SHOW: [],
  CANCELLED: [],
};

const slotToStored = (s: VisitSlotInput): StoredSlot => ({
  date: s.date.toISOString(),
  timeRange: s.timeRange,
});

const readPayload = (raw: Prisma.JsonValue | null): PreferredSlotsPayload => {
  const obj = (raw as Partial<PreferredSlotsPayload> | null) ?? {};
  return {
    slots: Array.isArray(obj.slots) ? (obj.slots as StoredSlot[]) : [],
    purpose: obj.purpose,
    requirements: obj.requirements,
    guestCount: obj.guestCount,
    contact: obj.contact,
    history: Array.isArray(obj.history)
      ? (obj.history as VisitHistoryEntry[])
      : [],
  };
};

const actorRoleFor = (req: AuthRequest, vendorUserId?: string | null) => {
  const role = req.user!.role;
  if (role === "ADMIN" || role === "SUB_ADMIN") return "ADMIN" as const;
  if (req.user!.id === vendorUserId) return "VENDOR" as const;
  return "USER" as const;
};

/**
 * Compute a 0–100 lead score from post-visit feedback (Requirement 7.4).
 * Interest in booking dominates; the visit rating and completion contribute the
 * remainder. Vendors use this to prioritise follow-up on the warmest leads.
 */
function computeLeadScore(params: {
  rating: number;
  interestedInBooking: boolean;
  completed: boolean;
}): number {
  const interestWeight = params.interestedInBooking ? 55 : 0;
  const ratingWeight = Math.round((params.rating / 5) * 30); // up to 30
  const completionWeight = params.completed ? 15 : 0;
  return Math.max(0, Math.min(100, interestWeight + ratingWeight + completionWeight));
}

/**
 * Load a site visit and enforce access: the requesting customer, the owning
 * vendor, or an admin may view/act on it. Returns the row with the vendor's
 * user id (for notifications + role detection).
 */
async function loadVisitForCaller(req: AuthRequest, id: string) {
  const visit = await prisma.siteVisit.findUnique({
    where: { id },
    include: {
      vendor: {
        select: {
          id: true,
          userId: true,
          businessName: true,
          businessAddress: true,
        },
      },
      service: { select: { id: true, name: true } },
      user: { select: { id: true, name: true, phone: true, email: true } },
    },
  });
  if (!visit) throw new NotFoundError("Site visit not found");

  const user = req.user!;
  const isOwner = visit.userId === user.id;
  const isVendor = !!user.vendorId && visit.vendorId === user.vendorId;
  const isAdmin = user.role === "ADMIN" || user.role === "SUB_ADMIN";
  if (!isOwner && !isVendor && !isAdmin) {
    throw new ForbiddenError("You do not have access to this site visit");
  }
  return { visit, isOwner, isVendor, isAdmin };
}

// ============================================================================
// 36.1  REQUEST A SITE VISIT — POST /site-visits
// ============================================================================

/**
 * POST /site-visits
 * A user proposes one or more preferred slots for visiting a service's venue.
 * The vendor is derived from the service. Visit preferences/requirements and an
 * append-only history log are stored alongside the slots, and the vendor is
 * notified of the new request.
 */
router.post(
  "/",
  authenticate,
  validate(createSiteVisitSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { serviceId, bookingId, preferredSlots, purpose, requirements, guestCount, contact } =
      req.body as {
        serviceId: string;
        bookingId?: string;
        preferredSlots: VisitSlotInput[];
        purpose?: string;
        requirements?: string;
        guestCount?: number;
        contact?: { name?: string; phone?: string };
      };

    const service = await prisma.service.findUnique({
      where: { id: serviceId },
      select: {
        id: true,
        name: true,
        vendorId: true,
        vendor: { select: { userId: true, businessName: true } },
      },
    });
    if (!service) throw new NotFoundError("Service not found");

    // If a booking is referenced, ensure it belongs to the requesting user and
    // matches the service (defensive — prevents cross-linking other bookings).
    if (bookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: { userId: true, serviceId: true },
      });
      if (!booking || booking.userId !== req.user!.id) {
        throw new NotFoundError("Booking not found");
      }
      if (booking.serviceId !== serviceId) {
        throw new BadRequestError("Booking does not match the selected service");
      }
    }

    const nowIso = new Date().toISOString();
    const payload: PreferredSlotsPayload = {
      slots: preferredSlots.map(slotToStored),
      purpose,
      requirements,
      guestCount,
      contact,
      history: [
        {
          at: nowIso,
          by: req.user!.id,
          actorRole: "USER",
          action: "REQUESTED",
        },
      ],
    };

    const visit = await prisma.$transaction(async (tx) => {
      const created = await tx.siteVisit.create({
        data: {
          userId: req.user!.id,
          vendorId: service.vendorId,
          serviceId: service.id,
          bookingId: bookingId ?? null,
          status: "REQUESTED",
          preferredSlots: payload as unknown as Prisma.InputJsonValue,
        },
      });

      // Notify the vendor of the incoming request (Requirement 7.1).
      if (service.vendor?.userId) {
        await tx.notification.create({
          data: {
            userId: service.vendor.userId,
            type: "SITE_VISIT_REQUESTED",
            title: "New site visit request",
            message: `A customer requested a site visit for "${service.name}" with ${payload.slots.length} proposed slot(s). Please confirm a time.`,
            data: { siteVisitId: created.id, serviceId: service.id },
            channels: ["IN_APP"],
          },
        });
      }

      return created;
    });

    res.status(201).json({
      success: true,
      message: "Site visit requested",
      data: visit,
    });
  })
);

// ============================================================================
// LISTINGS — GET /site-visits/my-visits  &  GET /site-visits/vendor
// ============================================================================

/**
 * GET /site-visits/my-visits
 * The authenticated user's own site-visit requests (most recent first).
 */
router.get(
  "/my-visits",
  authenticate,
  validateRequest({ query: listSiteVisitsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status, serviceId, page, limit } = req.query as unknown as {
      status?: SiteVisitStatus;
      serviceId?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.SiteVisitWhereInput = { userId: req.user!.id };
    if (status) where.status = status;
    if (serviceId) where.serviceId = serviceId;

    const skip = (page - 1) * limit;
    const [total, visits] = await Promise.all([
      prisma.siteVisit.count({ where }),
      prisma.siteVisit.findMany({
        where,
        include: {
          vendor: { select: { businessName: true } },
          service: { select: { name: true, serviceType: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: visits,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

/**
 * GET /site-visits/vendor
 * Site visits addressed to the authenticated vendor (their inbound requests).
 */
router.get(
  "/vendor",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ query: listSiteVisitsQuerySchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) throw new ForbiddenError("Vendor profile required");

    const { status, serviceId, page, limit } = req.query as unknown as {
      status?: SiteVisitStatus;
      serviceId?: string;
      page: number;
      limit: number;
    };

    const where: Prisma.SiteVisitWhereInput = { vendorId };
    if (status) where.status = status;
    if (serviceId) where.serviceId = serviceId;

    const skip = (page - 1) * limit;
    const [total, visits] = await Promise.all([
      prisma.siteVisit.count({ where }),
      prisma.siteVisit.findMany({
        where,
        include: {
          user: { select: { name: true, phone: true } },
          service: { select: { name: true, serviceType: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: visits,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

// ============================================================================
// DETAIL — GET /site-visits/:id
// ============================================================================

router.get(
  "/:id",
  authenticate,
  validateRequest({ params: siteVisitIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { visit } = await loadVisitForCaller(req, String(req.params.id));
    res.json({ success: true, data: visit });
  })
);

// ============================================================================
// 36.2  VENDOR CONFIRMATION — PUT /site-visits/:id/confirm
// ============================================================================

/**
 * PUT /site-visits/:id/confirm
 * The owning vendor confirms one slot (by index into the proposed slots, or by
 * supplying an explicit mutually-agreed slot) and shares the meeting address +
 * contact details. The visit moves REQUESTED → CONFIRMED and the customer is
 * notified with everything needed to attend (Requirement 7.2).
 */
router.put(
  "/:id/confirm",
  authenticate,
  authorize("VENDOR"),
  validateRequest({ params: siteVisitIdParamSchema }),
  validate(confirmSiteVisitSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { visit } = await loadVisitForCaller(req, String(req.params.id));

    if (!req.user!.vendorId || visit.vendorId !== req.user!.vendorId) {
      throw new ForbiddenError("Only the owning vendor can confirm this visit");
    }
    if (visit.status !== "REQUESTED") {
      throw new ConflictError(
        `Only REQUESTED visits can be confirmed (current status: ${visit.status}).`
      );
    }

    const { slotIndex, slot, meetingAddress, contactName, contactPhone, note } =
      req.body as {
        slotIndex?: number;
        slot?: VisitSlotInput;
        meetingAddress?: string;
        contactName?: string;
        contactPhone?: string;
        note?: string;
      };

    const payload = readPayload(visit.preferredSlots);

    // Resolve the chosen slot: an explicit slot wins, otherwise pick by index.
    let chosen: StoredSlot;
    if (slot) {
      chosen = slotToStored(slot);
    } else {
      if (slotIndex === undefined || slotIndex >= payload.slots.length) {
        throw new BadRequestError(
          `slotIndex is out of range (the request has ${payload.slots.length} proposed slot(s)).`
        );
      }
      chosen = payload.slots[slotIndex];
    }

    // Default the meeting contact to the vendor's account contact if omitted.
    const vendorContactName =
      contactName ?? visit.vendor.businessName ?? undefined;

    const confirmed: ConfirmedSlotPayload = {
      ...chosen,
      confirmedBy: "VENDOR",
      confirmedAt: new Date().toISOString(),
      meetingAddress,
      contact: { name: vendorContactName, phone: contactPhone },
      note,
    };

    payload.history.push({
      at: confirmed.confirmedAt,
      by: req.user!.id,
      actorRole: "VENDOR",
      action: "CONFIRMED",
      note,
    });

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.siteVisit.update({
        where: { id: visit.id },
        data: {
          status: "CONFIRMED",
          confirmedSlot: confirmed as unknown as Prisma.InputJsonValue,
          preferredSlots: payload as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.notification.create({
        data: {
          userId: visit.userId,
          type: "SITE_VISIT_CONFIRMED",
          title: "Site visit confirmed",
          message: `Your visit for "${visit.service.name}" is confirmed for ${chosen.timeRange} on ${new Date(chosen.date).toDateString()}.${meetingAddress ? ` Address: ${meetingAddress}.` : ""}`,
          data: {
            siteVisitId: visit.id,
            confirmedSlot: confirmed as unknown as Prisma.InputJsonValue,
          },
          channels: ["IN_APP"],
        },
      });

      return u;
    });

    res.json({
      success: true,
      message: "Site visit confirmed",
      data: updated,
    });
  })
);

// ============================================================================
// 36.3  STATUS MANAGEMENT — PUT /site-visits/:id/status
// ============================================================================

/**
 * PUT /site-visits/:id/status
 * Drive a lifecycle transition (Requirement 7.3). Marking COMPLETED / NO_SHOW
 * is the vendor's (or admin's) call; either party (or admin) may CANCEL.
 * Transitions are validated against SITE_VISIT_TRANSITIONS.
 */
router.put(
  "/:id/status",
  authenticate,
  validateRequest({ params: siteVisitIdParamSchema }),
  validate(updateSiteVisitStatusSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { visit, isOwner, isVendor, isAdmin } = await loadVisitForCaller(
      req,
      String(req.params.id)
    );
    const { status, note } = req.body as {
      status: SiteVisitStatus;
      note?: string;
    };

    const current = visit.status;
    const allowed = SITE_VISIT_TRANSITIONS[current] ?? [];
    if (!allowed.includes(status)) {
      throw new ConflictError(
        `Cannot transition a site visit from ${current} to ${status}.`
      );
    }

    // Only the vendor/admin may mark COMPLETED or NO_SHOW; CANCELLED is open to
    // either party. (CONFIRMED is reached via the dedicated /confirm route.)
    if ((status === "COMPLETED" || status === "NO_SHOW") && !(isVendor || isAdmin)) {
      throw new ForbiddenError(
        "Only the vendor or an admin can mark a visit completed or no-show."
      );
    }
    if (status === "CANCELLED" && !(isOwner || isVendor || isAdmin)) {
      throw new ForbiddenError("You cannot cancel this visit.");
    }

    const payload = readPayload(visit.preferredSlots);
    const actorRole = actorRoleFor(req, visit.vendor.userId);
    payload.history.push({
      at: new Date().toISOString(),
      by: req.user!.id,
      actorRole,
      action: `STATUS:${status}`,
      note,
    });

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.siteVisit.update({
        where: { id: visit.id },
        data: {
          status,
          preferredSlots: payload as unknown as Prisma.InputJsonValue,
        },
      });

      // Notify the counterparty of the status change.
      const notifyUserId =
        actorRole === "USER" ? visit.vendor.userId : visit.userId;
      if (notifyUserId) {
        await tx.notification.create({
          data: {
            userId: notifyUserId,
            type: `SITE_VISIT_${status}`,
            title: `Site visit ${status.toLowerCase().replace("_", " ")}`,
            message: `The site visit for "${visit.service.name}" is now ${status}.${note ? ` Note: ${note}` : ""}`,
            data: { siteVisitId: visit.id, status },
            channels: ["IN_APP"],
          },
        });
      }

      return u;
    });

    res.json({
      success: true,
      message: `Site visit marked ${status}`,
      data: updated,
    });
  })
);

// ============================================================================
// 36.3  RESCHEDULE — PUT /site-visits/:id/reschedule
// ============================================================================

/**
 * PUT /site-visits/:id/reschedule
 * Either party proposes new slots for a non-terminal visit. The visit resets to
 * REQUESTED (awaiting a fresh vendor confirmation), the previous confirmed slot
 * is cleared, and the change is recorded in the history (Requirement 7.3).
 */
router.put(
  "/:id/reschedule",
  authenticate,
  validateRequest({ params: siteVisitIdParamSchema }),
  validate(rescheduleSiteVisitSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { visit, isOwner, isVendor, isAdmin } = await loadVisitForCaller(
      req,
      String(req.params.id)
    );
    if (!isOwner && !isVendor && !isAdmin) {
      throw new ForbiddenError("You cannot reschedule this visit.");
    }
    if (visit.status === "COMPLETED" || visit.status === "CANCELLED" || visit.status === "NO_SHOW") {
      throw new ConflictError(
        `A ${visit.status} visit cannot be rescheduled.`
      );
    }

    const { preferredSlots, reason } = req.body as {
      preferredSlots: VisitSlotInput[];
      reason?: string;
    };

    const payload = readPayload(visit.preferredSlots);
    payload.slots = preferredSlots.map(slotToStored);
    const actorRole = actorRoleFor(req, visit.vendor.userId);
    payload.history.push({
      at: new Date().toISOString(),
      by: req.user!.id,
      actorRole,
      action: "RESCHEDULED",
      note: reason,
    });

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.siteVisit.update({
        where: { id: visit.id },
        data: {
          status: "REQUESTED",
          confirmedSlot: Prisma.JsonNull,
          preferredSlots: payload as unknown as Prisma.InputJsonValue,
        },
      });

      const notifyUserId =
        actorRole === "USER" ? visit.vendor.userId : visit.userId;
      if (notifyUserId) {
        await tx.notification.create({
          data: {
            userId: notifyUserId,
            type: "SITE_VISIT_RESCHEDULED",
            title: "Site visit reschedule proposed",
            message: `New slot(s) were proposed for the visit to "${visit.service.name}". Please review and confirm.${reason ? ` Reason: ${reason}` : ""}`,
            data: { siteVisitId: visit.id },
            channels: ["IN_APP"],
          },
        });
      }

      return u;
    });

    res.json({
      success: true,
      message: "Site visit rescheduled — awaiting confirmation",
      data: updated,
    });
  })
);

// ============================================================================
// 36.4  POST-VISIT FEEDBACK — POST /site-visits/:id/feedback
// ============================================================================

/**
 * POST /site-visits/:id/feedback
 * The customer submits a 1–5 rating, optional comment, and whether they are
 * interested in booking. A 0–100 lead score is computed and stored for the
 * vendor; submitting feedback marks a CONFIRMED visit as COMPLETED and notifies
 * the vendor with the lead score (Requirement 7.4).
 */
router.post(
  "/:id/feedback",
  authenticate,
  validateRequest({ params: siteVisitIdParamSchema }),
  validate(siteVisitFeedbackSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { visit, isOwner } = await loadVisitForCaller(
      req,
      String(req.params.id)
    );
    if (!isOwner) {
      throw new ForbiddenError("Only the visiting customer can submit feedback.");
    }
    if (visit.status === "CANCELLED" || visit.status === "REQUESTED") {
      throw new ConflictError(
        `Feedback can only be submitted after a visit. Current status: ${visit.status}.`
      );
    }
    if (visit.feedback) {
      throw new ConflictError("Feedback has already been submitted for this visit.");
    }

    const { rating, comment, interestedInBooking } = req.body as {
      rating: number;
      comment?: string;
      interestedInBooking: boolean;
    };

    // Submitting feedback implies the visit happened → COMPLETED (unless it was
    // already recorded as NO_SHOW, which we keep as-is).
    const completed = visit.status !== "NO_SHOW";
    const leadScore = computeLeadScore({ rating, interestedInBooking, completed });

    const feedback: FeedbackPayload = {
      rating,
      comment,
      interestedInBooking,
      leadScore,
      submittedAt: new Date().toISOString(),
    };

    const payload = readPayload(visit.preferredSlots);
    payload.history.push({
      at: feedback.submittedAt,
      by: req.user!.id,
      actorRole: "USER",
      action: "FEEDBACK_SUBMITTED",
    });

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.siteVisit.update({
        where: { id: visit.id },
        data: {
          status: completed ? "COMPLETED" : visit.status,
          feedback: feedback as unknown as Prisma.InputJsonValue,
          preferredSlots: payload as unknown as Prisma.InputJsonValue,
        },
      });

      if (visit.vendor.userId) {
        await tx.notification.create({
          data: {
            userId: visit.vendor.userId,
            type: "SITE_VISIT_FEEDBACK",
            title: "Site visit feedback received",
            message: `A customer rated their visit to "${visit.service.name}" ${rating}/5 and is ${interestedInBooking ? "interested" : "not interested"} in booking (lead score ${leadScore}/100).`,
            data: {
              siteVisitId: visit.id,
              rating,
              interestedInBooking,
              leadScore,
            },
            channels: ["IN_APP"],
          },
        });
      }

      return u;
    });

    res.status(201).json({
      success: true,
      message: "Feedback submitted",
      data: { ...updated, leadScore },
    });
  })
);

export default router;
