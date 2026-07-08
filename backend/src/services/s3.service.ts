import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  CopyObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import path from "path";
import crypto from "crypto";

// Configuration from environment variables
const s3Config = {
  region: process.env.AWS_REGION || "ap-south-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
  },
};

const bucketName = process.env.AWS_S3_BUCKET || "apnademand-uploads";

// Initialize S3 Client
const s3Client = new S3Client(s3Config);

/**
 * Server-side (at-rest) encryption settings for objects written to S3
 * (Task 78.2). Resolved once from the environment:
 *   - S3_SERVER_SIDE_ENCRYPTION = "AES256" (default) | "aws:kms" | "" (off)
 *   - S3_KMS_KEY_ID             = KMS key id/ARN (only used with "aws:kms")
 *
 * `serverSideEncryptionParams()` returns the partial PutObject/CopyObject input
 * carrying the encryption headers, or an empty object when explicitly disabled
 * (in which case the bucket's default encryption, if any, still applies). This
 * keeps every write path encrypted-at-rest by default with zero extra setup.
 */
const S3_SSE = (process.env.S3_SERVER_SIDE_ENCRYPTION ?? "AES256").trim() as
  | "AES256"
  | "aws:kms"
  | "";
const S3_KMS_KEY_ID = process.env.S3_KMS_KEY_ID || "";

function serverSideEncryptionParams(): {
  ServerSideEncryption?: "AES256" | "aws:kms";
  SSEKMSKeyId?: string;
} {
  if (S3_SSE === "aws:kms") {
    return {
      ServerSideEncryption: "aws:kms",
      ...(S3_KMS_KEY_ID ? { SSEKMSKeyId: S3_KMS_KEY_ID } : {}),
    };
  }
  if (S3_SSE === "AES256") {
    return { ServerSideEncryption: "AES256" };
  }
  return {};
}

// Allowed file types
export const ALLOWED_FILE_TYPES = {
  images: ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"],
  documents: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
} as const;

// File size limits (in bytes)
export const FILE_SIZE_LIMITS = {
  image: 10 * 1024 * 1024, // 10MB
  document: 20 * 1024 * 1024, // 20MB
} as const;

// Thumbnail sizes
export const THUMBNAIL_SIZES = {
  small: { width: 150, height: 150 },
  medium: { width: 300, height: 300 },
  large: { width: 600, height: 600 },
} as const;

export interface UploadOptions {
  folder?: string;
  generateThumbnails?: boolean;
  thumbnailSizes?: Array<keyof typeof THUMBNAIL_SIZES>;
  makePublic?: boolean;
  contentType?: string;
}

export interface UploadResult {
  key: string;
  url: string;
  thumbnails?: Record<string, { key: string; url: string }>;
  size: number;
  mimeType: string;
}

export interface ThumbnailResult {
  key: string;
  url: string;
}

/**
 * Generate a unique file key with folder structure
 */
function generateFileKey(
  originalName: string,
  folder: string = "general"
): string {
  const ext = path.extname(originalName);
  const timestamp = Date.now();
  const randomString = crypto.randomBytes(8).toString("hex");
  const sanitizedName = path.basename(originalName, ext).replace(/[^a-zA-Z0-9]/g, "-");
  
  return `${folder}/${timestamp}-${randomString}-${sanitizedName}${ext}`;
}

/**
 * Check if file type is allowed
 */
export function isFileTypeAllowed(
  mimeType: string,
  category: "images" | "documents"
): boolean {
  return (ALLOWED_FILE_TYPES[category] as readonly string[]).includes(mimeType);
}

/**
 * Check if file is an image
 */
export function isImage(mimeType: string): boolean {
  return ALLOWED_FILE_TYPES.images.includes(mimeType as any);
}

/**
 * Upload a file to S3
 */
export async function uploadFile(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
  options: UploadOptions = {}
): Promise<UploadResult> {
  const {
    folder = "general",
    generateThumbnails = false,
    thumbnailSizes = ["small", "medium"],
    makePublic = false,
  } = options;

  // Generate unique key
  const key = generateFileKey(originalName, folder);

  // Optimize image if it's an image file
  let uploadBuffer = buffer;
  if (isImage(mimeType)) {
    uploadBuffer = await optimizeImage(buffer);
  }

  // Upload main file
  const uploadCommand = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: uploadBuffer,
    ContentType: mimeType,
    ACL: makePublic ? "public-read" : "private",
    // Encrypt object at rest (SSE-S3 / SSE-KMS) — Task 78.2.
    ...serverSideEncryptionParams(),
    Metadata: {
      originalName,
      uploadDate: new Date().toISOString(),
    },
  });

  await s3Client.send(uploadCommand);

  const result: UploadResult = {
    key,
    url: await getFileUrl(key, makePublic),
    size: uploadBuffer.length,
    mimeType,
  };

  // Generate thumbnails for images
  if (isImage(mimeType) && generateThumbnails) {
    const thumbnails: Record<string, ThumbnailResult> = {};

    for (const size of thumbnailSizes) {
      const thumbnail = await generateThumbnail(buffer, key, size, makePublic);
      thumbnails[size] = thumbnail;
    }

    result.thumbnails = thumbnails;
  }

  return result;
}

/**
 * Optimize image using sharp
 */
async function optimizeImage(buffer: Buffer): Promise<Buffer> {
  try {
    const image = sharp(buffer);
    const metadata = await image.metadata();

    // Resize if image is too large (max 2048px on longest side)
    let processedImage = image;
    if (metadata.width && metadata.height) {
      const maxDimension = Math.max(metadata.width, metadata.height);
      if (maxDimension > 2048) {
        processedImage = image.resize(2048, 2048, {
          fit: "inside",
          withoutEnlargement: true,
        });
      }
    }

    // Convert to WebP for better compression (except for PNG with transparency)
    if (metadata.format === "png" && metadata.hasAlpha) {
      return await processedImage.png({ quality: 80 }).toBuffer();
    } else {
      return await processedImage
        .webp({ quality: 85 })
        .toBuffer();
    }
  } catch (error) {
    // If optimization fails, return original buffer
    console.error("Image optimization failed:", error);
    return buffer;
  }
}

/**
 * Generate thumbnail for an image
 */
async function generateThumbnail(
  buffer: Buffer,
  originalKey: string,
  size: keyof typeof THUMBNAIL_SIZES,
  makePublic: boolean = false
): Promise<ThumbnailResult> {
  const dimensions = THUMBNAIL_SIZES[size];
  
  // Generate thumbnail buffer
  const thumbnailBuffer = await sharp(buffer)
    .resize(dimensions.width, dimensions.height, {
      fit: "cover",
      position: "center",
    })
    .webp({ quality: 80 })
    .toBuffer();

  // Generate thumbnail key
  const ext = path.extname(originalKey);
  const baseName = originalKey.replace(ext, "");
  const thumbnailKey = `${baseName}-thumb-${size}.webp`;

  // Upload thumbnail
  const uploadCommand = new PutObjectCommand({
    Bucket: bucketName,
    Key: thumbnailKey,
    Body: thumbnailBuffer,
    ContentType: "image/webp",
    ACL: makePublic ? "public-read" : "private",
    // Encrypt object at rest (SSE-S3 / SSE-KMS) — Task 78.2.
    ...serverSideEncryptionParams(),
    Metadata: {
      thumbnailSize: size,
      originalKey,
    },
  });

  await s3Client.send(uploadCommand);

  return {
    key: thumbnailKey,
    url: await getFileUrl(thumbnailKey, makePublic),
  };
}

/**
 * Get file URL (public or signed)
 */
async function getFileUrl(key: string, isPublic: boolean = false): Promise<string> {
  if (isPublic) {
    return `https://${bucketName}.s3.${s3Config.region}.amazonaws.com/${key}`;
  }

  // Generate signed URL for private files (valid for 1 hour)
  return await generateSignedUrl(key, 3600);
}

/**
 * Generate signed URL for secure file access
 */
export async function generateSignedUrl(
  key: string,
  expiresIn: number = 3600
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  return await getSignedUrl(s3Client, command, { expiresIn });
}

/**
 * Generate signed URL for uploading directly from browser
 */
export async function generatePresignedUploadUrl(
  fileName: string,
  mimeType: string,
  folder: string = "general",
  expiresIn: number = 3600
): Promise<{ key: string; url: string }> {
  const key = generateFileKey(fileName, folder);

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    ContentType: mimeType,
    // Encrypt object at rest (SSE-S3 / SSE-KMS) — Task 78.2. The browser must
    // echo the matching encryption header(s) when PUTting to this URL; see
    // `presignedUploadHeaders()` for the headers the client should send.
    ...serverSideEncryptionParams(),
  });

  const url = await getSignedUrl(s3Client, command, { expiresIn });

  return { key, url };
}

/**
 * Headers a browser must include when uploading directly via a presigned URL,
 * so the request matches the signed at-rest encryption parameters. Returns an
 * empty object when explicit SSE is disabled.
 */
export function presignedUploadHeaders(): Record<string, string> {
  const sse = serverSideEncryptionParams();
  const headers: Record<string, string> = {};
  if (sse.ServerSideEncryption) {
    headers["x-amz-server-side-encryption"] = sse.ServerSideEncryption;
  }
  if (sse.SSEKMSKeyId) {
    headers["x-amz-server-side-encryption-aws-kms-key-id"] = sse.SSEKMSKeyId;
  }
  return headers;
}

/**
 * Delete a file from S3
 */
export async function deleteFile(key: string): Promise<void> {
  const deleteCommand = new DeleteObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  await s3Client.send(deleteCommand);
}

/**
 * Delete multiple files from S3
 */
export async function deleteFiles(keys: string[]): Promise<void> {
  const deletePromises = keys.map((key) => deleteFile(key));
  await Promise.all(deletePromises);
}

/**
 * Check if file exists in S3
 */
export async function fileExists(key: string): Promise<boolean> {
  try {
    const headCommand = new HeadObjectCommand({
      Bucket: bucketName,
      Key: key,
    });

    await s3Client.send(headCommand);
    return true;
  } catch (error: any) {
    if (error.name === "NotFound") {
      return false;
    }
    throw error;
  }
}

/**
 * Get file metadata
 */
export async function getFileMetadata(key: string): Promise<{
  size: number;
  contentType: string;
  lastModified: Date;
  metadata?: Record<string, string>;
}> {
  const headCommand = new HeadObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  const response = await s3Client.send(headCommand);

  return {
    size: response.ContentLength || 0,
    contentType: response.ContentType || "application/octet-stream",
    lastModified: response.LastModified || new Date(),
    metadata: response.Metadata,
  };
}

/**
 * Copy file within S3
 */
export async function copyFile(
  sourceKey: string,
  destinationKey: string
): Promise<void> {
  const copyCommand = new CopyObjectCommand({
    Bucket: bucketName,
    CopySource: `${bucketName}/${sourceKey}`,
    Key: destinationKey,
    // Re-encrypt the copied object at rest (SSE-S3 / SSE-KMS) — Task 78.2.
    ...serverSideEncryptionParams(),
  });

  await s3Client.send(copyCommand);
}

/**
 * Move file within S3 (copy then delete)
 */
export async function moveFile(
  sourceKey: string,
  destinationKey: string
): Promise<void> {
  await copyFile(sourceKey, destinationKey);
  await deleteFile(sourceKey);
}

/**
 * Upload multiple files
 */
export async function uploadMultipleFiles(
  files: Array<{ buffer: Buffer; originalName: string; mimeType: string }>,
  options: UploadOptions = {}
): Promise<UploadResult[]> {
  const uploadPromises = files.map((file) =>
    uploadFile(file.buffer, file.originalName, file.mimeType, options)
  );

  return await Promise.all(uploadPromises);
}

/**
 * Validate file before upload
 */
export function validateFile(
  mimeType: string,
  size: number,
  category: "images" | "documents"
): { valid: boolean; error?: string } {
  // Check file type
  if (!isFileTypeAllowed(mimeType, category)) {
    return {
      valid: false,
      error: `File type ${mimeType} is not allowed for ${category}`,
    };
  }

  // Check file size
  const sizeLimit =
    category === "images" ? FILE_SIZE_LIMITS.image : FILE_SIZE_LIMITS.document;
  
  if (size > sizeLimit) {
    return {
      valid: false,
      error: `File size exceeds limit of ${sizeLimit / (1024 * 1024)}MB`,
    };
  }

  return { valid: true };
}

/**
 * Get CORS configuration for S3 bucket
 */
export function getCORSConfiguration() {
  return {
    CORSRules: [
      {
        AllowedOrigins: [
          process.env.FRONTEND_URL || "http://localhost:5173",
          process.env.VENDOR_URL || "http://localhost:5174",
          process.env.ADMIN_URL || "http://localhost:5175",
        ],
        AllowedMethods: ["GET", "PUT", "POST", "DELETE", "HEAD"],
        AllowedHeaders: ["*"],
        ExposeHeaders: ["ETag"],
        MaxAgeSeconds: 3600,
      },
    ],
  };
}

export default {
  uploadFile,
  uploadMultipleFiles,
  deleteFile,
  deleteFiles,
  generateSignedUrl,
  generatePresignedUploadUrl,
  presignedUploadHeaders,
  fileExists,
  getFileMetadata,
  copyFile,
  moveFile,
  validateFile,
  isFileTypeAllowed,
  isImage,
  getCORSConfiguration,
};
