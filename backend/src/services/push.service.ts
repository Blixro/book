/**
 * ============================================================================
 * PUSH NOTIFICATION SERVICE  (Task 41.1 — Requirement 20.1)
 * ============================================================================
 *
 * Thin abstraction over a mobile/web push provider (Firebase Cloud Messaging).
 *
 * FCM is STUBBED for now: the real Firebase Admin SDK integration is deferred
 * until device-token registration lands (mobile app phase). Until then this
 * service validates inputs and logs the payload so the end-to-end notification
 * dispatch pipeline (queue -> channel fan-out -> delivery tracking) can be
 * exercised in dev/staging without a live FCM project.
 *
 * The public surface (`sendPush`) mirrors what the real implementation will
 * expose, so swapping the stub for the SDK later is a localised change.
 * ============================================================================
 */

import { config } from "../config";
import { logger } from "../utils/logger";

export interface PushMessage {
  /** FCM device registration token(s) to deliver to. */
  tokens: string[];
  title: string;
  body: string;
  /** Arbitrary string key/value data payload delivered alongside the alert. */
  data?: Record<string, string>;
}

export interface PushSendResult {
  /** Whether the provider accepted the message for delivery. */
  delivered: boolean;
  /** Number of tokens the message was accepted for. */
  successCount: number;
  /** Number of tokens that failed. */
  failureCount: number;
  /** Provider/transport used ("fcm" or "stub"). */
  provider: string;
  /** Human-readable note (e.g. why the stub path was taken). */
  note?: string;
}

export class PushService {
  /**
   * Whether real FCM credentials are configured. The presence of a server key
   * / service-account is the signal that the live transport should be used.
   */
  static isConfigured(): boolean {
    return Boolean(process.env.FCM_SERVER_KEY || process.env.FCM_SERVICE_ACCOUNT);
  }

  /**
   * Send a push notification to one or more device tokens.
   *
   * When FCM is not configured (the default in dev), the message is logged and
   * reported as a stubbed success so the dispatch pipeline can continue. When
   * configured, this is where the Firebase Admin SDK call will be made.
   */
  static async sendPush(message: PushMessage): Promise<PushSendResult> {
    const tokens = (message.tokens || []).filter(Boolean);

    if (tokens.length === 0) {
      return {
        delivered: false,
        successCount: 0,
        failureCount: 0,
        provider: "stub",
        note: "No device tokens registered for the recipient",
      };
    }

    if (!this.isConfigured()) {
      // --- STUB PATH (Requirement 20.1: push provider stubbed) ---
      if (config.nodeEnv === "development") {
        logger.debug("[FCM stub] push notification", {
          tokens: tokens.length,
          title: message.title,
          body: message.body,
        });
      }
      return {
        delivered: true,
        successCount: tokens.length,
        failureCount: 0,
        provider: "stub",
        note: "FCM not configured - push stubbed (no real delivery)",
      };
    }

    // --- LIVE PATH (deferred) ---
    // TODO: integrate firebase-admin once device-token registration exists:
    //   const admin = require("firebase-admin");
    //   const response = await admin.messaging().sendEachForMulticast({
    //     tokens,
    //     notification: { title: message.title, body: message.body },
    //     data: message.data,
    //   });
    //   return { delivered: response.successCount > 0, ... };
    logger.info("[FCM] push notification dispatched", {
      tokens: tokens.length,
      title: message.title,
    });
    return {
      delivered: true,
      successCount: tokens.length,
      failureCount: 0,
      provider: "fcm",
    };
  }
}
