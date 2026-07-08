import multer from "multer";
import path from "path";
import { ALLOWED_FILE_TYPES, FILE_SIZE_LIMITS } from "../services/s3.service";

// Use memory storage for S3 uploads (files stored in memory as Buffer)
const storage = multer.memoryStorage();

const fileFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  // Check if file type is allowed
  const isImageAllowed = ALLOWED_FILE_TYPES.images.includes(file.mimetype as any);
  const isDocumentAllowed = ALLOWED_FILE_TYPES.documents.includes(file.mimetype as any);

  if (isImageAllowed || isDocumentAllowed) {
    cb(null, true);
  } else {
    cb(new Error("File type not allowed. Only images (JPEG, PNG, WebP, GIF) and documents (PDF, DOC, DOCX, XLS, XLSX) are supported."));
  }
};

// Image upload middleware
export const uploadImage = multer({
  storage,
  limits: { fileSize: FILE_SIZE_LIMITS.image },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_FILE_TYPES.images.includes(file.mimetype as any)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});

// Document upload middleware
export const uploadDocument = multer({
  storage,
  limits: { fileSize: FILE_SIZE_LIMITS.document },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_FILE_TYPES.documents.includes(file.mimetype as any)) {
      cb(null, true);
    } else {
      cb(new Error("Only document files are allowed"));
    }
  },
});

// General upload middleware (images and documents)
export const upload = multer({
  storage,
  limits: { fileSize: FILE_SIZE_LIMITS.document }, // Use larger limit
  fileFilter,
});

// Multiple files upload
export const uploadMultiple = (fieldName: string, maxCount: number = 10) => {
  return upload.array(fieldName, maxCount);
};

// Multiple fields upload
export const uploadFields = (fields: Array<{ name: string; maxCount: number }>) => {
  return upload.fields(fields);
};
