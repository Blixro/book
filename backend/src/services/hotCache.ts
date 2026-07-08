/**
 * ============================================================================
 * HOT-DATA CACHE  (Task 71.1 Cache hot data, Task 71.2 Cache invalidation)
 * ============================================================================
 *
 * A thin, opinionated layer on top of {@link cacheService} that standardizes:
 *   - cache KEY construction for the platform's hottest read paths
 *     (service details, vendor profiles, popular searches), and
 *   - per-entity TTLs, and
 *   - the INVALIDATION hooks the rest of the app calls when the underlying data
 *     changes (service updated, booking created, review submitted).
 *
 * All operations degrade gracefully when Redis is down (reads recompute, writes
 * no-op) because {@link cacheService} already guarantees that.
 *
 * TAGS
 *   Entries are tagged so a single domain event can invalidate everything
 *   related to it regardless of the exact key. For example a service update
 *   evicts that service's detail cache AND any search result pages tagged with
 *   the search tag (search results can contain that service).
 * ============================================================================
 */

import { cacheService } from "./cacheService";
import { redisService } from "./redis.service";
import { logger } from "../utils/logger";

/** Per-entity time-to-live values (seconds). Tuned per volatility. */
export const CacheTTL = {
  /** Service detail pages: moderately hot, change occasionally. */
  SERVICE_DETAILS: 600, // 10 min
  /** Vendor public profiles: change rarely. */
  VENDOR_PROFILE: 900, // 15 min
  /** Popular search aggregates: cheap to recompute, refresh often. */
  POPULAR_SEARCHES: 300, // 5 min
  /** Category tree: changes very rarely. */
  CATEGORY_TREE: 1800, // 30 min
} as const;

/** Logical cache tags for grouped invalidation. */
export const CacheTags = {
  service: (serviceId: string) => `service:${serviceId}`,
  vendor: (vendorId: string) => `vendor:${vendorId}`,
  search: "search",
  popular: "popular",
} as const;

/** Cache key builders (namespaced under cacheService's own prefix). */
export const CacheKeys = {
  serviceDetails: (serviceId: string) => `service:details:${serviceId}`,
  vendorProfile: (vendorId: string) => `vendor:profile:${vendorId}`,
  popularSearches: (city?: string) =>
    `search:popular:list:${city?.toLowerCase() || "all"}`,
  categoryTree: () => `categories:tree`,
} as const;

// ============================================================================
// READ-THROUGH HELPERS (Task 71.1)
// ============================================================================

/**
 * Cache-aside read for a service's full detail payload. The `loader` is invoked
 * only on a cache miss.
 */
export function getOrSetServiceDetails<T>(
  serviceId: string,
  loader: () => Promise<T>
): Promise<T> {
  return cacheService.getOrSet(CacheKeys.serviceDetails(serviceId), loader, {
    ttl: CacheTTL.SERVICE_DETAILS,
    tags: [CacheTags.service(serviceId)],
  });
}

/**
 * Cache-aside read for a vendor's public profile. Tagged with both the vendor
 * tag (for targeted eviction) so vendor updates clear it.
 */
export function getOrSetVendorProfile<T>(
  vendorId: string,
  loader: () => Promise<T>
): Promise<T> {
  return cacheService.getOrSet(CacheKeys.vendorProfile(vendorId), loader, {
    ttl: CacheTTL.VENDOR_PROFILE,
    tags: [CacheTags.vendor(vendorId)],
  });
}

/**
 * Cache-aside read for the "popular searches" list (optionally scoped to a
 * city). Backed by the rolling popularity counters in Redis.
 */
export function getOrSetPopularSearches<T>(
  loader: () => Promise<T>,
  city?: string
): Promise<T> {
  return cacheService.getOrSet(CacheKeys.popularSearches(city), loader, {
    ttl: CacheTTL.POPULAR_SEARCHES,
    tags: [CacheTags.popular],
  });
}

/**
 * Compute the top popular queries from the rolling `search:popular:*` counters
 * maintained by the search route. Returns an array sorted by descending count.
 * Safe when Redis is unavailable (returns []).
 */
export async function computePopularSearches(
  limit = 10
): Promise<Array<{ query: string; count: number }>> {
  const client = redisService.getClient();
  if (!redisService.isReady() || !client) return [];

  try {
    const keys = await client.keys("search:popular:*");
    // Exclude the cached list key itself.
    const counterKeys = keys.filter((k: string) => !k.startsWith("search:popular:list:"));
    if (counterKeys.length === 0) return [];

    const results: Array<{ query: string; count: number }> = [];
    for (const key of counterKeys) {
      const raw = await client.get(key);
      const count = raw ? parseInt(raw, 10) : 0;
      if (count > 0) {
        results.push({ query: key.replace("search:popular:", ""), count });
      }
    }
    return results.sort((a, b) => b.count - a.count).slice(0, limit);
  } catch (error) {
    logger.error("Failed to compute popular searches", error);
    return [];
  }
}

// ============================================================================
// INVALIDATION HOOKS (Task 71.2)
// ============================================================================

/**
 * Invalidate caches affected by a SERVICE create/update/delete. Clears the
 * service detail entry, anything tagged for that service, and all cached search
 * result pages (which may include the service).
 */
export async function invalidateServiceCache(
  serviceId: string,
  vendorId?: string
): Promise<void> {
  try {
    await cacheService.invalidateKey(CacheKeys.serviceDetails(serviceId));
    await cacheService.invalidateTag(CacheTags.service(serviceId));
    if (vendorId) {
      await cacheService.invalidateTag(CacheTags.vendor(vendorId));
      await cacheService.invalidateKey(CacheKeys.vendorProfile(vendorId));
    }
    // Search result pages may surface this service — drop the raw search cache
    // namespace used by the search route plus any tagged entries.
    await redisService.deleteByPattern("cache:search:services:*");
    await cacheService.invalidateTag(CacheTags.search);
  } catch (error) {
    logger.error("invalidateServiceCache failed", error);
  }
}

/**
 * Invalidate caches affected by a VENDOR profile change.
 */
export async function invalidateVendorCache(vendorId: string): Promise<void> {
  try {
    await cacheService.invalidateKey(CacheKeys.vendorProfile(vendorId));
    await cacheService.invalidateTag(CacheTags.vendor(vendorId));
  } catch (error) {
    logger.error("invalidateVendorCache failed", error);
  }
}

/**
 * Invalidate caches affected by a BOOKING creation. A new booking can change a
 * service's availability/popularity signals, so the service detail + search
 * result caches are dropped.
 */
export async function invalidateOnBookingCreated(
  serviceId: string,
  vendorId?: string
): Promise<void> {
  await invalidateServiceCache(serviceId, vendorId);
}

/**
 * Invalidate caches affected by a REVIEW submission. Reviews change a service's
 * rating/review count, which appears in detail + search results + the vendor
 * profile aggregate rating.
 */
export async function invalidateOnReviewSubmitted(
  serviceId: string,
  vendorId?: string
): Promise<void> {
  await invalidateServiceCache(serviceId, vendorId);
  if (vendorId) await invalidateVendorCache(vendorId);
}
