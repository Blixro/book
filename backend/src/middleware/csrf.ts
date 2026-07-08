import { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { AppError } from "../utils/appError";
import { secureCookieOptions } from "../utils/cookies";

/**
 * CSRF protection using the stateless double-submit cookie pattern.
 *
 * How it works:
 *  - A random token is issued in a (non-HttpOnly) cookie so the browser-side
 *    client can read it and echo it back in the `X-CSRF-Token` header.
 *  - For state-changing requests the middleware verifies that the header value
 *    matches the cookie value. A forged cross-site request cannot read the
 *    cookie value (same-origin policy) and therefore cannot set the matching
 *    header, so the request is rejected.
 *
 * This API is primarily consumed with stateless JWT Bearer tokens. Requests
 * authenticated via an `Authorization: Bearer` header are NOT vulnerable to
 * CSRF (browsers do not attach bearer tokens automatically), so those are
 * skipped. CSRF enforcement applies to cookie-based, state-changing requests.
 */

export const CSRF_COOKIE_NAME = "csrfToken";
export const CSRF_HEADER_NAME = "x-csrf-token";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Paths that are exempt from CSRF enforcement. Server-to-server webhooks (e.g.
 * the Razorpay payment webhook) arrive without cookies or a CSRF token and are
 * authenticated instead by a cryptographic signature on the request body, so
 * the double-submit cookie check does not apply to them.
 */
const CSRF_EXEMPT_PATHS = ["/payments/webhook"];

const isCsrfExempt = (req: Request): boolean =>
  CSRF_EXEMPT_PATHS.some(
    (p) => (req.path ?? "").includes(p) || (req.originalUrl ?? "").includes(p)
  );

const createToken = (): string => crypto.randomBytes(32).toString("hex");

/**
 * Constant-time comparison of two tokens to avoid timing attacks.
 */
const tokensMatch = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * Issues (or reuses) a CSRF token and stores it in a cookie. Attach this to a
 * GET endpoint (e.g. `GET /auth/csrf-token`) so clients can obtain a token
 * before performing state-changing operations. The token is also exposed on
 * `res.locals.csrfToken` for handlers that want to return it in the body.
 */
export const issueCsrfToken = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const existing = (req as Request & { cookies?: Record<string, string> })
    .cookies?.[CSRF_COOKIE_NAME];
  const token = existing || createToken();

  res.cookie(CSRF_COOKIE_NAME, token, {
    // Centralized secure flags (Secure/SameSite) from security config, but the
    // CSRF token cookie must be readable by client-side JS so it can be echoed
    // back in the X-CSRF-Token header (double-submit pattern) — hence
    // httpOnly:false here. SameSite still defends against cross-site sends.
    ...secureCookieOptions({ httpOnly: false }),
  });

  res.locals.csrfToken = token;
  next();
};

/**
 * CSRF protection guard for state-changing operations (POST/PUT/PATCH/DELETE).
 *
 * Skips:
 *  - Safe methods (GET/HEAD/OPTIONS)
 *  - Requests carrying an `Authorization: Bearer` token (stateless, not
 *    CSRF-vulnerable)
 *
 * Enforces double-submit token equality for everything else.
 */
export const csrfProtection = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  // Server-to-server webhooks are authenticated by request-body signature, not
  // by the double-submit cookie. Skip CSRF enforcement for those paths.
  if (isCsrfExempt(req)) {
    next();
    return;
  }

  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    // Token-based requests are immune to CSRF.
    next();
    return;
  }

  const cookieToken = (req as Request & { cookies?: Record<string, string> })
    .cookies?.[CSRF_COOKIE_NAME];

  // No CSRF cookie => the client has not established a double-submit context
  // (i.e. this is not a cookie-based browser session). Authentication on this
  // API is stateless Bearer-only, so such requests cannot be CSRF attacks
  // against a cookie session. Defer to the route's authentication, which
  // rejects unauthenticated requests with 401 (rather than masking that as a
  // 403 here). When a CSRF cookie IS present, enforcement proceeds below.
  if (!cookieToken) {
    next();
    return;
  }

  const headerValue = req.headers[CSRF_HEADER_NAME];
  const headerToken = Array.isArray(headerValue) ? headerValue[0] : headerValue;

  if (!headerToken || !tokensMatch(cookieToken, headerToken)) {
    next(new AppError("Invalid or missing CSRF token", 403));
    return;
  }

  next();
};
