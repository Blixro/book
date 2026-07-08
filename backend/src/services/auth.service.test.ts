import jwt from "jsonwebtoken";
import { UserRole } from "@prisma/client";
import { AuthService } from "./auth.service";
import { config } from "../config";

describe("AuthService - password hashing", () => {
  it("hashes a password into a non-plaintext bcrypt hash", async () => {
    const password = "Str0ngPass!";
    const hash = await AuthService.hashPassword(password);

    expect(hash).not.toBe(password);
    // bcrypt hashes start with the $2 prefix
    expect(hash.startsWith("$2")).toBe(true);
  });

  it("produces different hashes for the same password (salted)", async () => {
    const password = "Str0ngPass!";
    const hashA = await AuthService.hashPassword(password);
    const hashB = await AuthService.hashPassword(password);

    expect(hashA).not.toBe(hashB);
  });

  it("verifies a correct password against its hash", async () => {
    const password = "Str0ngPass!";
    const hash = await AuthService.hashPassword(password);

    await expect(AuthService.comparePassword(password, hash)).resolves.toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const hash = await AuthService.hashPassword("Str0ngPass!");

    await expect(AuthService.comparePassword("wrong", hash)).resolves.toBe(false);
  });
});

describe("AuthService - JWT tokens", () => {
  const payload = {
    userId: "user-123",
    email: "user@example.com",
    role: "USER" as UserRole,
  };

  it("generates an access token signed with the access secret", () => {
    const token = AuthService.generateAccessToken(payload);
    const decoded = jwt.verify(token, config.jwt.accessSecret) as typeof payload;

    expect(decoded.userId).toBe(payload.userId);
    expect(decoded.email).toBe(payload.email);
    expect(decoded.role).toBe(payload.role);
  });

  it("generates a refresh token signed with the refresh secret", () => {
    const token = AuthService.generateRefreshToken(payload);
    const decoded = jwt.verify(token, config.jwt.refreshSecret) as typeof payload;

    expect(decoded.userId).toBe(payload.userId);
  });

  it("verifies a valid access token via the service", () => {
    const token = AuthService.generateAccessToken(payload);
    const decoded = AuthService.verifyAccessToken(token);

    expect(decoded.userId).toBe(payload.userId);
  });

  it("throws when verifying an invalid access token", () => {
    expect(() => AuthService.verifyAccessToken("not-a-token")).toThrow();
  });

  it("does not accept an access token as a refresh token (separate secrets)", () => {
    const accessToken = AuthService.generateAccessToken(payload);

    expect(() => AuthService.verifyRefreshToken(accessToken)).toThrow();
  });

  it("issues both access and refresh tokens for a user", () => {
    const user = {
      id: "user-123",
      email: "user@example.com",
      role: "USER" as UserRole,
    } as Parameters<typeof AuthService.generateAuthTokens>[0];

    const tokens = AuthService.generateAuthTokens(user);

    expect(typeof tokens.accessToken).toBe("string");
    expect(typeof tokens.refreshToken).toBe("string");
    expect(tokens.accessToken).not.toBe(tokens.refreshToken);
  });
});

describe("AuthService - token/OTP generators", () => {
  it("generates a 64-char hex random token", () => {
    const token = AuthService.generateRandomToken();

    expect(token).toMatch(/^[a-f0-9]{64}$/);
  });

  it("generates a 6-digit numeric OTP", () => {
    for (let i = 0; i < 50; i++) {
      const otp = AuthService.generateOTP();
      expect(otp).toMatch(/^\d{6}$/);
      const value = parseInt(otp, 10);
      expect(value).toBeGreaterThanOrEqual(100000);
      expect(value).toBeLessThanOrEqual(999999);
    }
  });
});
