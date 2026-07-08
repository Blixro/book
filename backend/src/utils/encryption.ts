/**
 * ============================================================================
 * FIELD-LEVEL ENCRYPTION  (Task 78.2 — Data encryption at rest)
 * ============================================================================
 *
 * Provides authenticated symmetric encryption for sensitive fields that are
 * persisted to the database (e.g. vendor PAN numbers, bank account numbers).
 * Uses AES-256-GCM (confidentiality + integrity) from Node's built-in `crypto`
 * module — no external dependencies.
 *
 * KEY MANAGEMENT
 *   The key is read from `config.security.encryptionKey` (env
 *   `FIELD_ENCRYPTION_KEY`). It accepts either:
 *     - a 64-char hex string (32 bytes), or
 *     - a base64 string decoding to 32 bytes, or
 *     - any other string, which is normalized to 32 bytes via SHA-256.
 *
 * GRACEFUL DEGRADATION
 *   When NO key is configured the helpers become a documented PASS-THROUGH:
 *   `encryptField` returns the plaintext unchanged and `decryptField` returns
 *   the stored value unchanged. This lets the app boot in local/dev without a
 *   key while making encryption a single-env-var opt-in. In production a key
 *   MUST be configured (see `assertEncryptionConfigured`).
 *
 * ENCODING
 *   Ciphertext is stored as a self-describing string:
 *     "enc:v1:<ivB64>:<tagB64>:<cipherB64>"
 *   The `enc:v1:` prefix lets `decryptField` detect already-encrypted values
 *   and lets `isEncrypted` / migrations reason about state. Plaintext values
 *   (no prefix) are returned as-is by `decryptField`, so the system tolerates a
 *   mix of encrypted and legacy-plaintext rows during rollout.
 * ============================================================================
 */

import crypto from "crypto";
import { config } from "../config";
import { logger } from "./logger";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96-bit nonce recommended for GCM
const PREFIX = "enc:v1:";

/** Cached derived key (32 bytes) or null when encryption is disabled. */
let cachedKey: Buffer | null | undefined;

/**
 * Resolve and cache the 32-byte AES key from configuration. Returns null when
 * no key is configured (encryption disabled).
 */
function getKey(): Buffer | null {
  if (cachedKey !== undefined) return cachedKey;

  const raw = config.security.encryptionKey?.trim();
  if (!raw) {
    cachedKey = null;
    return cachedKey;
  }

  // Try hex (64 chars => 32 bytes).
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    cachedKey = Buffer.from(raw, "hex");
    return cachedKey;
  }

  // Try base64 decoding to exactly 32 bytes.
  try {
    const b64 = Buffer.from(raw, "base64");
    if (b64.length === 32) {
      cachedKey = b64;
      return cachedKey;
    }
  } catch {
    /* fall through to hash derivation */
  }

  // Fallback: derive a stable 32-byte key from an arbitrary passphrase.
  cachedKey = crypto.createHash("sha256").update(raw).digest();
  return cachedKey;
}

/** Whether field-level encryption is active (a key is configured). */
export function isEncryptionEnabled(): boolean {
  return getKey() !== null;
}

/**
 * Throw if encryption is required but not configured. Call this during startup
 * in production to fail fast rather than silently storing plaintext.
 */
export function assertEncryptionConfigured(): void {
  if (config.nodeEnv === "production" && !isEncryptionEnabled()) {
    throw new Error(
      "FIELD_ENCRYPTION_KEY must be set in production for at-rest encryption of sensitive fields."
    );
  }
}

/** Whether a stored value is in the encrypted envelope format. */
export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

/**
 * Encrypt a plaintext string into the self-describing envelope format.
 * Returns the plaintext unchanged when encryption is disabled, and returns the
 * input unchanged if it is already encrypted (idempotent).
 */
export function encryptField(plaintext: string | null | undefined): string | null {
  if (plaintext === null || plaintext === undefined) return null;
  if (plaintext === "") return "";
  if (isEncrypted(plaintext)) return plaintext;

  const key = getKey();
  if (!key) return plaintext; // disabled => pass-through

  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${PREFIX}${iv.toString("base64")}:${tag.toString(
      "base64"
    )}:${encrypted.toString("base64")}`;
  } catch (error) {
    logger.error("Field encryption failed", error);
    // Never persist plaintext silently when a key WAS configured: surface it.
    throw new Error("Failed to encrypt sensitive field");
  }
}

/**
 * Decrypt an envelope-format value back to plaintext. Values that are not in
 * the encrypted format (legacy plaintext) are returned unchanged so mixed data
 * is tolerated during rollout. Returns null/empty unchanged.
 */
export function decryptField(stored: string | null | undefined): string | null {
  if (stored === null || stored === undefined) return null;
  if (stored === "") return "";
  if (!isEncrypted(stored)) return stored; // legacy plaintext

  const key = getKey();
  if (!key) {
    // Cannot decrypt without a key; return as-is rather than throwing so reads
    // don't crash, but warn loudly.
    logger.warn("Encountered encrypted field but no encryption key configured");
    return stored;
  }

  try {
    const body = stored.slice(PREFIX.length);
    const [ivB64, tagB64, dataB64] = body.split(":");
    const iv = Buffer.from(ivB64, "base64");
    const tag = Buffer.from(tagB64, "base64");
    const data = Buffer.from(dataB64, "base64");

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(data),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch (error) {
    logger.error("Field decryption failed", error);
    throw new Error("Failed to decrypt sensitive field");
  }
}

/**
 * Mask a sensitive value for display/logging, revealing only the last
 * `visible` characters (e.g. "******1234"). Operates on the PLAINTEXT value.
 */
export function maskSensitive(
  value: string | null | undefined,
  visible: number = 4
): string {
  if (!value) return "";
  const plain = isEncrypted(value) ? "" : value;
  if (!plain) return "****";
  if (plain.length <= visible) return "*".repeat(plain.length);
  return "*".repeat(plain.length - visible) + plain.slice(-visible);
}
