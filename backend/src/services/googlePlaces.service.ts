/**
 * ============================================================================
 * GOOGLE PLACES SERVICE (abstraction + stub)  (Task 22)
 * ============================================================================
 *
 * Provides location autocomplete for the search experience. When a Google
 * Places API key is configured it calls the real Places Autocomplete API;
 * otherwise it transparently falls back to a local stub backed by:
 *   1. the cities present in the indexed service catalog, and
 *   2. a curated list of major Indian cities.
 *
 * This keeps location autocomplete fully functional in local/dev (and in CI)
 * where no key is available, while remaining a drop-in for the real API in
 * production. The interface is identical in both modes.
 */

import { config } from "../config";
import { logger } from "../utils/logger";
import { getLocationSuggestionsFromCatalog } from "./elasticsearch.service";

export interface PlaceSuggestion {
  /** Human-readable place description, e.g. "Jaipur, Rajasthan, India". */
  description: string;
  /** Google place_id when sourced from the real API; null for stub results. */
  placeId: string | null;
  /** Primary text (main line), e.g. "Jaipur". */
  mainText: string;
  /** Secondary text (context line), e.g. "Rajasthan, India". */
  secondaryText?: string;
  /** Source of the suggestion. */
  source: "google" | "catalog" | "static";
}

/** Curated fallback list so autocomplete is useful even on an empty catalog. */
const MAJOR_INDIAN_CITIES: Array<{ city: string; state: string }> = [
  { city: "Mumbai", state: "Maharashtra" },
  { city: "Delhi", state: "Delhi" },
  { city: "Bengaluru", state: "Karnataka" },
  { city: "Hyderabad", state: "Telangana" },
  { city: "Ahmedabad", state: "Gujarat" },
  { city: "Chennai", state: "Tamil Nadu" },
  { city: "Kolkata", state: "West Bengal" },
  { city: "Pune", state: "Maharashtra" },
  { city: "Jaipur", state: "Rajasthan" },
  { city: "Surat", state: "Gujarat" },
  { city: "Lucknow", state: "Uttar Pradesh" },
  { city: "Kanpur", state: "Uttar Pradesh" },
  { city: "Nagpur", state: "Maharashtra" },
  { city: "Indore", state: "Madhya Pradesh" },
  { city: "Bhopal", state: "Madhya Pradesh" },
  { city: "Patna", state: "Bihar" },
  { city: "Vadodara", state: "Gujarat" },
  { city: "Ghaziabad", state: "Uttar Pradesh" },
  { city: "Ludhiana", state: "Punjab" },
  { city: "Agra", state: "Uttar Pradesh" },
  { city: "Chandigarh", state: "Chandigarh" },
  { city: "Coimbatore", state: "Tamil Nadu" },
  { city: "Kochi", state: "Kerala" },
  { city: "Goa", state: "Goa" },
  { city: "Udaipur", state: "Rajasthan" },
];

/** Whether the real Google Places API is configured. */
export function isGooglePlacesEnabled(): boolean {
  return Boolean(config.googlePlaces.apiKey);
}

/**
 * Call the real Google Places Autocomplete API. Returns null on any failure so
 * the caller can fall back to the local stub.
 */
async function fetchFromGoogle(
  input: string,
  limit: number
): Promise<PlaceSuggestion[] | null> {
  try {
    const url = new URL(
      `${config.googlePlaces.baseUrl}/autocomplete/json`
    );
    url.searchParams.set("input", input);
    url.searchParams.set("key", config.googlePlaces.apiKey);
    // Bias toward cities/regions within India.
    url.searchParams.set("types", "(cities)");
    url.searchParams.set("components", "country:in");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const resp = await fetch(url.toString(), { signal: controller.signal });
    clearTimeout(timeout);

    if (!resp.ok) {
      logger.warn(`[google-places] HTTP ${resp.status} from autocomplete`);
      return null;
    }
    const data = (await resp.json()) as {
      status: string;
      predictions?: Array<{
        description: string;
        place_id: string;
        structured_formatting?: {
          main_text?: string;
          secondary_text?: string;
        };
      }>;
      error_message?: string;
    };

    if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
      logger.warn(
        `[google-places] API status ${data.status}: ${data.error_message ?? ""}`
      );
      return null;
    }

    return (data.predictions ?? []).slice(0, limit).map((p) => ({
      description: p.description,
      placeId: p.place_id,
      mainText: p.structured_formatting?.main_text ?? p.description,
      secondaryText: p.structured_formatting?.secondary_text,
      source: "google" as const,
    }));
  } catch (error) {
    logger.warn(
      "[google-places] Autocomplete request failed - using local fallback",
      error instanceof Error ? error.message : error
    );
    return null;
  }
}

/** Build stub suggestions from the catalog + curated city list. */
async function stubSuggestions(
  input: string,
  limit: number
): Promise<PlaceSuggestion[]> {
  const want = input.toLowerCase().trim();
  const out: PlaceSuggestion[] = [];
  const seen = new Set<string>();

  // 1. Cities that actually exist in the indexed catalog (most relevant).
  try {
    const catalogCities = await getLocationSuggestionsFromCatalog(input, limit);
    for (const city of catalogCities) {
      const key = city.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        description: city,
        placeId: null,
        mainText: city,
        source: "catalog",
      });
    }
  } catch {
    /* catalog lookup is best-effort */
  }

  // 2. Curated major-city fallback.
  for (const { city, state } of MAJOR_INDIAN_CITIES) {
    if (out.length >= limit) break;
    const key = city.toLowerCase();
    if (seen.has(key)) continue;
    if (want && !city.toLowerCase().includes(want)) continue;
    seen.add(key);
    out.push({
      description: `${city}, ${state}, India`,
      placeId: null,
      mainText: city,
      secondaryText: `${state}, India`,
      source: "static",
    });
  }

  return out.slice(0, limit);
}

/**
 * Location autocomplete. Tries Google Places first (when configured), then
 * falls back to the local stub. Always resolves to a list (never throws).
 *
 * @param input - The partial location text typed by the user.
 * @param limit - Maximum number of suggestions to return.
 */
export async function autocompleteLocation(
  input: string,
  limit = 8
): Promise<PlaceSuggestion[]> {
  const trimmed = (input ?? "").trim();
  if (!trimmed) return [];

  if (isGooglePlacesEnabled()) {
    const google = await fetchFromGoogle(trimmed, limit);
    if (google && google.length > 0) return google;
    // Fall through to stub when Google returns nothing/errors.
  }

  return stubSuggestions(trimmed, limit);
}
