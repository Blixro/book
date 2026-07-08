// ============================================================================
// E2E test setup (Task 83.1)
// ============================================================================
// Runs before each E2E suite. E2E tests target a LIVE, running server, so this
// only sets sane defaults / timeouts — it does NOT spin up the app in-process.
// ============================================================================

// Default target if E2E_BASE_URL is not provided on the command line.
process.env.E2E_BASE_URL =
  process.env.E2E_BASE_URL || "http://localhost:4000";

// Generous timeout for full end-to-end journeys.
jest.setTimeout(30000);
