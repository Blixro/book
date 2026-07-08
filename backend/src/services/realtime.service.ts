/**
 * ============================================================================
 * REALTIME (SOCKET.IO) SERVICE  — STUB  (Task 41.4 — Requirement 20.5)
 * ============================================================================
 *
 * In-app notifications are intended to be pushed to connected clients in real
 * time over Socket.io so the notification center / unread-count badge update
 * live. The Socket.io server itself is wired up in Phase 27; until then this
 * module provides a STUBBED emitter with the exact surface the rest of the
 * codebase will call, so the notification dispatch pipeline can already invoke
 * "emit to user" without depending on the transport.
 *
 * When the real server lands, `registerRealtimeEmitter` is called once at
 * startup with the concrete emit implementation (e.g. a wrapper around
 * `io.to(room).emit(...)`), and every existing call site starts delivering for
 * real — no other changes required.
 * ============================================================================
 */

import { logger } from "../utils/logger";
import { config } from "../config";

/** A function that delivers an event payload to a specific user's sockets. */
export type RealtimeEmitter = (
  userId: string,
  event: string,
  payload: unknown
) => void;

/** Standard event names emitted to the client notification center. */
export const RealtimeEvents = {
  NOTIFICATION_NEW: "notification:new",
  NOTIFICATION_UNREAD_COUNT: "notification:unread-count",
} as const;

/**
 * The active emitter. Defaults to a no-op stub that simply logs in dev. Phase
 * 27 replaces it via `registerRealtimeEmitter`.
 */
let activeEmitter: RealtimeEmitter = (userId, event, _payload) => {
  if (config.nodeEnv === "development") {
    logger.debug("[socket stub] emit", { userId, event });
  }
};

/**
 * Register the real Socket.io-backed emitter (called once from server startup
 * in Phase 27). Passing `null` resets back to the no-op stub.
 */
export function registerRealtimeEmitter(emitter: RealtimeEmitter | null): void {
  activeEmitter = emitter ?? ((userId, event) => {
    if (config.nodeEnv === "development") {
      logger.debug("[socket stub] emit", { userId, event });
    }
  });
}

/**
 * Emit an event to a single user's connected sockets. Safe to call even when
 * the real transport is not yet wired up (it degrades to the stub). Never
 * throws — realtime delivery is best-effort and must not break the caller.
 */
export function emitToUser(
  userId: string,
  event: string,
  payload: unknown
): void {
  try {
    activeEmitter(userId, event, payload);
  } catch (err) {
    logger.warn("Realtime emit failed (ignored)", {
      userId,
      event,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
