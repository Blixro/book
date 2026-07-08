import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import * as s3Service from "./s3.service";

describe("S3 Service", () => {
  describe("File Validation", () => {
    it("should validate image file types correctly", () => {
      const imageTypes = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/gif",
      ];

      imageTypes.forEach((type) => {
        expect(s3Service.isFileTypeAllowed(type, "images")).toBe(true);
        expect(s3Service.isImage(type)).toBe(true);
      });
    });

    it("should validate document file types correctly", () => {
      const docTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ];

      docTypes.forEach((type) => {
        expect(s3Service.isFileTypeAllowed(type, "documents")).toBe(true);
        expect(s3Service.isImage(type)).toBe(false);
      });
    });

    it("should reject invalid file types", () => {
      const invalidTypes = ["text/plain", "application/zip", "video/mp4"];

      invalidTypes.forEach((type) => {
        expect(s3Service.isFileTypeAllowed(type, "images")).toBe(false);
        expect(s3Service.isFileTypeAllowed(type, "documents")).toBe(false);
      });
    });

    it("should validate file sizes correctly", () => {
      // Valid sizes
      const validImageSize = 5 * 1024 * 1024; // 5MB
      const validDocSize = 15 * 1024 * 1024; // 15MB

      expect(
        s3Service.validateFile("image/jpeg", validImageSize, "images").valid
      ).toBe(true);
      expect(
        s3Service.validateFile("application/pdf", validDocSize, "documents").valid
      ).toBe(true);

      // Invalid sizes
      const invalidImageSize = 15 * 1024 * 1024; // 15MB (exceeds 10MB limit)
      const invalidDocSize = 25 * 1024 * 1024; // 25MB (exceeds 20MB limit)

      expect(
        s3Service.validateFile("image/jpeg", invalidImageSize, "images").valid
      ).toBe(false);
      expect(
        s3Service.validateFile("application/pdf", invalidDocSize, "documents").valid
      ).toBe(false);
    });

    it("should provide appropriate error messages for validation failures", () => {
      const result1 = s3Service.validateFile(
        "text/plain",
        1024,
        "images"
      );
      expect(result1.valid).toBe(false);
      expect(result1.error).toContain("not allowed");

      const result2 = s3Service.validateFile(
        "image/jpeg",
        15 * 1024 * 1024,
        "images"
      );
      expect(result2.valid).toBe(false);
      expect(result2.error).toContain("exceeds limit");
    });
  });

  describe("CORS Configuration", () => {
    it("should provide valid CORS configuration", () => {
      const corsConfig = s3Service.getCORSConfiguration();

      expect(corsConfig.CORSRules).toBeDefined();
      expect(corsConfig.CORSRules.length).toBeGreaterThan(0);
      expect(corsConfig.CORSRules[0].AllowedMethods).toContain("GET");
      expect(corsConfig.CORSRules[0].AllowedMethods).toContain("PUT");
      expect(corsConfig.CORSRules[0].AllowedOrigins).toBeDefined();
    });
  });

  describe("Constants", () => {
    it("should have correct thumbnail sizes defined", () => {
      expect(s3Service.THUMBNAIL_SIZES.small).toEqual({
        width: 150,
        height: 150,
      });
      expect(s3Service.THUMBNAIL_SIZES.medium).toEqual({
        width: 300,
        height: 300,
      });
      expect(s3Service.THUMBNAIL_SIZES.large).toEqual({
        width: 600,
        height: 600,
      });
    });

    it("should have correct file size limits", () => {
      expect(s3Service.FILE_SIZE_LIMITS.image).toBe(10 * 1024 * 1024);
      expect(s3Service.FILE_SIZE_LIMITS.document).toBe(20 * 1024 * 1024);
    });

    it("should have correct allowed file types", () => {
      expect(s3Service.ALLOWED_FILE_TYPES.images).toContain("image/jpeg");
      expect(s3Service.ALLOWED_FILE_TYPES.images).toContain("image/png");
      expect(s3Service.ALLOWED_FILE_TYPES.documents).toContain("application/pdf");
    });
  });
});
