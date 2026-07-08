/**
 * ============================================================================
 * ROOM PACKAGE SYSTEM  (Task 14.4)
 * ============================================================================
 *
 * Pure, side-effect-free helpers for hotel room *packages*. A package layers
 * a meal plan and a set of inclusions on top of a room type, priced either as
 * an absolute per-night tariff or as a delta relative to the room's resolved
 * nightly rate.
 *
 * Like the pricing engine (roomPricing.service.ts) this module has NO
 * dependency on Prisma, Express or any IO, so it can be unit-tested in
 * isolation and reused by the booking/quote engine.
 *
 * Supported package categories (mirrors validators/roomType.ts):
 *   - MEAL_PLAN     -> a standard meal-plan-based package (EP/CP/MAP/AP)
 *   - WEEKEND       -> applies only on configured weekend / specific days
 *   - SPECIAL_OFFER -> promotional / seasonal offer (optionally date-bounded)
 *
 * Meal plans (industry-standard hotel codes):
 *   - EP  = European Plan          -> room only, no meals
 *   - CP  = Continental Plan       -> breakfast included
 *   - MAP = Modified American Plan -> breakfast + 1 major meal (lunch OR dinner)
 *   - AP  = American Plan          -> all meals (breakfast, lunch, dinner)
 * ============================================================================
 */

import { DayCode, dayCodeOf, round2, toUtcMidnight } from "./roomPricing.service";

// ----------------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------------

export type MealPlan = "EP" | "CP" | "MAP" | "AP";

export type PackageType = "MEAL_PLAN" | "WEEKEND" | "SPECIAL_OFFER";

export interface PackageValidity {
  startDate?: string | Date | null;
  endDate?: string | Date | null;
}

export interface RoomPackage {
  id?: string;
  name: string;
  type: PackageType;
  mealPlan: MealPlan;
  description?: string | null;
  inclusions: string[];
  /** Absolute per-night tariff for the package (mutually exclusive with priceDelta). */
  price?: number;
  /** Delta added to the room's resolved nightly rate (mutually exclusive with price). */
  priceDelta?: number;
  /** Day restriction (primarily for weekend packages). Empty/undefined = every day. */
  applicableDays?: DayCode[];
  validity?: PackageValidity | null;
  active: boolean;
}

/** Human-readable description of what each meal plan includes. */
export const MEAL_PLAN_INCLUSIONS: Record<MealPlan, string> = {
  EP: "Room only (no meals)",
  CP: "Breakfast included",
  MAP: "Breakfast + one major meal (lunch or dinner)",
  AP: "All meals included (breakfast, lunch and dinner)",
};

/** Number of meals implied by each plan — useful for display / comparisons. */
export const MEAL_PLAN_MEAL_COUNT: Record<MealPlan, number> = {
  EP: 0,
  CP: 1,
  MAP: 2,
  AP: 3,
};

// ----------------------------------------------------------------------------
// Normalisation
// ----------------------------------------------------------------------------

const VALID_MEAL_PLANS: MealPlan[] = ["EP", "CP", "MAP", "AP"];
const VALID_PACKAGE_TYPES: PackageType[] = [
  "MEAL_PLAN",
  "WEEKEND",
  "SPECIAL_OFFER",
];
const VALID_DAYS: DayCode[] = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
  "SUN",
];

/**
 * Normalise a single (possibly partial / untyped) package object into a fully
 * shaped `RoomPackage`. Robust against legacy/loose data: unknown enum values
 * fall back to sensible defaults, and arrays are coerced.
 */
export function normalizePackage(raw: unknown): RoomPackage {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;

  const mealPlan = VALID_MEAL_PLANS.includes(p.mealPlan as MealPlan)
    ? (p.mealPlan as MealPlan)
    : "EP";
  const type = VALID_PACKAGE_TYPES.includes(p.type as PackageType)
    ? (p.type as PackageType)
    : "MEAL_PLAN";

  const applicableDays = Array.isArray(p.applicableDays)
    ? (p.applicableDays as unknown[]).filter((d): d is DayCode =>
        VALID_DAYS.includes(d as DayCode)
      )
    : undefined;

  const validityRaw =
    p.validity && typeof p.validity === "object"
      ? (p.validity as Record<string, unknown>)
      : null;

  const pkg: RoomPackage = {
    id: typeof p.id === "string" ? p.id : undefined,
    name: typeof p.name === "string" ? p.name : "",
    type,
    mealPlan,
    description:
      typeof p.description === "string" ? p.description : null,
    inclusions: Array.isArray(p.inclusions)
      ? (p.inclusions as unknown[]).filter(
          (i): i is string => typeof i === "string" && i.length > 0
        )
      : [],
    applicableDays: applicableDays && applicableDays.length > 0 ? applicableDays : undefined,
    validity: validityRaw
      ? {
          startDate: (validityRaw.startDate as string | Date | null) ?? null,
          endDate: (validityRaw.endDate as string | Date | null) ?? null,
        }
      : null,
    active: p.active !== false,
  };

  if (p.price !== undefined && p.price !== null && Number.isFinite(Number(p.price))) {
    pkg.price = Number(p.price);
  } else if (
    p.priceDelta !== undefined &&
    p.priceDelta !== null &&
    Number.isFinite(Number(p.priceDelta))
  ) {
    pkg.priceDelta = Number(p.priceDelta);
  }

  return pkg;
}

/**
 * Normalise a raw `RoomType.packages` JSON blob into a typed array. Non-array
 * input yields an empty list.
 */
export function normalizePackages(raw: unknown): RoomPackage[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizePackage);
}

// ----------------------------------------------------------------------------
// Pricing resolution
// ----------------------------------------------------------------------------

/**
 * Resolve the effective per-night package tariff given the room's resolved
 * nightly rate.
 *
 *  - If the package has an absolute `price`, that price is used.
 *  - If it has a `priceDelta`, the delta is added to the room rate.
 *  - If neither is set (loose/legacy data), the room rate is returned unchanged.
 *
 * The result is clamped to be non-negative and rounded to 2 decimals so a
 * misconfigured negative delta can never produce a negative tariff.
 */
export function resolvePackagePrice(
  pkg: RoomPackage,
  roomNightlyRate: number
): number {
  let value: number;
  if (pkg.price !== undefined) {
    value = pkg.price;
  } else if (pkg.priceDelta !== undefined) {
    value = roomNightlyRate + pkg.priceDelta;
  } else {
    value = roomNightlyRate;
  }
  return round2(Math.max(value, 0));
}

// ----------------------------------------------------------------------------
// Applicability
// ----------------------------------------------------------------------------

/**
 * Whether a package is active and within its validity window for a given date.
 * `validity` ends are inclusive; an open-ended window always passes.
 */
export function isWithinValidity(
  pkg: RoomPackage,
  date: string | Date
): boolean {
  if (!pkg.validity) return true;
  const day = toUtcMidnight(date);
  if (pkg.validity.startDate) {
    if (day < toUtcMidnight(pkg.validity.startDate)) return false;
  }
  if (pkg.validity.endDate) {
    if (day > toUtcMidnight(pkg.validity.endDate)) return false;
  }
  return true;
}

/**
 * Whether a package applies on a given date, accounting for active status,
 * validity window and the (optional) day-of-week restriction.
 *
 * A package with no `applicableDays` (or an empty list) applies on every day.
 */
export function isPackageApplicable(
  pkg: RoomPackage,
  date: string | Date
): boolean {
  if (!pkg.active) return false;
  if (!isWithinValidity(pkg, date)) return false;
  if (pkg.applicableDays && pkg.applicableDays.length > 0) {
    const code = dayCodeOf(toUtcMidnight(date));
    if (!pkg.applicableDays.includes(code)) return false;
  }
  return true;
}

/**
 * Return the packages applicable on a given date (active, in-validity and
 * matching any day restriction).
 */
export function listApplicablePackages(
  packages: RoomPackage[],
  date: string | Date
): RoomPackage[] {
  return packages.filter((p) => isPackageApplicable(p, date));
}

export interface PricedPackage extends RoomPackage {
  /** Effective per-night tariff once resolved against the room rate. */
  effectivePrice: number;
  /** Signed difference vs the bare room nightly rate (effectivePrice - roomRate). */
  priceDifference: number;
  /** Standardised meal-plan inclusion description. */
  mealPlanDescription: string;
}

/**
 * Resolve every package's effective per-night price against a room nightly
 * rate, annotating each with the difference vs the bare room rate and a
 * human-readable meal-plan description. Order is preserved.
 */
export function pricePackages(
  packages: RoomPackage[],
  roomNightlyRate: number
): PricedPackage[] {
  return packages.map((pkg) => {
    const effectivePrice = resolvePackagePrice(pkg, roomNightlyRate);
    return {
      ...pkg,
      effectivePrice,
      priceDifference: round2(effectivePrice - roomNightlyRate),
      mealPlanDescription: MEAL_PLAN_INCLUSIONS[pkg.mealPlan],
    };
  });
}
