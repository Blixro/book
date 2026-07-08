/**
 * ============================================================================
 * AUDIT LOGGING SERVICE  (Task 73 — Audit logging)
 * ============================================================================
 *
 * Centralized, reusable audit trail for:
 *   - admin actions (approvals, status changes, config edits)
 *   - sensitive data access (viewing PII, bank/PAN details, exports)
 *   - payment operations (order creation, verification, refunds, payouts)
 *   - privacy/GDPR operations (data export, account deletion)
 *
 * Writes to the `AuditLog` Prisma model. Every write is BEST-EFFORT: an audit
 * failure is logged but never propagated to the caller, so auditing can never
 * break a business operation.
 *
 * There are two entry points:
 *   - `writeAuditLog(...)` — call directly from any service/handler.
 *   - `auditAction(...)`   — Express middleware factory that records an entry
 *     after a successful (2xx/3xx) response, deriving the actor + request
 *     metadata automatically.
 * ============================================================================
 */

import type { Request, Response, NextFunction } from "express";
import { Prisma, PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "../index";
import { logger } from "../utils/logger";

/** Canonical audit action names. Use these constants to keep actions stable. */
export const AuditActions = {
  // Admin / management
  VENDOR_APPROVED: "VENDOR_APPROVED",
  VENDOR_REJECTED: "VENDOR_REJECTED",
  VENDOR_SUSPENDED: "VENDOR_SUSPENDED",
  USER_BLOCKED: "USER_BLOCKED",
  USER_STATUS_CHANGED: "USER_STATUS_CHANGED",
  COMMISSION_RULE_UPDATED: "COMMISSION_RULE_UPDATED",
  SETTINGS_UPDATED: "SETTINGS_UPDATED",
  // Sensitive data access
  SENSITIVE_DATA_ACCESSED: "SENSITIVE_DATA_ACCESSED",
  DATA_EXPORTED: "DATA_EXPORTED",
  // Payment operations
  PAYMENT_ORDER_CREATED: "PAYMENT_ORDER_CREATED",
  PAYMENT_VERIFIED: "PAYMENT_VERIFIED",
  PAYMENT_REFUNDED: "PAYMENT_REFUNDED",
  PAYOUT_PROCESSED: "PAYOUT_PROCESSED",
  ESCROW_RELEASED: "ESCROW_RELEASED",
  // Privacy / GDPR
  PRIVACY_DATA_EXPORT: "PRIVACY_DATA_EXPORT",
  ACCOUNT_DELETION_REQUESTED: "ACCOUNT_DELETION_REQUESTED",
  ACCOUNT_ANONYMIZED: "ACCOUNT_ANONYMIZED",
} as const;

export type AuditAction =
  | (typeof AuditActions)[keyof typeof AuditActions]
  | string;

export interface AuditLogInput {
  /** The acting user's id (null for system/anonymous actions). */
  userId?: string | null;
  /** Canonical action name (see {@link AuditActions}). */
  action: AuditAction;
  /** The kind of entity affected, e.g. "VENDOR", "BOOKING", "USER". */
  entityType: string;
  /** The affected entity's id, when applicable. */
  entityId?: string | null;
  /** Previous values (for change tracking). */
  oldValues?: unknown;
  /** New values (for change tracking). */
  newValues?: unknown;
  /** Source IP address of the request. */
  ipAddress?: string | null;
  /** Originating user-agent string. */
  userAgent?: string | null;
}

/** Coerce an arbitrary value into a Prisma JSON input (or JsonNull). */
function toJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === undefined || value === null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
}

/**
 * Write a single audit log entry. Best-effort: never throws.
 *
 * @param input  - the audit entry fields
 * @param client - optional Prisma client/transaction (defaults to the shared client)
 */
export async function writeAuditLog(
  input: AuditLogInput,
  client: PrismaClient | Prisma.TransactionClient = defaultPrisma
): Promise<void> {
  try {
    await client.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        oldValues: toJson(input.oldValues),
        newValues: toJson(input.newValues),
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
  } catch (error) {
    logger.error("Failed to write audit log", error);
  }
}

interface AuthedRequest extends Request {
  user?: { id: string; role: string };
}

/** Extract request metadata (actor id, ip, user-agent) for an audit entry. */
export function auditContextFromRequest(req: Request): {
  userId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
} {
  const r = req as AuthedRequest;
  const ua = req.headers["user-agent"];
  return {
    userId: r.user?.id ?? null,
    ipAddress: req.ip ?? null,
    userAgent: Array.isArray(ua) ? ua[0] : ua ?? null,
  };
}

/**
 * Convenience wrapper that records an audit entry using request-derived actor
 * and network metadata.
 */
export async function auditFromRequest(
  req: Request,
  params: Omit<AuditLogInput, "userId" | "ipAddress" | "userAgent">,
  client?: PrismaClient | Prisma.TransactionClient
): Promise<void> {
  const ctx = auditContextFromRequest(req);
  await writeAuditLog({ ...params, ...ctx }, client);
}

/**
 * Express middleware factory that records an audit entry AFTER a successful
 * response (status < 400). Useful for blanket-auditing sensitive read/write
 * endpoints without sprinkling calls through handlers.
 *
 * The `entityIdParam` (default "id") is read from `req.params` to capture the
 * affected entity id.
 */
export function auditAction(options: {
  action: AuditAction;
  entityType: string;
  entityIdParam?: string;
}) {
  const { action, entityType, entityIdParam = "id" } = options;
  return (req: Request, res: Response, next: NextFunction): void => {
    res.on("finish", () => {
      if (res.statusCode >= 400) return; // only audit successful operations
      const entityId = (req.params?.[entityIdParam] as string) ?? null;
      void auditFromRequest(req, { action, entityType, entityId });
    });
    next();
  };
}
