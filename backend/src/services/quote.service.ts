/**
 * ============================================================================
 * QUOTE & NEGOTIATION ENGINE  (Tasks 35.1 – 35.5)
 * ============================================================================
 *
 * Pure, side-effect-free helpers that power the quote request / negotiation
 * workflow. None of these functions touch Prisma, Express or any IO, so they
 * can be unit tested in isolation and reused by the quote routes.
 *
 * Responsibilities:
 *   - Itemise a quote (compute per-line totals).
 *   - Compute subtotal / taxes / total for a quote (35.2 / 35.3).
 *   - Resolve the next version number for a versioned negotiation (35.3).
 *   - Resolve a quote's validity expiry (35.2).
 *   - Build a chronological negotiation timeline (35.5).
 * ============================================================================
 */

/** Round to 2 decimal places, avoiding binary float artefacts. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Default GST rate (percent) applied to a quote's taxable amount. */
export const DEFAULT_QUOTE_TAX_PERCENT = 18;

/** Default validity window (days) for a freshly issued quote. */
export const DEFAULT_QUOTE_VALIDITY_DAYS = 7;

/** Default lifetime (days) of a quote request before it expires (Req 9.1). */
export const QUOTE_REQUEST_EXPIRY_DAYS = 7;

export interface QuoteItemInput {
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
}

export interface QuoteLineItem {
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  /** quantity × unitPrice, rounded to paisa. */
  total: number;
}

export interface QuoteTotals {
  items: QuoteLineItem[];
  subtotal: number;
  discount: number;
  taxPercent: number;
  /** Tax applied to (subtotal − discount). */
  taxes: number;
  /** subtotal − discount + taxes, never below 0. */
  total: number;
}

export interface ComputeQuoteTotalsParams {
  items: QuoteItemInput[];
  /** Flat discount applied before tax. Defaults to 0. */
  discount?: number;
  /** GST rate (percent) applied to the taxable amount. Defaults to 18. */
  taxPercent?: number;
}

/**
 * Itemise a quote and compute its subtotal, taxes and grand total.
 *
 *   line.total = quantity × unitPrice
 *   subtotal   = Σ line.total
 *   taxable    = max(subtotal − discount, 0)
 *   taxes      = taxable × taxPercent / 100
 *   total      = taxable + taxes
 *
 * @throws Error when no line items are supplied.
 */
export function computeQuoteTotals(
  params: ComputeQuoteTotalsParams
): QuoteTotals {
  if (!params.items || params.items.length === 0) {
    throw new Error("A quote must contain at least one line item");
  }

  const taxPercent = params.taxPercent ?? DEFAULT_QUOTE_TAX_PERCENT;
  const discountInput = round2(Math.max(params.discount ?? 0, 0));

  const items: QuoteLineItem[] = params.items.map((item) => {
    const quantity = Number(item.quantity);
    const unitPrice = round2(Number(item.unitPrice));
    if (!(quantity > 0)) {
      throw new Error(`Item "${item.name}" must have a positive quantity`);
    }
    if (!(unitPrice >= 0)) {
      throw new Error(`Item "${item.name}" must have a non-negative unit price`);
    }
    return {
      name: item.name,
      description: item.description,
      quantity,
      unitPrice,
      total: round2(quantity * unitPrice),
    };
  });

  const subtotal = round2(items.reduce((sum, i) => sum + i.total, 0));

  // Discount can never exceed the subtotal.
  const discount = round2(Math.min(discountInput, subtotal));
  const taxableAmount = round2(Math.max(subtotal - discount, 0));
  const taxes =
    taxPercent > 0 ? round2((taxableAmount * taxPercent) / 100) : 0;
  const total = round2(taxableAmount + taxes);

  return { items, subtotal, discount, taxPercent, taxes, total };
}

/**
 * Resolve the next quote version for a negotiation (35.3). Versions are 1-based
 * and strictly increasing (v1, v2, v3, …) regardless of which party issued the
 * preceding quotes.
 */
export function nextQuoteVersion(
  existingVersions: Array<{ version: number }>
): number {
  if (!existingVersions || existingVersions.length === 0) return 1;
  return existingVersions.reduce((max, q) => Math.max(max, q.version), 0) + 1;
}

/**
 * Resolve a quote's validity expiry (35.2). An explicit `validUntil` wins;
 * otherwise the expiry is `now + validityDays` (defaulting to 7 days).
 */
export function resolveQuoteValidUntil(params: {
  validUntil?: string | Date | null;
  validityDays?: number | null;
  now?: Date;
}): Date {
  const now = params.now ?? new Date();
  if (params.validUntil) {
    return new Date(params.validUntil);
  }
  const days = params.validityDays ?? DEFAULT_QUOTE_VALIDITY_DAYS;
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

/** Compute the default expiry for a new quote request (Req 9.1). */
export function resolveRequestExpiry(now: Date = new Date()): Date {
  return new Date(
    now.getTime() + QUOTE_REQUEST_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  );
}

/** A quote request is in a terminal (immutable) state. */
export function isTerminalRequestStatus(status: string): boolean {
  return status === "ACCEPTED" || status === "REJECTED" || status === "EXPIRED";
}

/**
 * Determine whether a quote request has expired as of `asOf`. Only requests
 * still open for negotiation can lapse into EXPIRED.
 */
export function isRequestExpired(
  request: { status: string; expiresAt: string | Date },
  asOf: Date = new Date()
): boolean {
  if (isTerminalRequestStatus(request.status)) return false;
  return new Date(request.expiresAt).getTime() < asOf.getTime();
}

export interface TimelineQuote {
  id: string;
  version: number;
  issuedBy: "VENDOR" | "USER";
  subtotal: number;
  discount: number;
  taxes: number;
  total: number;
  status: string;
  createdAt: string | Date;
}

export interface TimelineEntry {
  type: "REQUEST_CREATED" | "QUOTE" | "COUNTER" | "REQUEST_EXPIRES";
  at: string;
  actor: "USER" | "VENDOR" | "SYSTEM";
  version?: number;
  quoteId?: string;
  total?: number;
  status?: string;
  label: string;
}

/**
 * Build a chronological negotiation timeline (35.5) from a request and its
 * versioned quotes. The first quote in a negotiation is a "QUOTE"; every
 * subsequent version is a "COUNTER". A trailing entry records when the request
 * window closes.
 */
export function buildNegotiationTimeline(
  request: { createdAt: string | Date; expiresAt: string | Date },
  quotes: TimelineQuote[]
): TimelineEntry[] {
  const ordered = [...quotes].sort((a, b) => {
    if (a.version !== b.version) return a.version - b.version;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  const entries: TimelineEntry[] = [
    {
      type: "REQUEST_CREATED",
      at: new Date(request.createdAt).toISOString(),
      actor: "USER",
      label: "Quote request created",
    },
  ];

  ordered.forEach((q, index) => {
    const isCounter = index > 0;
    const actor = q.issuedBy;
    entries.push({
      type: isCounter ? "COUNTER" : "QUOTE",
      at: new Date(q.createdAt).toISOString(),
      actor,
      version: q.version,
      quoteId: q.id,
      total: q.total,
      status: q.status,
      label: isCounter
        ? `Counter-offer v${q.version} from ${actor === "VENDOR" ? "vendor" : "customer"} (₹${q.total})`
        : `Quote v${q.version} from ${actor === "VENDOR" ? "vendor" : "customer"} (₹${q.total})`,
    });
  });

  entries.push({
    type: "REQUEST_EXPIRES",
    at: new Date(request.expiresAt).toISOString(),
    actor: "SYSTEM",
    label: "Quote request expires",
  });

  return entries;
}
