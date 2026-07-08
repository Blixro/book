// ============================================================================
// Combined mixed-workload load test (Task 82.1 / 82.2)
// ============================================================================
// Runs search (high rate), booking creation, and payment order scenarios
// concurrently to model realistic production traffic mix where reads vastly
// outnumber writes.
//
//   k6 run -e BASE_URL=... -e AUTH_TOKEN=ey... \
//          -e SERVICE_ID=<id> -e VENDOR_ID=<id> -e BOOKING_ID=<id> loadtest/all.js
// ============================================================================

import { sleep } from "k6";
import {
  API,
  http,
  jsonHeaders,
  buildSearchBody,
  buildBookingBody,
  buildPaymentBody,
  expectOk,
  AUTH_TOKEN,
  BOOKING_ID,
} from "./lib/common.js";

const SEARCH_RPS = parseInt(__ENV.SEARCH_RPS || "1000", 10);

export const options = {
  scenarios: {
    // ~95% of traffic: cached, read-heavy search at the headline rate.
    search: {
      executor: "constant-arrival-rate",
      rate: SEARCH_RPS,
      timeUnit: "1s",
      duration: "2m",
      preAllocatedVUs: 300,
      maxVUs: 2000,
      exec: "searchScenario",
      tags: { workload: "search" },
    },
    // Write traffic: booking creation surge.
    booking: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "30s", target: 40 },
        { duration: "1m", target: 40 },
        { duration: "30s", target: 0 },
      ],
      exec: "bookingScenario",
      tags: { workload: "booking" },
    },
    // Write traffic: payment orders.
    payment: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "30s", target: 20 },
        { duration: "1m", target: 20 },
        { duration: "30s", target: 0 },
      ],
      exec: "paymentScenario",
      tags: { workload: "payment" },
    },
  },
  thresholds: {
    // Per-workload thresholds via tags.
    "http_req_duration{workload:search}": ["p(95)<200", "p(99)<500"],
    "http_req_duration{workload:booking}": ["p(95)<500", "p(99)<1000"],
    "http_req_duration{workload:payment}": ["p(95)<800", "p(99)<1500"],
    http_req_failed: ["rate<0.02"],
  },
};

export function searchScenario() {
  const res = http.post(`${API}/search/services`, buildSearchBody(), {
    headers: jsonHeaders(),
    tags: { endpoint: "search_services" },
  });
  expectOk(res);
}

export function bookingScenario() {
  const res = http.post(`${API}/bookings`, buildBookingBody(), {
    headers: jsonHeaders(),
    tags: { endpoint: "create_booking" },
  });
  expectOk(res, !AUTH_TOKEN);
  sleep(1);
}

export function paymentScenario() {
  const res = http.post(`${API}/payments/create-order`, buildPaymentBody(), {
    headers: jsonHeaders(),
    tags: { endpoint: "create_payment_order" },
  });
  expectOk(res, !AUTH_TOKEN || !BOOKING_ID);
  sleep(1);
}
