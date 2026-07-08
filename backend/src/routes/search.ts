import { Router, Request, Response } from "express";
import { createHash } from "crypto";
import { prisma } from "../index";
import { asyncHandler } from "../utils/asyncHandler";
import { validateRequest } from "../middleware/validate";
import { redisService } from "../services/redis.service";
import {
  searchServices,
  getSuggestions,
  type SearchParams,
} from "../services/elasticsearch.service";
import { autocompleteLocation } from "../services/googlePlaces.service";
import {
  getOrSetPopularSearches,
  computePopularSearches,
} from "../services/hotCache";
import {
  searchServicesSchema,
  suggestionsQuerySchema,
  locationAutocompleteQuerySchema,
} from "../validators/search";

const router = Router();

// Base API descriptor (public) — confirms the router is mounted.
router.get("/", (_req, res) => {
  res.json({ success: true, resource: "search" });
});

// Cache TTLs (seconds). Search results are cached briefly; suggestions a bit
// longer since the autocomplete vocabulary changes slowly. All caching degrades
// gracefully — when Redis is unavailable the handlers simply compute fresh.
const SEARCH_CACHE_TTL = 60;
const SUGGEST_CACHE_TTL = 300;
const LOCATION_CACHE_TTL = 600;

/** Build a stable cache key from an arbitrary params object. */
function cacheKey(prefix: string, payload: unknown): string {
  const hash = createHash("sha1")
    .update(JSON.stringify(payload))
    .digest("hex");
  return `cache:search:${prefix}:${hash}`;
}

/**
 * Track a popular query in Redis (best-effort). A rolling counter per
 * normalized query powers "popular searches" analytics and cache warming.
 */
async function trackPopularQuery(query: string): Promise<void> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return;
  try {
    await redisService.increment(`search:popular:${normalized}`);
  } catch {
    /* analytics tracking is non-critical */
  }
}

// ============================================================================
// POST /search/services  (Tasks 21.1, 21.2, 21.3)
// ============================================================================
// Comprehensive service search: full-text + location + date + price + category
// + amenity + rating filtering, relevance ranking, and faceted aggregations.
router.post(
  "/services",
  validateRequest({ body: searchServicesSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;

    const params: SearchParams = {
      query: body.query as string | undefined,
      categoryId: body.categoryId as string | undefined,
      subCategoryId: body.subCategoryId as string | undefined,
      serviceType: body.serviceType as string | undefined,
      city: body.city as string | undefined,
      location: body.location as SearchParams["location"],
      radiusKm: body.radiusKm as number | undefined,
      date: body.date as string | undefined,
      minPrice: body.minPrice as number | undefined,
      maxPrice: body.maxPrice as number | undefined,
      amenities: body.amenities as string[] | undefined,
      minRating: body.minRating as number | undefined,
      minReviewCount: body.minReviewCount as number | undefined,
      featuredOnly: body.featuredOnly as boolean | undefined,
      sort: (body.sort as SearchParams["sort"]) ?? "relevance",
      page: (body.page as number) ?? 1,
      limit: (body.limit as number) ?? 20,
    };

    const key = cacheKey("services", params);
    const cached = await redisService.getJSON<unknown>(key);
    if (cached) {
      res.json({ success: true, cached: true, data: cached });
      return;
    }

    const result = await searchServices(params);

    // Cache + track popularity (do not block the response on these).
    await redisService.setJSON(key, result, SEARCH_CACHE_TTL);
    if (params.query) void trackPopularQuery(params.query);

    res.json({ success: true, cached: false, data: result });
  })
);

// ============================================================================
// GET /search/suggestions  (Task 22)
// ============================================================================
// Service name / category / vendor autocomplete suggestions. Popular queries
// are cached in Redis to keep the typeahead snappy.
router.get(
  "/suggestions",
  validateRequest({ query: suggestionsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { q, city, limit } = req.query as unknown as {
      q: string;
      city?: string;
      limit: number;
    };

    const key = cacheKey("suggest", { q: q.toLowerCase(), city, limit });
    const cached = await redisService.getJSON<unknown>(key);
    if (cached) {
      res.json({ success: true, cached: true, data: cached });
      return;
    }

    const suggestions = await getSuggestions({ query: q, city, limit });

    await redisService.setJSON(key, suggestions, SUGGEST_CACHE_TTL);
    void trackPopularQuery(q);

    res.json({ success: true, cached: false, data: suggestions });
  })
);

// ============================================================================
// GET /search/locations  (Task 22 - location autocomplete)
// ============================================================================
// Location autocomplete via Google Places (when a key is configured) with a
// transparent local fallback backed by catalog + major Indian cities.
router.get(
  "/locations",
  validateRequest({ query: locationAutocompleteQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { q, limit } = req.query as unknown as { q: string; limit: number };

    const key = cacheKey("locations", { q: q.toLowerCase(), limit });
    const cached = await redisService.getJSON<unknown>(key);
    if (cached) {
      res.json({ success: true, cached: true, data: cached });
      return;
    }

    const places = await autocompleteLocation(q, limit);

    await redisService.setJSON(key, places, LOCATION_CACHE_TTL);

    res.json({ success: true, cached: false, data: places });
  })
);

// ============================================================================
// GET /search/popular  (Task 71.1 — cache hot data: popular searches)
// ============================================================================
// Returns the most popular search queries, derived from the rolling popularity
// counters and cached as hot data with a short TTL.
router.get(
  "/popular",
  asyncHandler(async (req: Request, res: Response) => {
    const limitRaw = parseInt(String(req.query.limit ?? "10"), 10);
    const limit = Math.min(Math.max(isNaN(limitRaw) ? 10 : limitRaw, 1), 50);

    const popular = await getOrSetPopularSearches(
      () => computePopularSearches(limit)
    );

    res.json({ success: true, data: popular });
  })
);

// ============================================================================
// GET /search/categories
// ============================================================================
// Category tree (top-level categories with children + service counts). Kept
// from the original route for the discovery/browse experience.
router.get(
  "/categories",
  asyncHandler(async (_req: Request, res: Response) => {
    const categories = await prisma.category.findMany({
      where: { status: "ACTIVE" },
      include: {
        subCategories: { where: { status: "ACTIVE" } },
        _count: { select: { services: true } },
      },
      orderBy: { displayOrder: "asc" },
    });
    res.json({ success: true, data: categories });
  })
);

export default router;
