// ============================================================================
// Shared E2E client + helpers (Task 83.1)
// ============================================================================
// Wraps supertest bound to the live API base URL and provides reusable auth /
// data helpers so the journey suites stay focused on the flow under test.
//
// These suites run against a RUNNING server (E2E_BASE_URL). They are written as
// scaffolding: paths and payloads mirror the real routes, but the suites are
// excluded from the default unit-test run and executed only via `npm run e2e`
// against a seeded environment.
// ============================================================================

import supertest from "supertest";

export const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:4000";
export const API_PREFIX = "/api/v1";

/** A supertest agent bound to the live base URL. */
export const api = supertest(BASE_URL);

/** Prefix a path with the v1 API base. */
export function v1(path: string): string {
  return `${API_PREFIX}${path}`;
}

/** Build an Authorization header from a bearer token. */
export function authHeader(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

/**
 * Generate unique credentials for a freshly-registered test account so suites
 * can run repeatedly without colliding on the unique email/phone constraints.
 */
export function uniqueCredentials(role: "user" | "vendor" = "user") {
  const stamp = Date.now() + Math.floor(Math.random() * 1000);
  return {
    name: `E2E ${role} ${stamp}`,
    email: `e2e_${role}_${stamp}@example.com`,
    // 10-digit phone; prefix kept in the valid Indian mobile range.
    phone: `9${String(stamp).slice(-9).padStart(9, "0")}`,
    password: "E2ePassw0rd!",
  };
}

export interface AuthedUser {
  accessToken: string;
  userId: string;
  email: string;
}

/**
 * Register + log in a USER, returning tokens. Mirrors POST /auth/register and
 * /auth/login. Returns the access token used to authenticate subsequent calls.
 */
export async function registerAndLoginUser(): Promise<AuthedUser> {
  const creds = uniqueCredentials("user");

  await api.post(v1("/auth/register")).send(creds).expect(201);

  const login = await api
    .post(v1("/auth/login"))
    .send({ email: creds.email, password: creds.password })
    .expect(200);

  const accessToken =
    login.body?.data?.accessToken ?? login.body?.accessToken;
  const userId = login.body?.data?.user?.id ?? login.body?.user?.id;

  return { accessToken, userId, email: creds.email };
}

/**
 * Obtain an ADMIN access token. In a seeded environment, admin credentials are
 * provided via env (E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD). Throws a clear error
 * when they are absent so the admin suites fail loudly rather than silently.
 */
export async function loginAdmin(): Promise<AuthedUser> {
  const email = process.env.E2E_ADMIN_EMAIL;
  const password = process.env.E2E_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD must be set to run admin E2E flows."
    );
  }
  const login = await api
    .post(v1("/auth/login"))
    .send({ email, password })
    .expect(200);

  const accessToken =
    login.body?.data?.accessToken ?? login.body?.accessToken;
  const userId = login.body?.data?.user?.id ?? login.body?.user?.id;
  return { accessToken, userId, email };
}
