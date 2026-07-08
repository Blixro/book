// Prevent the real server (../index) from booting during unit tests.
jest.mock("../index", () => ({ prisma: {} }));

import { Response, NextFunction } from "express";
import {
  requirePermission,
  requireAnyPermission,
  authorize,
  Permission,
  ROLE_PERMISSIONS,
  getPermissionsForRole,
  roleHasPermission,
  AuthRequest,
} from "./auth";
import { AppError } from "../utils/appError";

describe("Authorization Guards", () => {
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  const buildReq = (user?: AuthRequest["user"]): AuthRequest =>
    ({ user }) as AuthRequest;

  beforeEach(() => {
    mockRes = {};
    mockNext = jest.fn();
  });

  describe("ROLE_PERMISSIONS mapping", () => {
    it("grants USER only user-level permissions", () => {
      expect(roleHasPermission("USER", Permission.CREATE_BOOKING)).toBe(true);
      expect(roleHasPermission("USER", Permission.APPROVE_VENDORS)).toBe(false);
    });

    it("grants VENDOR vendor-level permissions", () => {
      expect(roleHasPermission("VENDOR", Permission.MANAGE_OWN_SERVICES)).toBe(true);
      expect(roleHasPermission("VENDOR", Permission.CREATE_BOOKING)).toBe(false);
    });

    it("grants ADMIN all permissions", () => {
      const all = Object.values(Permission);
      expect(ROLE_PERMISSIONS.ADMIN).toEqual(all);
      for (const p of all) {
        expect(roleHasPermission("ADMIN", p)).toBe(true);
      }
    });

    it("returns empty permissions for an unknown role", () => {
      expect(getPermissionsForRole("MYSTERY")).toEqual([]);
    });
  });

  describe("authorize (role-based)", () => {
    it("allows a user whose role is permitted", () => {
      authorize("ADMIN", "VENDOR")(
        buildReq({ id: "1", phone: "x", role: "VENDOR" }),
        mockRes as Response,
        mockNext
      );
      expect(mockNext).toHaveBeenCalledWith();
    });

    it("rejects a user whose role is not permitted", () => {
      authorize("ADMIN")(
        buildReq({ id: "1", phone: "x", role: "USER" }),
        mockRes as Response,
        mockNext
      );
      const err = (mockNext as jest.Mock).mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(403);
    });
  });

  describe("requirePermission (requires ALL)", () => {
    it("allows when the role holds the permission", () => {
      requirePermission(Permission.CREATE_BOOKING)(
        buildReq({ id: "1", phone: "x", role: "USER" }),
        mockRes as Response,
        mockNext
      );
      expect(mockNext).toHaveBeenCalledWith();
    });

    it("rejects when the role lacks the permission", () => {
      requirePermission(Permission.APPROVE_VENDORS)(
        buildReq({ id: "1", phone: "x", role: "USER" }),
        mockRes as Response,
        mockNext
      );
      const err = (mockNext as jest.Mock).mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(403);
    });

    it("rejects when ANY of the required permissions is missing", () => {
      requirePermission(
        Permission.MANAGE_OWN_SERVICES,
        Permission.APPROVE_VENDORS
      )(
        buildReq({ id: "1", phone: "x", role: "VENDOR" }),
        mockRes as Response,
        mockNext
      );
      const err = (mockNext as jest.Mock).mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(403);
    });

    it("rejects unauthenticated requests with 401", () => {
      requirePermission(Permission.CREATE_BOOKING)(
        buildReq(undefined),
        mockRes as Response,
        mockNext
      );
      const err = (mockNext as jest.Mock).mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(401);
    });
  });

  describe("requireAnyPermission (requires AT LEAST ONE)", () => {
    it("allows when the role holds at least one permission", () => {
      requireAnyPermission(
        Permission.APPROVE_VENDORS,
        Permission.MANAGE_OWN_SERVICES
      )(
        buildReq({ id: "1", phone: "x", role: "VENDOR" }),
        mockRes as Response,
        mockNext
      );
      expect(mockNext).toHaveBeenCalledWith();
    });

    it("rejects when the role holds none of the permissions", () => {
      requireAnyPermission(Permission.APPROVE_VENDORS, Permission.MANAGE_ESCROW)(
        buildReq({ id: "1", phone: "x", role: "USER" }),
        mockRes as Response,
        mockNext
      );
      const err = (mockNext as jest.Mock).mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(403);
    });
  });
});
