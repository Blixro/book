import { Router, Response } from "express";
import { upload, uploadImage, uploadDocument, uploadMultiple } from "../middleware/upload";
import { authenticate, AuthRequest } from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";
import * as s3Service from "../services/s3.service";
import { AppError } from "../utils/appError";

const router = Router();

/**
 * Upload single file
 * POST /api/upload
 */
router.post(
  "/",
  authenticate,
  upload.single("file"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.file) {
      throw new AppError("No file uploaded", 400);
    }

    const { folder = "general", generateThumbnails = "false" } = req.body;

    // Determine file category
    const isImage = s3Service.isImage(req.file.mimetype);
    const category = isImage ? "images" : "documents";

    // Validate file
    const validation = s3Service.validateFile(
      req.file.mimetype,
      req.file.size,
      category
    );

    if (!validation.valid) {
      throw new AppError(validation.error || "Invalid file", 400);
    }

    // Upload to S3
    const result = await s3Service.uploadFile(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype,
      {
        folder,
        generateThumbnails: isImage && generateThumbnails === "true",
        thumbnailSizes: ["small", "medium"],
        makePublic: false,
      }
    );

    res.json({
      success: true,
      data: {
        key: result.key,
        url: result.url,
        thumbnails: result.thumbnails,
        size: result.size,
        mimeType: result.mimeType,
      },
    });
  })
);

/**
 * Upload multiple files
 * POST /api/upload/multiple
 */
router.post(
  "/multiple",
  authenticate,
  upload.array("files", 10),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const files = req.files as Express.Multer.File[];

    if (!files || files.length === 0) {
      throw new AppError("No files uploaded", 400);
    }

    const { folder = "general", generateThumbnails = "false" } = req.body;

    // Validate and upload all files
    const uploadPromises = files.map(async (file) => {
      const isImage = s3Service.isImage(file.mimetype);
      const category = isImage ? "images" : "documents";

      // Validate file
      const validation = s3Service.validateFile(
        file.mimetype,
        file.size,
        category
      );

      if (!validation.valid) {
        throw new AppError(
          `${file.originalname}: ${validation.error}`,
          400
        );
      }

      // Upload to S3
      return await s3Service.uploadFile(
        file.buffer,
        file.originalname,
        file.mimetype,
        {
          folder,
          generateThumbnails: isImage && generateThumbnails === "true",
          thumbnailSizes: ["small", "medium"],
          makePublic: false,
        }
      );
    });

    const results = await Promise.all(uploadPromises);

    res.json({
      success: true,
      data: results.map((result) => ({
        key: result.key,
        url: result.url,
        thumbnails: result.thumbnails,
        size: result.size,
        mimeType: result.mimeType,
      })),
    });
  })
);

/**
 * Upload image with automatic thumbnail generation
 * POST /api/upload/image
 */
router.post(
  "/image",
  authenticate,
  uploadImage.single("image"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.file) {
      throw new AppError("No image uploaded", 400);
    }

    const { folder = "images" } = req.body;

    // Upload image with thumbnails
    const result = await s3Service.uploadFile(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype,
      {
        folder,
        generateThumbnails: true,
        thumbnailSizes: ["small", "medium", "large"],
        makePublic: false,
      }
    );

    res.json({
      success: true,
      data: {
        key: result.key,
        url: result.url,
        thumbnails: result.thumbnails,
        size: result.size,
        mimeType: result.mimeType,
      },
    });
  })
);

/**
 * Upload document (PDF, DOC, etc.)
 * POST /api/upload/document
 */
router.post(
  "/document",
  authenticate,
  uploadDocument.single("document"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.file) {
      throw new AppError("No document uploaded", 400);
    }

    const { folder = "documents" } = req.body;

    // Upload document
    const result = await s3Service.uploadFile(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype,
      {
        folder,
        makePublic: false,
      }
    );

    res.json({
      success: true,
      data: {
        key: result.key,
        url: result.url,
        size: result.size,
        mimeType: result.mimeType,
      },
    });
  })
);

/**
 * Generate presigned URL for direct browser upload
 * POST /api/upload/presigned-url
 */
router.post(
  "/presigned-url",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { fileName, mimeType, folder = "general" } = req.body;

    if (!fileName || !mimeType) {
      throw new AppError("fileName and mimeType are required", 400);
    }

    // Determine category and validate
    const isImage = s3Service.isImage(mimeType);
    const category = isImage ? "images" : "documents";

    if (!s3Service.isFileTypeAllowed(mimeType, category)) {
      throw new AppError(`File type ${mimeType} is not allowed`, 400);
    }

    // Generate presigned URL
    const { key, url } = await s3Service.generatePresignedUploadUrl(
      fileName,
      mimeType,
      folder,
      3600 // 1 hour
    );

    res.json({
      success: true,
      data: {
        key,
        uploadUrl: url,
        expiresIn: 3600,
        // Headers the browser MUST send on the PUT so the upload matches the
        // signed at-rest encryption parameters (empty when SSE is disabled).
        requiredHeaders: s3Service.presignedUploadHeaders(),
      },
    });
  })
);

/**
 * Get signed URL for accessing a private file
 * GET /api/upload/signed-url/:key
 */
router.get(
  "/signed-url/:key(*)",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const key = String(req.params.key);

    if (!key) {
      throw new AppError("File key is required", 400);
    }

    // Check if file exists
    const exists = await s3Service.fileExists(key);
    if (!exists) {
      throw new AppError("File not found", 404);
    }

    // Generate signed URL (valid for 1 hour)
    const signedUrl = await s3Service.generateSignedUrl(key, 3600);

    res.json({
      success: true,
      data: {
        key,
        url: signedUrl,
        expiresIn: 3600,
      },
    });
  })
);

/**
 * Delete a file
 * DELETE /api/upload/:key
 */
router.delete(
  "/:key(*)",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const key = String(req.params.key);

    if (!key) {
      throw new AppError("File key is required", 400);
    }

    // Check if file exists
    const exists = await s3Service.fileExists(key);
    if (!exists) {
      throw new AppError("File not found", 404);
    }

    // Delete file
    await s3Service.deleteFile(key);

    res.json({
      success: true,
      message: "File deleted successfully",
    });
  })
);

/**
 * Get file metadata
 * GET /api/upload/metadata/:key
 */
router.get(
  "/metadata/:key(*)",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const key = String(req.params.key);

    if (!key) {
      throw new AppError("File key is required", 400);
    }

    // Get file metadata
    const metadata = await s3Service.getFileMetadata(key);

    res.json({
      success: true,
      data: {
        key,
        ...metadata,
      },
    });
  })
);

export default router;
