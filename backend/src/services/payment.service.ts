/**
 * ============================================================================
 * RAZORPAY PAYMENT GATEWAY SERVICE  (Tasks 28.1 – 28.4)
 * ============================================================================
 *
 * Thin, well-typed wrapper around the Razorpay Node SDK plus the cryptographic
 * primitives used to authenticate gateway responses. This module is the single
 * place the rest of the codebase touches Razorpay, which keeps secret handling
 * and signature verification centralized and auditable.
 *
 * SECURITY MODEL
 * --------------
 * Two distinct HMAC-SHA256 signatures are verified here. Both use Node's
 * native `crypto` and a constant-time comparison (`crypto.timingSafeEqual`) so
 * the checks are not vulnerable to timing side-channels:
 *
 *   1. Checkout / handshake signature (POST /payments/verify)
 *      message = `${razorpay_order_id}|${razorpay_payment_id}`
 *      key     = RAZORPAY_KEY_SECRET
 *      Proves the success callback genuinely originates from Razorpay for the
 *      exact order + payment the client claims to have paid.
 *
 *   2. Webhook signature (POST /payments/webhook)
 *      message = the EXACT raw request body bytes (not the re-serialized JSON)
 *      key     = RAZORPAY_WEBHOOK_SECRET
 *      Proves an inbound webhook is authentic and untampered.
 *
 * We NEVER trust amounts, statuses, or identifiers supplied by the client.
 * Order amounts are always derived server-side from the milestone/booking, and
 * webhook bodies are only acted upon after their signature passes.
 *
 * If a required secret is not configured the verification helpers FAIL CLOSED
 * (return false / throw) rather than silently accepting unverified data.
 * ============================================================================
 */

import crypto from "crypto";
import Razorpay from "razorpay";
import { config } from "../config";
import { logger } from "../utils/logger";

// ----------------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------------

export interface CreateOrderParams {
  /** Amount in MAJOR currency units (rupees). Converted to paise internally. */
  amount: number;
  /** ISO 4217 currency code. Defaults to the configured currency (INR). */
  currency?: string;
  /** Your internal receipt reference (<= 40 chars, unique-ish). */
  receipt?: string;
  /** Free-form key/value notes stored on the order for reconciliation. */
  notes?: Record<string, string | number>;
}

export interface CreatedOrder {
  id: string;
  entity: string;
  amount: number; // paise
  amountDue: number; // paise
  amountPaid: number; // paise
  currency: string;
  receipt?: string;
  status: string;
  attempts: number;
  createdAt: number;
}

export interface VerifyCheckoutSignatureParams {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

// ----------------------------------------------------------------------------
// Client (lazy singleton)
// ----------------------------------------------------------------------------

let client: Razorpay | null = null;

/** Whether the gateway credentials required to talk to Razorpay are present. */
export function isRazorpayConfigured(): boolean {
  return Boolean(config.razorpay.keyId && config.razorpay.keySecret);
}

/** Whether a webhook secret is configured (required to verify webhooks). */
export function isWebhookConfigured(): boolean {
  return Boolean(config.razorpay.webhookSecret);
}

/**
 * Lazily construct (and memoize) the Razorpay client. Throws a clear error if
 * the credentials are missing so misconfiguration surfaces immediately instead
 * of producing opaque gateway failures.
 */
export function getRazorpayClient(): Razorpay {
  if (!isRazorpayConfigured()) {
    throw new Error(
      "Razorpay is not configured: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET"
    );
  }
  if (!client) {
    client = new Razorpay({
      key_id: config.razorpay.keyId,
      key_secret: config.razorpay.keySecret,
    });
  }
  return client;
}

/** The publishable key id (safe to hand to the frontend checkout). */
export function getPublishableKeyId(): string {
  return config.razorpay.keyId;
}

// ----------------------------------------------------------------------------
// Amount helpers (Razorpay works in the smallest currency unit — paise)
// ----------------------------------------------------------------------------

/** Convert rupees (major unit) to integer paise (subunit), rounded. */
export function rupeesToPaise(rupees: number): number {
  return Math.round(Number(rupees) * 100);
}

/** Convert integer paise (subunit) back to rupees (major unit). */
export function paiseToRupees(paise: number): number {
  return Math.round(Number(paise)) / 100;
}

// ----------------------------------------------------------------------------
// Order creation (Task 28.2)
// ----------------------------------------------------------------------------

/**
 * Create a Razorpay order for the supplied (rupee) amount. The amount is
 * converted to paise as required by the gateway. Receipt and notes are passed
 * through for reconciliation. Throws if Razorpay is not configured.
 */
export async function createRazorpayOrder(
  params: CreateOrderParams
): Promise<CreatedOrder> {
  const amountPaise = rupeesToPaise(params.amount);
  if (!(amountPaise > 0)) {
    throw new Error("Order amount must be greater than zero");
  }

  const rzp = getRazorpayClient();
  const order = await rzp.orders.create({
    amount: amountPaise,
    currency: params.currency ?? config.razorpay.currency,
    receipt: params.receipt,
    notes: params.notes,
  });

  return {
    id: order.id,
    entity: order.entity,
    amount: Number(order.amount),
    amountDue: Number(order.amount_due),
    amountPaid: Number(order.amount_paid),
    currency: order.currency,
    receipt: order.receipt,
    status: order.status,
    attempts: order.attempts,
    createdAt: order.created_at,
  };
}

// ----------------------------------------------------------------------------
// Signature verification (Tasks 28.1 / 28.3 / 28.4)
// ----------------------------------------------------------------------------

/**
 * Constant-time comparison of two hex signature strings. Returns false (rather
 * than throwing) for length mismatches so callers get a clean boolean.
 */
function safeCompareHex(expectedHex: string, providedHex: string): boolean {
  if (!expectedHex || !providedHex) return false;
  const expected = Buffer.from(expectedHex, "utf8");
  const provided = Buffer.from(providedHex, "utf8");
  if (expected.length !== provided.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, provided);
}

/** Compute an HMAC-SHA256 hex digest of `message` keyed by `secret`. */
function hmacSha256Hex(message: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(message).digest("hex");
}

/**
 * Verify the Razorpay checkout handshake signature returned to the frontend on
 * a successful payment. The canonical message is `${order_id}|${payment_id}`
 * signed with the API key secret.
 *
 * Returns false (fails closed) if the key secret is not configured.
 */
export function verifyCheckoutSignature(
  params: VerifyCheckoutSignatureParams
): boolean {
  const secret = config.razorpay.keySecret;
  if (!secret) {
    logger.error(
      "Cannot verify payment signature: RAZORPAY_KEY_SECRET is not set"
    );
    return false;
  }
  const message = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expected = hmacSha256Hex(message, secret);
  return safeCompareHex(expected, params.razorpaySignature);
}

/**
 * Verify an inbound webhook signature. The message MUST be the exact raw bytes
 * of the request body (not a re-serialized object), signed with the webhook
 * secret. The signature is delivered in the `X-Razorpay-Signature` header.
 *
 * Returns false (fails closed) if the webhook secret is not configured.
 */
export function verifyWebhookSignature(
  rawBody: Buffer | string,
  signature: string | undefined
): boolean {
  const secret = config.razorpay.webhookSecret;
  if (!secret) {
    logger.error(
      "Cannot verify webhook signature: RAZORPAY_WEBHOOK_SECRET is not set"
    );
    return false;
  }
  if (!signature) {
    return false;
  }
  const body =
    typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
  const expected = hmacSha256Hex(body, secret);
  return safeCompareHex(expected, signature);
}

// ----------------------------------------------------------------------------
// Gateway refunds (Task 31.5 — return escrowed funds to the payment method)
// ----------------------------------------------------------------------------

export interface GatewayRefundParams {
  /** The gateway payment id captured at verification time. */
  gatewayPaymentId: string;
  /** Amount to refund, in MAJOR units (rupees). Converted to paise internally. */
  amount: number;
  /** Optional notes passed through for reconciliation. */
  notes?: Record<string, string | number>;
  /** Optional idempotency-style speed hint ("normal" | "optimum"). */
  speed?: "normal" | "optimum";
}

export interface GatewayRefundResult {
  /** Whether a real gateway refund was issued (false = simulated, see below). */
  issued: boolean;
  /** The gateway refund id, when issued. */
  refundId?: string;
  /** Refund status reported by the gateway. */
  status?: string;
  /** Amount refunded, in rupees. */
  amount: number;
}

/**
 * Issue a refund against a captured Razorpay payment, returning funds to the
 * customer's original payment method.
 *
 * When the gateway is not configured (e.g. local/dev or a manual/offline
 * payment), this DOES NOT throw — it returns `issued: false` so the caller can
 * still record the escrow refund + booking state change. The escrow ledger
 * remains the source of truth; the gateway leg can be reconciled separately.
 */
export async function createGatewayRefund(
  params: GatewayRefundParams
): Promise<GatewayRefundResult> {
  const amount = Math.round(Number(params.amount) * 100) / 100;
  if (!(amount > 0)) {
    throw new Error("Refund amount must be greater than zero");
  }

  // No gateway configured, or no gateway payment id to refund against: skip the
  // external call and let the caller record the internal refund.
  if (!isRazorpayConfigured() || !params.gatewayPaymentId) {
    logger.warn(
      "Gateway refund skipped (gateway not configured or missing payment id) — recording internal refund only",
      { gatewayPaymentId: params.gatewayPaymentId, amount }
    );
    return { issued: false, amount };
  }

  const rzp = getRazorpayClient();
  const refund = await rzp.payments.refund(params.gatewayPaymentId, {
    amount: rupeesToPaise(amount),
    speed: params.speed ?? "normal",
    notes: params.notes,
  });

  return {
    issued: true,
    refundId: refund.id,
    status: refund.status ?? undefined,
    amount: paiseToRupees(Number(refund.amount ?? rupeesToPaise(amount))),
  };
}
