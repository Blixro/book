/**
 * ============================================================================
 * SOCKET.IO SERVER  (Task 69.1 — Socket.io server setup)
 * ============================================================================
 *
 * Wires a Socket.io server onto the existing HTTP server and provides:
 *
 *   1. AUTHENTICATION
 *      A handshake middleware verifies a JWT (sent via `auth.token`,
 *      `Authorization: Bearer ...`, or a `token` query param) using the same
 *      access secret as the REST API. Unauthenticated sockets are rejected.
 *
 *   2. CONNECTION MANAGEMENT
 *      On connect each socket joins a personal room `user:{userId}` (and, for
 *      vendors, `vendor:{vendorId}`) so the app can address a user across all
 *      of their devices/tabs. Connection/disconnection is logged and tracked.
 *
 *   3. ROOM-BASED MESSAGING
 *      Clients may join/leave booking and conversation rooms (e.g.
 *      `booking:{id}`) — but only after a lightweight authorization check, so a
 *      user cannot subscribe to arbitrary rooms. Server-side emit helpers route
 *      events to user rooms.
 *
 *   4. REALTIME EMITTER REGISTRATION
 *      `initSocketServer` registers a concrete emitter with
 *      {@link registerRealtimeEmitter} so existing notification dispatch code
 *      (which already calls `emitToUser`) starts delivering live with no other
 *      changes.
 *
 * The module is defensive: if Socket.io initialization fails, the HTTP server
 * keeps serving REST traffic — realtime simply stays on the no-op stub.
 * ============================================================================
 */

import type { Server as HttpServer } from "http";
import { Server as SocketIOServer, Socket } from "socket.io";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { logger } from "../utils/logger";
import { registerRealtimeEmitter } from "./realtime.service";
import {
  getBookingParticipants,
  canAccessBookingChat,
} from "./chat.service";

/** Authenticated socket carries the decoded identity. */
interface AuthedSocketData {
  userId: string;
  role: string;
  vendorId?: string;
}

/** The active Socket.io server instance (null until initialized). */
let io: SocketIOServer | null = null;

/** Room name helpers — single source of truth for room conventions. */
export const Rooms = {
  user: (userId: string) => `user:${userId}`,
  vendor: (vendorId: string) => `vendor:${vendorId}`,
  booking: (bookingId: string) => `booking:${bookingId}`,
  admins: () => `role:admins`,
} as const;

/** Realtime event names for the per-booking chat (Task 70). */
export const ChatEvents = {
  /** A new chat message was posted to the booking room. */
  MESSAGE_NEW: "chat:message",
  /** A participant marked the conversation read (read receipts). */
  MESSAGE_READ: "chat:read",
  /** Transient typing indicator relayed between participants. */
  TYPING: "chat:typing",
} as const;

/** Extract a bearer/handshake token from a connecting socket. */
function extractToken(socket: Socket): string | null {
  const authToken = (socket.handshake.auth as { token?: string } | undefined)?.token;
  if (authToken) return authToken.replace(/^Bearer\s+/i, "");

  const header = socket.handshake.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);

  const queryToken = socket.handshake.query?.token;
  if (typeof queryToken === "string" && queryToken) return queryToken;

  return null;
}

/**
 * Handshake authentication middleware. Verifies the JWT and attaches the
 * decoded identity to `socket.data`. Rejects the connection on any failure.
 */
function authenticateSocket(
  socket: Socket,
  next: (err?: Error) => void
): void {
  try {
    const token = extractToken(socket);
    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = jwt.verify(token, config.jwt.accessSecret) as {
      userId: string;
      role: string;
      vendorId?: string;
    };

    const data = socket.data as AuthedSocketData;
    data.userId = decoded.userId;
    data.role = decoded.role;
    data.vendorId = decoded.vendorId;

    next();
  } catch {
    next(new Error("Invalid or expired token"));
  }
}

/**
 * Initialize the Socket.io server on the provided HTTP server. Idempotent:
 * subsequent calls return the existing instance.
 */
export function initSocketServer(httpServer: HttpServer): SocketIOServer | null {
  if (io) return io;

  try {
    const corsOrigins = process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(",")
      : [config.urls.frontend, config.urls.vendor, config.urls.admin];

    io = new SocketIOServer(httpServer, {
      cors: {
        origin: corsOrigins,
        credentials: true,
        methods: ["GET", "POST"],
      },
      // Keep payloads small; this transport is for notifications/light events.
      maxHttpBufferSize: 1e6,
      pingTimeout: 30000,
    });

    io.use(authenticateSocket);

    io.on("connection", handleConnection);

    // Register the concrete emitter so emitToUser(...) delivers live.
    registerRealtimeEmitter((userId, event, payload) => {
      io?.to(Rooms.user(userId)).emit(event, payload);
    });

    logger.info("Socket.io server initialized");
    return io;
  } catch (error) {
    logger.error("Socket.io initialization failed - realtime disabled", error);
    io = null;
    return null;
  }
}

/** Per-connection setup: join personal rooms and register event handlers. */
function handleConnection(socket: Socket): void {
  const data = socket.data as AuthedSocketData;

  // Join personal + role rooms so the user is addressable across devices.
  socket.join(Rooms.user(data.userId));
  if (data.vendorId) socket.join(Rooms.vendor(data.vendorId));
  if (data.role === "ADMIN" || data.role === "SUPER_ADMIN" || data.role === "SUB_ADMIN") {
    socket.join(Rooms.admins());
  }

  logger.debug("Socket connected", {
    socketId: socket.id,
    userId: data.userId,
    role: data.role,
  });

  // Allow clients to subscribe to a booking conversation room, but ONLY after
  // verifying the connected user is a participant of that booking (customer,
  // the vendor's owner account, or platform staff). This prevents a user from
  // subscribing to arbitrary booking rooms and reading others' chats.
  socket.on("room:join", (room: unknown) => {
    if (typeof room !== "string" || !room.startsWith("booking:")) return;
    const bookingId = room.slice("booking:".length);
    if (!bookingId) return;

    void (async () => {
      try {
        const participants = await getBookingParticipants(bookingId);
        if (
          participants &&
          canAccessBookingChat({ id: data.userId, role: data.role }, participants)
        ) {
          socket.join(room);
          socket.emit("room:joined", { room });
        } else {
          socket.emit("room:denied", { room });
        }
      } catch (err) {
        logger.warn("room:join authorization failed", {
          room,
          error: err instanceof Error ? err.message : String(err),
        });
        socket.emit("room:denied", { room });
      }
    })();
  });

  socket.on("room:leave", (room: unknown) => {
    if (typeof room === "string") {
      socket.leave(room);
      socket.emit("room:left", { room });
    }
  });

  // Relay a transient typing indicator to the rest of a booking room. Only
  // honored for rooms the socket has actually joined (so it cannot be used to
  // probe arbitrary rooms).
  socket.on("chat:typing", (payload: unknown) => {
    if (!payload || typeof payload !== "object") return;
    const bookingId = (payload as { bookingId?: unknown }).bookingId;
    if (typeof bookingId !== "string") return;
    const room = Rooms.booking(bookingId);
    if (!socket.rooms.has(room)) return;
    socket.to(room).emit(ChatEvents.TYPING, {
      bookingId,
      userId: data.userId,
    });
  });

  socket.on("disconnect", (reason) => {
    logger.debug("Socket disconnected", {
      socketId: socket.id,
      userId: data.userId,
      reason,
    });
  });
}

/** Emit an event to all of a user's connected sockets. */
export function emitToUserRoom(
  userId: string,
  event: string,
  payload: unknown
): void {
  io?.to(Rooms.user(userId)).emit(event, payload);
}

/** Emit an event to everyone in a booking room. */
export function emitToBooking(
  bookingId: string,
  event: string,
  payload: unknown
): void {
  io?.to(Rooms.booking(bookingId)).emit(event, payload);
}

/** Emit an event to all connected admins. */
export function emitToAdmins(event: string, payload: unknown): void {
  io?.to(Rooms.admins()).emit(event, payload);
}

/** Count of currently connected sockets (for monitoring/health). */
export async function getConnectedSocketCount(): Promise<number> {
  if (!io) return 0;
  const sockets = await io.fetchSockets();
  return sockets.length;
}

/** The active Socket.io instance (or null). */
export function getIO(): SocketIOServer | null {
  return io;
}

/** Gracefully close the Socket.io server (used on shutdown). */
export async function closeSocketServer(): Promise<void> {
  if (io) {
    await io.close();
    io = null;
    registerRealtimeEmitter(null);
    logger.info("Socket.io server closed");
  }
}
