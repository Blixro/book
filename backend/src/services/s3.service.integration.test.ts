/**
 * Integration tests for S3 service
 * These tests interact with real AWS S3 (or LocalStack for local testing)
 * 
 * To run these tests:
 * 1. Set up AWS credentials in .env
 * 2. Run: npm test -- s3.service.integration.test.ts
 * 
 * Note: These tests are skipped by default. Set RUN_INTEGRATION_TESTS=true to enable.
 */

import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import * as s3Service from "./s3.service";
import fs from "fs";
import path from "path";

const RUN_INTEGRATION_TESTS = process.env.RUN_INTEGRATION_TESTS === "true";

// Skip these tests unless explicitly enabled
const describeIntegration = RUN_INTEGRATION_TESTS ? describe : describe.skip;

// Test file paths
const TEST_FILES_DIR = path.join(__dirname, "../../test-files");
const TEST_IMAGE_PATH = path.join(TEST_FILES_DIR, "test-image.jpg");
const TEST_DOCUMENT_PATH = path.join(TEST_FILES_DIR, "test-document.pdf");

// Uploaded file keys to clean up
const uploadedKeys: string[] = [];

describeIntegration("S3 Service Integration Tests", () => {
  beforeAll(() => {
    // Ensure test files directory exists
    if (!fs.existsSync(TEST_FILES_DIR)) {
      fs.mkdirSync(TEST_FILES_DIR, { recursive: true });
    }

    // Create test image if it doesn't exist
    if (!fs.existsSync(TEST_IMAGE_PATH)) {
      // Create a simple 100x100 red square PNG
      const canvas = require("canvas");
      const testCanvas = canvas.createCanvas(100, 100);
      const ctx = testCanvas.getContext("2d");
      ctx.fillStyle = "red";
      ctx.fillRect(0, 0, 100, 100);
      const buffer = testCanvas.toBuffer("image/jpeg");
      fs.writeFileSync(TEST_IMAGE_PATH, buffer);
    }

    // Create test document if it doesn't exist
    if (!fs.existsSync(TEST_DOCUMENT_PATH)) {
      const testContent = "This is a test PDF document content";
      fs.writeFileSync(TEST_DOCUMENT_PATH, testContent);
    }
  });

  afterAll(async () => {
    // Clean up uploaded test files
    if (uploadedKeys.length > 0) {
      try {
        await s3Service.deleteFiles(uploadedKeys);
        console.log(`Cleaned up ${uploadedKeys.length} test files from S3`);
      } catch (error) {
        console.error("Failed to clean up test files:", error);
      }
    }
  });

  describe("Image Upload and Optimization", () => {
    it("should upload an image and generate thumbnails", async () => {
      const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
      const fileName = "test-image.jpg";
      const mimeType = "image/jpeg";

      const result = await s3Service.uploadFile(imageBuffer, fileName, mimeType, {
        folder: "test",
        generateThumbnails: true,
        thumbnailSizes: ["small", "medium", "large"],
      });

      // Track for cleanup
      uploadedKeys.push(result.key);
      if (result.thumbnails) {
        Object.values(result.thumbnails).forEach(thumb => {
          uploadedKeys.push(thumb.key);
        });
      }

      // Assertions
      expect(result.key).toBeTruthy();
      expect(result.url).toBeTruthy();
      expect(result.key).toContain("test/");
      expect(result.thumbnails).toBeDefined();
      expect(Object.keys(result.thumbnails!)).toHaveLength(3);
      expect(result.thumbnails!.small).toBeDefined();
      expect(result.thumbnails!.medium).toBeDefined();
      expect(result.thumbnails!.large).toBeDefined();

      // Verify thumbnail URLs are accessible
      expect(result.thumbnails!.small.url).toBeTruthy();
      expect(result.thumbnails!.medium.url).toBeTruthy();
      expect(result.thumbnails!.large.url).toBeTruthy();
    }, 30000); // 30 second timeout for upload

    it("should optimize large images during upload", async () => {
      const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
      const fileName = "test-large-image.jpg";
      const mimeType = "image/jpeg";

      const result = await s3Service.uploadFile(imageBuffer, fileName, mimeType, {
        folder: "test",
        generateThumbnails: false,
      });

      uploadedKeys.push(result.key);

      expect(result.key).toBeTruthy();
      expect(result.url).toBeTruthy();
      expect(result.size).toBeLessThanOrEqual(imageBuffer.length);
    }, 30000);
  });

  describe("Document Upload", () => {
    it("should upload a document without thumbnails", async () => {
      const docBuffer = fs.readFileSync(TEST_DOCUMENT_PATH);
      const fileName = "test-document.pdf";
      const mimeType = "application/pdf";

      const result = await s3Service.uploadFile(docBuffer, fileName, mimeType, {
        folder: "test/documents",
      });

      uploadedKeys.push(result.key);

      expect(result.key).toBeTruthy();
      expect(result.url).toBeTruthy();
      expect(result.key).toContain("test/documents/");
      expect(result.thumbnails).toBeUndefined();
      expect(result.mimeType).toBe(mimeType);
    }, 30000);
  });

  describe("Signed URLs", () => {
    it("should generate a valid signed download URL", async () => {
      const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
      const result = await s3Service.uploadFile(imageBuffer, "test-signed-url.jpg", "image/jpeg", {
        folder: "test",
      });

      uploadedKeys.push(result.key);

      const signedUrl = await s3Service.generateSignedUrl(result.key, 3600);

      expect(signedUrl).toBeTruthy();
      expect(signedUrl).toContain("X-Amz-Signature");
      expect(signedUrl).toContain(result.key);
    }, 30000);

    it("should generate a presigned upload URL", async () => {
      const { key, url } = await s3Service.generatePresignedUploadUrl(
        "test-presigned-upload.jpg",
        "image/jpeg",
        "test",
        3600
      );

      uploadedKeys.push(key);

      expect(key).toBeTruthy();
      expect(url).toBeTruthy();
      expect(url).toContain("X-Amz-Signature");
      expect(key).toContain("test/");
    }, 30000);
  });

  describe("File Operations", () => {
    it("should check if file exists", async () => {
      const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
      const result = await s3Service.uploadFile(imageBuffer, "test-exists.jpg", "image/jpeg", {
        folder: "test",
      });

      uploadedKeys.push(result.key);

      const exists = await s3Service.fileExists(result.key);
      expect(exists).toBe(true);

      const notExists = await s3Service.fileExists("non-existent-key");
      expect(notExists).toBe(false);
    }, 30000);

    it("should get file metadata", async () => {
      const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
      const result = await s3Service.uploadFile(imageBuffer, "test-metadata.jpg", "image/jpeg", {
        folder: "test",
      });

      uploadedKeys.push(result.key);

      const metadata = await s3Service.getFileMetadata(result.key);

      expect(metadata.size).toBeGreaterThan(0);
      expect(metadata.contentType).toContain("image");
      expect(metadata.lastModified).toBeInstanceOf(Date);
    }, 30000);

    it("should copy file within S3", async () => {
      const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
      const result = await s3Service.uploadFile(imageBuffer, "test-copy-source.jpg", "image/jpeg", {
        folder: "test",
      });

      uploadedKeys.push(result.key);

      const destinationKey = "test/test-copy-destination.jpg";
      await s3Service.copyFile(result.key, destinationKey);

      uploadedKeys.push(destinationKey);

      const exists = await s3Service.fileExists(destinationKey);
      expect(exists).toBe(true);
    }, 30000);

    it("should delete a file", async () => {
      const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
      const result = await s3Service.uploadFile(imageBuffer, "test-delete.jpg", "image/jpeg", {
        folder: "test",
      });

      // Don't add to uploadedKeys since we're deleting it

      let exists = await s3Service.fileExists(result.key);
      expect(exists).toBe(true);

      await s3Service.deleteFile(result.key);

      exists = await s3Service.fileExists(result.key);
      expect(exists).toBe(false);
    }, 30000);
  });

  describe("Multiple File Upload", () => {
    it("should upload multiple files at once", async () => {
      const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
      const files = [
        { buffer: imageBuffer, originalName: "test-multi-1.jpg", mimeType: "image/jpeg" },
        { buffer: imageBuffer, originalName: "test-multi-2.jpg", mimeType: "image/jpeg" },
        { buffer: imageBuffer, originalName: "test-multi-3.jpg", mimeType: "image/jpeg" },
      ];

      const results = await s3Service.uploadMultipleFiles(files, {
        folder: "test/multi",
        generateThumbnails: true,
        thumbnailSizes: ["small"],
      });

      // Track for cleanup
      results.forEach(result => {
        uploadedKeys.push(result.key);
        if (result.thumbnails) {
          Object.values(result.thumbnails).forEach(thumb => {
            uploadedKeys.push(thumb.key);
          });
        }
      });

      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result.key).toBeTruthy();
        expect(result.url).toBeTruthy();
        expect(result.thumbnails).toBeDefined();
      });
    }, 60000); // 60 second timeout for multiple uploads
  });

  describe("Error Handling", () => {
    it("should handle invalid file key gracefully", async () => {
      await expect(s3Service.getFileMetadata("invalid/key/that/does/not/exist.jpg"))
        .rejects
        .toThrow();
    });

    it("should validate file size limits", () => {
      const oversizedImage = 15 * 1024 * 1024; // 15MB
      const validation = s3Service.validateFile("image/jpeg", oversizedImage, "images");
      
      expect(validation.valid).toBe(false);
      expect(validation.error).toContain("exceeds limit");
    });

    it("should validate file types", () => {
      const invalidType = "application/exe";
      const validation = s3Service.validateFile(invalidType, 1024, "images");
      
      expect(validation.valid).toBe(false);
      expect(validation.error).toContain("not allowed");
    });
  });
});

// Helper to create test files programmatically if canvas is not available
function createTestImageBuffer(): Buffer {
  // Simple 1x1 JPEG header + data (smallest valid JPEG)
  const jpegHeader = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
    0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
    0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
    0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20,
    0x24, 0x2e, 0x27, 0x20, 0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29,
    0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32,
    0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xd9
  ]);
  return jpegHeader;
}
