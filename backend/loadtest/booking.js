// ============================================================================
// Booking creation load test (Task 82.1 / 82.2)
// ============================================================================
// Booking creation is a WRITE path (DB insert + availability checks + escrow),
// so it is benchmarked at a far lower rate than search and with a ramping VU
// profile that models a realistic surge rather than a fixed firehose.
//
// Requires an authenticated user token and a seeded service/vendor:
//   k6 run -e BASE_URL=... -e AUTH_TOKEN=ey... \
//          -e SERVICE_ID=<id> -e VENDOR_ID=<id> loadtest/booking.js
//
// Without AUTH_TOKEN the script still runs but exercises the auth-rejection
// path (useful for testing middleware/routing throughput, not the handler).
// ============================================================================

import { sleep } from "k6";
import {
  API,
  http,
  jsonHeaders,
  buildBookingBody,
  expectOk,
  AUTH_TOKEN,
} from "./lib/common.js";

export const options = {
  scenarios: {
    booking_ramp: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "30s", target: 50 }, // ramp up
        { duration: "1m", target: 50 }, // sustained load
        { duration: "30s", target: 100 }, // surge
        { duration: "30s", target: 0 }, // ramp down
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    // Writes are heavier: p95 < 500ms, p99 < 1s, <2% errors.
    http_req_duration: ["p(95)<500", "p(99)<1000"],
    http_req_failed: ["rate<0.02"],
  },
};

export default function () {
  const res = http.post(`${API}/bookings`, buildBookingBody(), {
    headers: jsonHeaders(),
    tags: { endpoint: "create_booking" },
  });
  // Allow 401/403 when no token is configured so the test is still runnable.
  expectOk(res, !AUTH_TOKEN);
  // Model think-time between user actions.
  sleep(1);
}
