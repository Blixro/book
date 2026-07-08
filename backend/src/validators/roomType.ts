import { z } from "zod";

// ============================================
// ROOM TYPE VALIDATION SCHEMAS
// ============================================
// Mirrors the Prisma `RoomType` model. Provides detailed, nested
// validation for bed configuration and bathroom details, while keeping
// the more advanced JSON blobs (pricing, occupancy, packages) flexible so
// downstream tasks (14.2 pricing engine, 14.3 availability, 14.4 packages)
// can own their detailed shapes.

// Allowed room views (mirrors design RoomType.view union).
export const roomViewEnum = z.enum([
  "CITY",
  "GARDEN",
  "POOL",
  "MOUNTAIN",
  "SEA",
]);

// Bed configuration enums (mirror design BedConfiguration interface).
export const bedTypeEnum = z.enum([
  "SINGLE",
  "DOUBLE",
  "QUEEN",
  "KING",
  "TWIN",
]);

export const mattressTypeEnum = z.enum([
  "SPRING",
  "MEMORY_FOAM",
  "ORTHOPEDIC",
]);

export const pillowTypeEnum = z.enum([
  "FEATHER",
  "MEMORY_FOAM",
  "CERVICAL",
]);

// Bathroom enums (mirror design BathroomDetails interface).
export const bathroomTypeEnum = z.enum(["WESTERN", "INDIAN", "BOTH"]);
export const hotWaterEnum = z.enum(["GEYSER", "SOLAR", "CENTRAL"]);

/**
 * Detailed bed configuration schema.
 * Covers bed type, size, mattress, pillows and extra-bed details.
 */
export const bedConfigSchema = z.object({
  bedType: bedTypeEnum,
  bedSize: z.string().min(1, "Bed size is required"),
  mattressType: mattressTypeEnum,
  pillowCount: z
    .number()
    .int("Pillow count must be a whole number")
    .min(0, "Pillow count cannot be negative"),
  pillowType: pillowTypeEnum,
  extraBedAvailable: z.boolean(),
  extraBedCharge: z
    .number()
    .min(0, "Extra bed charge cannot be negative")
    .optional()
    .nullable(),
});

/**
 * Detailed bathroom configuration schema.
 * Covers attachment, type, hot water source, fixtures and amenities.
 */
export const bathroomSchema = z.object({
  attached: z.boolean(),
  type: bathroomTypeEnum,
  hotWater: hotWaterEnum,
  bathtub: z.boolean().optional().default(false),
  jacuzzi: z.boolean().optional().default(false),
  amenities: z.array(z.string()).optional().default([]),
});

/**
 * Room-specific amenities schema.
 * Accepts both a structured boolean map (AC, TV, WiFi, minibar, safe, etc.)
 * and arbitrary extra flags so vendors can describe per-room features.
 */
export const roomAmenitiesSchema = z
  .object({
    airConditioning: z.boolean().optional(),
    tv: z.boolean().optional(),
    wifi: z.boolean().optional(),
    minibar: z.boolean().optional(),
    safe: z.boolean().optional(),
    roomService: z.boolean().optional(),
    teaCoffeeMaker: z.boolean().optional(),
    hairDryer: z.boolean().optional(),
    iron: z.boolean().optional(),
    workDesk: z.boolean().optional(),
    balcony: z.boolean().optional(),
    intercom: z.boolean().optional(),
  })
  .passthrough();

/**
 * Single photo schema for room type galleries.
 */
export const roomPhotoSchema = z.object({
  id: z.string().optional(),
  url: z.string().url("Photo URL must be a valid URL"),
  thumbnail: z.string().url("Thumbnail must be a valid URL").optional(),
  category: z
    .enum(["MAIN", "GALLERY", "AMENITY", "ROOM", "BATHROOM", "VIEW"])
    .optional(),
  order: z.number().int().optional(),
  caption: z.string().optional(),
});

/**
 * Virtual tour schema for room types.
 */
export const virtualTourSchema = z.object({
  id: z.string().optional(),
  url: z.string().url("Virtual tour URL must be a valid URL"),
  type: z
    .enum(["360_IMAGE", "360_VIDEO", "VIRTUAL_WALKTHROUGH"])
    .optional(),
  hotspots: z.array(z.any()).optional(),
});

/**
 * Create room type schema.
 *
 * Owns ROOM TYPE CREATION + CONFIGURATION. The advanced JSON blobs
 * (pricing, occupancy, cancellationPolicy, houseRules, packages) are
 * validated loosely here and owned in detail by later tasks.
 */
export const createRoomTypeSchema = z
  .object({
    name: z.string().min(2, "Room type name must be at least 2 characters"),
    code: z.string().min(1, "Room type code is required"),
    description: z.string().optional().nullable(),

    // Physical attributes
    roomSize: z
      .number()
      .int("Room size must be a whole number (sq ft)")
      .positive("Room size must be positive")
      .optional()
      .nullable(),
    floor: z.array(z.string()).optional().default([]),
    view: roomViewEnum.optional().nullable(),
    smoking: z.boolean().optional().default(false),

    // Detailed nested configuration
    bedConfig: bedConfigSchema,
    bathroom: bathroomSchema,
    amenities: roomAmenitiesSchema,

    // Media
    photos: z.array(roomPhotoSchema).optional().default([]),
    virtualTour: virtualTourSchema.optional().nullable(),

    // Pricing / occupancy / policies — stored as flexible JSON,
    // detailed shapes owned by tasks 14.2/14.3/14.4.
    pricing: z.any().optional(),
    occupancy: z.any().optional(),
    cancellationPolicy: z.any().optional().nullable(),
    houseRules: z.any().optional().nullable(),
    packages: z.any().optional().nullable(),

    // Inventory
    totalRooms: z
      .number()
      .int("Total rooms must be a whole number")
      .min(0, "Total rooms cannot be negative"),
    availableRooms: z
      .number()
      .int("Available rooms must be a whole number")
      .min(0, "Available rooms cannot be negative")
      .optional(),
    roomNumbers: z.array(z.string()).optional().default([]),
  })
  .refine(
    (data) =>
      data.availableRooms === undefined ||
      data.availableRooms <= data.totalRooms,
    {
      message: "Available rooms cannot exceed total rooms",
      path: ["availableRooms"],
    }
  );

/**
 * Update room type schema.
 * All fields optional so vendors can patch individual attributes.
 */
export const updateRoomTypeSchema = z
  .object({
    name: z
      .string()
      .min(2, "Room type name must be at least 2 characters")
      .optional(),
    code: z.string().min(1, "Room type code is required").optional(),
    description: z.string().optional().nullable(),

    roomSize: z
      .number()
      .int("Room size must be a whole number (sq ft)")
      .positive("Room size must be positive")
      .optional()
      .nullable(),
    floor: z.array(z.string()).optional(),
    view: roomViewEnum.optional().nullable(),
    smoking: z.boolean().optional(),

    bedConfig: bedConfigSchema.optional(),
    bathroom: bathroomSchema.optional(),
    amenities: roomAmenitiesSchema.optional(),

    photos: z.array(roomPhotoSchema).optional(),
    virtualTour: virtualTourSchema.optional().nullable(),

    pricing: z.any().optional(),
    occupancy: z.any().optional(),
    cancellationPolicy: z.any().optional().nullable(),
    houseRules: z.any().optional().nullable(),
    packages: z.any().optional().nullable(),

    totalRooms: z
      .number()
      .int("Total rooms must be a whole number")
      .min(0, "Total rooms cannot be negative")
      .optional(),
    availableRooms: z
      .number()
      .int("Available rooms must be a whole number")
      .min(0, "Available rooms cannot be negative")
      .optional(),
    roomNumbers: z.array(z.string()).optional(),
  })
  .refine(
    (data) =>
      data.totalRooms === undefined ||
      data.availableRooms === undefined ||
      data.availableRooms <= data.totalRooms,
    {
      message: "Available rooms cannot exceed total rooms",
      path: ["availableRooms"],
    }
  );

// ============================================
// OCCUPANCY & AVAILABILITY SCHEMAS (Task 14.3)
// ============================================
// Detailed, typed shapes owned by occupancy & availability management.
// Mirrors the design `OccupancyRules` concept and the Prisma `RoomType`
// inventory fields plus the `AvailabilityBlock` model.

/**
 * Typed occupancy rules schema.
 *
 * Encodes min/standard/max occupancy along with adult/children caps so the
 * booking engine can validate guest counts against a room type.
 *
 * Invariants enforced via refinements:
 *  - minOccupancy <= standardOccupancy <= maxOccupancy
 *  - maxAdults <= maxOccupancy (children share the same physical capacity)
 */
export const occupancySchema = z
  .object({
    minOccupancy: z
      .number()
      .int("Min occupancy must be a whole number")
      .min(1, "Min occupancy must be at least 1"),
    standardOccupancy: z
      .number()
      .int("Standard occupancy must be a whole number")
      .min(1, "Standard occupancy must be at least 1"),
    maxOccupancy: z
      .number()
      .int("Max occupancy must be a whole number")
      .min(1, "Max occupancy must be at least 1"),
    maxAdults: z
      .number()
      .int("Max adults must be a whole number")
      .min(1, "Max adults must be at least 1"),
    maxChildren: z
      .number()
      .int("Max children must be a whole number")
      .min(0, "Max children cannot be negative"),
  })
  .refine((d) => d.minOccupancy <= d.standardOccupancy, {
    message: "Min occupancy cannot exceed standard occupancy",
    path: ["minOccupancy"],
  })
  .refine((d) => d.standardOccupancy <= d.maxOccupancy, {
    message: "Standard occupancy cannot exceed max occupancy",
    path: ["standardOccupancy"],
  })
  .refine((d) => d.maxAdults <= d.maxOccupancy, {
    message: "Max adults cannot exceed max occupancy",
    path: ["maxAdults"],
  });

/**
 * Single blocked-date range for a room type.
 * Maps onto the `AvailabilityBlock` model (resourceType = "ROOM_TYPE").
 */
export const blockedDateSchema = z
  .object({
    startDate: z.coerce.date({
      errorMap: () => ({ message: "startDate must be a valid date" }),
    }),
    endDate: z.coerce.date({
      errorMap: () => ({ message: "endDate must be a valid date" }),
    }),
    reason: z.string().max(500, "Reason is too long").optional().nullable(),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "endDate cannot be before startDate",
    path: ["endDate"],
  });

/**
 * Availability / inventory management schema.
 *
 * Allows the owning vendor to update inventory counts and/or replace the
 * set of blocked-date ranges for a room type. All fields are optional so
 * vendors can patch counts and blocks independently, but at least one
 * field must be supplied.
 */
export const setAvailabilitySchema = z
  .object({
    totalRooms: z
      .number()
      .int("Total rooms must be a whole number")
      .min(0, "Total rooms cannot be negative")
      .optional(),
    availableRooms: z
      .number()
      .int("Available rooms must be a whole number")
      .min(0, "Available rooms cannot be negative")
      .optional(),
    blockedDates: z.array(blockedDateSchema).optional(),
  })
  .refine(
    (d) =>
      d.totalRooms === undefined ||
      d.availableRooms === undefined ||
      d.availableRooms <= d.totalRooms,
    {
      message: "Available rooms cannot exceed total rooms",
      path: ["availableRooms"],
    }
  )
  .refine(
    (d) =>
      d.totalRooms !== undefined ||
      d.availableRooms !== undefined ||
      d.blockedDates !== undefined,
    {
      message:
        "At least one of totalRooms, availableRooms or blockedDates must be provided",
      path: ["totalRooms"],
    }
  );

// ============================================
// ROOM PACKAGE SCHEMAS (Task 14.4)
// ============================================
// Typed shapes for the RoomType `packages` JSON column. Supports meal
// plans (EP/CP/MAP/AP), weekend packages and special offers. Each package
// carries a name, meal plan, inclusions, pricing (absolute price OR a delta
// relative to the room base price) and an optional validity window.

/**
 * Meal plan codes (industry-standard hotel meal plans):
 *  - EP  = European Plan        -> room only, no meals
 *  - CP  = Continental Plan     -> breakfast included
 *  - MAP = Modified American Plan-> breakfast + 1 major meal (lunch or dinner)
 *  - AP  = American Plan         -> all meals (breakfast, lunch, dinner)
 */
export const mealPlanEnum = z.enum(["EP", "CP", "MAP", "AP"]);

/**
 * Package category:
 *  - MEAL_PLAN      -> a standard meal-plan-based package
 *  - WEEKEND        -> weekend / specific-day package
 *  - SPECIAL_OFFER  -> promotional / seasonal special offer
 */
export const packageTypeEnum = z.enum([
  "MEAL_PLAN",
  "WEEKEND",
  "SPECIAL_OFFER",
]);

// Days of week a package applies to (used by weekend packages).
export const dayOfWeekEnum = z.enum([
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
  "SUN",
]);

/**
 * Optional validity window for a package. Both ends are optional so a
 * package can be open-ended, but when both are supplied the end date must
 * not precede the start date.
 */
export const packageValiditySchema = z
  .object({
    startDate: z.coerce
      .date({ errorMap: () => ({ message: "startDate must be a valid date" }) })
      .optional()
      .nullable(),
    endDate: z.coerce
      .date({ errorMap: () => ({ message: "endDate must be a valid date" }) })
      .optional()
      .nullable(),
  })
  .refine(
    (v) =>
      !v.startDate || !v.endDate || v.endDate >= v.startDate,
    {
      message: "endDate cannot be before startDate",
      path: ["endDate"],
    }
  );

/**
 * A single room package.
 *
 * Pricing is expressed as EITHER an absolute `price` OR a `priceDelta`
 * (added to the room's base price). Exactly one of the two must be
 * supplied so downstream pricing logic is unambiguous.
 *
 * `applicableDays` lets weekend packages restrict themselves to specific
 * days; it is optional for meal-plan and special-offer packages.
 */
export const roomPackageSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().min(2, "Package name must be at least 2 characters"),
    type: packageTypeEnum,
    mealPlan: mealPlanEnum,
    description: z.string().max(1000, "Description is too long").optional().nullable(),
    inclusions: z.array(z.string().min(1)).optional().default([]),

    // Absolute price OR price delta (exactly one is required).
    price: z
      .number()
      .min(0, "Price cannot be negative")
      .optional(),
    priceDelta: z
      .number()
      .optional(),

    // Optional day restriction (primarily for weekend packages).
    applicableDays: z.array(dayOfWeekEnum).optional(),

    validity: packageValiditySchema.optional().nullable(),
    active: z.boolean().optional().default(true),
  })
  .refine(
    (p) => (p.price !== undefined) !== (p.priceDelta !== undefined),
    {
      message:
        "Provide exactly one of price (absolute) or priceDelta (relative)",
      path: ["price"],
    }
  );

/**
 * Set / replace the full packages array on a room type.
 *
 * Package names must be unique within a room type so they can be
 * referenced unambiguously at booking time.
 */
export const setPackagesSchema = z
  .object({
    packages: z
      .array(roomPackageSchema)
      .max(50, "A room type cannot have more than 50 packages"),
  })
  .refine(
    (d) => {
      const names = d.packages.map((p) => p.name.trim().toLowerCase());
      return new Set(names).size === names.length;
    },
    {
      message: "Package names must be unique within a room type",
      path: ["packages"],
    }
  );

// ============================================
// ADVANCED ROOM PRICING SCHEMAS (Task 14.2)
// ============================================
// Typed shapes for the RoomType `pricing` JSON column, consumed by the
// pricing engine (services/roomPricing.service.ts). Covers base / weekend /
// holiday rates, seasonal rules with date ranges, dynamic pricing rules,
// extra charges and the GST/tax configuration.

export const adjustmentTypeEnum = z.enum(["FIXED", "PERCENTAGE"]);

export const extraChargeTypeEnum = z.enum([
  "PER_NIGHT",
  "PER_STAY",
  "PER_PERSON",
  "PER_PERSON_PER_NIGHT",
]);

/**
 * Seasonal pricing rule with an inclusive date range and a FIXED or
 * PERCENTAGE adjustment applied to the resolved nightly rate.
 */
export const seasonalPriceSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().min(1, "Seasonal rule name is required"),
    startDate: z.coerce.date({
      errorMap: () => ({ message: "startDate must be a valid date" }),
    }),
    endDate: z.coerce.date({
      errorMap: () => ({ message: "endDate must be a valid date" }),
    }),
    priceAdjustment: z.number(),
    adjustmentType: adjustmentTypeEnum,
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "endDate cannot be before startDate",
    path: ["endDate"],
  });

/** Advance-booking discount tier (more lead time => bigger discount). */
export const advanceBookingRuleSchema = z.object({
  days: z.number().int().min(0, "Lead time days cannot be negative"),
  discountPercent: z
    .number()
    .min(0, "Discount cannot be negative")
    .max(100, "Discount cannot exceed 100%"),
});

/** Last-minute premium tier (less lead time => higher premium). */
export const lastMinuteRuleSchema = z.object({
  days: z.number().int().min(0, "Lead time days cannot be negative"),
  premiumPercent: z
    .number()
    .min(0, "Premium cannot be negative")
    .max(500, "Premium is unreasonably high"),
});

/** Occupancy-based premium tier. */
export const occupancyThresholdRuleSchema = z.object({
  occupancyPercent: z
    .number()
    .min(0, "Occupancy percent cannot be negative")
    .max(100, "Occupancy percent cannot exceed 100"),
  premiumPercent: z
    .number()
    .min(0, "Premium cannot be negative")
    .max(500, "Premium is unreasonably high"),
});

export const dynamicPricingSchema = z.object({
  enabled: z.boolean().default(false),
  advanceBooking: z.array(advanceBookingRuleSchema).optional().default([]),
  lastMinute: z.array(lastMinuteRuleSchema).optional().default([]),
  occupancyThresholds: z
    .array(occupancyThresholdRuleSchema)
    .optional()
    .default([]),
});

/** A single extra charge added on top of the room tariff. */
export const extraChargeSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Extra charge name is required"),
  type: extraChargeTypeEnum,
  amount: z.number().min(0, "Extra charge amount cannot be negative"),
  taxable: z.boolean().optional().default(true),
  optional: z.boolean().optional().default(false),
});

/** Additional flat-rate tax (e.g. luxury cess). */
export const otherTaxSchema = z.object({
  name: z.string().min(1, "Tax name is required"),
  ratePercent: z
    .number()
    .min(0, "Tax rate cannot be negative")
    .max(100, "Tax rate cannot exceed 100%"),
});

/**
 * GST / tax configuration.
 *
 * The GST slab is decided by the per-night tariff:
 *   tariff <= gstThreshold -> gstRateBelowOrEqual (default 12%)
 *   tariff  > gstThreshold -> gstRateAbove        (default 18%)
 * Defaults mirror the Indian hotel GST slabs (₹7500 threshold).
 */
export const taxConfigSchema = z.object({
  gstEnabled: z.boolean().optional().default(true),
  gstThreshold: z
    .number()
    .min(0, "GST threshold cannot be negative")
    .optional()
    .default(7500),
  gstRateBelowOrEqual: z
    .number()
    .min(0)
    .max(100)
    .optional()
    .default(12),
  gstRateAbove: z.number().min(0).max(100).optional().default(18),
  inclusive: z.boolean().optional().default(false),
  otherTaxes: z.array(otherTaxSchema).optional().default([]),
});

/**
 * Full pricing configuration for a room type. Used by
 * PUT /services/:id/room-types/:roomTypeId/pricing.
 */
export const roomPricingSchema = z
  .object({
    currency: z.string().min(1).optional().default("INR"),
    basePrice: z.number().positive("Base price must be positive"),
    weekendPrice: z
      .number()
      .min(0, "Weekend price cannot be negative")
      .optional()
      .nullable(),
    holidayPrice: z
      .number()
      .min(0, "Holiday price cannot be negative")
      .optional()
      .nullable(),
    weekendDays: z.array(dayOfWeekEnum).optional().default(["FRI", "SAT"]),
    holidays: z
      .array(
        z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Holiday must be an ISO date (YYYY-MM-DD)")
      )
      .optional()
      .default([]),
    seasonalPricing: z.array(seasonalPriceSchema).optional().default([]),
    dynamicPricing: dynamicPricingSchema.optional().default({
      enabled: false,
      advanceBooking: [],
      lastMinute: [],
      occupancyThresholds: [],
    }),
    extraCharges: z.array(extraChargeSchema).optional().default([]),
    taxes: taxConfigSchema.optional().default({
      gstEnabled: true,
      gstThreshold: 7500,
      gstRateBelowOrEqual: 12,
      gstRateAbove: 18,
      inclusive: false,
      otherTaxes: [],
    }),
  })
  .strict();

/**
 * Quote request schema for POST /services/:id/room-types/:roomTypeId/quote.
 * Computes a price quote for a prospective stay.
 */
export const quoteRequestSchema = z
  .object({
    checkIn: z.coerce.date({
      errorMap: () => ({ message: "checkIn must be a valid date" }),
    }),
    checkOut: z.coerce.date({
      errorMap: () => ({ message: "checkOut must be a valid date" }),
    }),
    guests: z.number().int().min(1).optional().default(1),
    rooms: z.number().int().min(1).optional().default(1),
    bookingDate: z.coerce.date().optional(),
    occupancyPercent: z.number().min(0).max(100).optional(),
  })
  .refine((d) => d.checkOut > d.checkIn, {
    message: "checkOut must be after checkIn",
    path: ["checkOut"],
  });

export type OccupancyRules = z.infer<typeof occupancySchema>;
export type SetAvailabilityInput = z.infer<typeof setAvailabilitySchema>;
export type RoomPackage = z.infer<typeof roomPackageSchema>;
export type SetPackagesInput = z.infer<typeof setPackagesSchema>;
export type RoomPricingInput = z.infer<typeof roomPricingSchema>;
export type QuoteRequestInput = z.infer<typeof quoteRequestSchema>;
