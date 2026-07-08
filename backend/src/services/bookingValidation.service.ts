/**
 * ============================================================================
 * BOOKING VALIDATION & AVAILABILITY ENGINE  (Task 26.1)
 * ============================================================================
 *
 * Centralises every guard the Booking Engine must satisfy before a booking is
 * created or modified:
 *
 *   1. Availability checking for the selected date(s).
 *   2. Booking-conflict detection (the same resource already booked / blocked
 *      for the requested date).
 *   3. Guest count vs. service capacity.
 *   4. Event date must be in the future.
 *   5. Vendor approval status (only APPROVED vendors are bookable).
 *
 * The DB-aware helpers accept a Prisma client (or an interactive transaction
 * client) so they can run either standalone or inside the booking-creation
 * transaction. Pure guards (date / capacity / vendor status) are exported
 * individually so they can be unit tested without a database.
 *
 * RESOURCE MODEL
 *   - "SERVICE"      : the whole service is the bookable unit (events such as
 *                      photography, catering, DJ, tent house, salon). An active
 *                      booking for that service on the date blocks the date.
 *   - "BANQUET_HALL" : a specific hall within a banquet service. The hall is an
 *                      exclusive resource — only one event per hall per date.
 *   - "ROOM_TYPE"    : a hotel room type. Inventory is tracked numerically via
 *                      `RoomType.availableRooms` (see allocateRooms), so the
 *                      availability check here is a count check rather than an
 *                      exclusive-date check.
 *
 *   Exclusive resources record an `AvailabilityBlock` row (resourceType +
 *   resourceId + bookingId) when booked, which is also how vendors manually
 *   block dates. Conflict detection therefore inspects BOTH active bookings
 *   and availability blocks.
 * ============================================================================
 */

import { Prisma, PrismaClient, BookingStatus } from "@prisma/client";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  BadRequestError,
} from "../utils/appError";

/** A Prisma client or an interactive transaction client. */
export type PrismaLike = PrismaClient | Prisma.TransactionClient;

/** Booking statuses that occupy a resource / its inventory. */
export const ACTIVE_BOOKING_STATUSES: BookingStatus[] = [
  "PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
];

export type BookingResourceType = "SERVICE" | "BANQUET_HALL" | "ROOM_TYPE";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ----------------------------------------------------------------------------
// Date helpers (UTC, to avoid timezone drift on date-only values)
// ----------------------------------------------------------------------------

/** Parse a date-only / full date value into a UTC date pinned to midnight. */
export function toUtcMidnight(value: string | Date): Date {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestError(`Invalid date: ${String(value)}`);
  }
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** The exclusive end of the UTC day containing `value` (next midnight). */
export function endOfUtcDay(value: string | Date): Date {
  return new Date(toUtcMidnight(value).getTime() + MS_PER_DAY);
}

// ----------------------------------------------------------------------------
// Pure guards (Req 5.1 / 6.1 / 6.2)
// ----------------------------------------------------------------------------

/**
 * Ensure the event date is strictly in the future (relative to `now`, compared
 * at day granularity so "today" is rejected as a same-day booking guard).
 *
 * @throws BadRequestError when the event date is today or in the past.
 */
export function assertEventDateInFuture(
  eventDate: string | Date,
  now: Date = new Date()
): void {
  const event = toUtcMidnight(eventDate);
  const today = toUtcMidnight(now);
  if (event.getTime() <= today.getTime()) {
    throw new BadRequestError("Event date must be in the future");
  }
}

/**
 * Ensure the (optional) event end date is on or after the start date.
 *
 * @throws BadRequestError when the range is inverted.
 */
export function assertValidDateRange(
  startDate: string | Date,
  endDate?: string | Date | null
): void {
  if (endDate == null) return;
  const start = toUtcMidnight(startDate);
  const end = toUtcMidnight(endDate);
  if (end.getTime() < start.getTime()) {
    throw new BadRequestError("Event end date cannot be before the start date");
  }
}

/**
 * Ensure the vendor is APPROVED and therefore bookable.
 *
 * @throws ForbiddenError when the vendor is not approved.
 */
export function assertVendorApproved(vendor: {
  status: string;
} | null | undefined): void {
  if (!vendor) {
    throw new AppError("Vendor not found", 404);
  }
  if (vendor.status !== "APPROVED") {
    throw new ForbiddenError(
      "This vendor is not currently accepting bookings"
    );
  }
}

/**
 * Validate a requested guest count against a resolved capacity. A `null`
 * capacity means the service does not declare one, so the check is skipped.
 *
 * @throws BadRequestError when the guest count is invalid or over capacity.
 */
export function assertGuestCapacity(
  guestCount: number | null | undefined,
  capacity: number | null | undefined
): void {
  if (guestCount == null) return;
  if (!Number.isInteger(guestCount) || guestCount <= 0) {
    throw new BadRequestError("Guest count must be a positive whole number");
  }
  if (capacity != null && capacity > 0 && guestCount > capacity) {
    throw new BadRequestError(
      `Guest count (${guestCount}) exceeds the maximum capacity of ${capacity}`
    );
  }
}

// ----------------------------------------------------------------------------
// Capacity resolution (Req 6.1 / 6.2)
// ----------------------------------------------------------------------------

/** Safely read a numeric field from an untyped JSON blob. */
function readNumber(obj: unknown, ...keys: string[]): number | null {
  if (!obj || typeof obj !== "object") return null;
  const record = obj as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

/**
 * Resolve the maximum guest capacity for a service / chosen resource.
 *
 * - BANQUET_HALL : capacity comes from the chosen hall's `capacity.maximum`
 *                  (or the largest hall when none is specified).
 * - HOTEL        : capacity comes from the chosen room type's occupancy ×
 *                  requested room count (when resolvable).
 * - other types  : capacity is read from the service `availability` /
 *                  `pricing` JSON (`maxCapacity` / `capacity` / `maxGuests`).
 *
 * Returns `null` when no capacity is declared (the guest check is then skipped).
 */
export async function resolveServiceCapacity(
  db: PrismaLike,
  service: {
    id: string;
    serviceType: string;
    availability?: Prisma.JsonValue | null;
    pricing?: Prisma.JsonValue | null;
  },
  opts: { resourceType?: BookingResourceType; resourceId?: string | null; quantity?: number } = {}
): Promise<number | null> {
  const { resourceType, resourceId, quantity = 1 } = opts;

  if (service.serviceType === "BANQUET_HALL") {
    if (resourceId) {
      const hall = await db.banquetHall.findUnique({ where: { id: resourceId } });
      if (hall) {
        const cap = readNumber(hall.capacity, "maximum", "max", "standing");
        if (cap != null) return cap;
      }
    }
    // Fall back to the largest hall on the service.
    const halls = await db.banquetHall.findMany({
      where: { serviceId: service.id },
    });
    const max = halls
      .map((h) => readNumber(h.capacity, "maximum", "max", "standing") ?? 0)
      .reduce((a, b) => Math.max(a, b), 0);
    return max > 0 ? max : null;
  }

  if (service.serviceType === "HOTEL") {
    if (resourceType === "ROOM_TYPE" && resourceId) {
      const roomType = await db.roomType.findUnique({ where: { id: resourceId } });
      if (roomType) {
        const perRoom =
          readNumber(roomType.occupancy, "maxOccupancy", "max", "maximum") ?? null;
        if (perRoom != null) {
          return perRoom * Math.max(quantity, 1);
        }
      }
    }
    // Hotels without a chosen room type do not impose a service-level cap here.
    return null;
  }

  // Generic services: capacity may be declared in availability or pricing JSON.
  return (
    readNumber(service.availability, "maxCapacity", "capacity", "maxGuests") ??
    readNumber(service.pricing, "maxCapacity", "capacity", "maxGuests")
  );
}

// ----------------------------------------------------------------------------
// Conflict / availability detection (Req 5.1 / 6.1)
// ----------------------------------------------------------------------------

export interface DateConflictReport {
  /** Active bookings that already occupy the resource on the date. */
  conflictingBookings: { id: string; bookingNumber: string; status: string }[];
  /** Availability blocks (manual or booking-driven) covering the date. */
  conflictingBlocks: { id: string; reason: string | null; bookingId: string | null }[];
}

/**
 * Find every active booking that occupies an exclusive resource on the given
 * date range. For SERVICE-level resources this matches any active booking on
 * the service; for BANQUET_HALL it additionally matches the specific hall via
 * the availability blocks recorded at booking time.
 */
export async function findActiveBookingConflicts(
  db: PrismaLike,
  params: {
    serviceId: string;
    startDate: string | Date;
    endDate?: string | Date | null;
    excludeBookingId?: string | null;
  }
): Promise<{ id: string; bookingNumber: string; status: string }[]> {
  const start = toUtcMidnight(params.startDate);
  const endExclusive = endOfUtcDay(params.endDate ?? params.startDate);

  const bookings = await db.booking.findMany({
    where: {
      serviceId: params.serviceId,
      status: { in: ACTIVE_BOOKING_STATUSES },
      eventDate: { gte: start, lt: endExclusive },
      ...(params.excludeBookingId
        ? { id: { not: params.excludeBookingId } }
        : {}),
    },
    select: { id: true, bookingNumber: true, status: true },
  });

  return bookings.map((b) => ({
    id: b.id,
    bookingNumber: b.bookingNumber,
    status: b.status,
  }));
}

/**
 * Find availability blocks that overlap the requested date range for a given
 * resource. A block overlaps when block.startDate <= rangeEnd AND
 * block.endDate >= rangeStart.
 */
export async function findBlockingConflicts(
  db: PrismaLike,
  params: {
    serviceId: string;
    resourceType?: BookingResourceType;
    resourceId?: string | null;
    startDate: string | Date;
    endDate?: string | Date | null;
    excludeBookingId?: string | null;
  }
): Promise<{ id: string; reason: string | null; bookingId: string | null }[]> {
  const rangeStart = toUtcMidnight(params.startDate);
  const rangeEnd = toUtcMidnight(params.endDate ?? params.startDate);

  const blocks = await db.availabilityBlock.findMany({
    where: {
      serviceId: params.serviceId,
      ...(params.resourceType ? { resourceType: params.resourceType } : {}),
      ...(params.resourceId ? { resourceId: params.resourceId } : {}),
      startDate: { lte: rangeEnd },
      endDate: { gte: rangeStart },
      ...(params.excludeBookingId
        ? { bookingId: { not: params.excludeBookingId } }
        : {}),
    },
    select: { id: true, reason: true, bookingId: true },
  });

  return blocks.map((b) => ({
    id: b.id,
    reason: b.reason,
    bookingId: b.bookingId,
  }));
}

export interface AvailabilityCheckInput {
  serviceId: string;
  serviceType: string;
  startDate: string | Date;
  endDate?: string | Date | null;
  resourceType: BookingResourceType;
  resourceId?: string | null;
  /** Rooms requested (ROOM_TYPE inventory check). Defaults to 1. */
  quantity?: number;
  excludeBookingId?: string | null;
}

export interface AvailabilityCheckResult {
  available: boolean;
  resourceType: BookingResourceType;
  resourceId: string | null;
  /** Remaining room inventory for ROOM_TYPE resources (else null). */
  availableUnits: number | null;
  conflicts: DateConflictReport;
  reasons: string[];
}

/**
 * Master availability check for a date / resource. Combines numeric inventory
 * (hotel room types) with exclusive-date conflict detection (halls / whole
 * services). Returns a structured report instead of throwing so callers can
 * surface a friendly "not available" response; use `assertAvailable` to turn
 * the report into a thrown ConflictError.
 */
export async function checkAvailability(
  db: PrismaLike,
  input: AvailabilityCheckInput
): Promise<AvailabilityCheckResult> {
  const reasons: string[] = [];
  let availableUnits: number | null = null;
  const resourceId = input.resourceId ?? null;
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : 1;

  // 1. Inventory check for hotel room types.
  if (input.resourceType === "ROOM_TYPE" && resourceId) {
    const roomType = await db.roomType.findUnique({ where: { id: resourceId } });
    if (!roomType || roomType.serviceId !== input.serviceId) {
      throw new AppError("Room type not found for this service", 404);
    }
    availableUnits = roomType.availableRooms;
    if (roomType.availableRooms < quantity) {
      reasons.push(
        `Only ${roomType.availableRooms} room(s) available for the selected room type`
      );
    }
  }

  // 2. Exclusive-date conflicts (active bookings) — for halls and whole-service
  //    event bookings. Room types rely on the numeric counter above, so we skip
  //    the exclusive-date booking check for them.
  const conflictingBookings =
    input.resourceType === "ROOM_TYPE"
      ? []
      : await findActiveBookingConflicts(db, {
          serviceId: input.serviceId,
          startDate: input.startDate,
          endDate: input.endDate,
          excludeBookingId: input.excludeBookingId,
        });
  if (conflictingBookings.length > 0) {
    reasons.push(
      `The selected date is already booked (${conflictingBookings
        .map((b) => b.bookingNumber)
        .join(", ")})`
    );
  }

  // 3. Availability blocks (manual blocks or booking-driven blocks) for the
  //    specific resource and date range.
  const conflictingBlocks = await findBlockingConflicts(db, {
    serviceId: input.serviceId,
    resourceType: input.resourceType,
    resourceId,
    startDate: input.startDate,
    endDate: input.endDate,
    excludeBookingId: input.excludeBookingId,
  });
  if (conflictingBlocks.length > 0) {
    reasons.push("The selected date is blocked for this resource");
  }

  return {
    available: reasons.length === 0,
    resourceType: input.resourceType,
    resourceId,
    availableUnits,
    conflicts: { conflictingBookings, conflictingBlocks },
    reasons,
  };
}

/**
 * Throw a ConflictError when an availability report indicates the resource is
 * not bookable for the requested date.
 */
export function assertAvailable(result: AvailabilityCheckResult): void {
  if (!result.available) {
    throw new ConflictError(
      result.reasons.join("; ") || "The selected date is not available"
    );
  }
}
