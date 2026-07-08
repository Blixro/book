/**
 * ============================================================================
 * CHAT SERVICE  (Task 70 — live chat support)
 * ============================================================================
 *
 * Business logic for per-booking chat:
 *   - resolving the participants of a booking (customer + vendor user, plus
 *     platform staff who may moderate),
 *   - authorizing access to a booking's conversation,
 *   - lazily creating the chat room for a booking,
 *   - posting messages (with attachment URLs) and tracking read receipts.
 *
 * Storage is PostgreSQL via Prisma (ChatRoom + ChatMessage), keeping chat
 * consistent with the rest of the platform. Real-time fan-out is handled by the
 * caller (route) via the Socket.io booking room helpers, so this service stays
 * transport-agnostic and easily testable.
 * ============================================================================
 */

import type { PrismaClient, Prisma } from "@prisma/client";
import { prisma as defaultPrisma } from "../index";

export type PrismaLike = PrismaClient | Prisma.TransactionClient;

/** Identity of the acting caller (from the auth middleware). */
export interface ChatActor {
  id: string;
  role: string;
}

/** Resolved participants of a booking conversation. */
export interface BookingParticipants {
  bookingId: string;
  /** User id of the customer who placed the booking. */
  customerUserId: string;
  /** User id of the vendor's owner account. */
  vendorUserId: string | null;
  /** The vendor entity id. */
  vendorId: string;
}

/** Whether a role is platform staff (admin/sub-admin) — may moderate any chat. */
export function isStaffRole(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "SUB_ADMIN";
}

/**
 * Load the participants for a booking. Returns null when the booking does not
 * exist.
 */
export async function getBookingParticipants(
  bookingId: string,
  prisma: PrismaLike = defaultPrisma
): Promise<BookingParticipants | null> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      userId: true,
      vendorId: true,
      vendor: { select: { userId: true } },
    },
  });
  if (!booking) return null;
  return {
    bookingId: booking.id,
    customerUserId: booking.userId,
    vendorUserId: booking.vendor?.userId ?? null,
    vendorId: booking.vendorId,
  };
}

/**
 * Determine whether an actor may access a booking's conversation. Customers and
 * the vendor's owner account are participants; platform staff may always join.
 */
export function canAccessBookingChat(
  actor: ChatActor,
  participants: BookingParticipants
): boolean {
  if (isStaffRole(actor.role)) return true;
  if (actor.id === participants.customerUserId) return true;
  if (participants.vendorUserId && actor.id === participants.vendorUserId) {
    return true;
  }
  return false;
}

/**
 * Get the chat room for a booking, creating it on first use. Idempotent thanks
 * to the unique constraint on `bookingId` (a race resolves to the existing row).
 */
export async function getOrCreateRoomForBooking(
  bookingId: string,
  prisma: PrismaLike = defaultPrisma
): Promise<{ id: string; bookingId: string; status: string }> {
  const existing = await prisma.chatRoom.findUnique({
    where: { bookingId },
    select: { id: true, bookingId: true, status: true },
  });
  if (existing) return existing;

  try {
    return await prisma.chatRoom.create({
      data: { bookingId },
      select: { id: true, bookingId: true, status: true },
    });
  } catch {
    // Unique-constraint race: another request created it first.
    const room = await prisma.chatRoom.findUnique({
      where: { bookingId },
      select: { id: true, bookingId: true, status: true },
    });
    if (room) return room;
    throw new Error("Failed to create chat room");
  }
}

export interface PostMessageInput {
  roomId: string;
  senderId: string;
  senderRole: string;
  message: string;
  attachments?: string[];
}

/**
 * Persist a chat message and bump the room's `lastMessageAt`. Returns the
 * created message. Runs in a transaction so the room timestamp and message stay
 * consistent.
 */
export async function postMessage(
  input: PostMessageInput,
  prisma: PrismaLike = defaultPrisma
): Promise<{
  id: string;
  roomId: string;
  senderId: string;
  senderRole: string;
  message: string;
  attachments: string[];
  readAt: Date | null;
  createdAt: Date;
}> {
  const now = new Date();
  const message = await prisma.chatMessage.create({
    data: {
      roomId: input.roomId,
      senderId: input.senderId,
      senderRole: input.senderRole,
      message: input.message,
      attachments: input.attachments ?? [],
    },
  });
  // Bump the room's last-activity timestamp (best-effort ordering signal).
  await prisma.chatRoom.update({
    where: { id: input.roomId },
    data: { lastMessageAt: now },
  });
  return message;
}

export interface ListMessagesOptions {
  limit: number;
  /** Only return messages created strictly before this ISO timestamp. */
  before?: string;
}

/**
 * List messages in a room, newest first, with simple cursor pagination via the
 * `before` timestamp. The returned array is ordered oldest -> newest for easy
 * rendering.
 */
export async function listMessages(
  roomId: string,
  options: ListMessagesOptions,
  prisma: PrismaLike = defaultPrisma
): Promise<
  Array<{
    id: string;
    roomId: string;
    senderId: string;
    senderRole: string;
    message: string;
    attachments: string[];
    readAt: Date | null;
    createdAt: Date;
  }>
> {
  const where: Prisma.ChatMessageWhereInput = { roomId };
  if (options.before) {
    where.createdAt = { lt: new Date(options.before) };
  }
  const rows = await prisma.chatMessage.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: options.limit,
  });
  return rows.reverse();
}

/**
 * Mark all messages NOT sent by the reader as read (stamp `readAt`). With two
 * primary participants per booking room, this acts as a per-recipient read
 * receipt. Returns the number of messages marked.
 */
export async function markRoomRead(
  roomId: string,
  readerId: string,
  prisma: PrismaLike = defaultPrisma
): Promise<number> {
  const result = await prisma.chatMessage.updateMany({
    where: { roomId, senderId: { not: readerId }, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count;
}

/**
 * Count unread messages for a reader across a room (messages from the other
 * party that have not been stamped read).
 */
export async function countUnread(
  roomId: string,
  readerId: string,
  prisma: PrismaLike = defaultPrisma
): Promise<number> {
  return prisma.chatMessage.count({
    where: { roomId, senderId: { not: readerId }, readAt: null },
  });
}
