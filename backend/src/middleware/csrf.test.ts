import { Request, Response, NextFunction } from "express";
import {
  csrfProtection,
  issueCsrfToken,
  CSRF_COOKIE_NAME,
} from "./csrf";
import { AppError } from "../utils/appError";

describe("CSRF Protection Middleware", () => {
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;
  let cookieMock: jest.Mock;

  const buildReq = (overrides: Partial<Request> = {}): Request =>
    ({
      method: "POST",
      headers: {},
      cookies: {},
      ...overrides,
    }) as unknown as Request;

  beforeEach(() => {
    cookieMock = jest.fn();
    mockRes = {
      cookie: cookieMock,
      locals: {},
    } as Partial<Response>;
    mockNext = jest.fn();
  });

  describe("csrfProtection", () => {
    it("skips safe methods (GET/HEAD/OPTIONS)", () => {
      for (const method of ["GET", "HEAD", "OPTIONS"]) {
        const next = jest.fn();
        csrfProtection(buildReq({ method }), mockRes as Response, next);
        expect(next).toHaveBeenCalledWith();
      }
    });

    it("skips requests authenticated with a Bearer token", () => {
      const req = buildReq({
        method: "POST",
        headers: { authorization: "Bearer some.jwt.token" },
      });

      csrfProtection(req, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("passes through cookieless requests (no double-submit context) to auth", () => {
      // With no CSRF cookie there is no double-submit context to validate and,
      // since auth is stateless Bearer-only, such a request cannot be a CSRF
      // attack on a cookie session. It is allowed through so the downstream
      // `authenticate` guard can reject it with 401 if unauthenticated.
      const req = buildReq({ method: "POST" });

      csrfProtection(req, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("rejects when a CSRF cookie exists but the header token is missing", () => {
      const req = buildReq({
        method: "POST",
        cookies: { [CSRF_COOKIE_NAME]: "cookie-token" },
      });

      csrfProtection(req, mockRes as Response, mockNext);

      const err = (mockNext as jest.Mock).mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(403);
    });

    it("rejects when header token does not match cookie token", () => {
      const req = buildReq({
        method: "PUT",
        cookies: { [CSRF_COOKIE_NAME]: "cookie-token" },
        headers: { "x-csrf-token": "different-token" },
      });

      csrfProtection(req, mockRes as Response, mockNext);

      const err = (mockNext as jest.Mock).mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(403);
    });

    it("allows when header token matches cookie token (double submit)", () => {
      const token = "a-matching-csrf-token";
      const req = buildReq({
        method: "DELETE",
        cookies: { [CSRF_COOKIE_NAME]: token },
        headers: { "x-csrf-token": token },
      });

      csrfProtection(req, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe("issueCsrfToken", () => {
    it("issues a new token cookie when none exists", () => {
      const req = buildReq({ method: "GET", cookies: {} });

      issueCsrfToken(req, mockRes as Response, mockNext);

      expect(cookieMock).toHaveBeenCalledWith(
        CSRF_COOKIE_NAME,
        expect.any(String),
        // Cookie options are centralized in secureCookieOptions; the configured
        // SameSite default is "lax". The security-relevant flag for the
        // double-submit token is httpOnly:false (client JS must read it).
        expect.objectContaining({ sameSite: "lax", httpOnly: false })
      );
      expect((mockRes.locals as Record<string, string>).csrfToken).toEqual(
        expect.any(String)
      );
      expect(mockNext).toHaveBeenCalledWith();
    });

    it("reuses an existing token cookie", () => {
      const existing = "existing-token";
      const req = buildReq({
        method: "GET",
        cookies: { [CSRF_COOKIE_NAME]: existing },
      });

      issueCsrfToken(req, mockRes as Response, mockNext);

      expect(cookieMock).toHaveBeenCalledWith(
        CSRF_COOKIE_NAME,
        existing,
        expect.any(Object)
      );
      expect((mockRes.locals as Record<string, string>).csrfToken).toBe(existing);
    });
  });
});
