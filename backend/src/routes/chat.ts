import { Router, Response } from "express";
import { authenticate, AuthRequest } from "../middleware/auth";
import { validate, validateRequest } from "../middleware/validate";
import { NotFoundError, ForbiddenError, ConflictError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { logger } from "../utils/logger";
import {
  bookingIdParamSchema,
  sendMessageSchema,
  listMessagesQuerySchema,
} from "../validators/chat";
import {
  getBookingParticipants,
  canAccessBookingChat,
  getOrCreateRoomForBooking,
  postMessage,
  listMessages,
  markRoomRead,
  countUnread,
} from "../services/chat.service";
import { emitToBooking, ChatEvents } from "../services/socket.service";
import { dispatchNotification } from "../services/notification.service";

// ============================================================================
// BOOKING CHAT ROUTES  (Task 70 — live chat support)
// ----------------------------------------------------------------------------
// Mounted at /chat. A per-booking conversation between the customer and the
// vendor (platform staff may moderate). Storage is the source of truth
// (ChatRoom + ChatMessage); Socket.io provides live delivery to everyone in the
// `booking:{id}` room.
//
//   • GET  /chat/bookings/:bookingId            -> get-or-create room + meta
//   • GET  /chat/bookings/:bookingId/messages   -> paginated history
//   • POST /chat/bookings/:bookingId/messages   -> send a message
//   • POST /chat/bookings/:bookingId/read       -> mark conversation read
//
// Attachments are S3 URLs uploaded via the existing /upload endpoints; the chat
// API stores references only.
// ============================================================================

const router = Router();

/**
 * Resolve the booking participants and authorize the caller. Throws 404 when
 * the booking is missing and 403 when the caller is not a participant.
 */
async function authorizeBookingChat(req: AuthRequest, bookingId: string) {
  const participants = await getBookingParticipants(bookingId);
  if (!participants) throw new NotFoundError("Booking not found");
  if (!canAccessBookingChat({ id: req.user!.id, role: req.user!.role }, participants)) {
    throw new ForbiddenError("You do not have access to this conversation");
  }
  return participants;
}

// ---------------------------------------------------------------------------
// GET /chat/bookings/:bookingId — get-or-create the room + unread count
// ---------------------------------------------------------------------------
router.get(
  "/bookings/:bookingId",
  authenticate,
  validateRequest({ params: bookingIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookingId = String(req.params.bookingId);
    await authorizeBookingChat(req, bookingId);

    const room = await getOrCreateRoomForBooking(bookingId);
    const unread = await countUnread(room.id, req.user!.id);

    res.json({
      success: true,
      data: { ...room, unread, room: `booking:${bookingId}` },
    });
  })
);

// ---------------------------------------------------------------------------
// GET /chat/bookings/:bookingId/messages — paginated history
// ---------------------------------------------------------------------------
router.get(
  "/bookings/:bookingId/messages",
  authenticate,
  validateRequest({
    params: bookingIdParamSchema,
    query: listMessagesQuerySchema,
  }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookingId = String(req.params.bookingId);
    await authorizeBookingChat(req, bookingId);

    const room = await getOrCreateRoomForBooking(bookingId);
    const { limit, before } = req.query as unknown as {
      limit: number;
      before?: string;
    };

    const messages = await listMessages(room.id, { limit, before });
    res.json({
      success: true,
      data: messages,
      roomId: room.id,
    });
  })
);

// ---------------------------------------------------------------------------
// POST /chat/bookings/:bookingId/messages — send a message
// ---------------------------------------------------------------------------
router.post(
  "/bookings/:bookingId/messages",
  authenticate,
  validateRequest({ params: bookingIdParamSchema }),
  validate(sendMessageSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookingId = String(req.params.bookingId);
    const participants = await authorizeBookingChat(req, bookingId);

    const room = await getOrCreateRoomForBooking(bookingId);
    if (room.status === "CLOSED") {
      throw new ConflictError("This conversation is closed");
    }

    const body = req.body as { message: string; attachments: string[] };
    const message = await postMessage({
      roomId: room.id,
      senderId: req.user!.id,
      senderRole: req.user!.role,
      message: body.message,
      attachments: body.attachments,
    });

    // Real-time fan-out to everyone currently in the booking room.
    emitToBooking(bookingId, ChatEvents.MESSAGE_NEW, {
      bookingId,
      roomId: room.id,
      message,
    });

    // Notify the OTHER participant out-of-band (in-app + their preferences) so
    // they see the message even when not connected to the socket.
    const recipientUserId =
      req.user!.id === participants.customerUserId
        ? participants.vendorUserId
        : participants.customerUserId;

    if (recipientUserId && recipientUserId !== req.user!.id) {
      void dispatchNotification({
        userId: recipientUserId,
        type: "CHAT_MESSAGE",
        title: "New message",
        message:
          body.message?.slice(0, 140) ||
          (body.attachments.length ? "Sent an attachment" : "New message"),
        data: { bookingId, roomId: room.id, messageId: message.id },
        channels: ["IN_APP"],
      }).catch((err) => logger.warn("Chat notification failed (ignored)", err));
    }

    res.status(201).json({ success: true, data: message });
  })
);

// ---------------------------------------------------------------------------
// POST /chat/bookings/:bookingId/read — mark the conversation read
// ---------------------------------------------------------------------------
router.post(
  "/bookings/:bookingId/read",
  authenticate,
  validateRequest({ params: bookingIdParamSchema }),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const bookingId = String(req.params.bookingId);
    await authorizeBookingChat(req, bookingId);

    const room = await getOrCreateRoomForBooking(bookingId);
    const marked = await markRoomRead(room.id, req.user!.id);

    // Let the other side update their read receipts live.
    if (marked > 0) {
      emitToBooking(bookingId, ChatEvents.MESSAGE_READ, {
        bookingId,
        roomId: room.id,
        readerId: req.user!.id,
        at: new Date().toISOString(),
      });
    }

    res.json({ success: true, data: { marked } });
  })
);

export default router;
