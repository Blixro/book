// ============================================================================
// Jest configuration for END-TO-END tests (Task 83.1)
// ============================================================================
// E2E suites live OUTSIDE src/ so they are NOT picked up by the default
// `npm test` (whose roots are <rootDir>/src). They run against a LIVE server
// via `npm run e2e` and are intentionally excluded from CI unit runs.
//
// These tests hit a running API over HTTP (supertest bound to E2E_BASE_URL),
// exercising the full middleware + route + DB + service stack end to end.
// ============================================================================

/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: "..",
  roots: ["<rootDir>/e2e"],
  testMatch: ["**/*.e2e.test.ts"],
  transform: {
    "^.+\\.ts$": "ts-jest",
  },
  moduleFileExtensions: ["ts", "js", "json"],
  setupFilesAfterEnv: ["<rootDir>/e2e/setup.ts"],
  // E2E flows are sequential and can be slower (network + DB round trips).
  testTimeout: 30000,
  globals: {
    "ts-jest": {
      isolatedModules: true,
    },
  },
};
