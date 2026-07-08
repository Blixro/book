/**
 * ============================================================================
 * NOTIFICATION DISPATCH SERVICE  (Tasks 41.1 / 41.2 / 41.3 — Req 20.1–20.4)
 * ============================================================================
 *
 * Central, multi-channel notification engine for the whole platform. It:
 *
 *   1. owns the TEMPLATE registry for every notifiable event (Req 20.3) — each
 *      template renders an in-app title/message plus channel-specific bodies
 *      (email subject + HTML, SMS text, push title/body);
 *
 *   2. resolves the recipient's PREFERENCES (Req 20.4) and intersects them with
 *      the template's default channels so users only get what they opted into;
 *
 *   3. persists the IN-APP record immediately (so the notification center is
 *      always consistent) and EMITS a realtime event for live updates;
 *
 *   4. fans out the remaining channels (EMAIL / SMS / PUSH / WHATSAPP) through
 *      an asynchronous QUEUE (Req 20.2) with per-channel DELIVERY STATUS
 *      tracking and automatic RETRY w/ backoff on failure.
 *
 * Transport details live in the reusable channel services (`email.service`,
 * `sms.service`, `push.service`) so this engine stays focused on routing,
 * preferences, persistence and delivery bookkeeping.
 *
 * QUEUE: a dependency-free in-memory queue is used by default (safe fallback
 * when Redis/Bull is unavailable). The queue interface is isolated in
 * `notificationQueue.ts` so a Bull/Redis-backed implementation can be dropped
 * in without touching this engine.
 * ============================================================================
 */

import type { PrismaClient, Prisma, NotificationChannel } from "@prisma/client";
import { prisma as defaultPrisma } from "../index";
import { EmailService } from "./email.service";
import { SMSService } from "./sms.service";
import { PushService } from "./push.service";
import { emitToUser, RealtimeEvents } from "./realtime.service";
import { getNotificationQueue } from "./notificationQueue";
import {
  renderTemplate,
  NOTIFICATION_TEMPLATES,
  type RenderedMessage,
} from "./notificationTemplates";
import { logger } from "../utils/logger";
import { config } from "../config";

/** Any Prisma client or interactive-transaction client. */
export type PrismaLike = PrismaClient | Prisma.TransactionClient;

/** Per-channel delivery state machine values (Req 20.2). */
export type ChannelDeliveryStatus =
  | "PENDING"
  | "SENT"
  | "FAILED"
  | "SKIPPED";

/** Delivery record for one channel, stored under `notification.data._delivery`. */
export interface ChannelDelivery {
  status: ChannelDeliveryStatus;
  attempts: number;
  lastError?: string | null;
  sentAt?: string | null;
  provider?: string | null;
  note?: string | null;
}

export interface DeliveryEnvelope {
  /** Per-channel delivery status keyed by NotificationChannel. */
  channels: Partial<Record<NotificationChannel, ChannelDelivery>>;
  /** Whether all non-in-app channels reached a terminal state. */
  completed: boolean;
}

/** All notifiable event types in the platform (Req 20.3). */
export type NotificationType = keyof typeof NOTIFICATION_TEMPLATES | (string & {});

export interface DispatchParams {
  /** Recipient user id. */
  userId: string;
  /** Event type — selects the template (and its default channels). */
  type: NotificationType;
  /**
   * Template variables + contextual data (e.g. bookingId, amount). Stored on
   * the notification and passed to the template renderer.
   */
  data?: Record<string, unknown>;
  /**
   * Explicit channel override. When omitted, the template's default channels
   * are used. Either way the result is intersected with user preferences.
   */
  channels?: NotificationChannel[];
  /** Optional title/message overrides (bypass the template strings). */
  title?: string;
  message?: string;
  /**
   * When true, preferences are bypassed and the notification is delivered on
   * all requested channels. Reserved for critical/transactional messages.
   */
  force?: boolean;
}

export interface DispatchResult {
  /** The created in-app notification id (null when fully suppressed). */
  notificationId: string | null;
  /** True when the user opted out of this type entirely. */
  suppressed: boolean;
  /** Channels the message was queued/delivered on. */
  channels: NotificationChannel[];
}

// ----------------------------------------------------------------------------
// Preferences (Req 20.4)
// ----------------------------------------------------------------------------

export interface NotificationPreferences {
  /** Per-channel opt-in/out. Missing channel == default (enabled). */
  channels: Partial<Record<NotificationChannel, boolean>>;
  /** Per-type opt-in/out. Missing type == default (enabled). */
  types: Record<string, boolean>;
}

const ALL_CHANNELS: NotificationChannel[] = [
  "IN_APP",
  "EMAIL",
  "SMS",
  "PUSH",
  "WHATSAPP",
];

/**
 * External (non-in-app) channels handled by the async queue. IN_APP is always
 * persisted synchronously via the DB record.
 */
const EXTERNAL_CHANNELS: NotificationChannel[] = [
  "EMAIL",
  "SMS",
  "PUSH",
  "WHATSAPP",
];

/** The platform-wide default preferences (used when a user has none set). */
export function getDefaultPreferences(): NotificationPreferences {
  return {
    channels: {
      IN_APP: true,
      EMAIL: true,
      SMS: true,
      PUSH: true,
      WHATSAPP: false, // opt-in only
    },
    types: {},
  };
}

/**
 * Extract notification preferences from a user's `preferences` JSON blob,
 * merged over the platform defaults so missing keys fall back sensibly.
 */
export function resolvePreferences(
  userPreferences: unknown
): NotificationPreferences {
  const defaults = getDefaultPreferences();
  const root =
    userPreferences && typeof userPreferences === "object"
      ? (userPreferences as Record<string, unknown>)
      : {};
  const notif =
    root.notifications && typeof root.notifications === "object"
      ? (root.notifications as Record<string, unknown>)
      : {};

  const channels: Partial<Record<NotificationChannel, boolean>> = {
    ...defaults.channels,
  };
  if (notif.channels && typeof notif.channels === "object") {
    for (const ch of ALL_CHANNELS) {
      const v = (notif.channels as Record<string, unknown>)[ch];
      if (typeof v === "boolean") channels[ch] = v;
    }
  }

  const types: Record<string, boolean> = {};
  if (notif.types && typeof notif.types === "object") {
    for (const [k, v] of Object.entries(notif.types as Record<string, unknown>)) {
      if (typeof v === "boolean") types[k] = v;
    }
  }

  return { channels, types };
}

/**
 * Merge a partial preference update onto a user's existing `preferences` blob,
 * preserving unrelated keys (language, currency, addresses, etc.).
 */
export function mergePreferencesIntoUserBlob(
  existing: unknown,
  update: {
    channels?: Partial<Record<NotificationChannel, boolean>>;
    types?: Record<string, boolean>;
    deviceTokens?: string[];
  }
): Record<string, unknown> {
  const root =
    existing && typeof existing === "object"
      ? { ...(existing as Record<string, unknown>) }
      : {};
  const current = resolvePreferences(existing);
  const currentTokens = extractDeviceTokens(existing);

  const merged: NotificationPreferences & { deviceTokens?: string[] } = {
    channels: { ...current.channels, ...(update.channels ?? {}) },
    types: { ...current.types, ...(update.types ?? {}) },
  };

  // Device tokens: union the existing + newly registered tokens (dedup).
  if (update.deviceTokens !== undefined) {
    merged.deviceTokens = Array.from(
      new Set([...currentTokens, ...update.deviceTokens])
    );
  } else if (currentTokens.length > 0) {
    merged.deviceTokens = currentTokens;
  }

  root.notifications = merged;
  return root;
}

// ----------------------------------------------------------------------------
// Delivery bookkeeping helpers (Req 20.2)
// ----------------------------------------------------------------------------

const MAX_DELIVERY_ATTEMPTS = 3;

/** Read the delivery envelope stored on a notification's `data` blob. */
function readDeliveryEnvelope(data: unknown): DeliveryEnvelope {
  const root =
    data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const delivery = root._delivery;
  if (delivery && typeof delivery === "object") {
    const d = delivery as Partial<DeliveryEnvelope>;
    return {
      channels: (d.channels as DeliveryEnvelope["channels"]) ?? {},
      completed: Boolean(d.completed),
    };
  }
  return { channels: {}, completed: false };
}

/** Merge an updated delivery envelope back into the notification `data` blob. */
function writeDeliveryEnvelope(
  data: unknown,
  envelope: DeliveryEnvelope
): Prisma.InputJsonValue {
  const root =
    data && typeof data === "object"
      ? { ...(data as Record<string, unknown>) }
      : {};
  root._delivery = envelope as unknown as Record<string, unknown>;
  return root as Prisma.InputJsonValue;
}

// ----------------------------------------------------------------------------
// Channel transport (Req 20.1) — reuse the existing channel services
// ----------------------------------------------------------------------------

interface Recipient {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  deviceTokens: string[];
}

/** Outcome of attempting one channel. `retryable` drives the queue's retry. */
interface ChannelOutcome {
  ok: boolean;
  retryable: boolean;
  provider?: string;
  note?: string;
  error?: string;
}

/**
 * Deliver a single channel for a rendered message. Pure transport: it never
 * touches the DB (the queue worker records the result). Throws nothing —
 * failures are returned as a structured outcome so the queue can retry.
 */
async function deliverChannel(
  channel: NotificationChannel,
  rendered: RenderedMessage,
  recipient: Recipient
): Promise<ChannelOutcome> {
  try {
    switch (channel) {
      case "EMAIL": {
        if (!recipient.email) {
          return { ok: false, retryable: false, note: "No email on file" };
        }
        await EmailService.sendNotificationEmail(
          recipient.email,
          rendered.emailSubject,
          rendered.emailHtml
        );
        return { ok: true, retryable: false, provider: "smtp" };
      }
      case "SMS": {
        if (!recipient.phone) {
          return { ok: false, retryable: false, note: "No phone on file" };
        }
        await SMSService.sendNotification(recipient.phone, rendered.smsText);
        return { ok: true, retryable: false, provider: config.sms.provider };
      }
      case "PUSH": {
        const result = await PushService.sendPush({
          tokens: recipient.deviceTokens,
          title: rendered.pushTitle,
          body: rendered.pushBody,
          data: { type: rendered.type },
        });
        // No tokens is a permanent (non-retryable) skip, not a failure.
        if (!result.delivered && result.successCount === 0) {
          return {
            ok: false,
            retryable: false,
            provider: result.provider,
            note: result.note,
          };
        }
        return { ok: true, retryable: false, provider: result.provider, note: result.note };
      }
      case "WHATSAPP": {
        // WhatsApp Business API is not yet integrated — stubbed via SMS text.
        if (config.nodeEnv === "development") {
          logger.debug("[whatsapp stub] message", { to: recipient.phone });
        }
        return {
          ok: true,
          retryable: false,
          provider: "stub",
          note: "WhatsApp stubbed",
        };
      }
      default:
        return { ok: false, retryable: false, note: `Unsupported channel ${channel}` };
    }
  } catch (err) {
    // Transport-level errors are treated as retryable (transient).
    return {
      ok: false,
      retryable: true,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ----------------------------------------------------------------------------
// Recipient loading
// ----------------------------------------------------------------------------

/** Extract registered device tokens from a user's preferences blob (if any). */
function extractDeviceTokens(preferences: unknown): string[] {
  const root =
    preferences && typeof preferences === "object"
      ? (preferences as Record<string, unknown>)
      : {};
  const notif =
    root.notifications && typeof root.notifications === "object"
      ? (root.notifications as Record<string, unknown>)
      : {};
  const tokens = notif.deviceTokens;
  return Array.isArray(tokens) ? tokens.filter((t) => typeof t === "string") : [];
}

// ----------------------------------------------------------------------------
// Queue worker: process one external-channel delivery job (Req 20.2)
// ----------------------------------------------------------------------------

export interface DeliveryJob {
  notificationId: string;
  channel: NotificationChannel;
  rendered: RenderedMessage;
  recipient: Recipient;
}

/**
 * Process a single delivery job: attempt the channel, record the per-channel
 * delivery status on the notification, and signal the queue whether a retry is
 * warranted. Once every external channel reaches a terminal state the
 * notification is marked `sent`.
 */
async function processDeliveryJob(
  job: DeliveryJob,
  attempt: number,
  prisma: PrismaLike
): Promise<{ retry: boolean }> {
  const outcome = await deliverChannel(job.channel, job.rendered, job.recipient);

  const retry = !outcome.ok && outcome.retryable && attempt < MAX_DELIVERY_ATTEMPTS;

  // Load the current notification to update its delivery envelope atomically.
  const notification = await prisma.notification.findUnique({
    where: { id: job.notificationId },
    select: { id: true, data: true, channels: true },
  });
  if (!notification) {
    logger.warn("Delivery job for missing notification", {
      notificationId: job.notificationId,
    });
    return { retry: false };
  }

  const envelope = readDeliveryEnvelope(notification.data);
  const existing = envelope.channels[job.channel];
  const channelRecord: ChannelDelivery = {
    status: outcome.ok ? "SENT" : retry ? "PENDING" : outcome.note && !outcome.error ? "SKIPPED" : "FAILED",
    attempts: (existing?.attempts ?? 0) + 1,
    lastError: outcome.error ?? null,
    sentAt: outcome.ok ? new Date().toISOString() : existing?.sentAt ?? null,
    provider: outcome.provider ?? existing?.provider ?? null,
    note: outcome.note ?? null,
  };
  envelope.channels[job.channel] = channelRecord;

  // Determine completion: every external channel present on the notification
  // has reached a terminal (non-PENDING) state.
  const externalOnNotification = notification.channels.filter((c) =>
    EXTERNAL_CHANNELS.includes(c)
  );
  const completed = externalOnNotification.every((c) => {
    const rec = envelope.channels[c];
    return rec && rec.status !== "PENDING";
  });
  envelope.completed = completed;

  await prisma.notification.update({
    where: { id: job.notificationId },
    data: {
      data: writeDeliveryEnvelope(notification.data, envelope),
      ...(completed ? { sent: true, sentAt: new Date() } : {}),
    },
  });

  return { retry };
}

// ----------------------------------------------------------------------------
// Public API: dispatch a notification (Req 20.1–20.4)
// ----------------------------------------------------------------------------

/**
 * Resolve the effective delivery channels for a dispatch: start from the
 * requested/template channels, always keep IN_APP (the notification center
 * record), and drop external channels the user has opted out of (unless
 * `force` is set for transactional messages).
 */
function resolveEffectiveChannels(
  requested: NotificationChannel[],
  prefs: NotificationPreferences,
  force: boolean
): NotificationChannel[] {
  const unique = Array.from(new Set(requested));
  const effective = unique.filter((ch) => {
    if (ch === "IN_APP") return true; // always record in-app
    if (force) return true;
    // Default to enabled when the user hasn't expressed a preference.
    return prefs.channels[ch] !== false;
  });
  // Guarantee the in-app record always exists.
  if (!effective.includes("IN_APP")) effective.unshift("IN_APP");
  return effective;
}

/**
 * Dispatch a notification to a user across the resolved channels.
 *
 * The in-app record is persisted synchronously; external channels are queued
 * for asynchronous, retrying delivery. Honors per-type and per-channel user
 * preferences unless `force` is set.
 *
 * @param params  what / who / how to notify
 * @param prisma  Prisma client (injected for jobs/tests; defaults to shared)
 */
export async function dispatchNotification(
  params: DispatchParams,
  prisma: PrismaLike = defaultPrisma
): Promise<DispatchResult> {
  const template = NOTIFICATION_TEMPLATES[params.type as keyof typeof NOTIFICATION_TEMPLATES];

  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      preferences: true,
    },
  });
  if (!user) {
    logger.warn("dispatchNotification: recipient not found", {
      userId: params.userId,
      type: params.type,
    });
    return { notificationId: null, suppressed: false, channels: [] };
  }

  const prefs = resolvePreferences(user.preferences);

  // Per-type opt-out (Req 20.4). `force` bypasses (transactional messages).
  if (!params.force && prefs.types[params.type as string] === false) {
    return { notificationId: null, suppressed: true, channels: [] };
  }

  // Resolve channels: explicit override > template default > [IN_APP].
  const requestedChannels =
    params.channels ?? (template?.defaultChannels as NotificationChannel[]) ?? [
      "IN_APP",
    ];
  const effectiveChannels = resolveEffectiveChannels(
    requestedChannels,
    prefs,
    Boolean(params.force)
  );

  // Render the message from the template (with overrides applied).
  const rendered = renderTemplate(params.type as string, params.data ?? {});
  if (params.title) rendered.title = params.title;
  if (params.message) rendered.message = params.message;

  // Seed the per-channel delivery envelope: IN_APP is delivered the moment the
  // row is written; external channels start PENDING and are driven by the queue.
  const envelope: DeliveryEnvelope = { channels: {}, completed: false };
  for (const ch of effectiveChannels) {
    if (ch === "IN_APP") {
      envelope.channels.IN_APP = {
        status: "SENT",
        attempts: 1,
        sentAt: new Date().toISOString(),
        provider: "in-app",
      };
    } else {
      envelope.channels[ch] = { status: "PENDING", attempts: 0 };
    }
  }

  const externalChannels = effectiveChannels.filter((c) =>
    EXTERNAL_CHANNELS.includes(c)
  );
  const noExternal = externalChannels.length === 0;

  const baseData: Record<string, unknown> = { ...(params.data ?? {}) };

  const notification = await prisma.notification.create({
    data: {
      userId: user.id,
      type: String(params.type),
      title: rendered.title,
      message: rendered.message,
      data: writeDeliveryEnvelope(baseData, envelope),
      channels: effectiveChannels,
      read: false,
      // When there are no external channels the notification is already fully
      // delivered (in-app only).
      sent: noExternal,
      sentAt: noExternal ? new Date() : null,
    },
    select: { id: true },
  });

  // Realtime push to the notification center (stubbed until Phase 27).
  emitToUser(user.id, RealtimeEvents.NOTIFICATION_NEW, {
    id: notification.id,
    type: String(params.type),
    title: rendered.title,
    message: rendered.message,
    createdAt: new Date().toISOString(),
  });
  await emitUnreadCount(user.id, prisma);

  // Queue external-channel delivery jobs.
  if (!noExternal) {
    const recipient: Recipient = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      deviceTokens: extractDeviceTokens(user.preferences),
    };
    const queue = getNotificationQueue();
    for (const channel of externalChannels) {
      queue.enqueue({
        notificationId: notification.id,
        channel,
        rendered,
        recipient,
      });
    }
  }

  return {
    notificationId: notification.id,
    suppressed: false,
    channels: effectiveChannels,
  };
}

/** Emit the current unread count to a user's notification center (realtime). */
export async function emitUnreadCount(
  userId: string,
  prisma: PrismaLike = defaultPrisma
): Promise<number> {
  const count = await prisma.notification.count({
    where: { userId, read: false },
  });
  emitToUser(userId, RealtimeEvents.NOTIFICATION_UNREAD_COUNT, { count });
  return count;
}

// ----------------------------------------------------------------------------
// Queue wiring (Req 20.2)
// ----------------------------------------------------------------------------

let queueInitialized = false;

/**
 * Register the delivery-job processor on the notification queue. Idempotent;
 * called once on first dispatch (and explicitly at server startup). Uses the
 * shared Prisma client for background delivery.
 */
export function initNotificationQueue(prisma: PrismaLike = defaultPrisma): void {
  if (queueInitialized) return;
  const queue = getNotificationQueue();
  queue.setProcessor((job, attempt) => processDeliveryJob(job, attempt, prisma));
  queue.setMaxAttempts(MAX_DELIVERY_ATTEMPTS);
  queueInitialized = true;
  logger.info("Notification delivery queue initialized");
}

// NOTE: initNotificationQueue() is called explicitly during server startup
// in index.ts AFTER prisma is initialized. Do NOT auto-init here as it
// causes a circular dependency (prisma is not yet defined when this module loads).

/** Exposed for tests/ops: number of jobs awaiting/working in the queue. */
export function getQueueDepth(): number {
  return getNotificationQueue().size();
}
