import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { PrismaClient, User, UserRole } from "@prisma/client";
import { config } from "../config";
import { AppError, UnauthorizedError, ConflictError, BadRequestError } from "../utils/appError";

const prisma = new PrismaClient();

interface TokenPayload {
  userId: string;
  email: string;
  role: UserRole;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface RegisterData {
  email: string;
  phone: string;
  password: string;
  name: string;
  role?: UserRole;
}

interface LoginData {
  email?: string;
  phone?: string;
  password: string;
}

export class AuthService {
  /**
   * Hash password using bcrypt with salt rounds of 12
   */
  static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 12);
  }

  /**
   * Compare plain password with hashed password
   */
  static async comparePassword(password: string, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
  }

  /**
   * Generate JWT access token (short-lived: 15 minutes)
   */
  static generateAccessToken(payload: TokenPayload): string {
    return jwt.sign(payload, config.jwt.accessSecret, {
      expiresIn: config.jwt.accessExpiresIn,
    } as jwt.SignOptions);
  }

  /**
   * Generate JWT refresh token (long-lived: 7 days)
   */
  static generateRefreshToken(payload: TokenPayload): string {
    return jwt.sign(payload, config.jwt.refreshSecret, {
      expiresIn: config.jwt.refreshExpiresIn,
    } as jwt.SignOptions);
  }

  /**
   * Generate both access and refresh tokens
   */
  static generateAuthTokens(user: User): AuthTokens {
    const payload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    return {
      accessToken: this.generateAccessToken(payload),
      refreshToken: this.generateRefreshToken(payload),
    };
  }

  /**
   * Verify access token
   */
  static verifyAccessToken(token: string): TokenPayload {
    try {
      return jwt.verify(token, config.jwt.accessSecret) as TokenPayload;
    } catch (error) {
      throw new UnauthorizedError("Invalid or expired access token");
    }
  }

  /**
   * Verify refresh token
   */
  static verifyRefreshToken(token: string): TokenPayload {
    try {
      return jwt.verify(token, config.jwt.refreshSecret) as TokenPayload;
    } catch (error) {
      throw new UnauthorizedError("Invalid or expired refresh token");
    }
  }

  /**
   * Generate random token for email verification or password reset
   */
  static generateRandomToken(): string {
    return crypto.randomBytes(32).toString("hex");
  }

  /**
   * Generate 6-digit OTP for phone verification
   */
  static generateOTP(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Register new user with email and password
   */
  static async register(data: RegisterData): Promise<{ user: User; tokens: AuthTokens }> {
    // Check if user already exists
    const existingEmail = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existingEmail) {
      throw new ConflictError("Email already registered");
    }

    const existingPhone = await prisma.user.findUnique({
      where: { phone: data.phone },
    });

    if (existingPhone) {
      throw new ConflictError("Phone number already registered");
    }

    // Hash password
    const passwordHash = await this.hashPassword(data.password);

    // Generate email verification token
    const emailVerificationToken = this.generateRandomToken();
    const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Create user and provision their escrow wallet atomically. Every user
    // gets a personal escrow wallet on registration (Task 31.1 / Req 12.1);
    // vendors additionally receive a vendor wallet on approval.
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: data.email,
          phone: data.phone,
          passwordHash,
          name: data.name,
          role: data.role || "USER",
          emailVerificationToken,
          emailVerificationExpires,
        },
      });

      // Defensive upsert-style guard: only create if one does not already exist.
      const existingWallet = await tx.escrowWallet.findUnique({
        where: { userId: created.id },
      });
      if (!existingWallet) {
        await tx.escrowWallet.create({
          data: {
            userId: created.id,
            balance: 0,
            lockedBalance: 0,
            currency: "INR",
          },
        });
      }

      return created;
    });

    // Generate tokens
    const tokens = this.generateAuthTokens(user);

    // Store refresh token in database
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: tokens.refreshToken },
    });

    return { user, tokens };
  }

  /**
   * Login user with email/phone and password
   */
  static async login(data: LoginData): Promise<{ user: User; tokens: AuthTokens }> {
    // Find user by email or phone
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: data.email || "" },
          { phone: data.phone || "" },
        ],
      },
    });

    if (!user) {
      throw new UnauthorizedError("Invalid credentials");
    }

    // Check if user is active
    if (user.status !== "ACTIVE") {
      throw new UnauthorizedError(`Account is ${user.status.toLowerCase()}`);
    }

    // Verify password
    const isPasswordValid = await this.comparePassword(data.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError("Invalid credentials");
    }

    // Generate new tokens
    const tokens = this.generateAuthTokens(user);

    // Store refresh token in database (token rotation)
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: tokens.refreshToken },
    });

    return { user, tokens };
  }

  /**
   * Refresh access token using refresh token
   */
  static async refreshAccessToken(refreshToken: string): Promise<AuthTokens> {
    // Verify refresh token
    const payload = this.verifyRefreshToken(refreshToken);

    // Find user and verify refresh token matches
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
    });

    if (!user || user.refreshToken !== refreshToken) {
      throw new UnauthorizedError("Invalid refresh token");
    }

    if (user.status !== "ACTIVE") {
      throw new UnauthorizedError(`Account is ${user.status.toLowerCase()}`);
    }

    // Generate new tokens (token rotation)
    const tokens = this.generateAuthTokens(user);

    // Update refresh token in database
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: tokens.refreshToken },
    });

    return tokens;
  }

  /**
   * Logout user by invalidating refresh token
   */
  static async logout(userId: string): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: { refreshToken: null },
    });
  }

  /**
   * Send email verification token
   */
  static async sendEmailVerification(userId: string): Promise<string> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new BadRequestError("User not found");
    }

    if (user.emailVerified) {
      throw new BadRequestError("Email already verified");
    }

    // Generate new verification token
    const emailVerificationToken = this.generateRandomToken();
    const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await prisma.user.update({
      where: { id: userId },
      data: {
        emailVerificationToken,
        emailVerificationExpires,
      },
    });

    return emailVerificationToken;
  }

  /**
   * Verify email using token
   */
  static async verifyEmail(token: string): Promise<User> {
    const user = await prisma.user.findFirst({
      where: {
        emailVerificationToken: token,
        emailVerificationExpires: {
          gte: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestError("Invalid or expired verification token");
    }

    // Update user as verified
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationToken: null,
        emailVerificationExpires: null,
      },
    });

    return updatedUser;
  }

  /**
   * Send password reset token
   */
  static async sendPasswordResetToken(email: string): Promise<string> {
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Don't reveal if email exists for security
      throw new BadRequestError("If the email exists, a reset link has been sent");
    }

    // Generate password reset token
    const passwordResetToken = this.generateRandomToken();
    const passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken,
        passwordResetExpires,
      },
    });

    return passwordResetToken;
  }

  /**
   * Reset password using token
   */
  static async resetPassword(token: string, newPassword: string): Promise<User> {
    const user = await prisma.user.findFirst({
      where: {
        passwordResetToken: token,
        passwordResetExpires: {
          gte: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestError("Invalid or expired password reset token");
    }

    // Hash new password
    const passwordHash = await this.hashPassword(newPassword);

    // Update password and clear reset token
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
        refreshToken: null, // Invalidate all sessions
      },
    });

    return updatedUser;
  }

  /**
   * Change password (authenticated user)
   */
  static async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new BadRequestError("User not found");
    }

    // Verify current password
    const isPasswordValid = await this.comparePassword(currentPassword, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError("Current password is incorrect");
    }

    // Hash new password
    const passwordHash = await this.hashPassword(newPassword);

    // Update password and invalidate all sessions
    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        refreshToken: null,
      },
    });
  }

  /**
   * Send phone OTP
   */
  static async sendPhoneOTP(phone: string): Promise<string> {
    // Generate OTP
    const phoneOtp = this.generateOTP();
    const phoneOtpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Find or create user
    await prisma.user.upsert({
      where: { phone },
      update: {
        phoneOtp,
        phoneOtpExpires,
      },
      create: {
        phone,
        email: `${phone}@temp.apnademand.com`, // Temporary email
        name: "User",
        passwordHash: await this.hashPassword(crypto.randomBytes(32).toString("hex")),
        phoneOtp,
        phoneOtpExpires,
      },
    });

    return phoneOtp;
  }

  /**
   * Verify phone OTP
   */
  static async verifyPhoneOTP(phone: string, otp: string): Promise<{ user: User; tokens: AuthTokens }> {
    const user = await prisma.user.findFirst({
      where: {
        phone,
        phoneOtp: otp,
        phoneOtpExpires: {
          gte: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestError("Invalid or expired OTP");
    }

    // Mark phone as verified and clear OTP
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        phoneVerified: true,
        phoneOtp: null,
        phoneOtpExpires: null,
        status: "ACTIVE",
      },
    });

    // Generate tokens
    const tokens = this.generateAuthTokens(updatedUser);

    // Store refresh token
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: tokens.refreshToken },
    });

    return { user: updatedUser, tokens };
  }

  /**
   * Resend phone OTP
   */
  static async resendPhoneOTP(phone: string): Promise<string> {
    const user = await prisma.user.findUnique({
      where: { phone },
    });

    if (!user) {
      throw new BadRequestError("Phone number not found");
    }

    return this.sendPhoneOTP(phone);
  }
}
