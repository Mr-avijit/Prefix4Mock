import crypto from "crypto";
import { config } from "../config/env";
import { logger } from "../utils/logger";
import { maskEmail, maskPhone } from "../utils/redactor";
import { AgeClassificationService, AgeClassification } from "./age-classification.service";

// =============================================================================
// GUARDIAN WORKFLOW CONTRACTS & ENUMS
// =============================================================================

export type GuardianWorkflowState =
  | "NOT_STARTED"
  | "GUARDIAN_CONTACT_PENDING"
  | "GUARDIAN_CONTACT_VERIFIED"
  | "CONSENT_PENDING"
  | "CONSENT_GRANTED"
  | "CONSENT_DECLINED"
  | "CONSENT_REVOKED"
  | "VERIFICATION_EXPIRED"
  | "VERIFICATION_FAILED";

export type GuardianRelationshipType =
  | "parent"
  | "legal_guardian"
  | "authorized_representative";

export type GuardianContactType = "email" | "phone";

export interface GuardianRelationshipRecord {
  id: string;
  minorUserId: string;
  guardianName: string;
  relationship: GuardianRelationshipType;
  contactEmail: string | null;
  contactPhone: string | null;
  verificationStatus: GuardianWorkflowState;
  verifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GuardianVerificationChallenge {
  id: string;
  relationshipId: string;
  minorUserId: string;
  contactTarget: string;
  contactType: GuardianContactType;
  otpHash: string;
  salt: string;
  expiresAt: Date;
  attemptCount: number;
  maxAttempts: number;
  resendAvailableAt: Date;
  consumedAt: Date | null;
  invalidatedAt: Date | null;
  ipHash: string | null;
  userAgentHash: string | null;
  createdAt: Date;
}

export interface GuardianConsentTokenRecord {
  id: string;
  relationshipId: string;
  minorUserId: string;
  tokenHash: string;
  policyVersion: string;
  expiresAt: Date;
  consumedAt: Date | null;
  invalidatedAt: Date | null;
  consumedAction: "GRANT" | "DECLINE" | "REVOKE" | null;
  ipHash: string | null;
  userAgentHash: string | null;
  createdAt: Date;
}

export interface GuardianConsentRecord {
  id: string;
  relationshipId: string;
  minorUserId: string;
  policyVersion: string;
  consentStatus: "CONSENT_GRANTED" | "CONSENT_DECLINED" | "CONSENT_REVOKED";
  consentAction: "GRANT" | "DECLINE" | "REVOKE";
  grantedAt: Date | null;
  revokedAt: Date | null;
  declinedAt?: Date | null;
  revocationReason: string | null;
  verificationId: string | null;
  consentTokenId: string | null;
  ipHash: string | null;
  userAgentHash: string | null;
  evidenceMetadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface GuardianAuditLogEntry {
  id: string;
  minorUserId: string;
  relationshipId: string | null;
  consentId: string | null;
  action: string;
  actorUserId: string;
  actorRole: "minor" | "guardian" | "admin" | "system";
  ipHash: string | null;
  details: Record<string, any>;
  createdAt: Date;
}

export interface InitiateVerificationParams {
  minorUserId: string;
  guardianName: string;
  relationship: GuardianRelationshipType;
  contactEmail?: string;
  contactPhone?: string;
  clientIp?: string;
  userAgent?: string;
  actorUserId: string;
  actorRole: string;
  userDob?: Date | string | null;
}

export interface VerifyGuardianContactParams {
  minorUserId: string;
  otpToken: string;
  clientIp?: string;
  userAgent?: string;
  actorUserId: string;
  actorRole: string;
}

export interface GuardianConsentActionParams {
  rawToken: string;
  action: "GRANT" | "DECLINE";
  affirmativeAgreement?: boolean;
  reason?: string;
  clientIp?: string;
  userAgent?: string;
}

export interface RevokeConsentParams {
  minorUserId: string;
  rawGuardianToken?: string;
  reason?: string;
  clientIp?: string;
  userAgent?: string;
  actorUserId: string;
  actorRole: string;
}

export interface GuardianWorkflowStatusResult {
  state: GuardianWorkflowState;
  isEligibleMinor: boolean;
  ageClassification: AgeClassification;
  relationship: {
    id: string;
    guardianName: string;
    relationshipType: GuardianRelationshipType;
    maskedContact: string;
    contactType: GuardianContactType;
    verifiedAt: string | null;
  } | null;
  activeChallenge: {
    expiresAt: string;
    resendAvailableAt: string;
    attemptsRemaining: number;
    isExpired: boolean;
  } | null;
  consent: {
    id: string;
    status: "CONSENT_GRANTED" | "CONSENT_DECLINED" | "CONSENT_REVOKED";
    policyVersion: string;
    grantedAt: string | null;
    revokedAt: string | null;
  } | null;
  pendingGuardianAuthorization: boolean;
}

// =============================================================================
// VERIFICATION DELIVERY PROVIDER ABSTRACTION
// =============================================================================

export interface IVerificationDeliveryProvider {
  sendOtp(
    target: string,
    contactType: GuardianContactType,
    otp: string,
    metadata?: Record<string, any>
  ): Promise<{ success: boolean; providerId?: string; error?: string }>;

  sendConsentLink(
    target: string,
    contactType: GuardianContactType,
    consentToken: string,
    metadata?: Record<string, any>
  ): Promise<{ success: boolean; providerId?: string; error?: string }>;
}

export class MockVerificationDeliveryProvider implements IVerificationDeliveryProvider {
  public sentOtps: Array<{
    target: string;
    contactType: GuardianContactType;
    otp: string;
    timestamp: Date;
  }> = [];

  public sentConsentLinks: Array<{
    target: string;
    contactType: GuardianContactType;
    consentToken: string;
    timestamp: Date;
  }> = [];

  async sendOtp(
    target: string,
    contactType: GuardianContactType,
    otp: string
  ): Promise<{ success: boolean; providerId?: string }> {
    const masked = contactType === "email" ? maskEmail(target) : maskPhone(target);
    logger.info(`[MockVerificationProvider] Dispatching guardian OTP to ${masked} (${contactType})`);
    this.sentOtps.push({
      target,
      contactType,
      otp,
      timestamp: new Date(),
    });
    return { success: true, providerId: `mock-otp-${crypto.randomUUID().slice(0, 8)}` };
  }

  async sendConsentLink(
    target: string,
    contactType: GuardianContactType,
    consentToken: string
  ): Promise<{ success: boolean; providerId?: string }> {
    const masked = contactType === "email" ? maskEmail(target) : maskPhone(target);
    logger.info(`[MockVerificationProvider] Dispatching guardian consent token link to ${masked} (${contactType})`);
    this.sentConsentLinks.push({
      target,
      contactType,
      consentToken,
      timestamp: new Date(),
    });
    return { success: true, providerId: `mock-link-${crypto.randomUUID().slice(0, 8)}` };
  }

  public getLastOtpFor(target: string): string | null {
    const msgs = this.sentOtps.filter((m) => m.target.toLowerCase() === target.toLowerCase());
    return msgs.length > 0 ? msgs[msgs.length - 1].otp : null;
  }

  public getLastConsentTokenFor(target: string): string | null {
    const msgs = this.sentConsentLinks.filter((m) => m.target.toLowerCase() === target.toLowerCase());
    return msgs.length > 0 ? msgs[msgs.length - 1].consentToken : null;
  }

  public clear(): void {
    this.sentOtps = [];
    this.sentConsentLinks = [];
  }
}

// =============================================================================
// GUARDIAN VERIFICATION SERVICE
// =============================================================================

export class GuardianVerificationService {
  public static readonly CURRENT_POLICY_VERSION = "POL-GUARDIAN-CONSENT-2026.1";
  public static readonly OTP_TTL_MINUTES = 10;
  public static readonly RESEND_COOLDOWN_SECONDS = 60;
  public static readonly MAX_VERIFICATION_ATTEMPTS = 5;
  public static readonly GUARDIAN_CONSENT_TOKEN_TTL_HOURS = 48;

  private static deliveryProvider: IVerificationDeliveryProvider = new MockVerificationDeliveryProvider();

  // In-Memory Storage Adapters (allows deterministic testing & operations where DB is deferred)
  private static relationshipsStore = new Map<string, GuardianRelationshipRecord>();
  private static verificationsStore = new Map<string, GuardianVerificationChallenge>();
  private static consentTokensStore = new Map<string, GuardianConsentTokenRecord>();
  private static consentsStore = new Map<string, GuardianConsentRecord>();
  private static auditLogsStore: GuardianAuditLogEntry[] = [];

  public static setDeliveryProvider(provider: IVerificationDeliveryProvider): void {
    this.deliveryProvider = provider;
  }

  public static getDeliveryProvider(): IVerificationDeliveryProvider {
    return this.deliveryProvider;
  }

  public static resetStore(): void {
    this.relationshipsStore.clear();
    this.verificationsStore.clear();
    this.consentTokensStore.clear();
    this.consentsStore.clear();
    this.auditLogsStore = [];
    if (this.deliveryProvider instanceof MockVerificationDeliveryProvider) {
      this.deliveryProvider.clear();
    }
  }

  // ---------------------------------------------------------------------------
  // SECURITY & CRYPTOGRAPHIC HELPERS
  // ---------------------------------------------------------------------------

  public static generateOtp(): string {
    const code = crypto.randomInt(100000, 1000000);
    return code.toString().padStart(6, "0");
  }

  public static generateSalt(): string {
    return crypto.randomBytes(16).toString("hex");
  }

  public static hashOtp(otp: string, salt: string): string {
    const secret = config.OTP_HMAC_SECRET || config.APP_SESSION_SECRET || "prefix4mock-guardian-hmac-salt";
    return crypto
      .createHmac("sha256", `${secret}:${salt}`)
      .update(otp)
      .digest("hex");
  }

  public static generateConsentToken(): string {
    return crypto.randomBytes(32).toString("hex");
  }

  public static hashConsentToken(token: string): string {
    return crypto.createHash("sha256").update(token.trim()).digest("hex");
  }

  public static timingSafeCompare(a: string, b: string): boolean {
    try {
      const bufA = Buffer.from(a, "utf8");
      const bufB = Buffer.from(b, "utf8");
      if (bufA.length !== bufB.length) return false;
      return crypto.timingSafeEqual(bufA, bufB);
    } catch {
      return false;
    }
  }

  public static hashClientContext(ip?: string, userAgent?: string): { ipHash: string | null; uaHash: string | null } {
    const ipHash = ip ? crypto.createHash("sha256").update(ip).digest("hex") : null;
    const uaHash = userAgent ? crypto.createHash("sha256").update(userAgent).digest("hex") : null;
    return { ipHash, uaHash };
  }

  // ---------------------------------------------------------------------------
  // AUDIT LOGGING HELPER
  // ---------------------------------------------------------------------------

  private static recordAuditLog(params: {
    minorUserId: string;
    relationshipId: string | null;
    consentId: string | null;
    action: string;
    actorUserId: string;
    actorRole: "minor" | "guardian" | "admin" | "system";
    ipHash: string | null;
    details: Record<string, any>;
  }): void {
    const entry: GuardianAuditLogEntry = {
      id: crypto.randomUUID(),
      minorUserId: params.minorUserId,
      relationshipId: params.relationshipId,
      consentId: params.consentId,
      action: params.action,
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      ipHash: params.ipHash,
      details: params.details,
      createdAt: new Date(),
    };
    this.auditLogsStore.push(entry);
    logger.info(`[GuardianAudit] Action: ${params.action} on MinorUser: ${params.minorUserId} by Actor: ${params.actorUserId} (${params.actorRole})`);
  }

  public static getAuditLogsForUser(minorUserId: string): GuardianAuditLogEntry[] {
    return this.auditLogsStore.filter((log) => log.minorUserId === minorUserId);
  }

  // ---------------------------------------------------------------------------
  // WORKFLOW STEP 1: INITIATE GUARDIAN VERIFICATION (MINOR INITIATED)
  // ---------------------------------------------------------------------------

  public static async initiateVerification(params: InitiateVerificationParams): Promise<{
    success: boolean;
    error?: string;
    message?: string;
    relationshipId?: string;
    resendAvailableAt?: string;
    expiresAt?: string;
  }> {
    const {
      minorUserId,
      guardianName,
      relationship,
      contactEmail,
      contactPhone,
      clientIp,
      userAgent,
      actorUserId,
      userDob,
    } = params;

    // 1. Authoritative Server-Side Age Classification Check
    let classification: AgeClassification = "AGE_UNKNOWN";
    if (userDob !== undefined) {
      const calcResult = AgeClassificationService.calculateAge(userDob);
      classification = calcResult.classification;
    } else {
      const dbResult = await AgeClassificationService.getUserAgeClassification(minorUserId);
      classification = dbResult.classification;
    }

    if (classification === "ADULT") {
      return {
        success: false,
        error: "FORBIDDEN_ADULT",
        message: "Guardian verification cannot be initiated for adult accounts.",
      };
    }

    if (classification === "AGE_UNKNOWN") {
      return {
        success: false,
        error: "AGE_UNKNOWN_DOB_REQUIRED",
        message: "A verified date of birth is required before guardian verification can begin.",
      };
    }

    // 2. Validate Contact Input
    const cleanName = (guardianName || "").trim();
    if (!cleanName || cleanName.length < 2) {
      return {
        success: false,
        error: "INVALID_NAME",
        message: "Please enter a valid guardian full name (minimum 2 characters).",
      };
    }

    const validRelationships: GuardianRelationshipType[] = [
      "parent",
      "legal_guardian",
      "authorized_representative",
    ];
    if (!validRelationships.includes(relationship)) {
      return {
        success: false,
        error: "INVALID_RELATIONSHIP",
        message: "Please select a valid guardian relationship type (parent, legal_guardian, or authorized_representative).",
      };
    }

    const cleanEmail = (contactEmail || "").trim().toLowerCase();
    const cleanPhone = (contactPhone || "").trim();

    if (!cleanEmail && !cleanPhone) {
      return {
        success: false,
        error: "CONTACT_REQUIRED",
        message: "At least one contact method (email or phone) is required.",
      };
    }

    let contactTarget = "";
    let contactType: GuardianContactType = "email";

    if (cleanEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        return {
          success: false,
          error: "INVALID_EMAIL",
          message: "Please provide a valid guardian email address.",
        };
      }
      contactTarget = cleanEmail;
      contactType = "email";
    } else {
      const phoneDigits = cleanPhone.replace(/\D/g, "");
      if (phoneDigits.length < 10 || phoneDigits.length > 15) {
        return {
          success: false,
          error: "INVALID_PHONE",
          message: "Please provide a valid guardian phone number with 10-15 digits.",
        };
      }
      contactTarget = cleanPhone;
      contactType = "phone";
    }

    const { ipHash, uaHash } = this.hashClientContext(clientIp, userAgent);

    // 3. Find or Create Guardian Relationship Record
    let rel = this.relationshipsStore.get(minorUserId);
    const now = new Date();

    if (!rel) {
      rel = {
        id: crypto.randomUUID(),
        minorUserId,
        guardianName: cleanName,
        relationship,
        contactEmail: cleanEmail || null,
        contactPhone: cleanPhone || null,
        verificationStatus: "GUARDIAN_CONTACT_PENDING",
        verifiedAt: null,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      rel.guardianName = cleanName;
      rel.relationship = relationship;
      rel.contactEmail = cleanEmail || null;
      rel.contactPhone = cleanPhone || null;
      rel.verificationStatus = "GUARDIAN_CONTACT_PENDING";
      rel.updatedAt = now;
    }

    this.relationshipsStore.set(minorUserId, rel);

    // 4. Rate-Limit / Resend Cooldown Check
    const existingChallenges = Array.from(this.verificationsStore.values()).filter(
      (c) => c.minorUserId === minorUserId && !c.consumedAt && !c.invalidatedAt
    );

    if (existingChallenges.length > 0) {
      const latest = existingChallenges[existingChallenges.length - 1];
      if (latest.resendAvailableAt > now) {
        const waitSec = Math.ceil((latest.resendAvailableAt.getTime() - now.getTime()) / 1000);
        return {
          success: false,
          error: "COOLDOWN_ACTIVE",
          message: `Please wait ${waitSec} seconds before requesting a new verification code.`,
          resendAvailableAt: latest.resendAvailableAt.toISOString(),
          expiresAt: latest.expiresAt.toISOString(),
        };
      }
      latest.invalidatedAt = now;
    }

    // 5. Generate Secure OTP Challenge
    const otp = this.generateOtp();
    const salt = this.generateSalt();
    const otpHash = this.hashOtp(otp, salt);
    const expiresAt = new Date(now.getTime() + this.OTP_TTL_MINUTES * 60 * 1000);
    const resendAvailableAt = new Date(now.getTime() + this.RESEND_COOLDOWN_SECONDS * 1000);

    const challenge: GuardianVerificationChallenge = {
      id: crypto.randomUUID(),
      relationshipId: rel.id,
      minorUserId,
      contactTarget,
      contactType,
      otpHash,
      salt,
      expiresAt,
      attemptCount: 0,
      maxAttempts: this.MAX_VERIFICATION_ATTEMPTS,
      resendAvailableAt,
      consumedAt: null,
      invalidatedAt: null,
      ipHash,
      userAgentHash: uaHash,
      createdAt: now,
    };

    this.verificationsStore.set(challenge.id, challenge);

    // 6. Deliver OTP via configured delivery provider
    await this.deliveryProvider.sendOtp(contactTarget, contactType, otp, {
      minorUserId,
      guardianName: cleanName,
    });

    // 7. Record Audit Trail
    this.recordAuditLog({
      minorUserId,
      relationshipId: rel.id,
      consentId: null,
      action: "CHALLENGE_ISSUED",
      actorUserId,
      actorRole: "minor",
      ipHash,
      details: {
        contactType,
        maskedTarget: contactType === "email" ? maskEmail(contactTarget) : maskPhone(contactTarget),
        expiresAt: expiresAt.toISOString(),
      },
    });

    return {
      success: true,
      relationshipId: rel.id,
      resendAvailableAt: resendAvailableAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      message: `Verification code sent to guardian via ${contactType}.`,
    };
  }

  // ---------------------------------------------------------------------------
  // WORKFLOW STEP 2: VERIFY GUARDIAN CONTACT CHANNEL (OTP)
  // ---------------------------------------------------------------------------

  public static async verifyGuardianContact(params: VerifyGuardianContactParams): Promise<{
    success: boolean;
    error?: string;
    message?: string;
    state?: GuardianWorkflowState;
    attemptsRemaining?: number;
    relationshipId?: string;
    verificationId?: string;
  }> {
    const { minorUserId, otpToken, clientIp, userAgent, actorUserId } = params;

    const cleanToken = (otpToken || "").trim();
    if (!/^\d{6}$/.test(cleanToken)) {
      return {
        success: false,
        error: "INVALID_FORMAT",
        message: "Please enter a valid 6-digit numeric verification code.",
      };
    }

    const { ipHash } = this.hashClientContext(clientIp, userAgent);
    const now = new Date();

    const rel = this.relationshipsStore.get(minorUserId);
    if (!rel) {
      return {
        success: false,
        error: "NOT_FOUND",
        message: "No guardian relationship found for this account.",
      };
    }

    const activeChallenges = Array.from(this.verificationsStore.values())
      .filter((c) => c.minorUserId === minorUserId && !c.consumedAt && !c.invalidatedAt)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    if (activeChallenges.length === 0) {
      const expiredOrConsumed = Array.from(this.verificationsStore.values())
        .filter((c) => c.minorUserId === minorUserId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

      if (expiredOrConsumed.length > 0 && expiredOrConsumed[0].consumedAt) {
        return {
          success: true,
          state: "GUARDIAN_CONTACT_VERIFIED",
          message: "Guardian contact has already been verified.",
          relationshipId: rel.id,
          verificationId: expiredOrConsumed[0].id,
        };
      }

      return {
        success: false,
        error: "NO_ACTIVE_CHALLENGE",
        message: "No active verification challenge exists. Please request a new verification code.",
      };
    }

    const challenge = activeChallenges[0];

    // Check expiration
    if (challenge.expiresAt <= now) {
      challenge.invalidatedAt = now;
      rel.verificationStatus = "VERIFICATION_EXPIRED";
      rel.updatedAt = now;

      this.recordAuditLog({
        minorUserId,
        relationshipId: rel.id,
        consentId: null,
        action: "CHALLENGE_EXPIRED",
        actorUserId,
        actorRole: "minor",
        ipHash,
        details: { challengeId: challenge.id },
      });

      return {
        success: false,
        error: "EXPIRED",
        state: "VERIFICATION_EXPIRED",
        message: "Verification code has expired. Please request a new code.",
      };
    }

    // Check attempt limit
    if (challenge.attemptCount >= challenge.maxAttempts) {
      challenge.invalidatedAt = now;
      rel.verificationStatus = "VERIFICATION_FAILED";
      rel.updatedAt = now;

      this.recordAuditLog({
        minorUserId,
        relationshipId: rel.id,
        consentId: null,
        action: "CHALLENGE_LOCKED_MAX_ATTEMPTS",
        actorUserId,
        actorRole: "minor",
        ipHash,
        details: { challengeId: challenge.id, attempts: challenge.attemptCount },
      });

      return {
        success: false,
        error: "MAX_ATTEMPTS_EXCEEDED",
        state: "VERIFICATION_FAILED",
        message: "Maximum verification attempts exceeded. Please initiate a new verification code.",
      };
    }

    challenge.attemptCount += 1;

    // Timing-safe comparison
    const expectedHash = this.hashOtp(cleanToken, challenge.salt);
    const isMatch = this.timingSafeCompare(expectedHash, challenge.otpHash);

    if (!isMatch) {
      const remaining = challenge.maxAttempts - challenge.attemptCount;
      if (remaining <= 0) {
        challenge.invalidatedAt = now;
        rel.verificationStatus = "VERIFICATION_FAILED";
        rel.updatedAt = now;

        this.recordAuditLog({
          minorUserId,
          relationshipId: rel.id,
          consentId: null,
          action: "CHALLENGE_FAILED",
          actorUserId,
          actorRole: "minor",
          ipHash,
          details: { challengeId: challenge.id, attemptCount: challenge.attemptCount },
        });

        return {
          success: false,
          error: "MAX_ATTEMPTS_EXCEEDED",
          state: "VERIFICATION_FAILED",
          attemptsRemaining: 0,
          message: "Incorrect code. Maximum attempts reached. Challenge invalidated.",
        };
      }

      this.recordAuditLog({
        minorUserId,
        relationshipId: rel.id,
        consentId: null,
        action: "CHALLENGE_INCORRECT_ATTEMPT",
        actorUserId,
        actorRole: "minor",
        ipHash,
        details: { challengeId: challenge.id, attemptsRemaining: remaining },
      });

      return {
        success: false,
        error: "INCORRECT_CODE",
        attemptsRemaining: remaining,
        message: `Incorrect verification code. ${remaining} attempt(s) remaining.`,
      };
    }

    // OTP Verified!
    challenge.consumedAt = now;
    rel.verificationStatus = "GUARDIAN_CONTACT_VERIFIED";
    rel.verifiedAt = now;
    rel.updatedAt = now;

    // Issue Dedicated Guardian Authorization Consent Token
    const rawConsentToken = this.generateConsentToken();
    const tokenHash = this.hashConsentToken(rawConsentToken);
    const tokenExpiresAt = new Date(now.getTime() + this.GUARDIAN_CONSENT_TOKEN_TTL_HOURS * 60 * 60 * 1000);

    const tokenRecord: GuardianConsentTokenRecord = {
      id: crypto.randomUUID(),
      relationshipId: rel.id,
      minorUserId,
      tokenHash,
      policyVersion: this.CURRENT_POLICY_VERSION,
      expiresAt: tokenExpiresAt,
      consumedAt: null,
      invalidatedAt: null,
      consumedAction: null,
      ipHash,
      userAgentHash: null,
      createdAt: now,
    };

    this.consentTokensStore.set(tokenRecord.id, tokenRecord);

    // Deliver Consent Authorization Link directly to Guardian Contact Channel
    const contactTarget = rel.contactEmail || rel.contactPhone || "";
    const contactType: GuardianContactType = rel.contactEmail ? "email" : "phone";
    await this.deliveryProvider.sendConsentLink(contactTarget, contactType, rawConsentToken, {
      minorUserId,
      guardianName: rel.guardianName,
      policyVersion: this.CURRENT_POLICY_VERSION,
    });

    this.recordAuditLog({
      minorUserId,
      relationshipId: rel.id,
      consentId: null,
      action: "CHALLENGE_VERIFIED",
      actorUserId,
      actorRole: "minor",
      ipHash,
      details: { challengeId: challenge.id, contactType: challenge.contactType },
    });

    this.recordAuditLog({
      minorUserId,
      relationshipId: rel.id,
      consentId: null,
      action: "CONSENT_TOKEN_DISPATCHED",
      actorUserId: "system",
      actorRole: "system",
      ipHash,
      details: {
        tokenId: tokenRecord.id,
        contactType,
        maskedTarget: contactType === "email" ? maskEmail(contactTarget) : maskPhone(contactTarget),
        expiresAt: tokenExpiresAt.toISOString(),
      },
    });

    return {
      success: true,
      state: "GUARDIAN_CONTACT_VERIFIED",
      relationshipId: rel.id,
      verificationId: challenge.id,
      message: "Guardian contact channel verified. Guardian consent link dispatched directly to guardian.",
    };
  }

  // ---------------------------------------------------------------------------
  // WORKFLOW STEP 3: GUARDIAN CONSENT SESSION INSPECTION (PUBLIC BY TOKEN)
  // ---------------------------------------------------------------------------

  public static async getConsentSessionByToken(rawToken: string): Promise<{
    valid: boolean;
    error?: string;
    message?: string;
    sessionData?: {
      relationshipId: string;
      minorUserId: string;
      guardianName: string;
      relationshipType: GuardianRelationshipType;
      maskedContact: string;
      policyVersion: string;
      expiresAt: string;
    };
  }> {
    if (!rawToken || typeof rawToken !== "string" || rawToken.trim().length < 16) {
      return {
        valid: false,
        error: "INVALID_TOKEN",
        message: "Invalid or malformed guardian consent link.",
      };
    }

    const tokenHash = this.hashConsentToken(rawToken);
    const now = new Date();

    const tokenRecord = Array.from(this.consentTokensStore.values()).find(
      (t) => t.tokenHash === tokenHash
    );

    if (!tokenRecord) {
      return {
        valid: false,
        error: "TOKEN_NOT_FOUND",
        message: "Guardian consent link not found or invalid.",
      };
    }

    if (tokenRecord.invalidatedAt) {
      return {
        valid: false,
        error: "TOKEN_INVALIDATED",
        message: "This guardian consent link has been superseded or invalidated.",
      };
    }

    if (tokenRecord.consumedAt) {
      return {
        valid: false,
        error: "TOKEN_ALREADY_USED",
        message: `This consent link has already been used to ${tokenRecord.consumedAction?.toLowerCase() || "complete"} consent.`,
      };
    }

    if (tokenRecord.expiresAt <= now) {
      return {
        valid: false,
        error: "TOKEN_EXPIRED",
        message: "This guardian consent link has expired. A new verification must be initiated.",
      };
    }

    const rel = this.relationshipsStore.get(tokenRecord.minorUserId);
    if (!rel) {
      return {
        valid: false,
        error: "RELATIONSHIP_NOT_FOUND",
        message: "Associated guardian relationship could not be found.",
      };
    }

    return {
      valid: true,
      sessionData: {
        relationshipId: rel.id,
        minorUserId: tokenRecord.minorUserId,
        guardianName: rel.guardianName,
        relationshipType: rel.relationship,
        maskedContact: rel.contactEmail
          ? maskEmail(rel.contactEmail)
          : rel.contactPhone
          ? maskPhone(rel.contactPhone)
          : "***",
        policyVersion: tokenRecord.policyVersion,
        expiresAt: tokenRecord.expiresAt.toISOString(),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // WORKFLOW STEP 4: GUARDIAN EXPLICIT CONSENT ACTION (GRANT OR DECLINE)
  // ---------------------------------------------------------------------------

  public static async processGuardianConsentAction(params: GuardianConsentActionParams): Promise<{
    success: boolean;
    error?: string;
    message?: string;
    state?: GuardianWorkflowState;
    consentId?: string;
    policyVersion?: string;
  }> {
    const { rawToken, action, affirmativeAgreement, reason, clientIp, userAgent } = params;

    if (!rawToken || typeof rawToken !== "string") {
      return {
        success: false,
        error: "GUARDIAN_AUTHORIZATION_REQUIRED",
        message: "Guardian authorization token is required to perform this action.",
      };
    }

    const tokenHash = this.hashConsentToken(rawToken);
    const now = new Date();

    const tokenRecord = Array.from(this.consentTokensStore.values()).find(
      (t) => t.tokenHash === tokenHash
    );

    if (!tokenRecord) {
      return {
        success: false,
        error: "INVALID_TOKEN",
        message: "Invalid guardian authorization token.",
      };
    }

    if (tokenRecord.consumedAt) {
      return {
        success: false,
        error: "TOKEN_ALREADY_CONSUMED",
        message: `This guardian token was already used on ${tokenRecord.consumedAt.toISOString()}.`,
      };
    }

    if (tokenRecord.invalidatedAt) {
      return {
        success: false,
        error: "TOKEN_INVALIDATED",
        message: "This guardian token is no longer valid.",
      };
    }

    if (tokenRecord.expiresAt <= now) {
      return {
        success: false,
        error: "TOKEN_EXPIRED",
        message: "This guardian authorization link has expired.",
      };
    }

    const rel = this.relationshipsStore.get(tokenRecord.minorUserId);
    if (!rel) {
      return {
        success: false,
        error: "NO_RELATIONSHIP",
        message: "Associated guardian relationship not found.",
      };
    }

    const { ipHash, uaHash } = this.hashClientContext(clientIp, userAgent);

    // ACTION: GRANT CONSENT
    if (action === "GRANT") {
      if (!affirmativeAgreement) {
        return {
          success: false,
          error: "AFFIRMATIVE_ACTION_REQUIRED",
          message: "Explicit affirmative agreement is required from the guardian to grant consent.",
        };
      }

      // Single-use token consumption
      tokenRecord.consumedAt = now;
      tokenRecord.consumedAction = "GRANT";
      tokenRecord.ipHash = ipHash;
      tokenRecord.userAgentHash = uaHash;

      // Find latest successful verification
      const successfulVerifications = Array.from(this.verificationsStore.values())
        .filter((c) => c.minorUserId === tokenRecord.minorUserId && c.consumedAt)
        .sort((a, b) => (b.consumedAt?.getTime() || 0) - (a.consumedAt?.getTime() || 0));

      const verificationId = successfulVerifications.length > 0 ? successfulVerifications[0].id : null;

      // Create Immutable Consent Record
      const consent: GuardianConsentRecord = {
        id: crypto.randomUUID(),
        relationshipId: rel.id,
        minorUserId: tokenRecord.minorUserId,
        policyVersion: tokenRecord.policyVersion,
        consentStatus: "CONSENT_GRANTED",
        consentAction: "GRANT",
        grantedAt: now,
        revokedAt: null,
        declinedAt: null,
        revocationReason: null,
        verificationId,
        consentTokenId: tokenRecord.id,
        ipHash,
        userAgentHash: uaHash,
        evidenceMetadata: {
          guardianName: rel.guardianName,
          relationship: rel.relationship,
          contactTarget: rel.contactEmail ? maskEmail(rel.contactEmail) : maskPhone(rel.contactPhone),
          tokenSnapshot: tokenHash.slice(0, 12) + "...",
          affirmationStatement: "I confirm that I am the verified parent/legal guardian and explicitly grant consent.",
        },
        createdAt: now,
        updatedAt: now,
      };

      this.consentsStore.set(tokenRecord.minorUserId, consent);
      rel.verificationStatus = "CONSENT_GRANTED";
      rel.updatedAt = now;

      this.recordAuditLog({
        minorUserId: tokenRecord.minorUserId,
        relationshipId: rel.id,
        consentId: consent.id,
        action: "CONSENT_GRANTED",
        actorUserId: rel.id,
        actorRole: "guardian",
        ipHash,
        details: {
          policyVersion: tokenRecord.policyVersion,
          tokenId: tokenRecord.id,
          verificationId,
        },
      });

      return {
        success: true,
        state: "CONSENT_GRANTED",
        consentId: consent.id,
        policyVersion: tokenRecord.policyVersion,
        message: "Guardian consent has been explicitly granted and recorded.",
      };
    }

    // ACTION: DECLINE CONSENT
    if (action === "DECLINE") {
      tokenRecord.consumedAt = now;
      tokenRecord.consumedAction = "DECLINE";
      tokenRecord.ipHash = ipHash;
      tokenRecord.userAgentHash = uaHash;

      const consent: GuardianConsentRecord = {
        id: crypto.randomUUID(),
        relationshipId: rel.id,
        minorUserId: tokenRecord.minorUserId,
        policyVersion: tokenRecord.policyVersion,
        consentStatus: "CONSENT_DECLINED",
        consentAction: "DECLINE",
        grantedAt: null,
        revokedAt: null,
        declinedAt: now,
        revocationReason: (reason || "Guardian explicitly declined consent").trim().slice(0, 255),
        verificationId: null,
        consentTokenId: tokenRecord.id,
        ipHash,
        userAgentHash: uaHash,
        evidenceMetadata: {
          guardianName: rel.guardianName,
          relationship: rel.relationship,
          declinedReason: reason || "Guardian declined",
        },
        createdAt: now,
        updatedAt: now,
      };

      this.consentsStore.set(tokenRecord.minorUserId, consent);
      rel.verificationStatus = "CONSENT_DECLINED";
      rel.updatedAt = now;

      this.recordAuditLog({
        minorUserId: tokenRecord.minorUserId,
        relationshipId: rel.id,
        consentId: consent.id,
        action: "CONSENT_DECLINED",
        actorUserId: rel.id,
        actorRole: "guardian",
        ipHash,
        details: {
          policyVersion: tokenRecord.policyVersion,
          tokenId: tokenRecord.id,
          reason: consent.revocationReason,
        },
      });

      return {
        success: true,
        state: "CONSENT_DECLINED",
        consentId: consent.id,
        policyVersion: tokenRecord.policyVersion,
        message: "Guardian consent has been explicitly declined.",
      };
    }

    return {
      success: false,
      error: "INVALID_ACTION",
      message: "Unsupported consent action. Must be GRANT or DECLINE.",
    };
  }

  // ---------------------------------------------------------------------------
  // MINOR DIRECT CONSENT ATTEMPT (BLOCKED SERVER-SIDE FOR AUTHENTICITY)
  // ---------------------------------------------------------------------------

  public static async submitConsent(_params: any): Promise<{
    success: boolean;
    error: string;
    message: string;
  }> {
    // STRICT AUTHENTICITY ENFORCEMENT: Minor accounts can never directly grant guardian consent.
    return {
      success: false,
      error: "GUARDIAN_AUTHORIZATION_REQUIRED",
      message: "Guardian consent cannot be granted directly from the minor account dashboard. It requires the guardian's verified authorization link.",
    };
  }

  // ---------------------------------------------------------------------------
  // WORKFLOW STEP 5: REVOKE GUARDIAN CONSENT
  // ---------------------------------------------------------------------------

  public static async revokeConsent(params: RevokeConsentParams): Promise<{
    success: boolean;
    error?: string;
    message?: string;
    state?: GuardianWorkflowState;
    revokedAt?: string;
  }> {
    const { minorUserId, reason, clientIp, userAgent, actorUserId, actorRole } = params;

    const consent = this.consentsStore.get(minorUserId);
    if (!consent) {
      return {
        success: false,
        error: "NO_CONSENT_FOUND",
        message: "No guardian consent record exists to revoke.",
      };
    }

    const { ipHash } = this.hashClientContext(clientIp, userAgent);
    const now = new Date();

    if (consent.consentStatus === "CONSENT_REVOKED") {
      return {
        success: true,
        state: "CONSENT_REVOKED",
        revokedAt: consent.revokedAt?.toISOString(),
        message: "Guardian consent is already revoked.",
      };
    }

    // Invalidate active consent tokens for this minor
    for (const token of this.consentTokensStore.values()) {
      if (token.minorUserId === minorUserId && !token.consumedAt) {
        token.invalidatedAt = now;
      }
    }

    consent.consentStatus = "CONSENT_REVOKED";
    consent.consentAction = "REVOKE";
    consent.revokedAt = now;
    consent.revocationReason = (reason || "Revoked by authorized request").trim().slice(0, 255);
    consent.updatedAt = now;

    const rel = this.relationshipsStore.get(minorUserId);
    if (rel) {
      rel.verificationStatus = "CONSENT_REVOKED";
      rel.updatedAt = now;
    }

    this.recordAuditLog({
      minorUserId,
      relationshipId: consent.relationshipId,
      consentId: consent.id,
      action: "CONSENT_REVOKED",
      actorUserId,
      actorRole: actorRole === "admin" ? "admin" : "guardian",
      ipHash,
      details: {
        reason: consent.revocationReason,
        originalGrantedAt: consent.grantedAt?.toISOString(),
      },
    });

    return {
      success: true,
      state: "CONSENT_REVOKED",
      revokedAt: now.toISOString(),
      message: "Guardian consent successfully revoked.",
    };
  }

  // ---------------------------------------------------------------------------
  // WORKFLOW STATUS QUERY (MINOR-SAFE: NEVER EXPOSES TOKENS OR OTPS)
  // ---------------------------------------------------------------------------

  public static async getWorkflowStatus(
    minorUserId: string,
    userDob?: Date | string | null
  ): Promise<GuardianWorkflowStatusResult> {
    let ageResult: { classification: AgeClassification } = { classification: "AGE_UNKNOWN" };
    if (userDob !== undefined) {
      ageResult = AgeClassificationService.calculateAge(userDob);
    } else {
      ageResult = await AgeClassificationService.getUserAgeClassification(minorUserId);
    }

    const isEligibleMinor = ageResult.classification === "MINOR";
    const rel = this.relationshipsStore.get(minorUserId);
    const consent = this.consentsStore.get(minorUserId);

    let state: GuardianWorkflowState = "NOT_STARTED";
    let pendingGuardianAuthorization = false;

    if (consent) {
      state = consent.consentStatus;
    } else if (rel) {
      if (rel.verificationStatus === "GUARDIAN_CONTACT_VERIFIED") {
        state = "GUARDIAN_CONTACT_VERIFIED";
        pendingGuardianAuthorization = true;
      } else {
        const now = new Date();
        const activeChallenges = Array.from(this.verificationsStore.values())
          .filter((c) => c.minorUserId === minorUserId && !c.consumedAt && !c.invalidatedAt)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

        if (activeChallenges.length > 0) {
          const ch = activeChallenges[0];
          if (ch.expiresAt <= now) {
            state = "VERIFICATION_EXPIRED";
          } else if (ch.attemptCount >= ch.maxAttempts) {
            state = "VERIFICATION_FAILED";
          } else {
            state = "GUARDIAN_CONTACT_PENDING";
          }
        } else {
          state = rel.verificationStatus;
        }
      }
    }

    // Active challenge info (safe metadata only)
    const now = new Date();
    const activeChallenges = Array.from(this.verificationsStore.values())
      .filter((c) => c.minorUserId === minorUserId && !c.consumedAt && !c.invalidatedAt)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    let challengeMeta: GuardianWorkflowStatusResult["activeChallenge"] = null;
    if (activeChallenges.length > 0) {
      const ch = activeChallenges[0];
      challengeMeta = {
        expiresAt: ch.expiresAt.toISOString(),
        resendAvailableAt: ch.resendAvailableAt.toISOString(),
        attemptsRemaining: Math.max(0, ch.maxAttempts - ch.attemptCount),
        isExpired: ch.expiresAt <= now,
      };
    }

    return {
      state,
      isEligibleMinor,
      ageClassification: ageResult.classification,
      relationship: rel
        ? {
            id: rel.id,
            guardianName: rel.guardianName,
            relationshipType: rel.relationship,
            maskedContact: rel.contactEmail
              ? maskEmail(rel.contactEmail)
              : rel.contactPhone
              ? maskPhone(rel.contactPhone)
              : "***",
            contactType: rel.contactEmail ? "email" : "phone",
            verifiedAt: rel.verifiedAt ? rel.verifiedAt.toISOString() : null,
          }
        : null,
      activeChallenge: challengeMeta,
      consent: consent
        ? {
            id: consent.id,
            status: consent.consentStatus,
            policyVersion: consent.policyVersion,
            grantedAt: consent.grantedAt ? consent.grantedAt.toISOString() : null,
            revokedAt: consent.revokedAt ? consent.revokedAt.toISOString() : null,
          }
        : null,
      pendingGuardianAuthorization,
    };
  }
}
