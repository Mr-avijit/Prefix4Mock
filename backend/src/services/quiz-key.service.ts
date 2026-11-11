import crypto from 'crypto';
import { prisma } from '../config/prisma';

const CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MAX_COLLISION_RETRIES = 5;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const MAX_IP_ATTEMPTS_PER_MINUTE = 20;

export class QuizKeyService {
  /**
   * Validates that both QUIZ_KEY_HMAC_SECRET and QUIZ_KEY_ENCRYPTION_SECRET are configured,
   * non-empty, independent, and meet cryptographic strength requirements.
   * Fails fast with a clear error if either secret is missing or invalid.
   */
  public static validateConfig(): void {
    const hmacSecret = process.env.QUIZ_KEY_HMAC_SECRET;
    const encSecret = process.env.QUIZ_KEY_ENCRYPTION_SECRET;

    if (!hmacSecret || !hmacSecret.trim()) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_HMAC_SECRET environment variable is missing. A 32-byte cryptographically secure secret is required.'
      );
    }

    if (!encSecret || !encSecret.trim()) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_ENCRYPTION_SECRET environment variable is missing. A 32-byte cryptographically secure secret is required.'
      );
    }

    const trimmedHmac = hmacSecret.trim();
    const trimmedEnc = encSecret.trim();

    if (trimmedHmac === trimmedEnc) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_HMAC_SECRET and QUIZ_KEY_ENCRYPTION_SECRET must be two distinct independent secrets.'
      );
    }

    if (trimmedHmac.length < 32) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_HMAC_SECRET must provide at least 32 characters of entropy.'
      );
    }

    if (/^[0-9a-fA-F]{64}$/.test(trimmedEnc)) {
      const decoded = Buffer.from(trimmedEnc, 'hex');
      if (decoded.length !== 32) {
        throw new Error(
          'QuizKeyService configuration error: QUIZ_KEY_ENCRYPTION_SECRET hex string must decode to exactly 32 bytes.'
        );
      }
    } else if (trimmedEnc.length < 32) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_ENCRYPTION_SECRET must be at least 32 characters or a 64-character hex string decoding to 32 bytes.'
      );
    }
  }

  private static getHmacSecret(): Buffer {
    const rawSecret = process.env.QUIZ_KEY_HMAC_SECRET;
    if (!rawSecret || !rawSecret.trim()) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_HMAC_SECRET is missing. Environment must be configured with a 32-byte secret.'
      );
    }
    const trimmed = rawSecret.trim();
    if (trimmed.length < 32) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_HMAC_SECRET must provide at least 32 characters of entropy.'
      );
    }
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }
    return crypto.createHash('sha256').update(trimmed, 'utf8').digest();
  }

  private static getEncryptionSecret(): Buffer {
    const rawSecret = process.env.QUIZ_KEY_ENCRYPTION_SECRET;
    if (!rawSecret || !rawSecret.trim()) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_ENCRYPTION_SECRET is missing. Environment must be configured with a 32-byte secret.'
      );
    }
    const trimmed = rawSecret.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      const decoded = Buffer.from(trimmed, 'hex');
      if (decoded.length !== 32) {
        throw new Error(
          'QuizKeyService configuration error: QUIZ_KEY_ENCRYPTION_SECRET hex string must decode to exactly 32 bytes.'
        );
      }
      return decoded;
    }
    if (trimmed.length < 32) {
      throw new Error(
        'QuizKeyService configuration error: QUIZ_KEY_ENCRYPTION_SECRET must be at least 32 characters or a 64-character hex string.'
      );
    }
    return crypto.createHash('sha256').update(trimmed, 'utf8').digest();
  }

  /**
   * Generates a 4-character uppercase alphanumeric key using cryptographically secure random integers.
   */
  public static generateCandidateKey(): string {
    let key = '';
    for (let i = 0; i < 4; i++) {
      const idx = crypto.randomInt(0, CHARSET.length);
      key += CHARSET[idx];
    }
    return key;
  }

  /**
   * Generates a keyed HMAC-SHA256 hash of the candidate key for constant-time lookup.
   */
  public static hashKey(key: string): string {
    const hmac = crypto.createHmac('sha256', this.getHmacSecret());
    return hmac.update(key.trim().toUpperCase()).digest('hex');
  }

  /**
   * Encrypts the candidate key using AES-256-GCM for secure storage at rest.
   * Format: iv_hex:auth_tag_hex:ciphertext_hex
   */
  public static encryptKey(key: string): string {
    const iv = crypto.randomBytes(12);
    const encKey = this.getEncryptionSecret();
    const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
    let ciphertext = cipher.update(key.trim().toUpperCase(), 'utf8', 'hex');
    ciphertext += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    return `${iv.toString('hex')}:${authTag}:${ciphertext}`;
  }

  /**
   * Decrypts the stored AES-256-GCM ciphertext to return the plaintext Entry Key for authorized creators/admins.
   */
  public static decryptKey(storedEncrypted: string): string {
    const parts = storedEncrypted.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted key payload format');
    }
    const [ivHex, authTagHex, ciphertextHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const encKey = this.getEncryptionSecret();

    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', encKey, iv);
      decipher.setAuthTag(authTag);
      let plaintext = decipher.update(ciphertextHex, 'hex', 'utf8');
      plaintext += decipher.final('utf8');
      return plaintext;
    } catch (primaryErr: any) {
      // Backward-compatible decryption for pre-migration development records
      // Preserves existing database records and prevents invalidation
      try {
        const legacyHash = crypto
          .createHash('sha256')
          .update('prefix4mock-default-quiz-key-encryption-secret-dev-mode')
          .digest();
        const decipher = crypto.createDecipheriv('aes-256-gcm', legacyHash, iv);
        decipher.setAuthTag(authTag);
        let plaintext = decipher.update(ciphertextHex, 'hex', 'utf8');
        plaintext += decipher.final('utf8');
        return plaintext;
      } catch {
        throw new Error(`QuizKeyService decryption failure: ${primaryErr.message || primaryErr}`);
      }
    }
  }

  /**
   * Ensures an Entry Key exists for a Quiz session.
   * If a key already exists, it is preserved intact (never overwritten during updates or rescheduling).
   * If missing, generates a new one with database-enforced collision retry safety.
   */
  public static async ensureQuizKey(
    mockId: string,
    client: any = prisma
  ): Promise<{ key_hash: string; key_encrypted: string; plaintextKey?: string }> {
    const existing = await client.quiz_entry_keys.findUnique({
      where: { mock_id: mockId },
    });

    if (existing) {
      return existing;
    }

    for (let attempt = 1; attempt <= MAX_COLLISION_RETRIES; attempt++) {
      const candidate = this.generateCandidateKey();
      const keyHash = this.hashKey(candidate);
      const keyEncrypted = this.encryptKey(candidate);

      try {
        const created = await client.quiz_entry_keys.create({
          data: {
            mock_id: mockId,
            key_hash: keyHash,
            key_encrypted: keyEncrypted,
          },
        });
        return { ...created, plaintextKey: candidate };
      } catch (err: any) {
        // P2002: Unique constraint failed on `uq_active_quiz_key_hash`
        if (err.code === 'P2002' && attempt < MAX_COLLISION_RETRIES) {
          continue;
        }
        throw err;
      }
    }

    throw new Error('Failed to generate a unique Quiz Entry Key after maximum retries');
  }

  /**
   * Explicitly regenerates an Entry Key for a Quiz session upon authorized Admin/Owner request.
   */
  public static async regenerateQuizKey(
    mockId: string,
    client: any = prisma
  ): Promise<{ plaintextKey: string; key_hash: string; key_encrypted: string }> {
    for (let attempt = 1; attempt <= MAX_COLLISION_RETRIES; attempt++) {
      const candidate = this.generateCandidateKey();
      const keyHash = this.hashKey(candidate);
      const keyEncrypted = this.encryptKey(candidate);

      try {
        const updated = await client.quiz_entry_keys.upsert({
          where: { mock_id: mockId },
          update: {
            key_hash: keyHash,
            key_encrypted: keyEncrypted,
            updated_at: new Date(),
          },
          create: {
            mock_id: mockId,
            key_hash: keyHash,
            key_encrypted: keyEncrypted,
          },
        });
        return { plaintextKey: candidate, key_hash: updated.key_hash, key_encrypted: updated.key_encrypted };
      } catch (err: any) {
        if (err.code === 'P2002' && attempt < MAX_COLLISION_RETRIES) {
          continue;
        }
        throw err;
      }
    }

    throw new Error('Failed to regenerate a unique Quiz Entry Key after maximum retries');
  }

  /**
   * Retrieves the decrypted plaintext Entry Key for authorized creators and Admins.
   */
  public static async getPlaintextKey(mockId: string, client: any = prisma): Promise<string | null> {
    const record = await client.quiz_entry_keys.findUnique({
      where: { mock_id: mockId },
    });

    if (!record) {
      return null;
    }

    try {
      return this.decryptKey(record.key_encrypted);
    } catch {
      return null;
    }
  }

  /**
   * Verifies a participant-provided candidate key against the session's stored hash.
   * Applies rate-limiting (lockout after 5 failed attempts, IP rate-limits) and constant-time comparison.
   */
  public static async verifyKey(
    mockId: string,
    candidateKey: string,
    userId: string,
    clientIp: string,
    client: any = prisma
  ): Promise<{
    valid: boolean;
    locked?: boolean;
    lockedUntil?: Date;
    attemptsRemaining?: number;
    error?: string;
  }> {
    const now = new Date();

    // 1. IP rate check (max 20 attempts/minute across all sessions)
    const oneMinuteAgo = new Date(now.getTime() - 60 * 1000);
    const recentIpAttempts = await client.quiz_key_rate_limits.count({
      where: {
        client_ip: clientIp,
        last_attempt_at: { gte: oneMinuteAgo },
      },
    });

    if (recentIpAttempts >= MAX_IP_ATTEMPTS_PER_MINUTE) {
      return {
        valid: false,
        locked: true,
        error: 'Too many requests from this IP address. Please wait a minute and try again.',
      };
    }

    // 2. User lockout check for this specific Quiz session
    const rateLimit = await client.quiz_key_rate_limits.findUnique({
      where: {
        mock_id_user_id: {
          mock_id: mockId,
          user_id: userId,
        },
      },
    });

    if (rateLimit && rateLimit.locked_until && rateLimit.locked_until > now) {
      const remainingSeconds = Math.ceil((rateLimit.locked_until.getTime() - now.getTime()) / 1000);
      const remainingMinutes = Math.ceil(remainingSeconds / 60);
      return {
        valid: false,
        locked: true,
        lockedUntil: rateLimit.locked_until,
        error: `Account locked due to multiple failed attempts. Please try again in ${remainingMinutes} minute${remainingMinutes > 1 ? 's' : ''}.`,
      };
    }

    // 3. Fetch stored key hash for the mock session
    const record = await client.quiz_entry_keys.findUnique({
      where: { mock_id: mockId },
    });

    if (!record) {
      return {
        valid: false,
        error: 'Quiz Entry Key is not configured for this session.',
      };
    }

    const candidateHash = this.hashKey(candidateKey);
    const candidateBuffer = Buffer.from(candidateHash, 'hex');
    const storedBuffer = Buffer.from(record.key_hash, 'hex');

    const isMatch =
      candidateBuffer.length === storedBuffer.length &&
      crypto.timingSafeEqual(candidateBuffer, storedBuffer);

    if (isMatch) {
      // Success: Reset rate limit record if it exists
      if (rateLimit && rateLimit.failed_attempts > 0) {
        await client.quiz_key_rate_limits.update({
          where: { id: rateLimit.id },
          data: {
            failed_attempts: 0,
            locked_until: null,
            last_attempt_at: now,
          },
        });
      }
      return { valid: true };
    }

    // Failure: Increment rate limit and evaluate lockout
    const newFailedAttempts = (rateLimit ? rateLimit.failed_attempts : 0) + 1;
    const isNowLocked = newFailedAttempts >= MAX_FAILED_ATTEMPTS;
    const lockedUntil = isNowLocked ? new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000) : null;

    await client.quiz_key_rate_limits.upsert({
      where: {
        mock_id_user_id: {
          mock_id: mockId,
          user_id: userId,
        },
      },
      update: {
        failed_attempts: newFailedAttempts,
        locked_until: lockedUntil,
        client_ip: clientIp,
        last_attempt_at: now,
      },
      create: {
        mock_id: mockId,
        user_id: userId,
        client_ip: clientIp,
        failed_attempts: 1,
        locked_until: null,
        last_attempt_at: now,
      },
    });

    const attemptsRemaining = Math.max(0, MAX_FAILED_ATTEMPTS - newFailedAttempts);
    if (isNowLocked) {
      return {
        valid: false,
        locked: true,
        lockedUntil: lockedUntil!,
        error: `Too many failed attempts. Entry locked for ${LOCKOUT_MINUTES} minutes.`,
      };
    }

    return {
      valid: false,
      attemptsRemaining,
      error: `Invalid Entry Key. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`,
    };
  }
}

