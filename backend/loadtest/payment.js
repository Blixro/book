// ============================================================================
// Payment processing load test (Task 82.1 / 82.2)
// ============================================================================
// Exercises payment-order creation (POST /api/v1/payments/create-order). The actual
// gateway call to Razorpay is the slowest leg; in non-production targets this
// is typically backed by Razorpay test keys, so DO NOT point this at a
// production gateway. The benchmark focuses on our API + escrow ledger work,
// not on Razorpay's throughput.
//
//   k6 run -e BASE_URL=... -e AUTH_TOKEN=ey... -e BOOKING_ID=<id> loadtest/payment.js
//
// Without AUTH_TOKEN / BOOKING_ID the script exercises the validation/auth
// rejection paths so it remains runnable in any environment.
// ============================================================================

import { sleep } from "k6";
import {
  API,
  http,
  jsonHeaders,
  buildPaymentBody,
  expectOk,
  AUTH_TOKEN,
  BOOKING_ID,
} from "./lib/common.js";

export const options = {
  scenarios: {
    payment_ramp: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "30s", target: 25 },
        { duration: "1m", target: 25 },
        { duration: "30s", target: 50 },
        { duration: "30s", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    // Includes an external gateway leg: allow more headroom.
    http_req_duration: ["p(95)<800", "p(99)<1500"],
    http_req_failed: ["rate<0.02"],
  },
};

export default function () {
  const res = http.post(`${API}/payments/create-order`, buildPaymentBody(), {
    headers: jsonHeaders(),
    tags: { endpoint: "create_payment_order" },
  });
  expectOk(res, !AUTH_TOKEN || !BOOKING_ID);
  sleep(1);
}
