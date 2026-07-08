// ============================================================================
// Search endpoint load test (Task 82.1 / 82.2)
// ============================================================================
// Target: sustain ~1000 requests/second against POST /api/v1/search/services.
//
// Uses the constant-arrival-rate executor so the request RATE is held steady
// regardless of latency (k6 adds VUs as needed to keep the rate). This is the
// correct model for an "N req/s" benchmark.
//
// Run:
//   k6 run -e BASE_URL=https://staging-api.apnademand.com loadtest/search.js
//
// Tune the target rate / duration without editing the file:
//   k6 run -e TARGET_RPS=1000 -e DURATION=2m loadtest/search.js
// ============================================================================

import { sleep } from "k6";
import { API, http, jsonHeaders, buildSearchBody, expectOk } from "./lib/common.js";

const TARGET_RPS = parseInt(__ENV.TARGET_RPS || "1000", 10);
const DURATION = __ENV.DURATION || "1m";

export const options = {
  scenarios: {
    search_constant_rate: {
      executor: "constant-arrival-rate",
      rate: TARGET_RPS, // iterations (requests) per timeUnit
      timeUnit: "1s",
      duration: DURATION,
      // Pre-allocate a generous VU pool so k6 can sustain the rate. Search is
      // cached + fast, so a moderate pool covers 1000 rps; maxVUs is the cap.
      preAllocatedVUs: Math.max(200, Math.ceil(TARGET_RPS / 4)),
      maxVUs: Math.max(1000, TARGET_RPS * 2),
    },
  },
  thresholds: {
    // Benchmark: p95 < 200ms, p99 < 500ms, <1% errors at 1000 rps.
    http_req_duration: ["p(95)<200", "p(99)<500"],
    http_req_failed: ["rate<0.01"],
    checks: ["rate>0.99"],
  },
};

export default function () {
  const res = http.post(`${API}/search/services`, buildSearchBody(), {
    headers: jsonHeaders(),
    tags: { endpoint: "search_services" },
  });
  expectOk(res);
  // No sleep: the arrival-rate executor controls pacing.
}
