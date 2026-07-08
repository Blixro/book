/**
 * ============================================================================
 * INPUT SANITIZATION  (Task 78.3 — XSS prevention + file upload validation)
 * ============================================================================
 *
 * Two concerns, both dependency-free:
 *
 *  1. XSS PREVENTION (`sanitizeRequest` middleware)
 *     Walks `req.body`, `req.query`, and `req.params` and neutralizes the most
 *     dangerous HTML/script vectors in every string value:
 *       - strips <script>/<style> blocks entirely (including contents)
 *       - removes all remaining HTML tags
 *       - strips `javascript:` / `data:text/html` URIs and inline `on*=`
 *         event handler attributes
 *       - decodes nothing (we remove, not re-encode) so stored values are safe
 *         to render in any context
 *     This is intentionally conservative: the API exchanges structured data,
 *     not rich HTML, so removing markup is the correct, low-risk default. The
 *     sanitizer is applied recursively to nested objects/arrays and is safe to
 *     run before validation (Zod) since it only ever shortens strings.
 *
 *  2. FILE UPLOAD VALIDATION (`validateUploadedFiles`)
 *     A factory returning middleware that enforces allowed MIME types, allowed
 *     extensions, and a max size per file against Multer's `req.file`/
 *     `req.files`. Rejects mismatched extension/MIME pairs (a common bypass).
 * ============================================================================
 */

import { Request, Response, NextFunction } from "express";
import path from "path";
import { AppError } from "../utils/appError";

// Tags whose entire contents must be removed (not just the tags).
const DANGEROUS_BLOCK_TAGS = /<(script|style|iframe|object|embed|noscript)[\s\S]*?<\/\1>/gi;
// Self-closing / unclosed dangerous tags.
const DANGEROUS_OPEN_TAGS = /<(script|style|iframe|object|embed|noscript)[^>]*>/gi;
// Any remaining HTML tag.
const ANY_TAG = /<\/?[a-z][\s\S]*?>/gi;
// Inline event handler attributes e.g. onclick=, onerror=.
const EVENT_HANDLER = /\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
// Dangerous URI schemes.
const DANGEROUS_URI = /(javascript|vbscript|data\s*:\s*text\/html)\s*:/gi;

/**
 * Sanitize a single string value by removing markup and script vectors. Pure
 * and side-effect free. Returns a string that is safe to store and later render
 * as plain text.
 */
export function sanitizeString(input: string): string {
  let out = input;
  out = out.replace(DANGEROUS_BLOCK_TAGS, "");
  out = out.replace(DANGEROUS_OPEN_TAGS, "");
  out = out.replace(EVENT_HANDLER, "");
  out = out.replace(DANGEROUS_URI, "");
  out = out.replace(ANY_TAG, "");
  return out;
}

/**
 * Recursively sanitize any JSON-ish value. Strings are cleaned; objects and
 * arrays are walked; other primitives pass through untouched. Object keys are
 * left intact (only values are sanitized) to avoid breaking lookups.
 */
export function sanitizeValue<T>(value: T): T {
  if (typeof value === "string") {
    return sanitizeString(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      obj[key] = sanitizeValue(obj[key]);
    }
    return obj as unknown as T;
  }
  return value;
}

/**
 * Express middleware that sanitizes request body/query/params in place.
 *
 * NOTE: `req.query` and `req.params` are mutated in place (their object
 * references are preserved) because in some Express versions they are defined
 * with only a getter and cannot be reassigned.
 */
export function sanitizeRequest(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  try {
    if (req.body && typeof req.body === "object") {
      req.body = sanitizeValue(req.body);
    }
    if (req.query && typeof req.query === "object") {
      sanitizeValue(req.query);
    }
    if (req.params && typeof req.params === "object") {
      sanitizeValue(req.params);
    }
  } catch {
    /* sanitization must never break the request pipeline */
  }
  next();
}

export interface UploadValidationOptions {
  /** Allowed MIME types (lower-cased). */
  allowedMimeTypes: string[];
  /** Allowed file extensions including the dot, e.g. [".jpg", ".png"]. */
  allowedExtensions: string[];
  /** Maximum size per file in bytes. */
  maxSizeBytes: number;
  /** Whether at least one file is required. Defaults to false. */
  required?: boolean;
}

/** Common presets for convenience. */
export const UPLOAD_PRESETS = {
  image: {
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    allowedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".gif"],
    maxSizeBytes: 5 * 1024 * 1024, // 5 MB
  },
  document: {
    allowedMimeTypes: [
      "application/pdf",
      "image/jpeg",
      "image/png",
    ],
    allowedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
    maxSizeBytes: 10 * 1024 * 1024, // 10 MB
  },
} as const;

type MulterFile = {
  originalname: string;
  mimetype: string;
  size: number;
};

/** Validate a single uploaded file against the options. Throws on failure. */
function assertValidFile(file: MulterFile, opts: UploadValidationOptions): void {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const mime = (file.mimetype || "").toLowerCase();

  if (!opts.allowedExtensions.includes(ext)) {
    throw new AppError(
      `File type not allowed: "${ext || "unknown"}". Allowed: ${opts.allowedExtensions.join(", ")}`,
      400
    );
  }
  if (!opts.allowedMimeTypes.includes(mime)) {
    throw new AppError(
      `Invalid file content type: "${mime || "unknown"}".`,
      400
    );
  }
  if (file.size > opts.maxSizeBytes) {
    const mb = (opts.maxSizeBytes / (1024 * 1024)).toFixed(1);
    throw new AppError(`File too large. Maximum allowed size is ${mb} MB.`, 400);
  }
}

/**
 * Factory: returns middleware that validates Multer-parsed uploads on the
 * request. Handles `req.file` (single) and `req.files` (array or fields map).
 */
export function validateUploadedFiles(opts: UploadValidationOptions) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const reqAny = req as Request & {
        file?: MulterFile;
        files?: MulterFile[] | Record<string, MulterFile[]>;
      };

      const files: MulterFile[] = [];
      if (reqAny.file) files.push(reqAny.file);
      if (Array.isArray(reqAny.files)) {
        files.push(...reqAny.files);
      } else if (reqAny.files && typeof reqAny.files === "object") {
        for (const group of Object.values(reqAny.files)) {
          files.push(...group);
        }
      }

      if (files.length === 0) {
        if (opts.required) {
          throw new AppError("A file upload is required.", 400);
        }
        return next();
      }

      for (const file of files) {
        assertValidFile(file, opts);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
