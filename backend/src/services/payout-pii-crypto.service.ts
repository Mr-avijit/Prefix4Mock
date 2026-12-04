// backend/src/services/payout-pii-crypto.service.ts
import crypto from "crypto";
import { config } from "../config/env";
import { PAYOUT_ERROR_CODES, PartnerPayoutDomainError } from "../validators/partner-payout.schema";

export interface PayoutPiiCryptoConfigInput {
  encryptionKey?: string;
  encryptionKeyRing?: Record<string, string>;
  currentKeyVersion?: number | string;
  hmacKey?: string;
  nodeEnv?: string;
  peerSecrets?: Record<string, string | undefined>;
}

export interface ValidatedPayoutPiiCryptoKeys {
  currentKeyVersion: number;
  encryptionKeys: Map<number, Buffer>;
  hmacKey: Buffer;
}

export interface EncryptedPayoutFieldContext {
  partnerId: string;
  fieldName: "account_number" | "upi_id" | "pan";
  keyVersion?: number;
}

const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const POSITIVE_INT_STRING_REGEX = /^[1-9]\d*$/;
const ZERO_KEY_BUFFER = Buffer.alloc(32, 0);

function parseStrictPositiveVersion(raw: number | string | undefined, label: string): number {
  if (raw === undefined) {
    return 1;
  }
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < 1) {
      throw new PartnerPayoutDomainError(
        `${label} must be a positive integer.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
    return raw;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!POSITIVE_INT_STRING_REGEX.test(trimmed)) {
      throw new PartnerPayoutDomainError(
        `${label} must be a canonical positive integer string.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      throw new PartnerPayoutDomainError(
        `${label} exceeds safe integer bounds.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
    return parsed;
  }
  throw new PartnerPayoutDomainError(
    `${label} has unsupported version type.`,
    503,
    PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
  );
}

function parseKeyMaterial(raw: string | undefined, label: string): Buffer {
  if (!raw || !raw.trim()) {
    throw new PartnerPayoutDomainError(
      `${label} is not provisioned.`,
      503,
      PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  }

  const trimmed = raw.trim();
  if (/\s/.test(trimmed)) {
    throw new PartnerPayoutDomainError(
      `${label} must not contain internal whitespace.`,
      503,
      PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  }

  // Reject trivial single-character repeated secrets (e.g., "0000...0000")
  if (new Set(trimmed).size < 4) {
    throw new PartnerPayoutDomainError(
      `${label} fails minimum entropy complexity check.`,
      503,
      PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  }

  // 64-character strings are treated strictly as hex-encoded 256-bit keys unless
  // clearly marked otherwise: reject invalid hex characters at length 64.
  if (trimmed.length === 64) {
    if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      throw new PartnerPayoutDomainError(
        `${label} 64-character key must contain valid hexadecimal characters.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
    const decoded = Buffer.from(trimmed, "hex");
    if (decoded.length !== 32 || crypto.timingSafeEqual(decoded, ZERO_KEY_BUFFER)) {
      throw new PartnerPayoutDomainError(
        `${label} hex string must decode to a non-zero 32-byte key.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
    return decoded;
  }

  if (trimmed.length < 32) {
    throw new PartnerPayoutDomainError(
      `${label} must provide at least 32 characters or a 64-character hex string.`,
      503,
      PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  }

  return crypto.createHash("sha256").update(trimmed, "utf8").digest();
}

function normalizePeerSecretBuffer(peerRaw: string): Buffer {
  const trimmed = peerRaw.trim();
  return /^[0-9a-fA-F]{64}$/.test(trimmed)
    ? Buffer.from(trimmed, "hex")
    : crypto.createHash("sha256").update(trimmed, "utf8").digest();
}

/**
 * Deterministically loads payout PII cryptographic configuration from environment variables
 * without printing, logging, or synthesizing fallback secrets.
 */
export function loadPayoutPiiCryptoConfigFromEnv(
  env: Record<string, string | undefined> = process.env
): PayoutPiiCryptoConfigInput {
  const currentKeyVersion =
    env.PAYOUT_PII_KEY_VERSION !== undefined
      ? parseStrictPositiveVersion(env.PAYOUT_PII_KEY_VERSION, "PAYOUT_PII_KEY_VERSION")
      : 1;

  const encryptionKeyRing: Record<string, string> = {};
  const seenVersions = new Set<number>();

  for (const [envName, envVal] of Object.entries(env)) {
    if (!envName.startsWith("PAYOUT_PII_ENCRYPTION_KEY_V")) continue;
    const suffix = envName.slice("PAYOUT_PII_ENCRYPTION_KEY_V".length);
    if (!POSITIVE_INT_STRING_REGEX.test(suffix)) {
      throw new PartnerPayoutDomainError(
        `Malformed versioned key environment variable name '${envName}'.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
    const ver = parseStrictPositiveVersion(suffix, envName);
    if (seenVersions.has(ver)) {
      throw new PartnerPayoutDomainError(
        `Duplicate encryption key version v${ver} detected.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
    if (!envVal || !envVal.trim()) {
      throw new PartnerPayoutDomainError(
        `${envName} is declared but empty.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
    seenVersions.add(ver);
    encryptionKeyRing[String(ver)] = envVal;
  }

  return {
    encryptionKey: env.PAYOUT_PII_ENCRYPTION_KEY,
    encryptionKeyRing: Object.keys(encryptionKeyRing).length > 0 ? encryptionKeyRing : undefined,
    currentKeyVersion,
    hmacKey: env.PAYOUT_PII_HMAC_KEY,
    nodeEnv: env.NODE_ENV || config.NODE_ENV,
    peerSecrets: {
      JWT_ACCESS_SECRET: config.JWT_ACCESS_SECRET,
      JWT_REFRESH_PEPPER: config.JWT_REFRESH_PEPPER,
      APP_SESSION_SECRET: config.APP_SESSION_SECRET,
      OTP_HMAC_SECRET: config.OTP_HMAC_SECRET,
      QUIZ_KEY_HMAC_SECRET: config.QUIZ_KEY_HMAC_SECRET,
      QUIZ_KEY_ENCRYPTION_SECRET: config.QUIZ_KEY_ENCRYPTION_SECRET,
    },
  };
}

/**
 * Validates payout PII crypto secrets without inventing defaults or logging secret values.
 * Checks key presence, minimum strength, version selection, encryption!=HMAC separation,
 * keyring-wide uniqueness, active key presence without downgrade fallback, and peer-secret isolation.
 */
export function validatePayoutPiiCryptoConfig(
  input?: PayoutPiiCryptoConfigInput
): ValidatedPayoutPiiCryptoKeys {
  const effectiveInput = input ?? loadPayoutPiiCryptoConfigFromEnv(process.env);
  const version = parseStrictPositiveVersion(effectiveInput.currentKeyVersion, "PAYOUT_PII_KEY_VERSION");

  const hmacBuf = parseKeyMaterial(effectiveInput.hmacKey, "PAYOUT_PII_HMAC_KEY");
  const encryptionKeys = new Map<number, Buffer>();

  if (effectiveInput.encryptionKeyRing) {
    for (const [verStr, keyVal] of Object.entries(effectiveInput.encryptionKeyRing)) {
      if (!POSITIVE_INT_STRING_REGEX.test(verStr)) {
        throw new PartnerPayoutDomainError(
          `Invalid encryption keyring version '${verStr}'.`,
          503,
          PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
        );
      }
      const v = parseStrictPositiveVersion(verStr, `PAYOUT_PII_ENCRYPTION_KEY_V${verStr}`);
      if (encryptionKeys.has(v)) {
        throw new PartnerPayoutDomainError(
          `Duplicate encryption key version v${v} in keyring.`,
          503,
          PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
        );
      }
      const buf = parseKeyMaterial(keyVal, `PAYOUT_PII_ENCRYPTION_KEY_V${v}`);
      encryptionKeys.set(v, buf);
    }
  }

  const hasLegacyPrimary = Boolean(effectiveInput.encryptionKey && effectiveInput.encryptionKey.trim());
  if (hasLegacyPrimary) {
    const legacyBuf = parseKeyMaterial(effectiveInput.encryptionKey, "PAYOUT_PII_ENCRYPTION_KEY");
    const existingForActive = encryptionKeys.get(version);

    if (existingForActive) {
      if (!crypto.timingSafeEqual(legacyBuf, existingForActive)) {
        throw new PartnerPayoutDomainError(
          `Conflicting encryption keys configured for active version v${version}.`,
          503,
          PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
        );
      }
    } else if (version === 1 && encryptionKeys.size === 0) {
      encryptionKeys.set(1, legacyBuf);
    } else {
      throw new PartnerPayoutDomainError(
        `Active key version v${version} requires explicit PAYOUT_PII_ENCRYPTION_KEY_V${version} without fallback.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
  } else if (effectiveInput.encryptionKey !== undefined && encryptionKeys.size === 0) {
    // Explicit empty string encryptionKey with no keyring entry triggers standard unprovisioned error
    parseKeyMaterial(effectiveInput.encryptionKey, "PAYOUT_PII_ENCRYPTION_KEY");
  }

  const primaryEncBuf = encryptionKeys.get(version);
  if (!primaryEncBuf) {
    throw new PartnerPayoutDomainError(
      encryptionKeys.size === 0
        ? "PAYOUT_PII_ENCRYPTION_KEY is not provisioned."
        : `Active encryption key version v${version} is missing from keyring.`,
      503,
      PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  }

  // Enforce every keyring entry is independent from HMAC, all peer secrets, and every other version
  const normalizedPeers: Array<[string, Buffer]> = [];
  if (effectiveInput.peerSecrets) {
    for (const [peerName, peerRaw] of Object.entries(effectiveInput.peerSecrets)) {
      if (!peerRaw || !peerRaw.trim()) continue;
      normalizedPeers.push([peerName, normalizePeerSecretBuffer(peerRaw)]);
    }
  }

  const versionEntries = Array.from(encryptionKeys.entries());
  for (let i = 0; i < versionEntries.length; i++) {
    const [verA, bufA] = versionEntries[i];

    if (crypto.timingSafeEqual(bufA, hmacBuf)) {
      throw new PartnerPayoutDomainError(
        `PAYOUT_PII_ENCRYPTION_KEY_V${verA} and PAYOUT_PII_HMAC_KEY must be independent distinct keys.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }

    for (const [peerName, peerBuf] of normalizedPeers) {
      if (crypto.timingSafeEqual(bufA, peerBuf) || crypto.timingSafeEqual(hmacBuf, peerBuf)) {
        throw new PartnerPayoutDomainError(
          `Payout PII keys must be isolated from ${peerName}.`,
          503,
          PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
        );
      }
    }

    for (let j = i + 1; j < versionEntries.length; j++) {
      const [verB, bufB] = versionEntries[j];
      if (crypto.timingSafeEqual(bufA, bufB)) {
        throw new PartnerPayoutDomainError(
          `Encryption key material reuse detected between key versions v${verA} and v${verB}.`,
          503,
          PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
        );
      }
    }
  }

  // Also check HMAC against peerSecrets when no encryption key triggered above
  for (const [peerName, peerBuf] of normalizedPeers) {
    if (crypto.timingSafeEqual(hmacBuf, peerBuf)) {
      throw new PartnerPayoutDomainError(
        `PAYOUT_PII_HMAC_KEY must be isolated from ${peerName}.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
  }

  return {
    currentKeyVersion: version,
    encryptionKeys,
    hmacKey: hmacBuf,
  };
}

/**
 * Dependency-Injected Cryptographic Service for Partner Payout PII.
 *
 * Cannot operate with placeholder secrets; callers without provisioned environment
 * secrets must supply validated test keys explicitly in isolated unit tests.
 */
export class PayoutPiiCryptoService {
  private readonly keys: ValidatedPayoutPiiCryptoKeys;

  constructor(configInput?: PayoutPiiCryptoConfigInput) {
    this.keys = validatePayoutPiiCryptoConfig(configInput);
  }

  public static fromEnv(env: Record<string, string | undefined> = process.env): PayoutPiiCryptoService {
    return new PayoutPiiCryptoService(loadPayoutPiiCryptoConfigFromEnv(env));
  }

  public getCurrentKeyVersion(): number {
    return this.keys.currentKeyVersion;
  }

  private buildAad(partnerId: string, keyVersion: number, fieldName: string): Buffer {
    if (!partnerId || !partnerId.trim()) {
      throw new PartnerPayoutDomainError(
        "Partner ID is required for AAD binding.",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }
    return Buffer.from(`${partnerId.trim()}:v${keyVersion}:${fieldName}`, "utf8");
  }

  /**
   * Encrypts sensitive PII string using AES-256-GCM with fresh 12-byte CSPRNG nonce
   * and AAD binding `(partnerId, keyVersion, fieldName)`.
   * Format: `<iv_hex>:<auth_tag_hex>:<ciphertext_hex>`
   */
  public encryptField(
    plaintext: string,
    ctx: EncryptedPayoutFieldContext
  ): { encryptedPayload: string; keyVersion: number } {
    if (!plaintext || typeof plaintext !== "string") {
      throw new PartnerPayoutDomainError(
        "Plaintext value must be a non-empty string.",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const version = ctx.keyVersion ?? this.keys.currentKeyVersion;
    const encKey = this.keys.encryptionKeys.get(version);
    if (!encKey) {
      throw new PartnerPayoutDomainError(
        `Requested encryption key version v${version} is not configured.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }

    const iv = crypto.randomBytes(IV_BYTES);
    const aad = this.buildAad(ctx.partnerId, version, ctx.fieldName);
    const cipher = crypto.createCipheriv("aes-256-gcm", encKey, iv);
    cipher.setAAD(aad);

    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      encryptedPayload: `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`,
      keyVersion: version,
    };
  }

  /**
   * Decrypts AES-256-GCM payload requiring exact match on key version, ciphertext,
   * 16-byte authentication tag, and partner/field AAD context.
   */
  public decryptField(encryptedPayload: string, ctx: EncryptedPayoutFieldContext): string {
    const parts = encryptedPayload.split(":");
    if (parts.length !== 3) {
      throw new PartnerPayoutDomainError(
        "Invalid encrypted PII payload format.",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const [ivHex, tagHex, ciphertextHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(tagHex, "hex");
    const ciphertext = Buffer.from(ciphertextHex, "hex");

    if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES || ciphertext.length === 0) {
      throw new PartnerPayoutDomainError(
        "Malformed encrypted PII parameters.",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const version = ctx.keyVersion ?? this.keys.currentKeyVersion;
    const encKey = this.keys.encryptionKeys.get(version);
    if (!encKey) {
      throw new PartnerPayoutDomainError(
        `Decryption key version v${version} is not configured.`,
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }

    const aad = this.buildAad(ctx.partnerId, version, ctx.fieldName);
    try {
      const decipher = crypto.createDecipheriv("aes-256-gcm", encKey, iv);
      decipher.setAuthTag(authTag);
      decipher.setAAD(aad);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return decrypted.toString("utf8");
    } catch {
      throw new PartnerPayoutDomainError(
        "Encrypted PII authentication failed.",
        403,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
  }

  /**
   * Produces a deterministic 64-char hex HMAC-SHA-256 lookup digest using the independent HMAC key.
   */
  public computeLookupHmac(normalizedInput: string): string {
    return crypto
      .createHmac("sha256", this.keys.hmacKey)
      .update(normalizedInput.trim().toUpperCase(), "utf8")
      .digest("hex");
  }
}
