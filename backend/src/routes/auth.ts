import { Router, Request, Response } from "express";
import { config } from "../config";
import { validate } from "../middleware/validate";
import { authenticate, AuthRequest } from "../middleware/auth";
import { authRateLimiter } from "../middleware/rateLimiter";
import { issueCsrfToken } from "../middleware/csrf";
import { prisma } from "../index";
import {
  registerSchema,
  loginSchema,
  sendOtpSchema,
  verifyOtpSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  refreshTokenSchema,
} from "../validators/auth";
import { AuthService } from "../services/auth.service";
import { EmailService } from "../services/email.service";
import { SMSService } from "../services/sms.service";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

/**
 * Serialize a user object for API responses (omit sensitive fields).
 */
const serializeUser = (user: {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  profilePicture?: string | null;
}) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  emailVerified: user.emailVerified,
  phoneVerified: user.phoneVerified,
  profilePicture: user.profilePicture ?? null,
});

/**
 * POST /auth/register
 * Register a new user with email/phone validation and bcrypt password hashing.
 */
router.post(
  "/register",
  authRateLimiter,
  validate(registerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { name, email, phone, password, role } = req.body;

    const { user, tokens } = await AuthService.register({
      name,
      email,
      phone,
      password,
      role,
    });

    // Fire-and-forget email delivery; failures must not block registration.
    if (user.emailVerificationToken) {
      EmailService.sendEmailVerification(
        user.email,
        user.emailVerificationToken,
        user.name
      ).catch(() => undefined);
    }

    res.status(201).json({
      success: true,
      message: "Registration successful. Please verify your email.",
      data: {
        ...tokens,
        user: serializeUser(user),
      },
    });
  })
);

/**
 * POST /auth/login
 * Authenticate with email/phone + password and issue JWT tokens.
 */
router.post(
  "/login",
  authRateLimiter,
  validate(loginSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { email, phone, password } = req.body;

    const { user, tokens } = await AuthService.login({ email, phone, password });

    res.json({
      success: true,
      message: "Login successful",
      data: {
        ...tokens,
        user: serializeUser(user),
      },
    });
  })
);

/**
 * POST /auth/refresh
 * Rotate refresh token and issue a new access/refresh token pair.
 */
router.post(
  "/refresh",
  validate(refreshTokenSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { refreshToken } = req.body;

    const tokens = await AuthService.refreshAccessToken(refreshToken);

    res.json({
      success: true,
      message: "Token refreshed",
      data: tokens,
    });
  })
);

/**
 * POST /auth/logout
 * Invalidate the stored refresh token for the authenticated user.
 */
router.post(
  "/logout",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    await AuthService.logout(req.user!.id);

    res.json({ success: true, message: "Logged out successfully" });
  })
);

/**
 * POST /auth/verify-email
 * Verify a user's email address using the emailed token.
 */
router.post(
  "/verify-email",
  validate(verifyEmailSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body;

    const user = await AuthService.verifyEmail(token);

    // Welcome email is best-effort.
    EmailService.sendWelcomeEmail(user.email, user.name).catch(() => undefined);

    res.json({
      success: true,
      message: "Email verified successfully",
      data: { user: serializeUser(user) },
    });
  })
);

/**
 * POST /auth/resend-verification
 * Re-issue an email verification token for the authenticated user.
 */
router.post(
  "/resend-verification",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const token = await AuthService.sendEmailVerification(req.user!.id);

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { email: true, name: true },
    });

    if (user) {
      EmailService.sendEmailVerification(user.email, token, user.name).catch(
        () => undefined
      );
    }

    res.json({
      success: true,
      message: "Verification email sent",
    });
  })
);

/**
 * POST /auth/forgot-password
 * Issue a password reset token and email it to the user.
 */
router.post(
  "/forgot-password",
  validate(forgotPasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body;

    try {
      const token = await AuthService.sendPasswordResetToken(email);
      const user = await prisma.user.findUnique({
        where: { email },
        select: { name: true },
      });
      EmailService.sendPasswordResetEmail(
        email,
        token,
        user?.name ?? "User"
      ).catch(() => undefined);
    } catch {
      // Swallow errors to avoid leaking whether an email is registered.
    }

    res.json({
      success: true,
      message: "If the email exists, a reset link has been sent",
    });
  })
);

/**
 * POST /auth/reset-password
 * Reset the password using a valid reset token.
 */
router.post(
  "/reset-password",
  validate(resetPasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { token, password } = req.body;

    await AuthService.resetPassword(token, password);

    res.json({
      success: true,
      message: "Password reset successful. Please log in with your new password.",
    });
  })
);

/**
 * POST /auth/change-password
 * Change password for an authenticated user.
 */
router.post(
  "/change-password",
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { currentPassword, newPassword } = req.body;

    await AuthService.changePassword(req.user!.id, currentPassword, newPassword);

    res.json({
      success: true,
      message: "Password changed successfully",
    });
  })
);

/**
 * POST /auth/send-otp
 * Generate and dispatch a phone OTP via the SMS gateway.
 */
router.post(
  "/send-otp",
  authRateLimiter,
  validate(sendOtpSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { phone } = req.body;

    const otp = await AuthService.sendPhoneOTP(phone);

    await SMSService.sendOTP(phone, otp);

    res.json({
      success: true,
      message: "OTP sent successfully",
      // Only expose the OTP outside production to ease local testing.
      ...(config.nodeEnv !== "production" ? { data: { otp } } : {}),
    });
  })
);

/**
 * POST /auth/verify-otp
 * Verify a phone OTP and issue JWT tokens.
 */
router.post(
  "/verify-otp",
  authRateLimiter,
  validate(verifyOtpSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { phone, otp } = req.body;

    const { user, tokens } = await AuthService.verifyPhoneOTP(phone, otp);

    res.json({
      success: true,
      message: "OTP verified successfully",
      data: {
        ...tokens,
        user: serializeUser(user),
      },
    });
  })
);

/**
 * GET /auth/me
 * Return the authenticated user's profile.
 */
router.get(
  "/me",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        emailVerified: true,
        phoneVerified: true,
        profilePicture: true,
        createdAt: true,
      },
    });

    res.json({ success: true, data: user });
  })
);

/**
 * GET /auth/csrf-token
 * Issue a CSRF token (set as a cookie and returned in the body) for clients
 * that authenticate via cookies and need to perform state-changing requests.
 */
router.get("/csrf-token", issueCsrfToken, (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: { csrfToken: res.locals.csrfToken as string },
  });
});

export default router;
