/**
 * ============================================================================
 * SECURE COOKIE OPTIONS  (Task 78.1 — secure cookie flags)
 * ============================================================================
 *
 * Centralizes the security flags applied to every cookie the API sets so the
 * policy is consistent and driven by configuration:
 *
 *   - `secure`   : send the cookie over HTTPS only. Controlled by
 *                  `config.security.secureCookies` (default: true in
 *                  production, false in local/dev over http).
 *   - `sameSite` : CSRF mitigation. Controlled by
 *                  `config.security.cookieSameSite` (default "lax").
 *   - `httpOnly` : when true the cookie is hidden from client-side JS. Defaults
 *                  to true; the CSRF double-submit cookie opts OUT because the
 *                  browser client must read it to echo it back in a header.
 *   - `path`     : defaults to "/".
 *
 * NOTE: when `sameSite` is "none" the cookie MUST also be `secure` (browser
 * requirement); this helper enforces that automatically.
 * ============================================================================
 */

import type { CookieOptions } from "express";
import { config } from "../config";

export interface SecureCookieOverrides {
  /** Override httpOnly (default true). Set false for client-readable cookies. */
  httpOnly?: boolean;
  /** Override the cookie path (default "/"). */
  path?: string;
  /** Max-age in milliseconds. */
  maxAge?: number;
  /** Restrict cookie to a domain. */
  domain?: string;
}

/**
 * Build a hardened set of cookie options from central security config, merged
 * with optional per-cookie overrides.
 */
export function secureCookieOptions(
  overrides: SecureCookieOverrides = {}
): CookieOptions {
  let sameSite = config.security.cookieSameSite;
  // SameSite=None requires Secure; force it on to remain spec-compliant.
  const secure = sameSite === "none" ? true : config.security.secureCookies;

  const options: CookieOptions = {
    httpOnly: overrides.httpOnly ?? true,
    secure,
    sameSite,
    path: overrides.path ?? "/",
  };
  if (overrides.maxAge !== undefined) options.maxAge = overrides.maxAge;
  if (overrides.domain !== undefined) options.domain = overrides.domain;
  return options;
}
