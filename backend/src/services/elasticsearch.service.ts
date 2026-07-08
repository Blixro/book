/**
 * ============================================================================
 * SEARCH & DISCOVERY SERVICE  (Tasks 20.1, 20.2, 21.1, 21.2, 21.3)
 * ============================================================================
 *
 * Owns all behavior of the Search & Discovery subsystem:
 *   - Index lifecycle: services index mapping, text analyzers, geo-spatial
 *     indexing and index aliases for zero-downtime reindexing.   (20.1)
 *   - Sync: index on create/update, single + bulk indexing, full reindex,
 *     and failure/retry handling.                                (20.2)
 *   - Search: full-text + location + date + price + category + amenity +
 *     rating filtering, with a relevance ranking algorithm.      (21.1, 21.2)
 *   - Faceted search: category facets, price buckets, rating distribution
 *     and amenity counts.                                        (21.3)
 *
 * GRACEFUL DEGRADATION
 * --------------------------------------------------------------------------
 * Elasticsearch is an optional dependency. In local/dev (and any time the
 * cluster is unreachable) this service transparently falls back to a
 * PostgreSQL/Prisma backed implementation that returns the EXACT same response
 * shape. Callers (the /search routes) never need to know which engine served
 * the request. The active engine is reported on each response as `engine`.
 */

import type {
  Prisma,
  Service,
  Vendor,
  Category,
  SubCategory,
  AvailabilityBlock,
} from "@prisma/client";
import { prisma } from "../index";
import { config } from "../config";
import { logger } from "../utils/logger";
import {
  getElasticsearchClient,
  pingElasticsearch,
} from "../config/elasticsearch";

// Re-export connection lifecycle helpers so the rest of the app has a single
// import surface for the Search subsystem.
export { closeElasticsearch } from "../config/elasticsearch";

// ============================================================================
// TYPES
// ============================================================================

/** Geographic point used for proximity search/scoring. */
export interface GeoPoint {
  lat: number;
  lon: number;
}

/**
 * Denormalized search document. One per Service. Vendor + category data is
 * flattened in so search/ranking/facets need no joins at query time.
 */
export interface ServiceSearchDocument {
  id: string;
  vendorId: string;
  vendorName: string;
  vendorRating: number;
  vendorTotalBookings: number;
  /** Fraction (0..1) of the vendor's quote requests they responded to. */
  vendorResponseRate: number;
  /** Fraction (0..1) of the vendor's concluded bookings that completed. */
  vendorCompletionRate: number;
  vendorStatus: string;
  branchId: string | null;

  serviceType: string;
  name: string;
  description: string;
  /** Main photo (thumbnail) URL for list/card display, when available. */
  image: string | null;

  categoryId: string;
  categoryName: string;
  categorySlug: string;
  subCategoryId: string | null;
  subCategoryName: string | null;

  status: string;
  featured: boolean;
  /** Numeric weight derived from any active featured listing tier (0 when none). */
  featuredBoost: number;

  rating: number;
  reviewCount: number;

  city: string | null;
  state: string | null;
  address: string | null;
  location: GeoPoint | null;

  amenities: string[];

  priceMin: number;
  priceMax: number;

  /** ISO date strings (yyyy-mm-dd) that are blocked/unavailable. */
  blockedDates: string[];

  createdAt: string;
  updatedAt: string;
}

/** Sort options exposed by the search API. */
export type SearchSort =
  | "relevance"
  | "price_asc"
  | "price_desc"
  | "rating"
  | "popularity"
  | "newest";

/** Fully-parsed, validated search parameters. */
export interface SearchParams {
  query?: string;
  categoryId?: string;
  subCategoryId?: string;
  serviceType?: string;
  city?: string;
  /** Center point for radius search. */
  location?: GeoPoint;
  /** Radius in km (used with `location`). */
  radiusKm?: number;
  /** Event/availability date (yyyy-mm-dd). Services blocked on it are excluded. */
  date?: string;
  minPrice?: number;
  maxPrice?: number;
  amenities?: string[];
  minRating?: number;
  minReviewCount?: number;
  featuredOnly?: boolean;
  sort: SearchSort;
  page: number;
  limit: number;
}

export interface FacetBucket {
  key: string;
  label?: string;
  count: number;
}

export interface PriceRangeBucket {
  key: string;
  from: number | null;
  to: number | null;
  count: number;
}

export interface RatingBucket {
  /** Minimum rating for the bucket, e.g. 4 means "4 stars & up". */
  key: number;
  count: number;
}

export interface SearchFacets {
  categories: FacetBucket[];
  serviceTypes: FacetBucket[];
  priceRanges: PriceRangeBucket[];
  ratings: RatingBucket[];
  amenities: FacetBucket[];
}

export interface SearchResultItem extends ServiceSearchDocument {
  /** Final relevance/ranking score for the item. */
  score: number;
  /** Distance in km from the search center, when a location was supplied. */
  distanceKm?: number;
}

export interface SearchResponse {
  results: SearchResultItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  facets: SearchFacets;
  engine: "elasticsearch" | "database";
}

export interface SuggestionParams {
  query: string;
  city?: string;
  limit: number;
}

export interface Suggestion {
  type: "SERVICE" | "CATEGORY" | "LOCATION" | "VENDOR";
  text: string;
  /** Optional reference id (serviceId / categoryId / vendorId). */
  refId?: string;
  meta?: Record<string, unknown>;
}

// ============================================================================
// INDEX CONFIGURATION  (Task 20.1)
// ============================================================================

/**
 * Index settings: custom analyzers for free-text service fields and an
 * edge-ngram analyzer powering autocomplete. `asciifolding` lets queries match
 * across diacritics / common transliterations of Indian place + service names
 * (e.g. "Jaipur" vs "Jaïpur", "biryani" vs "biriyani"-ish stems).
 */
export const SERVICE_INDEX_SETTINGS = {
  number_of_shards: 1,
  number_of_replicas: 1,
  // Allow the edge-ngram autocomplete filter's min/max gram spread (2..20).
  max_ngram_diff: 20,
  analysis: {
    filter: {
      autocomplete_filter: {
        type: "edge_ngram",
        min_gram: 2,
        max_gram: 20,
      },
      english_stop: {
        type: "stop",
        stopwords: "_english_",
      },
    },
    analyzer: {
      // General full-text analyzer for names/descriptions.
      text_analyzer: {
        type: "custom",
        tokenizer: "standard",
        filter: ["lowercase", "asciifolding", "english_stop"],
      },
      // Indexing-time analyzer that emits edge-ngrams for prefix completion.
      autocomplete_index: {
        type: "custom",
        tokenizer: "standard",
        filter: ["lowercase", "asciifolding", "autocomplete_filter"],
      },
      // Query-time analyzer for autocomplete (must NOT ngram the query).
      autocomplete_search: {
        type: "custom",
        tokenizer: "standard",
        filter: ["lowercase", "asciifolding"],
      },
      // Location analyzer tuned for city / area names.
      location_analyzer: {
        type: "custom",
        tokenizer: "standard",
        filter: ["lowercase", "asciifolding"],
      },
    },
  },
};

/** Field mappings for the services index, including geo_point + analyzers. */
export const SERVICE_INDEX_MAPPINGS = {
  properties: {
    id: { type: "keyword" },
    vendorId: { type: "keyword" },
    vendorName: {
      type: "text",
      analyzer: "text_analyzer",
      fields: { keyword: { type: "keyword" } },
    },
    vendorRating: { type: "float" },
    vendorTotalBookings: { type: "integer" },
    vendorResponseRate: { type: "float" },
    vendorCompletionRate: { type: "float" },
    vendorStatus: { type: "keyword" },
    branchId: { type: "keyword" },

    serviceType: { type: "keyword" },
    name: {
      type: "text",
      analyzer: "text_analyzer",
      fields: {
        keyword: { type: "keyword" },
        autocomplete: {
          type: "text",
          analyzer: "autocomplete_index",
          search_analyzer: "autocomplete_search",
        },
      },
    },
    description: { type: "text", analyzer: "text_analyzer" },

    categoryId: { type: "keyword" },
    categoryName: {
      type: "text",
      analyzer: "text_analyzer",
      fields: {
        keyword: { type: "keyword" },
        autocomplete: {
          type: "text",
          analyzer: "autocomplete_index",
          search_analyzer: "autocomplete_search",
        },
      },
    },
    categorySlug: { type: "keyword" },
    subCategoryId: { type: "keyword" },
    subCategoryName: {
      type: "text",
      analyzer: "text_analyzer",
      fields: { keyword: { type: "keyword" } },
    },

    status: { type: "keyword" },
    featured: { type: "boolean" },
    featuredBoost: { type: "float" },

    rating: { type: "float" },
    reviewCount: { type: "integer" },

    city: {
      type: "text",
      analyzer: "location_analyzer",
      fields: {
        keyword: { type: "keyword" },
        autocomplete: {
          type: "text",
          analyzer: "autocomplete_index",
          search_analyzer: "autocomplete_search",
        },
      },
    },
    state: {
      type: "text",
      analyzer: "location_analyzer",
      fields: { keyword: { type: "keyword" } },
    },
    address: { type: "text", analyzer: "location_analyzer" },
    location: { type: "geo_point" },

    amenities: { type: "keyword" },

    priceMin: { type: "double" },
    priceMax: { type: "double" },

    blockedDates: { type: "date", format: "yyyy-MM-dd" },

    createdAt: { type: "date" },
    updatedAt: { type: "date" },
  },
};

/** Price buckets (INR) used for faceting in both ES and DB engines. */
export const PRICE_BUCKETS: Array<{
  key: string;
  from: number | null;
  to: number | null;
}> = [
  { key: "0-5000", from: 0, to: 5000 },
  { key: "5000-15000", from: 5000, to: 15000 },
  { key: "15000-50000", from: 15000, to: 50000 },
  { key: "50000-100000", from: 50000, to: 100000 },
  { key: "100000-500000", from: 100000, to: 500000 },
  { key: "500000+", from: 500000, to: null },
];

/** Rating thresholds for the rating-distribution facet ("N stars & up"). */
export const RATING_THRESHOLDS = [5, 4, 3, 2, 1];

// ============================================================================
// DERIVATION HELPERS (shared by both engines)
// ============================================================================

/**
 * Extract a flat list of amenity names from the polymorphic `amenities` JSON.
 * The column may hold: a string[], an array of objects ({ name } / { label }
 * / { id }), or null. Returns a de-duplicated, trimmed, non-empty string list.
 */
export function extractAmenities(raw: unknown): string[] {
  if (!raw) return [];
  const out = new Set<string>();
  const pushVal = (v: unknown) => {
    if (typeof v === "string" && v.trim()) out.add(v.trim());
  };
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") {
        pushVal(item);
      } else if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        pushVal(o.name ?? o.label ?? o.title ?? o.id);
      }
    }
  } else if (typeof raw === "object") {
    // Map shape: { wifi: true, parking: true }
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v) pushVal(k);
    }
  }
  return [...out];
}

/**
 * Pull the main photo (thumbnail) URL out of a service `media` JSON blob.
 * Prefers a photo flagged category = MAIN, else the first photo.
 */
export function extractMainPhoto(media: unknown): string | null {
  if (!media || typeof media !== "object") return null;
  const photos = (media as { photos?: unknown }).photos;
  if (!Array.isArray(photos) || photos.length === 0) return null;
  const main =
    photos.find((p) => p && typeof p === "object" && (p as { category?: string }).category === "MAIN") ??
    photos[0];
  if (!main || typeof main !== "object") return null;
  const o = main as { thumbnail?: unknown; url?: unknown };
  return (typeof o.thumbnail === "string" && o.thumbnail) ||
    (typeof o.url === "string" && o.url) ||
    null;
}

/**
 * Recursively scan a pricing JSON blob for numeric "price-like" values and
 * derive a [min, max] range. Pricing schemas vary widely across service types
 * (per-plate, hall-rent, package, room base/weekend/holiday, hourly, etc.), so
 * rather than special-casing each, we harvest every plausible price number and
 * take the extremes. Keys that clearly are NOT prices (percentages, counts,
 * durations, ids, taxes-as-percent) are ignored.
 */
export function extractPriceRange(raw: unknown): { min: number; max: number } {
  const prices: number[] = [];
  const IGNORE_KEY = /(percent|percentage|tax|gst|discount|count|qty|quantity|days|hours|minutes|duration|id|order|version|capacity|guests|pax|step|rate%)/i;
  const PRICE_KEY = /(price|rent|amount|cost|charge|fee|plate|fare|rate|tariff|mrp|base|package|total)/i;

  const visit = (node: unknown, key?: string) => {
    if (node == null) return;
    if (typeof node === "number" && Number.isFinite(node)) {
      if (key && PRICE_KEY.test(key) && !IGNORE_KEY.test(key) && node > 0) {
        prices.push(node);
      }
      return;
    }
    if (typeof node === "string") {
      // Some configs store numeric strings.
      const n = Number(node);
      if (key && PRICE_KEY.test(key) && !IGNORE_KEY.test(key) && Number.isFinite(n) && n > 0) {
        prices.push(n);
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const child of node) visit(child, key);
      return;
    }
    if (typeof node === "object") {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        visit(v, k);
      }
    }
  };

  visit(raw);
  if (prices.length === 0) return { min: 0, max: 0 };
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/**
 * Pull location fields out of a vendor's `businessAddress` JSON. Tolerant of
 * several common key spellings for city/state and lat/lng.
 */
export function extractLocation(raw: unknown): {
  city: string | null;
  state: string | null;
  address: string | null;
  location: GeoPoint | null;
} {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown): string | null =>
    typeof v === "string" && v.trim() ? v.trim() : null;
  const num = (v: unknown): number | null => {
    const n = typeof v === "string" ? Number(v) : (v as number);
    return typeof n === "number" && Number.isFinite(n) ? n : null;
  };

  const city = str(o.city ?? o.City ?? o.town);
  const state = str(o.state ?? o.State ?? o.province);
  const address =
    str(o.address ?? o.line1 ?? o.street ?? o.fullAddress) ??
    ([str(o.line1), str(o.line2), city, state].filter(Boolean).join(", ") ||
      null);

  // lat/lng may live at top level or nested under geo/coordinates/location.
  const geoCandidates = [
    o,
    o.geo,
    o.coordinates,
    o.location,
    o.coords,
  ].filter((c) => c && typeof c === "object") as Record<string, unknown>[];

  let location: GeoPoint | null = null;
  for (const c of geoCandidates) {
    const lat = num(c.lat ?? c.latitude);
    const lon = num(c.lon ?? c.lng ?? c.longitude);
    if (lat != null && lon != null) {
      location = { lat, lon };
      break;
    }
  }

  return { city, state, address: address || null, location };
}

/** Great-circle distance between two points in kilometres (Haversine). */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Expand an availability block's [startDate, endDate] into yyyy-mm-dd keys. */
function expandBlockedDates(blocks: AvailabilityBlock[]): string[] {
  const dates = new Set<string>();
  for (const b of blocks) {
    const start = new Date(b.startDate);
    const end = new Date(b.endDate);
    // Guard against runaway ranges; cap expansion to ~2 years of dates.
    const maxDays = 730;
    let cursor = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
    );
    const endUtc = new Date(
      Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate())
    );
    let i = 0;
    while (cursor <= endUtc && i < maxDays) {
      dates.add(toDateKey(cursor));
      cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
      i++;
    }
  }
  return [...dates];
}

// ============================================================================
// DOCUMENT BUILDING
// ============================================================================

/** Prisma include shape required to build a full search document. */
const serviceIndexInclude = {
  vendor: true,
  category: true,
  subCategory: true,
  availabilityBlocks: true,
} satisfies Prisma.ServiceInclude;

type ServiceWithRelations = Service & {
  vendor: Vendor;
  category: Category;
  subCategory: SubCategory | null;
  availabilityBlocks: AvailabilityBlock[];
};

/** Per-vendor ranking signals derived from booking + quote history. */
export interface VendorRankingStats {
  /** Fraction (0..1) of quote requests the vendor responded to. */
  responseRate: number;
  /** Fraction (0..1) of concluded bookings that were completed. */
  completionRate: number;
}

const EMPTY_VENDOR_STATS: VendorRankingStats = {
  responseRate: 0,
  completionRate: 0,
};

/**
 * Pure reducer that turns Prisma `groupBy` rows (vendorId × status counts) into
 * per-vendor response/completion rates. Extracted from {@link computeVendorStats}
 * so the rate math can be unit/property tested without a database.
 *
 * Definitions (Requirement 4.4):
 *   • completionRate = COMPLETED / (COMPLETED + CANCELLED + DISPUTED)
 *     i.e. of all bookings that reached a terminal outcome, how many the vendor
 *     actually fulfilled. In-flight bookings (PENDING/CONFIRMED/IN_PROGRESS) are
 *     excluded from the denominator so they neither help nor hurt the rate.
 *   • responseRate   = (anything other than PENDING/EXPIRED) / all quote requests
 *     i.e. of every quote request received, how many the vendor engaged with
 *     rather than ignoring until it lapsed.
 *
 * Vendors with no history get a neutral 0 for the relevant rate.
 */
export function deriveVendorStats(
  vendorIds: string[],
  bookingGroups: Array<{ vendorId: string; status: string; count: number }>,
  quoteGroups: Array<{ vendorId: string; status: string; count: number }>
): Map<string, VendorRankingStats> {
  const booking = new Map<string, { completed: number; terminal: number }>();
  for (const g of bookingGroups) {
    const cur = booking.get(g.vendorId) ?? { completed: 0, terminal: 0 };
    if (g.status === "COMPLETED") {
      cur.completed += g.count;
      cur.terminal += g.count;
    } else if (g.status === "CANCELLED" || g.status === "DISPUTED") {
      cur.terminal += g.count;
    }
    booking.set(g.vendorId, cur);
  }

  const quote = new Map<string, { responded: number; total: number }>();
  for (const g of quoteGroups) {
    const cur = quote.get(g.vendorId) ?? { responded: 0, total: 0 };
    cur.total += g.count;
    if (g.status !== "PENDING" && g.status !== "EXPIRED") {
      cur.responded += g.count;
    }
    quote.set(g.vendorId, cur);
  }

  const out = new Map<string, VendorRankingStats>();
  for (const id of new Set(vendorIds)) {
    const b = booking.get(id);
    const q = quote.get(id);
    out.set(id, {
      completionRate: b && b.terminal > 0 ? b.completed / b.terminal : 0,
      responseRate: q && q.total > 0 ? q.responded / q.total : 0,
    });
  }
  return out;
}

/**
 * Compute per-vendor ranking stats for a set of vendors with two grouped
 * aggregate queries (one for bookings, one for quote requests) — no N+1. The
 * raw rows are reduced by {@link deriveVendorStats}.
 */
export async function computeVendorStats(
  vendorIds: string[]
): Promise<Map<string, VendorRankingStats>> {
  const ids = [...new Set(vendorIds)].filter(Boolean);
  if (ids.length === 0) return new Map();

  const [bookingGroups, quoteGroups] = await Promise.all([
    prisma.booking.groupBy({
      by: ["vendorId", "status"],
      where: { vendorId: { in: ids } },
      _count: { _all: true },
    }),
    prisma.quoteRequest.groupBy({
      by: ["vendorId", "status"],
      where: { vendorId: { in: ids } },
      _count: { _all: true },
    }),
  ]);

  return deriveVendorStats(
    ids,
    bookingGroups.map((g) => ({
      vendorId: g.vendorId,
      status: g.status as string,
      count: g._count._all,
    })),
    quoteGroups.map((g) => ({
      vendorId: g.vendorId,
      status: g.status as string,
      count: g._count._all,
    }))
  );
}

/** Convert a Prisma service (+relations) into a search document. */
export function buildServiceDocument(
  service: ServiceWithRelations,
  vendorStats: VendorRankingStats = EMPTY_VENDOR_STATS
): ServiceSearchDocument {
  const loc = extractLocation(service.vendor.businessAddress);
  const price = extractPriceRange(service.pricing);
  const amenities = extractAmenities(service.amenities);
  const image = extractMainPhoto(service.media);

  return {
    id: service.id,
    vendorId: service.vendorId,
    vendorName: service.vendor.businessName,
    vendorRating: Number(service.vendor.rating ?? 0),
    vendorTotalBookings: service.vendor.totalBookings ?? 0,
    vendorResponseRate: vendorStats.responseRate,
    vendorCompletionRate: vendorStats.completionRate,
    vendorStatus: service.vendor.status,
    branchId: service.branchId ?? null,

    serviceType: service.serviceType,
    name: service.name,
    description: service.description ?? "",
    image,

    categoryId: service.categoryId,
    categoryName: service.category.name,
    categorySlug: service.category.slug,
    subCategoryId: service.subCategoryId ?? null,
    subCategoryName: service.subCategory?.name ?? null,

    status: service.status,
    featured: service.featured,
    featuredBoost: service.featured ? 1 : 0,

    rating: Number(service.rating ?? 0),
    reviewCount: service.reviewCount ?? 0,

    city: loc.city,
    state: loc.state,
    address: loc.address,
    location: loc.location,

    amenities,

    priceMin: price.min,
    priceMax: price.max,

    blockedDates: expandBlockedDates(service.availabilityBlocks),

    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
  };
}

// ============================================================================
// AVAILABILITY TRACKING
// ============================================================================

const ALIAS = config.elasticsearch.servicesAlias;

/**
 * Cached availability flag. Refreshed by {@link initElasticsearch} at startup
 * and re-probed lazily when an operation fails, so a cluster that comes online
 * later is picked up without a restart.
 */
let esAvailable = false;
let lastProbe = 0;
const PROBE_INTERVAL_MS = 30_000;

/** Whether Elasticsearch is currently considered usable. */
export function isElasticsearchAvailable(): boolean {
  return config.elasticsearch.enabled && esAvailable;
}

/**
 * Re-probe ES availability at most once per {@link PROBE_INTERVAL_MS}. Lets
 * the service recover automatically when the cluster returns, without hammering
 * it with pings on every request.
 */
async function refreshAvailability(): Promise<boolean> {
  if (!config.elasticsearch.enabled) {
    esAvailable = false;
    return false;
  }
  const now = Date.now();
  if (now - lastProbe < PROBE_INTERVAL_MS) {
    return esAvailable;
  }
  lastProbe = now;
  esAvailable = await pingElasticsearch();
  return esAvailable;
}

/**
 * Run an ES operation with bounded retries + exponential backoff. On final
 * failure the cluster is marked unavailable so subsequent calls fall back to
 * the database engine until the next successful probe.
 */
async function withRetry<T>(
  label: string,
  fn: () => Promise<T>
): Promise<T> {
  const maxRetries = config.elasticsearch.maxRetries;
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt++;
      if (attempt > maxRetries) {
        esAvailable = false;
        logger.error(
          `[elasticsearch] '${label}' failed after ${maxRetries} retries`,
          error
        );
        throw error;
      }
      const delay = Math.min(200 * 2 ** (attempt - 1), 2000);
      logger.warn(
        `[elasticsearch] '${label}' attempt ${attempt} failed, retrying in ${delay}ms`
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

// ============================================================================
// INDEX LIFECYCLE  (Task 20.1) + ZERO-DOWNTIME REINDEX
// ============================================================================

/** Create a concrete (timestamped) physical index with full settings+mapping. */
async function createPhysicalIndex(indexName: string): Promise<void> {
  const client = getElasticsearchClient();
  await withRetry("createIndex", () =>
    client.indices.create({
      index: indexName,
      settings: SERVICE_INDEX_SETTINGS as Record<string, unknown>,
      mappings: SERVICE_INDEX_MAPPINGS as Record<string, unknown>,
    })
  );
  logger.info(`[elasticsearch] Created index ${indexName}`);
}

/** Generate a fresh versioned physical index name behind the alias. */
function newPhysicalIndexName(): string {
  return `${ALIAS}_${Date.now()}`;
}

/**
 * Ensure the services alias exists and points at a physical index. Idempotent:
 * if the alias already resolves, nothing happens. Otherwise a new physical
 * index is created and the alias attached to it.
 */
export async function ensureServiceIndex(): Promise<void> {
  const client = getElasticsearchClient();
  const aliasExists = await withRetry("aliasExists", () =>
    client.indices.existsAlias({ name: ALIAS })
  );
  if (aliasExists) return;

  // It's possible an index literally named like the alias exists (legacy).
  const indexExists = await withRetry("indexExists", () =>
    client.indices.exists({ index: ALIAS })
  );
  if (indexExists) {
    logger.warn(
      `[elasticsearch] A physical index named '${ALIAS}' exists; aliasing is preferred. Leaving as-is.`
    );
    return;
  }

  const physical = newPhysicalIndexName();
  await createPhysicalIndex(physical);
  await withRetry("putAlias", () =>
    client.indices.putAlias({ index: physical, name: ALIAS })
  );
  logger.info(
    `[elasticsearch] Alias '${ALIAS}' -> '${physical}' created`
  );
}

/**
 * Zero-downtime full reindex:
 *   1. Create a brand new physical index with the current mapping.
 *   2. Bulk-index all eligible services into it.
 *   3. Atomically swap the alias to the new index (remove from old, add new).
 *   4. Delete the now-orphaned old index.
 *
 * Searches continue hitting the old index until the atomic alias swap, so there
 * is never a window of empty/partial results.
 */
export async function reindexAllServices(): Promise<{
  indexed: number;
  newIndex: string;
}> {
  if (!(await refreshAvailability())) {
    logger.warn("[elasticsearch] Skipping reindex - cluster unavailable");
    return { indexed: 0, newIndex: "" };
  }

  const client = getElasticsearchClient();
  const newIndex = newPhysicalIndexName();
  await createPhysicalIndex(newIndex);

  const indexed = await bulkIndexServices(newIndex);

  // Resolve the set of physical indices currently behind the alias (if any).
  let oldIndices: string[] = [];
  try {
    const aliasInfo = await client.indices.getAlias({ name: ALIAS });
    oldIndices = Object.keys(aliasInfo);
  } catch {
    oldIndices = [];
  }

  // Atomic alias swap.
  const actions: Array<Record<string, unknown>> = [
    { add: { index: newIndex, alias: ALIAS } },
  ];
  for (const old of oldIndices) {
    if (old !== newIndex) actions.push({ remove: { index: old, alias: ALIAS } });
  }
  await withRetry("updateAliases", () =>
    client.indices.updateAliases({ actions } as Record<string, unknown>)
  );
  logger.info(
    `[elasticsearch] Alias '${ALIAS}' now points at '${newIndex}' (${indexed} docs)`
  );

  // Best-effort cleanup of orphaned indices.
  for (const old of oldIndices) {
    if (old === newIndex) continue;
    try {
      await client.indices.delete({ index: old });
      logger.info(`[elasticsearch] Deleted old index ${old}`);
    } catch (error) {
      logger.warn(`[elasticsearch] Failed to delete old index ${old}`, error);
    }
  }

  return { indexed, newIndex };
}

/**
 * Initialize the search subsystem at startup. Probes the cluster; when
 * reachable, ensures the index/alias exists and triggers an initial bulk index
 * if the index is empty. Never throws — failure simply leaves the service in
 * database-fallback mode.
 */
export async function initElasticsearch(): Promise<void> {
  if (!config.elasticsearch.enabled) {
    logger.info(
      "[elasticsearch] Disabled via config - search will use the database engine"
    );
    return;
  }
  lastProbe = Date.now();
  esAvailable = await pingElasticsearch();
  if (!esAvailable) {
    logger.warn(
      "[elasticsearch] Unavailable at startup - search will use the database engine until it becomes reachable"
    );
    return;
  }

  try {
    await ensureServiceIndex();
    // Seed the index when empty so search works immediately after first boot.
    const client = getElasticsearchClient();
    const count = await client.count({ index: ALIAS });
    if ((count.count ?? 0) === 0) {
      const indexed = await bulkIndexServices(ALIAS);
      logger.info(`[elasticsearch] Initial bulk index complete (${indexed} docs)`);
    }
  } catch (error) {
    esAvailable = false;
    logger.warn(
      "[elasticsearch] Initialization failed - falling back to database engine",
      error
    );
  }
}

// ============================================================================
// SYNC MECHANISM  (Task 20.2)
// ============================================================================

/**
 * A service is "searchable" (and therefore indexed) only when it is ACTIVE and
 * owned by an APPROVED vendor. This mirrors the filter applied by the database
 * engine so both paths return the same population.
 */
function isSearchable(service: ServiceWithRelations): boolean {
  return service.status === "ACTIVE" && service.vendor.status === "APPROVED";
}

/** Load a single service with the relations needed to build its document. */
async function loadServiceForIndex(
  serviceId: string
): Promise<ServiceWithRelations | null> {
  return prisma.service.findUnique({
    where: { id: serviceId },
    include: serviceIndexInclude,
  }) as Promise<ServiceWithRelations | null>;
}

/**
 * Index (create or update) a single service. Called from the service
 * create/update routes. When the service is not (or no longer) searchable it is
 * removed from the index instead. Failures are swallowed (logged) so a transient
 * ES outage never breaks the owning write request — the periodic reindex will
 * reconcile any drift.
 *
 * @returns true when the index/remove succeeded, false when skipped/failed.
 */
export async function indexService(serviceId: string): Promise<boolean> {
  if (!(await refreshAvailability())) return false;

  try {
    const service = await loadServiceForIndex(serviceId);
    if (!service) {
      // Service no longer exists — ensure it is gone from the index.
      await removeService(serviceId);
      return true;
    }

    if (!isSearchable(service)) {
      await removeService(serviceId);
      return true;
    }

    const stats = await computeVendorStats([service.vendorId]);
    const doc = buildServiceDocument(service, stats.get(service.vendorId));
    const client = getElasticsearchClient();
    await withRetry("indexDoc", () =>
      client.index({
        index: ALIAS,
        id: doc.id,
        document: doc as unknown as Record<string, unknown>,
        refresh: "wait_for",
      })
    );
    return true;
  } catch (error) {
    logger.warn(
      `[elasticsearch] indexService(${serviceId}) failed - will reconcile on next reindex`,
      error instanceof Error ? error.message : error
    );
    return false;
  }
}

/**
 * Remove a single service from the index. Safe to call for a document that does
 * not exist. Failures are logged, not thrown.
 */
export async function removeService(serviceId: string): Promise<boolean> {
  if (!(await refreshAvailability())) return false;
  try {
    const client = getElasticsearchClient();
    await withRetry("deleteDoc", () =>
      client.delete(
        { index: ALIAS, id: serviceId, refresh: "wait_for" },
        { ignore: [404] }
      )
    );
    return true;
  } catch (error) {
    logger.warn(
      `[elasticsearch] removeService(${serviceId}) failed`,
      error instanceof Error ? error.message : error
    );
    return false;
  }
}

/**
 * Bulk-index all searchable services into the target index/alias. Streams in
 * batches so a large catalog does not exhaust memory or exceed the ES bulk
 * payload limit. Returns the number of successfully indexed documents.
 */
export async function bulkIndexServices(
  targetIndex: string = ALIAS
): Promise<number> {
  const client = getElasticsearchClient();
  const BATCH = 500;
  let skip = 0;
  let total = 0;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const services = (await prisma.service.findMany({
      where: { status: "ACTIVE", vendor: { status: "APPROVED" } },
      include: serviceIndexInclude,
      orderBy: { createdAt: "asc" },
      skip,
      take: BATCH,
    })) as ServiceWithRelations[];

    if (services.length === 0) break;

    const statsMap = await computeVendorStats(
      services.map((s) => s.vendorId)
    );

    const operations: Record<string, unknown>[] = [];
    for (const service of services) {
      const doc = buildServiceDocument(service, statsMap.get(service.vendorId));
      operations.push({ index: { _index: targetIndex, _id: doc.id } });
      operations.push(doc as unknown as Record<string, unknown>);
    }

    const resp = await withRetry("bulk", () =>
      client.bulk({ operations, refresh: false })
    );

    if (resp.errors) {
      const failed = (resp.items || []).filter(
        (it: Record<string, any>) => it.index && it.index.error
      );
      logger.warn(
        `[elasticsearch] bulk batch had ${failed.length} failed items`
      );
      total += services.length - failed.length;
    } else {
      total += services.length;
    }

    skip += services.length;
    if (services.length < BATCH) break;
  }

  // Make freshly indexed docs visible to search.
  try {
    await client.indices.refresh({ index: targetIndex });
  } catch {
    /* refresh failure is non-fatal */
  }

  return total;
}

// ============================================================================
// RANKING  (Task 21.2)
// ============================================================================
//
// The relevance score combines several signals. In Elasticsearch this is
// expressed as a `function_score` query; the database engine computes an
// equivalent weighted score in memory (see scoreDocument). The signals:
//
//   • Text relevance        — base _score from the multi_match (ES only).
//   • Featured boost         — promoted listings rank higher.
//   • Vendor rating          — higher rated vendors rank higher.
//   • Rating / review count  — service rating and social proof (log-scaled).
//   • Popularity             — vendor booking volume (log-scaled).
//   • Response rate          — vendors who reply to quote requests rank higher.
//   • Completion rate        — vendors who fulfil bookings rank higher.
//   • Location proximity     — closer results rank higher (Gauss decay).
//   • Recency                — newer listings get a mild freshness boost.
//
// Weights are intentionally modest so text relevance still dominates an
// explicit keyword search, while featured/rating/proximity break ties and
// drive the default (no-query) browse ordering.

export const RANK_WEIGHTS = {
  featured: 3.0,
  vendorRating: 0.6,
  serviceRating: 0.8,
  reviewCount: 0.4,
  popularity: 0.3,
  responseRate: 1.0,
  completionRate: 1.5,
  proximity: 2.0,
  recency: 0.5,
};

/** Build the array of function_score functions from the search params. */
export function buildScoreFunctions(
  params: SearchParams
): Record<string, unknown>[] {
  const functions: Record<string, unknown>[] = [
    // Featured listings boost.
    {
      filter: { term: { featured: true } },
      weight: RANK_WEIGHTS.featured,
    },
    // Service rating (0..5) scaled.
    {
      field_value_factor: {
        field: "rating",
        factor: RANK_WEIGHTS.serviceRating,
        modifier: "sqrt",
        missing: 0,
      },
    },
    // Vendor rating (0..5) scaled.
    {
      field_value_factor: {
        field: "vendorRating",
        factor: RANK_WEIGHTS.vendorRating,
        modifier: "sqrt",
        missing: 0,
      },
    },
    // Review count — social proof, log-scaled to avoid runaway dominance.
    {
      field_value_factor: {
        field: "reviewCount",
        factor: RANK_WEIGHTS.reviewCount,
        modifier: "log1p",
        missing: 0,
      },
    },
    // Popularity / volume proxy — vendor total bookings, log-scaled.
    {
      field_value_factor: {
        field: "vendorTotalBookings",
        factor: RANK_WEIGHTS.popularity,
        modifier: "log1p",
        missing: 0,
      },
    },
    // Booking completion rate (0..1) — rewards vendors who reliably fulfil
    // bookings. Linear: contribution = rate * weight.
    {
      field_value_factor: {
        field: "vendorCompletionRate",
        factor: RANK_WEIGHTS.completionRate,
        modifier: "none",
        missing: 0,
      },
    },
    // Vendor response rate (0..1) — rewards responsive vendors.
    {
      field_value_factor: {
        field: "vendorResponseRate",
        factor: RANK_WEIGHTS.responseRate,
        modifier: "none",
        missing: 0,
      },
    },
    // Recency — gentle freshness boost over ~90 day scale.
    {
      gauss: {
        createdAt: {
          origin: "now",
          scale: "90d",
          decay: 0.5,
        },
      },
      weight: RANK_WEIGHTS.recency,
    },
  ];

  // Location proximity decay (only when a search center is supplied).
  if (params.location) {
    functions.push({
      gauss: {
        location: {
          origin: { lat: params.location.lat, lon: params.location.lon },
          scale: `${params.radiusKm ?? 25}km`,
          offset: "1km",
          decay: 0.5,
        },
      },
      weight: RANK_WEIGHTS.proximity,
    });
  }

  return functions;
}

// ============================================================================
// ELASTICSEARCH QUERY BUILDING + SEARCH  (Tasks 21.1, 21.3)
// ============================================================================

/** Build the bool query (filters + full text) shared by search and facets. */
function buildBoolQuery(params: SearchParams): Record<string, unknown> {
  const filter: Record<string, unknown>[] = [
    { term: { status: "ACTIVE" } },
    { term: { vendorStatus: "APPROVED" } },
  ];
  const must: Record<string, unknown>[] = [];
  const mustNot: Record<string, unknown>[] = [];

  // Full-text search across names + descriptions (+ vendor/category context).
  if (params.query) {
    must.push({
      multi_match: {
        query: params.query,
        fields: [
          "name^3",
          "name.autocomplete^2",
          "description",
          "categoryName^2",
          "subCategoryName",
          "vendorName",
          "city^2",
        ],
        type: "best_fields",
        fuzziness: "AUTO",
        operator: "or",
      },
    });
  }

  if (params.categoryId) filter.push({ term: { categoryId: params.categoryId } });
  if (params.subCategoryId)
    filter.push({ term: { subCategoryId: params.subCategoryId } });
  if (params.serviceType)
    filter.push({ term: { serviceType: params.serviceType } });
  if (params.featuredOnly) filter.push({ term: { featured: true } });

  // City text match (analyzed) when no precise geo center is provided.
  if (params.city) {
    filter.push({
      match: { city: { query: params.city, operator: "and" } },
    });
  }

  // Geo radius search.
  if (params.location && params.radiusKm) {
    filter.push({
      geo_distance: {
        distance: `${params.radiusKm}km`,
        location: { lat: params.location.lat, lon: params.location.lon },
      },
    });
  }

  // Price range (overlap semantics: a service whose [priceMin, priceMax]
  // intersects the requested [minPrice, maxPrice] qualifies).
  if (params.minPrice != null) {
    filter.push({ range: { priceMax: { gte: params.minPrice } } });
  }
  if (params.maxPrice != null) {
    filter.push({ range: { priceMin: { lte: params.maxPrice } } });
  }

  // Amenities — every requested amenity must be present.
  if (params.amenities && params.amenities.length > 0) {
    for (const amenity of params.amenities) {
      filter.push({ term: { amenities: amenity } });
    }
  }

  if (params.minRating != null) {
    filter.push({ range: { rating: { gte: params.minRating } } });
  }
  if (params.minReviewCount != null) {
    filter.push({ range: { reviewCount: { gte: params.minReviewCount } } });
  }

  // Date-based availability: exclude services blocked on the requested date.
  if (params.date) {
    mustNot.push({ term: { blockedDates: params.date } });
  }

  return {
    bool: {
      must: must.length ? must : [{ match_all: {} }],
      filter,
      must_not: mustNot,
    },
  };
}

/** Build the aggregations block used to produce facets. */
function buildAggregations(): Record<string, unknown> {
  return {
    categories: {
      terms: { field: "categoryId", size: 50 },
      aggs: {
        label: { terms: { field: "categoryName.keyword", size: 1 } },
      },
    },
    serviceTypes: { terms: { field: "serviceType", size: 20 } },
    amenities: { terms: { field: "amenities", size: 50 } },
    priceRanges: {
      range: {
        field: "priceMin",
        ranges: PRICE_BUCKETS.map((b) => ({
          key: b.key,
          ...(b.from != null ? { from: b.from } : {}),
          ...(b.to != null ? { to: b.to } : {}),
        })),
      },
    },
    ratings: {
      range: {
        field: "rating",
        ranges: RATING_THRESHOLDS.map((t) => ({ key: String(t), from: t })),
      },
    },
  };
}

/** Map an API sort option to an ES sort clause (relevance => _score). */
function buildSort(sort: SearchSort): Record<string, unknown>[] {
  switch (sort) {
    case "price_asc":
      return [{ priceMin: "asc" }];
    case "price_desc":
      return [{ priceMax: "desc" }];
    case "rating":
      return [{ rating: "desc" }, { reviewCount: "desc" }];
    case "popularity":
      return [{ vendorTotalBookings: "desc" }, { rating: "desc" }];
    case "newest":
      return [{ createdAt: "desc" }];
    case "relevance":
    default:
      return [{ _score: "desc" }, { featured: "desc" }, { rating: "desc" }];
  }
}

/** Parse ES aggregation output into the public SearchFacets shape. */
function parseFacets(aggs: Record<string, any> | undefined): SearchFacets {
  if (!aggs) {
    return {
      categories: [],
      serviceTypes: [],
      priceRanges: [],
      ratings: [],
      amenities: [],
    };
  }

  const categories: FacetBucket[] = (aggs.categories?.buckets ?? []).map(
    (b: any) => ({
      key: b.key,
      label: b.label?.buckets?.[0]?.key,
      count: b.doc_count,
    })
  );
  const serviceTypes: FacetBucket[] = (aggs.serviceTypes?.buckets ?? []).map(
    (b: any) => ({ key: b.key, count: b.doc_count })
  );
  const amenities: FacetBucket[] = (aggs.amenities?.buckets ?? []).map(
    (b: any) => ({ key: b.key, count: b.doc_count })
  );
  const priceRanges: PriceRangeBucket[] = (aggs.priceRanges?.buckets ?? []).map(
    (b: any) => {
      const def = PRICE_BUCKETS.find((p) => p.key === b.key);
      return {
        key: b.key,
        from: def?.from ?? (b.from ?? null),
        to: def?.to ?? (b.to ?? null),
        count: b.doc_count,
      };
    }
  );
  const ratings: RatingBucket[] = (aggs.ratings?.buckets ?? []).map((b: any) => ({
    key: Number(b.key),
    count: b.doc_count,
  }));

  return { categories, serviceTypes, priceRanges, ratings, amenities };
}

/** Execute the search against Elasticsearch. */
async function searchViaElasticsearch(
  params: SearchParams
): Promise<SearchResponse> {
  const client = getElasticsearchClient();
  const from = (params.page - 1) * params.limit;
  const boolQuery = buildBoolQuery(params);

  // Wrap in function_score for ranking ONLY when sorting by relevance.
  const query =
    params.sort === "relevance"
      ? {
          function_score: {
            query: boolQuery,
            functions: buildScoreFunctions(params),
            score_mode: "sum",
            boost_mode: "sum",
          },
        }
      : boolQuery;

  const response = await withRetry("search", () =>
    client.search({
      index: ALIAS,
      from,
      size: params.limit,
      query: query as Record<string, unknown>,
      sort: buildSort(params.sort) as unknown as any,
      aggs: buildAggregations() as unknown as Record<string, any>,
      track_total_hits: true,
    })
  );

  const hits = response.hits?.hits ?? [];
  const totalRaw = response.hits?.total as
    | { value: number }
    | number
    | undefined;
  const total = typeof totalRaw === "number" ? totalRaw : totalRaw?.value ?? 0;

  const results: SearchResultItem[] = hits.map((hit: any) => {
    const doc = hit._source as ServiceSearchDocument;
    const item: SearchResultItem = {
      ...doc,
      score: hit._score ?? 0,
    };
    if (params.location && doc.location) {
      item.distanceKm =
        Math.round(haversineKm(params.location, doc.location) * 10) / 10;
    }
    return item;
  });

  return {
    results,
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.max(1, Math.ceil(total / params.limit)),
    facets: parseFacets(response.aggregations as Record<string, any>),
    engine: "elasticsearch",
  };
}

// ============================================================================
// DATABASE FALLBACK ENGINE  (Prisma) — mirrors the ES behavior 1:1
// ============================================================================

/** Approximate a text-relevance score for the DB engine. */
export function textRelevance(
  doc: ServiceSearchDocument,
  query?: string
): number {
  if (!query) return 0;
  const q = query.toLowerCase().trim();
  if (!q) return 0;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystacks: Array<[string, number]> = [
    [doc.name.toLowerCase(), 3],
    [doc.categoryName.toLowerCase(), 2],
    [(doc.city ?? "").toLowerCase(), 2],
    [doc.description.toLowerCase(), 1],
    [(doc.subCategoryName ?? "").toLowerCase(), 1],
    [doc.vendorName.toLowerCase(), 1],
  ];
  let score = 0;
  for (const [text, weight] of haystacks) {
    if (!text) continue;
    if (text.includes(q)) score += weight * 2; // full-phrase match
    for (const t of tokens) {
      if (t.length >= 2 && text.includes(t)) score += weight;
    }
  }
  return score;
}

/**
 * Compute the in-memory ranking score for the database engine. Mirrors the ES
 * function_score signals so result ordering is consistent across engines.
 */
export function scoreDocument(
  doc: ServiceSearchDocument,
  params: SearchParams,
  distanceKm?: number
): number {
  let score = textRelevance(doc, params.query);

  if (doc.featured) score += RANK_WEIGHTS.featured;
  score += Math.sqrt(doc.rating) * RANK_WEIGHTS.serviceRating;
  score += Math.sqrt(doc.vendorRating) * RANK_WEIGHTS.vendorRating;
  score += Math.log1p(doc.reviewCount) * RANK_WEIGHTS.reviewCount;
  score += Math.log1p(doc.vendorTotalBookings) * RANK_WEIGHTS.popularity;

  // Vendor reliability — completion + response rates (both 0..1, linear).
  score += doc.vendorCompletionRate * RANK_WEIGHTS.completionRate;
  score += doc.vendorResponseRate * RANK_WEIGHTS.responseRate;

  // Recency — gauss-like decay over 90 days.
  const ageDays =
    (Date.now() - new Date(doc.createdAt).getTime()) / (24 * 3600 * 1000);
  const recency = Math.exp(-Math.pow(ageDays / 90, 2));
  score += recency * RANK_WEIGHTS.recency;

  // Proximity — gauss-like decay over the search radius.
  if (params.location && distanceKm != null) {
    const scale = params.radiusKm ?? 25;
    const prox = Math.exp(-Math.pow(distanceKm / scale, 2));
    score += prox * RANK_WEIGHTS.proximity;
  }

  return score;
}

/** Apply the non-DB-expressible filters (city/geo/price/amenities/date). */
function passesInMemoryFilters(
  doc: ServiceSearchDocument,
  params: SearchParams,
  distanceKm?: number
): boolean {
  if (params.city) {
    const want = params.city.toLowerCase().trim();
    if (!doc.city || !doc.city.toLowerCase().includes(want)) return false;
  }
  if (params.location && params.radiusKm != null) {
    if (distanceKm == null || distanceKm > params.radiusKm) return false;
  }
  // Price overlap semantics.
  if (params.minPrice != null && doc.priceMax < params.minPrice) return false;
  if (params.maxPrice != null && doc.priceMin > params.maxPrice) return false;

  if (params.amenities && params.amenities.length > 0) {
    const have = new Set(doc.amenities.map((a) => a.toLowerCase()));
    for (const a of params.amenities) {
      if (!have.has(a.toLowerCase())) return false;
    }
  }
  if (params.date && doc.blockedDates.includes(params.date)) return false;

  return true;
}

/** Compute facets in-memory over the filtered document set. */
function computeFacets(docs: ServiceSearchDocument[]): SearchFacets {
  const catMap = new Map<string, { label: string; count: number }>();
  const typeMap = new Map<string, number>();
  const amenityMap = new Map<string, number>();
  const priceCounts = new Map<string, number>(
    PRICE_BUCKETS.map((b) => [b.key, 0])
  );
  const ratingCounts = new Map<number, number>(
    RATING_THRESHOLDS.map((t) => [t, 0])
  );

  for (const doc of docs) {
    const cat = catMap.get(doc.categoryId) ?? { label: doc.categoryName, count: 0 };
    cat.count++;
    catMap.set(doc.categoryId, cat);

    typeMap.set(doc.serviceType, (typeMap.get(doc.serviceType) ?? 0) + 1);

    for (const a of doc.amenities) {
      amenityMap.set(a, (amenityMap.get(a) ?? 0) + 1);
    }

    // Price bucket by priceMin (matches ES range-on-priceMin semantics).
    for (const b of PRICE_BUCKETS) {
      const fromOk = b.from == null || doc.priceMin >= b.from;
      const toOk = b.to == null || doc.priceMin < b.to;
      if (fromOk && toOk) {
        priceCounts.set(b.key, (priceCounts.get(b.key) ?? 0) + 1);
        break;
      }
    }

    // Rating distribution: "N stars & up".
    for (const t of RATING_THRESHOLDS) {
      if (doc.rating >= t) ratingCounts.set(t, (ratingCounts.get(t) ?? 0) + 1);
    }
  }

  const categories: FacetBucket[] = [...catMap.entries()]
    .map(([key, v]) => ({ key, label: v.label, count: v.count }))
    .sort((a, b) => b.count - a.count);
  const serviceTypes: FacetBucket[] = [...typeMap.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
  const amenities: FacetBucket[] = [...amenityMap.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
  const priceRanges: PriceRangeBucket[] = PRICE_BUCKETS.map((b) => ({
    key: b.key,
    from: b.from,
    to: b.to,
    count: priceCounts.get(b.key) ?? 0,
  }));
  const ratings: RatingBucket[] = RATING_THRESHOLDS.map((t) => ({
    key: t,
    count: ratingCounts.get(t) ?? 0,
  }));

  return { categories, serviceTypes, priceRanges, ratings, amenities };
}

/** Comparator implementing the non-relevance sort options for the DB engine. */
function sortDocuments(
  items: SearchResultItem[],
  sort: SearchSort
): SearchResultItem[] {
  const copy = [...items];
  switch (sort) {
    case "price_asc":
      return copy.sort((a, b) => a.priceMin - b.priceMin);
    case "price_desc":
      return copy.sort((a, b) => b.priceMax - a.priceMax);
    case "rating":
      return copy.sort(
        (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount
      );
    case "popularity":
      return copy.sort(
        (a, b) => b.vendorTotalBookings - a.vendorTotalBookings || b.rating - a.rating
      );
    case "newest":
      return copy.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    case "relevance":
    default:
      return copy.sort(
        (a, b) =>
          b.score - a.score ||
          Number(b.featured) - Number(a.featured) ||
          b.rating - a.rating
      );
  }
}

/** Execute the search against PostgreSQL via Prisma (fallback engine). */
async function searchViaDatabase(
  params: SearchParams
): Promise<SearchResponse> {
  const where: Prisma.ServiceWhereInput = {
    status: "ACTIVE",
    vendor: { status: "APPROVED" },
  };

  if (params.categoryId) where.categoryId = params.categoryId;
  if (params.subCategoryId) where.subCategoryId = params.subCategoryId;
  if (params.serviceType)
    where.serviceType = params.serviceType as Prisma.ServiceWhereInput["serviceType"];
  if (params.featuredOnly) where.featured = true;
  if (params.minRating != null) where.rating = { gte: params.minRating };
  if (params.minReviewCount != null)
    where.reviewCount = { gte: params.minReviewCount };

  if (params.query) {
    const q = params.query;
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { vendor: { businessName: { contains: q, mode: "insensitive" } } },
      { category: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  // Fetch the candidate set (bounded) and build documents in memory. The cap
  // keeps the fallback engine responsive on large catalogs; ES is the engine
  // of record for very large datasets.
  const CANDIDATE_CAP = 2000;
  const services = (await prisma.service.findMany({
    where,
    include: serviceIndexInclude,
    take: CANDIDATE_CAP,
  })) as ServiceWithRelations[];

  const statsMap = await computeVendorStats(services.map((s) => s.vendorId));
  const docs = services.map((s) =>
    buildServiceDocument(s, statsMap.get(s.vendorId))
  );

  // Apply in-memory filters + scoring.
  const filtered: SearchResultItem[] = [];
  for (const doc of docs) {
    let distanceKm: number | undefined;
    if (params.location && doc.location) {
      distanceKm =
        Math.round(haversineKm(params.location, doc.location) * 10) / 10;
    }
    if (!passesInMemoryFilters(doc, params, distanceKm)) continue;
    const item: SearchResultItem = {
      ...doc,
      score: 0,
      ...(distanceKm != null ? { distanceKm } : {}),
    };
    item.score = scoreDocument(doc, params, distanceKm);
    filtered.push(item);
  }

  // Facets over the full filtered set (before pagination).
  const facets = computeFacets(filtered);

  const sorted = sortDocuments(filtered, params.sort);
  const total = sorted.length;
  const start = (params.page - 1) * params.limit;
  const pageItems = sorted.slice(start, start + params.limit);

  return {
    results: pageItems,
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.max(1, Math.ceil(total / params.limit)),
    facets,
    engine: "database",
  };
}

// ============================================================================
// PUBLIC SEARCH ENTRYPOINT
// ============================================================================

/**
 * Search services. Uses Elasticsearch when available and transparently falls
 * back to the PostgreSQL engine otherwise (or when an ES query errors). The
 * response shape is identical regardless of engine.
 */
export async function searchServices(
  params: SearchParams
): Promise<SearchResponse> {
  if (await refreshAvailability()) {
    try {
      return await searchViaElasticsearch(params);
    } catch (error) {
      logger.warn(
        "[elasticsearch] Search failed - falling back to database engine",
        error instanceof Error ? error.message : error
      );
      esAvailable = false;
    }
  }
  return searchViaDatabase(params);
}

// ============================================================================
// SUGGESTIONS / AUTOCOMPLETE  (Task 22)
// ============================================================================

/** De-duplicate suggestions by (type|text), preserving first-seen order. */
function dedupeSuggestions(items: Suggestion[], limit: number): Suggestion[] {
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const s of items) {
    const key = `${s.type}|${s.text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

/** Autocomplete via Elasticsearch (prefix matching on analyzed fields). */
async function suggestViaElasticsearch(
  params: SuggestionParams
): Promise<Suggestion[]> {
  const client = getElasticsearchClient();
  const response = await withRetry("suggest", () =>
    client.search({
      index: ALIAS,
      size: Math.max(params.limit * 2, 10),
      _source: [
        "id",
        "name",
        "categoryId",
        "categoryName",
        "vendorId",
        "vendorName",
        "city",
        "rating",
      ],
      query: {
        bool: {
          filter: [
            { term: { status: "ACTIVE" } },
            { term: { vendorStatus: "APPROVED" } },
            ...(params.city
              ? [
                  {
                    match: { city: { query: params.city, operator: "and" } },
                  } as Record<string, unknown>,
                ]
              : []),
          ],
          must: [
            {
              multi_match: {
                query: params.query,
                type: "bool_prefix",
                fields: [
                  "name.autocomplete^3",
                  "categoryName.autocomplete^2",
                  "city.autocomplete",
                ],
              },
            },
          ],
        },
      },
    })
  );

  const hits = response.hits?.hits ?? [];
  const suggestions: Suggestion[] = [];
  for (const hit of hits) {
    const s = hit._source as ServiceSearchDocument;
    suggestions.push({
      type: "SERVICE",
      text: s.name,
      refId: s.id,
      meta: { categoryName: s.categoryName, city: s.city, rating: s.rating },
    });
    if (s.categoryName) {
      suggestions.push({
        type: "CATEGORY",
        text: s.categoryName,
        refId: s.categoryId,
      });
    }
    if (s.city) {
      suggestions.push({ type: "LOCATION", text: s.city });
    }
  }
  return dedupeSuggestions(suggestions, params.limit);
}

/** Autocomplete via PostgreSQL (fallback engine). */
async function suggestViaDatabase(
  params: SuggestionParams
): Promise<Suggestion[]> {
  const q = params.query;
  const take = Math.max(params.limit, 5);

  const [services, categories, vendors] = await Promise.all([
    prisma.service.findMany({
      where: {
        status: "ACTIVE",
        vendor: { status: "APPROVED" },
        name: { contains: q, mode: "insensitive" },
      },
      select: {
        id: true,
        name: true,
        rating: true,
        category: { select: { id: true, name: true } },
      },
      orderBy: [{ featured: "desc" }, { rating: "desc" }],
      take,
    }),
    prisma.category.findMany({
      where: { status: "ACTIVE", name: { contains: q, mode: "insensitive" } },
      select: { id: true, name: true },
      take,
    }),
    prisma.vendor.findMany({
      where: {
        status: "APPROVED",
        businessName: { contains: q, mode: "insensitive" },
      },
      select: { id: true, businessName: true },
      take,
    }),
  ]);

  const suggestions: Suggestion[] = [];
  for (const s of services) {
    suggestions.push({
      type: "SERVICE",
      text: s.name,
      refId: s.id,
      meta: {
        categoryName: s.category?.name,
        rating: Number(s.rating ?? 0),
      },
    });
  }
  for (const c of categories) {
    suggestions.push({ type: "CATEGORY", text: c.name, refId: c.id });
  }
  for (const v of vendors) {
    suggestions.push({ type: "VENDOR", text: v.businessName, refId: v.id });
  }

  return dedupeSuggestions(suggestions, params.limit);
}

/**
 * Service/category/vendor/location suggestions. Uses ES autocomplete when
 * available, otherwise the database engine. (Location autocomplete backed by
 * Google Places is handled separately in the route layer.)
 */
export async function getSuggestions(
  params: SuggestionParams
): Promise<Suggestion[]> {
  if (!params.query || params.query.trim().length === 0) return [];
  if (await refreshAvailability()) {
    try {
      return await suggestViaElasticsearch(params);
    } catch (error) {
      logger.warn(
        "[elasticsearch] Suggestions failed - falling back to database engine",
        error instanceof Error ? error.message : error
      );
      esAvailable = false;
    }
  }
  return suggestViaDatabase(params);
}

/**
 * Distinct city suggestions derived from indexed service locations. Used as a
 * local fallback for location autocomplete when no Google Places key is set.
 */
export async function getLocationSuggestionsFromCatalog(
  prefix: string,
  limit: number
): Promise<string[]> {
  // Pull a bounded set of vendors and harvest cities from their address JSON.
  const vendors = await prisma.vendor.findMany({
    where: { status: "APPROVED" },
    select: { businessAddress: true },
    take: 1000,
  });
  const want = prefix.toLowerCase().trim();
  const cities = new Set<string>();
  for (const v of vendors) {
    const { city } = extractLocation(v.businessAddress);
    if (city && (!want || city.toLowerCase().includes(want))) {
      cities.add(city);
    }
  }
  return [...cities].slice(0, limit);
}
