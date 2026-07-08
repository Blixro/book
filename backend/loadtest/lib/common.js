// ============================================================================
// Shared k6 helpers for ApnaDemand load tests (Task 82.1)
// ============================================================================
// All scenario scripts import from here so configuration (base URL, auth,
// thresholds, payload builders) lives in one place.
//
// Configuration is driven entirely by environment variables passed to k6 with
// `-e KEY=value`, e.g.:
//
//   k6 run -e BASE_URL=https://staging-api.apnademand.com -e AUTH_TOKEN=ey... search.js
// ============================================================================

import http from "k6/http";
import { check } from "k6";

// Base URL of the API under test. Defaults to a locally running backend.
export const BASE_URL = __ENV.BASE_URL || "http://localhost:4000";

// API version prefix. All v1 routes live under /api/v1.
export const API = `${BASE_URL}/api/v1`;

// Optional bearer token for authenticated scenarios (booking/payment). When
// absent, those scenarios will exercise the auth-rejection path instead, which
// still load-tests middleware + routing but not the protected handler.
export const AUTH_TOKEN = __ENV.AUTH_TOKEN || "";

// Optional pre-seeded ids used by the booking/payment scenarios. Provide real
// ids from the target environment for a representative test.
export const SERVICE_ID = __ENV.SERVICE_ID || "";
export const VENDOR_ID = __ENV.VENDOR_ID || "";
export const BOOKING_ID = __ENV.BOOKING_ID || "";

/** Standard JSON headers, with Authorization when a token is configured. */
export function jsonHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (AUTH_TOKEN) headers["Authorization"] = `Bearer ${AUTH_TOKEN}`;
  return headers;
}

/** Assert a response is healthy (2xx, or an expected auth code when unauthed). */
export function expectOk(res, allowAuthReject = false) {
  const okStatuses = [200, 201];
  if (allowAuthReject) okStatuses.push(401, 403);
  return check(res, {
    "status is acceptable": (r) => okStatuses.includes(r.status),
    "response has body": (r) => !!r.body && r.body.length > 0,
  });
}

/** A small pool of realistic search queries to avoid hammering one cache key. */
export const SEARCH_QUERIES = [
  "banquet hall",
  "wedding photographer",
  "catering",
  "dj music",
  "tent house",
  "salon bridal",
  "decoration",
  "event hall delhi",
];

export const CITIES = ["Delhi", "Mumbai", "Bangalore", "Pune", "Jaipur"];

/** Pick a random element from an array. */
export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Build a representative search request body. */
export function buildSearchBody() {
  return JSON.stringify({
    query: pick(SEARCH_QUERIES),
    city: pick(CITIES),
    minPrice: 1000,
    maxPrice: 500000,
    minRating: 3,
    sort: "relevance",
    page: 1,
    limit: 20,
  });
}

/** Build a representative booking-creation request body. */
export function buildBookingBody() {
  const eventDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  return JSON.stringify({
    serviceId: SERVICE_ID,
    vendorId: VENDOR_ID,
    bookingType: "INSTANT",
    eventType: "WEDDING",
    eventDate,
    eventTime: "18:00",
    guestCount: 200,
    specialRequests: "Load-test booking (synthetic).",
  });
}

/** Build a representative payment-order request body. */
export function buildPaymentBody() {
  return JSON.stringify({
    bookingId: BOOKING_ID,
    amount: 25000,
    currency: "INR",
    gateway: "RAZORPAY",
  });
}

export { http };
