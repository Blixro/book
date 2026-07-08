// ============================================================================
// Search ranking algorithm tests (Task 21.2, Requirement 4.4)
// ============================================================================
//
// Covers the relevance-scoring signals: featured boost, vendor/service rating,
// review count, vendor response rate + booking completion rate, location
// proximity and recency. Also covers the derivation of response/completion
// rates from raw booking + quote-request aggregate rows.
//
// The service module imports the shared Prisma client from ../index (which, on
// import, boots the HTTP server). We mock it here so the pure ranking logic can
// be tested in isolation without a database or open socket.

jest.mock("../index", () => ({ prisma: {} }));

import {
  scoreDocument,
  buildScoreFunctions,
  deriveVendorStats,
  RANK_WEIGHTS,
  type ServiceSearchDocument,
  type SearchParams,
  type GeoPoint,
} from "./elasticsearch.service";

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

/** Build a fully-populated search document, overriding only what a test needs. */
function makeDoc(over: Partial<ServiceSearchDocument> = {}): ServiceSearchDocument {
  return {
    id: "svc-1",
    vendorId: "ven-1",
    vendorName: "Acme Events",
    vendorRating: 0,
    vendorTotalBookings: 0,
    vendorResponseRate: 0,
    vendorCompletionRate: 0,
    vendorStatus: "APPROVED",
    branchId: null,
    serviceType: "VENUE",
    name: "Grand Hall",
    description: "A spacious banquet hall",
    categoryId: "cat-1",
    categoryName: "Venues",
    categorySlug: "venues",
    subCategoryId: null,
    subCategoryName: null,
    status: "ACTIVE",
    featured: false,
    featuredBoost: 0,
    rating: 0,
    reviewCount: 0,
    city: "Jaipur",
    state: "Rajasthan",
    address: "MI Road",
    location: null,
    amenities: [],
    priceMin: 1000,
    priceMax: 5000,
    blockedDates: [],
    // Fixed "old" creation date so recency contributes ~0 by default.
    createdAt: "2000-01-01T00:00:00.000Z",
    updatedAt: "2000-01-01T00:00:00.000Z",
    ...over,
  };
}

const baseParams: SearchParams = { sort: "relevance", page: 1, limit: 20 };

// Number of iterations for the property-style loops. Kept modest so the suite
// runs fast while still exercising a representative spread of random inputs.
const PROPERTY_RUNS = 50;

// Deterministic PRNG so the "property" loops are reproducible.
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

// ----------------------------------------------------------------------------
// deriveVendorStats — response & completion rate math
// ----------------------------------------------------------------------------

describe("deriveVendorStats", () => {
  it("computes completion rate over terminal bookings only", () => {
    const stats = deriveVendorStats(
      ["v1"],
      [
        { vendorId: "v1", status: "COMPLETED", count: 6 },
        { vendorId: "v1", status: "CANCELLED", count: 2 },
        { vendorId: "v1", status: "DISPUTED", count: 2 },
        // In-flight statuses must NOT affect the denominator.
        { vendorId: "v1", status: "PENDING", count: 5 },
        { vendorId: "v1", status: "CONFIRMED", count: 3 },
        { vendorId: "v1", status: "IN_PROGRESS", count: 1 },
      ],
      []
    );
    // 6 completed / (6 + 2 + 2) terminal = 0.6
    expect(stats.get("v1")!.completionRate).toBeCloseTo(0.6, 10);
  });

  it("computes response rate as non-(pending|expired) over all requests", () => {
    const stats = deriveVendorStats(
      ["v1"],
      [],
      [
        { vendorId: "v1", status: "QUOTED", count: 3 },
        { vendorId: "v1", status: "NEGOTIATING", count: 1 },
        { vendorId: "v1", status: "ACCEPTED", count: 1 },
        { vendorId: "v1", status: "REJECTED", count: 1 },
        { vendorId: "v1", status: "PENDING", count: 2 },
        { vendorId: "v1", status: "EXPIRED", count: 2 },
      ]
    );
    // responded = 3+1+1+1 = 6, total = 10 -> 0.6
    expect(stats.get("v1")!.responseRate).toBeCloseTo(0.6, 10);
  });

  it("returns neutral 0 rates for vendors with no history", () => {
    const stats = deriveVendorStats(["v1", "v2"], [], []);
    expect(stats.get("v1")).toEqual({ responseRate: 0, completionRate: 0 });
    expect(stats.get("v2")).toEqual({ responseRate: 0, completionRate: 0 });
  });

  it("yields rate 1 when every booking completed / every quote answered", () => {
    const stats = deriveVendorStats(
      ["v1"],
      [{ vendorId: "v1", status: "COMPLETED", count: 4 }],
      [{ vendorId: "v1", status: "ACCEPTED", count: 4 }]
    );
    expect(stats.get("v1")!.completionRate).toBe(1);
    expect(stats.get("v1")!.responseRate).toBe(1);
  });

  it("keeps per-vendor stats independent", () => {
    const stats = deriveVendorStats(
      ["v1", "v2"],
      [
        { vendorId: "v1", status: "COMPLETED", count: 1 },
        { vendorId: "v1", status: "CANCELLED", count: 1 },
        { vendorId: "v2", status: "COMPLETED", count: 3 },
      ],
      []
    );
    expect(stats.get("v1")!.completionRate).toBeCloseTo(0.5, 10);
    expect(stats.get("v2")!.completionRate).toBe(1);
  });

  it("always produces rates within [0, 1] for random aggregate rows", () => {
    const rng = makeRng(99);
    const bookingStatuses = [
      "COMPLETED",
      "CANCELLED",
      "DISPUTED",
      "PENDING",
      "CONFIRMED",
      "IN_PROGRESS",
    ];
    const quoteStatuses = [
      "QUOTED",
      "NEGOTIATING",
      "ACCEPTED",
      "REJECTED",
      "PENDING",
      "EXPIRED",
    ];
    for (let i = 0; i < PROPERTY_RUNS; i++) {
      const bookings = bookingStatuses.map((status) => ({
        vendorId: "v1",
        status,
        count: Math.floor(rng() * 10),
      }));
      const quotes = quoteStatuses.map((status) => ({
        vendorId: "v1",
        status,
        count: Math.floor(rng() * 10),
      }));
      const s = deriveVendorStats(["v1"], bookings, quotes).get("v1")!;
      expect(s.completionRate).toBeGreaterThanOrEqual(0);
      expect(s.completionRate).toBeLessThanOrEqual(1);
      expect(s.responseRate).toBeGreaterThanOrEqual(0);
      expect(s.responseRate).toBeLessThanOrEqual(1);
    }
  });
});

// ----------------------------------------------------------------------------
// scoreDocument — individual signal contributions
// ----------------------------------------------------------------------------

describe("scoreDocument signals", () => {
  it("boosts featured listings", () => {
    const plain = scoreDocument(makeDoc(), baseParams);
    const featured = scoreDocument(makeDoc({ featured: true }), baseParams);
    expect(featured - plain).toBeCloseTo(RANK_WEIGHTS.featured, 6);
  });

  it("rewards higher booking completion rate", () => {
    const low = scoreDocument(makeDoc({ vendorCompletionRate: 0 }), baseParams);
    const high = scoreDocument(makeDoc({ vendorCompletionRate: 1 }), baseParams);
    expect(high - low).toBeCloseTo(RANK_WEIGHTS.completionRate, 6);
  });

  it("rewards higher vendor response rate", () => {
    const low = scoreDocument(makeDoc({ vendorResponseRate: 0 }), baseParams);
    const high = scoreDocument(makeDoc({ vendorResponseRate: 1 }), baseParams);
    expect(high - low).toBeCloseTo(RANK_WEIGHTS.responseRate, 6);
  });

  it("rewards higher service rating and review count", () => {
    const low = scoreDocument(makeDoc({ rating: 0, reviewCount: 0 }), baseParams);
    const high = scoreDocument(
      makeDoc({ rating: 5, reviewCount: 100 }),
      baseParams
    );
    expect(high).toBeGreaterThan(low);
  });

  it("gives a recency boost to brand-new listings", () => {
    const old = scoreDocument(
      makeDoc({ createdAt: "2000-01-01T00:00:00.000Z" }),
      baseParams
    );
    const fresh = scoreDocument(
      makeDoc({ createdAt: new Date().toISOString() }),
      baseParams
    );
    expect(fresh - old).toBeCloseTo(RANK_WEIGHTS.recency, 2);
  });

  it("rewards closer results when a search location is supplied", () => {
    const center: GeoPoint = { lat: 26.9, lon: 75.8 };
    const params: SearchParams = { ...baseParams, location: center, radiusKm: 25 };
    const near = scoreDocument(
      makeDoc({ location: { lat: 26.9, lon: 75.8 } }),
      params,
      0.5
    );
    const far = scoreDocument(
      makeDoc({ location: { lat: 26.9, lon: 75.8 } }),
      params,
      80
    );
    expect(near).toBeGreaterThan(far);
  });

  it("does not apply proximity when no location is supplied", () => {
    const a = scoreDocument(makeDoc(), baseParams);
    const b = scoreDocument(makeDoc(), baseParams, 5);
    expect(a).toBeCloseTo(b, 10);
  });
});

// ----------------------------------------------------------------------------
// scoreDocument — monotonicity properties
// ----------------------------------------------------------------------------

describe("scoreDocument monotonicity (property-style)", () => {
  it("never decreases score when completion rate increases (all else equal)", () => {
    const rng = makeRng(7);
    for (let i = 0; i < PROPERTY_RUNS; i++) {
      const common = {
        featured: rng() > 0.5,
        rating: rng() * 5,
        vendorRating: rng() * 5,
        reviewCount: Math.floor(rng() * 200),
        vendorTotalBookings: Math.floor(rng() * 500),
        vendorResponseRate: rng(),
      };
      const lowRate = rng() * 0.5;
      const highRate = 0.5 + rng() * 0.5;
      const low = scoreDocument(
        makeDoc({ ...common, vendorCompletionRate: lowRate }),
        baseParams
      );
      const high = scoreDocument(
        makeDoc({ ...common, vendorCompletionRate: highRate }),
        baseParams
      );
      expect(high).toBeGreaterThanOrEqual(low);
    }
  });

  it("never decreases score when response rate increases (all else equal)", () => {
    const rng = makeRng(13);
    for (let i = 0; i < PROPERTY_RUNS; i++) {
      const common = {
        rating: rng() * 5,
        vendorRating: rng() * 5,
        reviewCount: Math.floor(rng() * 200),
        vendorCompletionRate: rng(),
      };
      const lowRate = rng() * 0.5;
      const highRate = 0.5 + rng() * 0.5;
      const low = scoreDocument(
        makeDoc({ ...common, vendorResponseRate: lowRate }),
        baseParams
      );
      const high = scoreDocument(
        makeDoc({ ...common, vendorResponseRate: highRate }),
        baseParams
      );
      expect(high).toBeGreaterThanOrEqual(low);
    }
  });
});

// ----------------------------------------------------------------------------
// buildScoreFunctions — ES function_score wiring
// ----------------------------------------------------------------------------

describe("buildScoreFunctions", () => {
  function fieldFactors(fns: Record<string, unknown>[]): string[] {
    return fns
      .map((f) => (f.field_value_factor as { field?: string } | undefined)?.field)
      .filter((x): x is string => typeof x === "string");
  }

  it("includes completion-rate and response-rate factors", () => {
    const fields = fieldFactors(buildScoreFunctions(baseParams));
    expect(fields).toContain("vendorCompletionRate");
    expect(fields).toContain("vendorResponseRate");
  });

  it("includes a featured boost filter function", () => {
    const fns = buildScoreFunctions(baseParams);
    const featured = fns.find(
      (f) =>
        JSON.stringify(f.filter ?? {}).includes("featured") &&
        f.weight === RANK_WEIGHTS.featured
    );
    expect(featured).toBeDefined();
  });

  it("adds a proximity decay function only when a location is supplied", () => {
    const withoutLoc = buildScoreFunctions(baseParams);
    const withLoc = buildScoreFunctions({
      ...baseParams,
      location: { lat: 26.9, lon: 75.8 },
      radiusKm: 30,
    });
    const hasLocationGauss = (fns: Record<string, unknown>[]) =>
      fns.some((f) => JSON.stringify(f.gauss ?? {}).includes("location"));
    expect(hasLocationGauss(withoutLoc)).toBe(false);
    expect(hasLocationGauss(withLoc)).toBe(true);
  });
});
