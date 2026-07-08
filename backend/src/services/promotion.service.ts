/**
 * ============================================================================
 * PROMOTION CATALOGUE & DOMAIN SERVICE  (Tasks 45 – 46 — Req 15.1 – 15.5)
 * ============================================================================
 *
 * Central source of truth for the platform's paid-promotion products:
 *
 *   • FEATURED LISTINGS (Req 15.1 – 15.3)
 *       Four tiers (BRONZE / SILVER / GOLD / PLATINUM) each defining a price,
 *       a duration (days) and a search-ranking BOOST FACTOR. A purchased,
 *       active listing flips the underlying `Service.featured` flag (which the
 *       search ranker already weights) and tracks impressions / clicks until
 *       it expires.
 *
 *   • LEAD BOOST PACKAGES (Req 15.4 – 15.5)
 *       Bundles of quote-request "leads" (10 / 25 / 50 / 100) each with a price
 *       and a validity window. Incoming quote requests are allocated to vendors
 *       that hold an active boost (consuming one lead each) until the bundle is
 *       exhausted or expires.
 *
 * Keeping the catalogue + lifecycle math here (pure, deterministic, no I/O for
 * the pricing helpers) makes pricing unit-testable and guarantees the routes,
 * the search ranker and any background expiry jobs agree on the same numbers.
 * ============================================================================
 */

import type { FeaturedTier } from "@prisma/client";
import type { PrismaLike } from "./escrow.service";

// ----------------------------------------------------------------------------
// FEATURED LISTING CATALOGUE  (Req 15.1)
// ----------------------------------------------------------------------------

export interface FeaturedTierSpec {
  tier: FeaturedTier;
  /** One-time price for the promotion, in rupees. */
  price: number;
  /** Active duration in days from activation. */
  durationDays: number;
  /**
   * Search-ranking boost factor for the tier. Higher tiers rank above lower
   * tiers among featured results. The search engine weights the `featured`
   * flag; this factor is surfaced to clients and used for relative ordering of
   * competing featured listings.
   */
  boostFactor: number;
  /** Human-friendly label. */
  label: string;
}

export const FEATURED_TIERS: Record<FeaturedTier, FeaturedTierSpec> = {
  BRONZE: { tier: "BRONZE", price: 999, durationDays: 7, boostFactor: 1.5, label: "Bronze" },
  SILVER: { tier: "SILVER", price: 2499, durationDays: 15, boostFactor: 2.0, label: "Silver" },
  GOLD: { tier: "GOLD", price: 4999, durationDays: 30, boostFactor: 3.0, label: "Gold" },
  PLATINUM: { tier: "PLATINUM", price: 9999, durationDays: 60, boostFactor: 5.0, label: "Platinum" },
};

export const FEATURED_TIER_VALUES = Object.keys(FEATURED_TIERS) as FeaturedTier[];

export function getFeaturedTierSpec(tier: FeaturedTier): FeaturedTierSpec {
  const spec = FEATURED_TIERS[tier];
  if (!spec) {
    throw new Error(`Unknown featured tier: ${tier}`);
  }
  return spec;
}

// ----------------------------------------------------------------------------
// LEAD BOOST CATALOGUE  (Req 15.4)
// ----------------------------------------------------------------------------

export type LeadBoostPackageKey = "LEADS_10" | "LEADS_25" | "LEADS_50" | "LEADS_100";

export interface LeadBoostPackageSpec {
  key: LeadBoostPackageKey;
  /** Number of leads (quote-request allocations) included. */
  leads: number;
  /** One-time price for the package, in rupees. */
  price: number;
  /** Validity window in days from activation. */
  validityDays: number;
  label: string;
}

export const LEAD_BOOST_PACKAGES: Record<LeadBoostPackageKey, LeadBoostPackageSpec> = {
  LEADS_10: { key: "LEADS_10", leads: 10, price: 499, validityDays: 30, label: "10 Leads" },
  LEADS_25: { key: "LEADS_25", leads: 25, price: 999, validityDays: 45, label: "25 Leads" },
  LEADS_50: { key: "LEADS_50", leads: 50, price: 1799, validityDays: 60, label: "50 Leads" },
  LEADS_100: { key: "LEADS_100", leads: 100, price: 2999, validityDays: 90, label: "100 Leads" },
};

export const LEAD_BOOST_PACKAGE_KEYS = Object.keys(
  LEAD_BOOST_PACKAGES
) as LeadBoostPackageKey[];

export function getLeadBoostPackageSpec(
  key: LeadBoostPackageKey
): LeadBoostPackageSpec {
  const spec = LEAD_BOOST_PACKAGES[key];
  if (!spec) {
    throw new Error(`Unknown lead boost package: ${key}`);
  }
  return spec;
}

// ----------------------------------------------------------------------------
// Lifecycle helpers (pure)
// ----------------------------------------------------------------------------

/** Promotion lifecycle statuses shared by featured listings & lead boosts. */
export const PROMOTION_STATUS = {
  PENDING_PAYMENT: "PENDING_PAYMENT",
  ACTIVE: "ACTIVE",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
} as const;

export type PromotionStatus =
  (typeof PROMOTION_STATUS)[keyof typeof PROMOTION_STATUS];

/** Add `days` whole days to a date, returning a new Date. */
export function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * A featured listing is "live" when it is ACTIVE and the current time is within
 * its [startDate, endDate] window.
 */
export function isListingLive(
  listing: { status: string; startDate: Date; endDate: Date },
  now: Date = new Date()
): boolean {
  return (
    listing.status === PROMOTION_STATUS.ACTIVE &&
    listing.startDate.getTime() <= now.getTime() &&
    listing.endDate.getTime() >= now.getTime()
  );
}

/** A lead boost is usable when ACTIVE, in-window, and has remaining leads. */
export function isBoostUsable(
  boost: {
    status: string;
    validFrom: Date;
    validUntil: Date;
    leadsPurchased: number;
    leadsConsumed: number;
  },
  now: Date = new Date()
): boolean {
  return (
    boost.status === PROMOTION_STATUS.ACTIVE &&
    boost.validFrom.getTime() <= now.getTime() &&
    boost.validUntil.getTime() >= now.getTime() &&
    boost.leadsConsumed < boost.leadsPurchased
  );
}

// ----------------------------------------------------------------------------
// Lead allocation (Req 15.5)
// ----------------------------------------------------------------------------

/**
 * Allocate ONE lead to every vendor (from the supplied candidate set) that
 * currently holds a usable lead-boost bundle, consuming a lead from the
 * vendor's OLDEST-expiring active bundle. Runs inside the caller's transaction
 * so consumption is atomic with whatever triggered it (e.g. a new quote
 * request fan-out).
 *
 * Returns the set of vendor ids that successfully consumed a lead (i.e. that
 * should have the quote request prioritised / surfaced to them).
 */
export async function allocateLeadsToVendors(
  db: PrismaLike,
  vendorIds: string[],
  context: { quoteRequestId?: string } = {}
): Promise<{ vendorId: string; leadBoostId: string }[]> {
  const now = new Date();
  const allocations: { vendorId: string; leadBoostId: string }[] = [];

  for (const vendorId of Array.from(new Set(vendorIds))) {
    // Pick the usable bundle that expires soonest so leads are consumed in a
    // fair, deterministic order before they lapse.
    const bundle = await db.leadBoost.findFirst({
      where: {
        vendorId,
        status: PROMOTION_STATUS.ACTIVE,
        validFrom: { lte: now },
        validUntil: { gte: now },
      },
      orderBy: { validUntil: "asc" },
    });

    if (!bundle) continue;
    if (bundle.leadsConsumed >= bundle.leadsPurchased) continue;

    const updated = await db.leadBoost.update({
      where: { id: bundle.id },
      data: { leadsConsumed: { increment: 1 } },
    });

    // Auto-exhaust: once the last lead is consumed mark the bundle EXPIRED.
    if (updated.leadsConsumed >= updated.leadsPurchased) {
      await db.leadBoost.update({
        where: { id: bundle.id },
        data: { status: PROMOTION_STATUS.EXPIRED },
      });
    }

    allocations.push({ vendorId, leadBoostId: bundle.id });

    // Record an in-app notification so the vendor sees the prioritised lead.
    if (context.quoteRequestId) {
      const vendor = await db.vendor.findUnique({
        where: { id: vendorId },
        select: { userId: true, businessName: true },
      });
      if (vendor?.userId) {
        await db.notification.create({
          data: {
            userId: vendor.userId,
            type: "LEAD_BOOST_ALLOCATED",
            title: "Priority lead received",
            message: `A new quote request has been allocated to you using your active lead boost. ${
              updated.leadsPurchased - updated.leadsConsumed
            } lead(s) remaining.`,
            data: {
              quoteRequestId: context.quoteRequestId,
              leadBoostId: bundle.id,
              leadsRemaining: updated.leadsPurchased - updated.leadsConsumed,
            },
            channels: ["IN_APP"],
          },
        });
      }
    }
  }

  return allocations;
}

// ----------------------------------------------------------------------------
// Expiry sweep (Req 15.3 / 15.5) — usable by a scheduled job or on read
// ----------------------------------------------------------------------------

/**
 * Expire any featured listings whose window has closed, flipping the owning
 * service's `featured` flag off when it no longer has ANY live listing. Returns
 * the number of listings expired. Idempotent and safe to run repeatedly.
 */
export async function expireFeaturedListings(
  db: PrismaLike,
  now: Date = new Date()
): Promise<number> {
  const lapsed = await db.featuredListing.findMany({
    where: { status: PROMOTION_STATUS.ACTIVE, endDate: { lt: now } },
    select: { id: true, serviceId: true },
  });

  for (const listing of lapsed) {
    await db.featuredListing.update({
      where: { id: listing.id },
      data: { status: PROMOTION_STATUS.EXPIRED },
    });

    if (listing.serviceId) {
      // Only clear the service `featured` flag when no other live listing
      // remains for it.
      const stillLive = await db.featuredListing.count({
        where: {
          serviceId: listing.serviceId,
          status: PROMOTION_STATUS.ACTIVE,
          startDate: { lte: now },
          endDate: { gte: now },
        },
      });
      if (stillLive === 0) {
        await db.service.update({
          where: { id: listing.serviceId },
          data: { featured: false },
        });
      }
    }
  }

  return lapsed.length;
}

/** Expire lead-boost bundles past their validity window. Returns the count. */
export async function expireLeadBoosts(
  db: PrismaLike,
  now: Date = new Date()
): Promise<number> {
  const result = await db.leadBoost.updateMany({
    where: { status: PROMOTION_STATUS.ACTIVE, validUntil: { lt: now } },
    data: { status: PROMOTION_STATUS.EXPIRED },
  });
  return result.count;
}
