import { z } from "zod";

// ============================================
// BANQUET HALL VALIDATION SCHEMAS
// ============================================
// Mirrors the Prisma `BanquetHall` model. Owns CREATION + CONFIGURATION
// validation: hall type, capacity, dimensions and features. The advanced
// JSON blobs (pricing, seatingLayouts, policies) are validated loosely
// here and owned in detail by later tasks (16.4 pricing models, 16.5
// policies, 16.6 seating layouts). Food menus (16.2) and decoration
// packages (16.3) are separate resources and are not handled here.

// Allowed hall types (mirrors design BanquetHall.hallType union).
export const hallTypeEnum = z.enum([
  "AC_BANQUET",
  "NON_AC",
  "OPEN_LAWN",
  "POOLSIDE",
  "TERRACE",
  "ROOFTOP",
]);

/**
 * Capacity details for a banquet hall.
 * Mirrors design BanquetHall.capacity { minimum, maximum, comfortable, standing }.
 */
export const capacitySchema = z
  .object({
    minimum: z
      .number()
      .int("Minimum capacity must be a whole number")
      .min(0, "Minimum capacity cannot be negative"),
    maximum: z
      .number()
      .int("Maximum capacity must be a whole number")
      .min(0, "Maximum capacity cannot be negative"),
    comfortable: z
      .number()
      .int("Comfortable capacity must be a whole number")
      .min(0, "Comfortable capacity cannot be negative"),
    standing: z
      .number()
      .int("Standing capacity must be a whole number")
      .min(0, "Standing capacity cannot be negative"),
  })
  .refine((data) => data.maximum >= data.minimum, {
    message: "Maximum capacity cannot be less than minimum capacity",
    path: ["maximum"],
  });

/**
 * Physical dimensions for a banquet hall.
 * Mirrors design BanquetHall.dimensions { length, width, height, totalArea, carpetArea }.
 */
export const dimensionsSchema = z.object({
  length: z.number().positive("Length must be positive"),
  width: z.number().positive("Width must be positive"),
  height: z.number().positive("Height must be positive"),
  totalArea: z.number().positive("Total area must be positive"),
  carpetArea: z.number().positive("Carpet area must be positive"),
});

/**
 * Feature details for a banquet hall.
 * Mirrors design BanquetHall.features. `stage` captures stage dimensions
 * (kept as an optional string to match the design's stageDimensions field).
 */
export const featuresSchema = z
  .object({
    stage: z.string().optional().nullable(),
    greenRoom: z.boolean().optional().default(false),
    bridalRooms: z
      .number()
      .int("Bridal rooms must be a whole number")
      .min(0, "Bridal rooms cannot be negative")
      .optional()
      .default(0),
    changingRooms: z
      .number()
      .int("Changing rooms must be a whole number")
      .min(0, "Changing rooms cannot be negative")
      .optional()
      .default(0),
    washrooms: z
      .number()
      .int("Washrooms must be a whole number")
      .min(0, "Washrooms cannot be negative")
      .optional()
      .default(0),
    parking: z
      .number()
      .int("Parking capacity must be a whole number")
      .min(0, "Parking capacity cannot be negative")
      .optional()
      .default(0),
  })
  .passthrough();

/**
 * Single photo schema for banquet hall galleries.
 */
export const banquetPhotoSchema = z.object({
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
 * Virtual tour schema (360 image / 360 video / walkthrough) and floor plans.
 */
export const banquetVirtualTourSchema = z.object({
  id: z.string().optional(),
  url: z.string().url("Virtual tour URL must be a valid URL"),
  type: z
    .enum(["360_IMAGE", "360_VIDEO", "VIRTUAL_WALKTHROUGH", "FLOOR_PLAN"])
    .optional(),
  caption: z.string().optional(),
  hotspots: z.array(z.any()).optional(),
});

// ============================================
// SEATING LAYOUT SCHEMA (task 16.6)
// ============================================
// Validates the `seatingLayouts` JSON column stored on BanquetHall. Mirrors
// the design SeatingLayout shape and supports 5+ layout types, a per-layout
// guest capacity and an optional layout diagram upload (image URL).

/**
 * Supported seating layout types (5+). Mirrors design SeatingLayout.type
 * union:
 *  - CLUSTER     : small clustered table groupings
 *  - ROUND_TABLE : round banquet tables
 *  - THEATRE     : chairs in rows facing a stage
 *  - U_SHAPE     : tables arranged in a U
 *  - CLASSROOM   : rows of tables with chairs facing front
 */
export const seatingLayoutTypeEnum = z.enum([
  "CLUSTER",
  "ROUND_TABLE",
  "THEATRE",
  "U_SHAPE",
  "CLASSROOM",
]);

/**
 * Single seating layout option. Each layout carries its own guest capacity
 * (a given hall seats different numbers of guests depending on the
 * arrangement) and an optional uploaded diagram image.
 *
 * `.passthrough()` lets vendors attach extra ad-hoc layout metadata without
 * losing strict validation on the known fields.
 */
export const seatingLayoutSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().min(1, "Layout name is required"),
    type: seatingLayoutTypeEnum,
    capacity: z
      .number()
      .int("Layout capacity must be a whole number")
      .min(0, "Layout capacity cannot be negative"),
    // Uploaded layout diagram (floor arrangement image).
    diagram: z
      .string()
      .url("Layout diagram must be a valid URL")
      .optional()
      .nullable(),
    description: z.string().optional().nullable(),
  })
  .passthrough();

/**
 * Seating layouts request body schema (task 16.6).
 *
 * Used by the dedicated `PUT /:hallId/seating-layouts` endpoint. Wraps the
 * layouts array in a named `layouts` field; the route persists the array
 * itself into the BanquetHall `seatingLayouts` JSON column (matching the
 * design's SeatingLayout[] shape). At least one layout must be supplied.
 */
export const seatingLayoutsSchema = z.object({
  layouts: z
    .array(seatingLayoutSchema)
    .min(1, "At least one seating layout is required"),
});

export type SeatingLayout = z.infer<typeof seatingLayoutSchema>;

/**
 * Create banquet hall schema.
 *
 * Owns BANQUET HALL CREATION + CONFIGURATION. The advanced JSON blobs
 * (pricing, seatingLayouts, policies) are validated loosely here and
 * owned in detail by later tasks.
 */
export const createBanquetHallSchema = z.object({
  name: z.string().min(2, "Banquet hall name must be at least 2 characters"),
  hallType: hallTypeEnum,

  // Detailed nested configuration
  capacity: capacitySchema,
  dimensions: dimensionsSchema,
  features: featuresSchema.optional(),

  // Media: photos, 360 tours and floor plans
  photos: z.array(banquetPhotoSchema).optional().default([]),
  virtualTours: z.array(banquetVirtualTourSchema).optional().default([]),
  floorPlans: z.array(banquetVirtualTourSchema).optional().default([]),

  // Pricing / seating layouts / policies — pricing is stored as flexible
  // JSON (detailed shape owned by task 16.4 via the dedicated pricing
  // endpoint). Seating layouts are validated as a typed array (task 16.6)
  // and policies as flexible JSON (detailed shape owned by task 16.5 via
  // the dedicated policies endpoint).
  pricing: z.any().optional(),
  seatingLayouts: z.array(seatingLayoutSchema).optional().nullable(),
  policies: z.any().optional().nullable(),
});

/**
 * Banquet policies schema (task 16.5).
 *
 * Validates the `policies` JSON blob stored on BanquetHall. Mirrors the
 * design BanquetPolicies shape while using the explicit, self-describing
 * field names from the task:
 *   - outsideCateringAllowed / outsideDecorationAllowed / alcoholPermitted
 *   - djAllowed + djTimeLimit
 *   - firecrackersAllowed
 *   - minimumNoticeDays / advanceBookingDays
 *   - sameDayAvailable
 *   - notes (free-form additional policy notes)
 *
 * `.passthrough()` lets vendors attach extra ad-hoc policy fields without
 * losing strict validation on the known ones.
 */
export const banquetPoliciesSchema = z
  .object({
    // Catering / decoration / alcohol permissions
    outsideCateringAllowed: z.boolean().optional().default(false),
    outsideDecorationAllowed: z.boolean().optional().default(false),
    alcoholPermitted: z.boolean().optional().default(false),

    // DJ policy: whether a DJ is permitted and, if so, the cut-off time.
    djAllowed: z.boolean().optional().default(false),
    djTimeLimit: z
      .string()
      .min(1, "DJ time limit cannot be empty")
      .optional()
      .nullable(),

    // Firecrackers policy
    firecrackersAllowed: z.boolean().optional().default(false),

    // Notice / advance booking windows (in days)
    minimumNoticeDays: z
      .number()
      .int("Minimum notice must be a whole number of days")
      .min(0, "Minimum notice cannot be negative")
      .optional()
      .default(0),
    advanceBookingDays: z
      .number()
      .int("Advance booking period must be a whole number of days")
      .min(0, "Advance booking period cannot be negative")
      .optional()
      .default(0),

    // Whether same-day bookings are accepted
    sameDayAvailable: z.boolean().optional().default(false),

    // Free-form additional policy notes
    notes: z.string().optional().nullable(),
  })
  .passthrough();

// ============================================
// BANQUET PRICING SCHEMA (task 16.4)
// ============================================
// Validates the `pricing` JSON blob stored on BanquetHall. Mirrors the
// design BanquetPricing shape while supporting the three pricing models,
// time-slot-based pricing, a buffer time between bookings and a list of
// additional charges (DJ, extra hours, decorations, etc).

/**
 * Supported banquet pricing models:
 *  - PER_PLATE     : priced per guest plate (veg / non-veg rates)
 *  - HALL_RENT     : flat rental amount for the hall
 *  - FULL_PACKAGE  : an all-inclusive package price
 */
export const banquetPricingModelEnum = z.enum([
  "PER_PLATE",
  "HALL_RENT",
  "FULL_PACKAGE",
]);

/**
 * Time slot identifiers. A hall can be priced differently for the morning
 * slot, the evening slot or a full-day booking.
 */
export const banquetTimeSlotNameEnum = z.enum([
  "MORNING",
  "EVENING",
  "FULL_DAY",
]);

/**
 * A "HH:MM" 24-hour clock time string (e.g. "09:00", "18:30").
 */
const clockTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM 24-hour format");

/**
 * Time-slot-based pricing entry. Each slot (morning/evening/full day)
 * carries its own price window plus a per-slot buffer time (in hours)
 * reserved between consecutive bookings of that slot — mirrors the design
 * TimeSlot shape ({ name, startTime, endTime, price, bufferTime }).
 */
export const banquetTimeSlotSchema = z.object({
  name: banquetTimeSlotNameEnum,
  startTime: clockTimeSchema,
  endTime: clockTimeSchema,
  price: z
    .number()
    .min(0, "Time slot price cannot be negative"),
  // Buffer time (in hours) reserved after this slot before the hall can be
  // re-booked — gives staff time to reset the hall between events.
  bufferTime: z
    .number()
    .min(0, "Buffer time cannot be negative")
    .optional()
    .default(0),
});

/**
 * Additional charge entry. Captures optional add-ons such as a DJ, extra
 * booking hours or decoration upgrades. `type` distinguishes a flat fee
 * from a per-hour rate so extra-hours pricing can be modelled.
 */
export const banquetAdditionalChargeSchema = z.object({
  name: z.string().min(1, "Charge name cannot be empty"),
  category: z
    .enum(["DJ", "EXTRA_HOURS", "DECORATION", "OTHER"])
    .optional()
    .default("OTHER"),
  type: z.enum(["FLAT", "PER_HOUR"]).optional().default("FLAT"),
  amount: z.number().min(0, "Charge amount cannot be negative"),
});

/**
 * Banquet pricing schema.
 *
 * Cross-field validation ensures the rate fields required by the selected
 * pricing model are present:
 *   - PER_PLATE    -> at least one of perPlateVeg / perPlateNonVeg
 *   - HALL_RENT    -> hallRent
 *   - FULL_PACKAGE -> packagePrice
 */
export const banquetPricingSchema = z
  .object({
    pricingModel: banquetPricingModelEnum,

    // PER_PLATE rates
    perPlateVeg: z
      .number()
      .min(0, "Per-plate veg rate cannot be negative")
      .optional(),
    perPlateNonVeg: z
      .number()
      .min(0, "Per-plate non-veg rate cannot be negative")
      .optional(),

    // HALL_RENT amount
    hallRent: z
      .number()
      .min(0, "Hall rent cannot be negative")
      .optional(),

    // FULL_PACKAGE price
    packagePrice: z
      .number()
      .min(0, "Package price cannot be negative")
      .optional(),

    // Time-slot-based pricing (morning / evening / full day)
    timeSlots: z.array(banquetTimeSlotSchema).optional().default([]),

    // Buffer time between consecutive bookings, in minutes
    bufferTimeMinutes: z
      .number()
      .int("Buffer time must be a whole number of minutes")
      .min(0, "Buffer time cannot be negative")
      .optional()
      .default(0),

    // Additional charges (DJ, extra hours, decorations, etc)
    additionalCharges: z
      .array(banquetAdditionalChargeSchema)
      .optional()
      .default([]),
  })
  .superRefine((data, ctx) => {
    if (data.pricingModel === "PER_PLATE") {
      if (data.perPlateVeg === undefined && data.perPlateNonVeg === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "PER_PLATE pricing requires at least one of perPlateVeg or perPlateNonVeg",
          path: ["perPlateVeg"],
        });
      }
    } else if (data.pricingModel === "HALL_RENT") {
      if (data.hallRent === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "HALL_RENT pricing requires hallRent",
          path: ["hallRent"],
        });
      }
    } else if (data.pricingModel === "FULL_PACKAGE") {
      if (data.packagePrice === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "FULL_PACKAGE pricing requires packagePrice",
          path: ["packagePrice"],
        });
      }
    }
  });

export type BanquetPricing = z.infer<typeof banquetPricingSchema>;

/**
 * Options for estimating a banquet booking total.
 */
export interface CalculateBanquetPriceOptions {
  /** Selected time slot (morning / evening / full day). */
  slot?: "MORNING" | "EVENING" | "FULL_DAY";
  /** Number of guests, used for PER_PLATE pricing. */
  guestCount?: number;
  /** Whether the PER_PLATE rate should use the non-veg plate rate. */
  nonVeg?: boolean;
  /** Names of additional charges (by `name`) to include in the estimate. */
  addOns?: string[];
  /** Extra hours booked, multiplied against any PER_HOUR add-on rates. */
  extraHours?: number;
}

/**
 * Pure helper that estimates a banquet booking total.
 *
 * Combines the base price (driven by the pricing model), the selected
 * time-slot price and any requested add-ons. It performs no IO and never
 * throws on missing optional data — unknown/absent values contribute 0 so
 * the function is safe to call with partial input.
 */
export function calculateBanquetPrice(
  pricing: BanquetPricing,
  options: CalculateBanquetPriceOptions = {}
): number {
  const { slot, guestCount = 0, nonVeg = false, addOns = [], extraHours = 0 } =
    options;

  let total = 0;

  // 1. Base price from the pricing model.
  switch (pricing.pricingModel) {
    case "PER_PLATE": {
      const rate = nonVeg
        ? pricing.perPlateNonVeg ?? pricing.perPlateVeg ?? 0
        : pricing.perPlateVeg ?? pricing.perPlateNonVeg ?? 0;
      total += rate * Math.max(0, guestCount);
      break;
    }
    case "HALL_RENT":
      total += pricing.hallRent ?? 0;
      break;
    case "FULL_PACKAGE":
      total += pricing.packagePrice ?? 0;
      break;
  }

  // 2. Time-slot price (if a matching slot is configured).
  if (slot) {
    const matchedSlot = (pricing.timeSlots ?? []).find((s) => s.name === slot);
    if (matchedSlot) {
      total += matchedSlot.price;
    }
  }

  // 3. Additional charges selected by name.
  if (addOns.length > 0) {
    for (const charge of pricing.additionalCharges ?? []) {
      if (addOns.includes(charge.name)) {
        total +=
          charge.type === "PER_HOUR"
            ? charge.amount * Math.max(0, extraHours)
            : charge.amount;
      }
    }
  }

  return total;
}

/**
 * Update banquet hall schema.
 * All fields optional so vendors can patch individual attributes.
 */
export const updateBanquetHallSchema = z.object({
  name: z
    .string()
    .min(2, "Banquet hall name must be at least 2 characters")
    .optional(),
  hallType: hallTypeEnum.optional(),

  capacity: capacitySchema.optional(),
  dimensions: dimensionsSchema.optional(),
  features: featuresSchema.optional(),

  photos: z.array(banquetPhotoSchema).optional(),
  virtualTours: z.array(banquetVirtualTourSchema).optional(),
  floorPlans: z.array(banquetVirtualTourSchema).optional(),

  pricing: z.any().optional(),
  seatingLayouts: z.array(seatingLayoutSchema).optional().nullable(),
  policies: z.any().optional().nullable(),
});
