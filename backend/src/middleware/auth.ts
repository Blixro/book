import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { prisma } from "../index";
import { AppError } from "../utils/appError";

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email?: string | null;
    phone: string;
    role: string;
    vendorId?: string;
  };
}

export const authenticate = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      throw new AppError("Authentication required", 401);
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, config.jwt.accessSecret) as {
      userId: string;
      role: string;
    };

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { vendor: { select: { id: true } } },
    });

    if (!user || user.status !== "ACTIVE") {
      throw new AppError("User not found or inactive", 401);
    }

    req.user = {
      id: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      vendorId: user.vendor?.id,
    };

    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
    } else {
      next(new AppError("Invalid or expired token", 401));
    }
  }
};

/**
 * Role-Based Access Control (RBAC) guard.
 * Restricts a route to one or more roles. Must run after `authenticate`.
 */
export const authorize = (...roles: string[]) => {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      next(new AppError("Insufficient permissions", 403));
      return;
    }
    next();
  };
};

// ============================================
// PERMISSION-BASED AUTHORIZATION (RBAC)
// ============================================

/**
 * Fine-grained permissions used to gate state-changing operations.
 * Roles are mapped to a set of permissions below.
 */
export enum Permission {
  // User permissions
  VIEW_OWN_BOOKINGS = "view:own:bookings",
  CREATE_BOOKING = "create:booking",
  CANCEL_OWN_BOOKING = "cancel:own:booking",

  // Vendor permissions
  MANAGE_OWN_SERVICES = "manage:own:services",
  VIEW_OWN_BOOKINGS_VENDOR = "view:own:bookings:vendor",
  ACCEPT_BOOKINGS = "accept:bookings",
  REJECT_BOOKINGS = "reject:bookings",
  MANAGE_STAFF = "manage:staff",
  VIEW_EARNINGS = "view:earnings",

  // Admin permissions
  MANAGE_VENDORS = "manage:vendors",
  APPROVE_VENDORS = "approve:vendors",
  VIEW_ALL_BOOKINGS = "view:all:bookings",
  MANAGE_DISPUTES = "manage:disputes",
  MANAGE_ESCROW = "manage:escrow",
  VIEW_REPORTS = "view:reports",
  MANAGE_CATEGORIES = "manage:categories",
  MANAGE_COMMISSION = "manage:commission",
  BROADCAST_NOTIFICATIONS = "broadcast:notifications",
}

/**
 * Maps each role to the permissions it is granted.
 * Note: the user `role` values stored in the DB are USER, VENDOR, SUB_ADMIN,
 * and ADMIN. ADMIN is treated as the super administrator (all permissions).
 */
export const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  USER: [
    Permission.VIEW_OWN_BOOKINGS,
    Permission.CREATE_BOOKING,
    Permission.CANCEL_OWN_BOOKING,
  ],
  VENDOR: [
    Permission.MANAGE_OWN_SERVICES,
    Permission.VIEW_OWN_BOOKINGS_VENDOR,
    Permission.ACCEPT_BOOKINGS,
    Permission.REJECT_BOOKINGS,
    Permission.MANAGE_STAFF,
    Permission.VIEW_EARNINGS,
  ],
  SUB_ADMIN: [
    Permission.VIEW_ALL_BOOKINGS,
    Permission.MANAGE_DISPUTES,
    Permission.VIEW_REPORTS,
  ],
  // ADMIN == super administrator: all permissions.
  ADMIN: Object.values(Permission),
};

/**
 * Returns the set of permissions granted to a role.
 */
export const getPermissionsForRole = (role: string): Permission[] =>
  ROLE_PERMISSIONS[role] ?? [];

/**
 * Returns whether a role holds a specific permission.
 */
export const roleHasPermission = (
  role: string,
  permission: Permission
): boolean => getPermissionsForRole(role).includes(permission);

/**
 * Permission-based authorization guard. Requires that the authenticated
 * user's role grants ALL of the supplied permissions. Must run after
 * `authenticate`.
 */
export const requirePermission = (...permissions: Permission[]) => {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError("Authentication required", 401));
      return;
    }

    const granted = getPermissionsForRole(req.user.role);
    const hasAll = permissions.every((permission) =>
      granted.includes(permission)
    );

    if (!hasAll) {
      next(new AppError("Insufficient permissions", 403));
      return;
    }

    next();
  };
};

/**
 * Permission-based authorization guard that requires the authenticated user's
 * role to grant AT LEAST ONE of the supplied permissions.
 */
export const requireAnyPermission = (...permissions: Permission[]) => {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError("Authentication required", 401));
      return;
    }

    const granted = getPermissionsForRole(req.user.role);
    const hasAny = permissions.some((permission) =>
      granted.includes(permission)
    );

    if (!hasAny) {
      next(new AppError("Insufficient permissions", 403));
      return;
    }

    next();
  };
};
