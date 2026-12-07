// backend/src/services/referral.service.ts
import crypto from "crypto";
import { getPrismaClient } from "../config/prisma";
import { getDbPool } from "../config/db";
import { logger } from "../utils/logger";

// =============================================================================
// ERROR HIERARCHY
// =============================================================================

export class ReferralValidationError extends Error {
  readonly statusCode = 400;
  readonly code = "REFERRAL_VALIDATION_ERROR";
  constructor(message: string) {
    super(message);
    this.name = "ReferralValidationError";
  }
}

export class ReferralNotFoundError extends Error {
  readonly statusCode = 404;
  readonly code = "REFERRAL_NOT_FOUND";
  constructor(message: string) {
    super(message);
    this.name = "ReferralNotFoundError";
  }
}

export class SelfReferralError extends Error {
  readonly statusCode = 400;
  readonly code = "SELF_REFERRAL_FORBIDDEN";
  constructor(message: string = "Users cannot use their own referral code.") {
    super(message);
    this.name = "SelfReferralError";
  }
}

export class ReferralConflictError extends Error {
  readonly statusCode = 409;
  readonly code = "REFERRAL_CONFLICT";
  constructor(message: string) {
    super(message);
    this.name = "ReferralConflictError";
  }
}

export class ReferralInactiveError extends Error {
  readonly statusCode = 400;
  readonly code = "REFERRAL_INACTIVE";
  constructor(message: string = "Referral code is not active or has been revoked.") {
    super(message);
    this.name = "ReferralInactiveError";
  }
}

export class ReferralSchemaNotReadyError extends Error {
  readonly statusCode = 503;
  readonly code = "SCHEMA_MIGRATION_REQUIRED";
  readonly missingElements: string[];
  constructor(message: string, missingElements: string[] = []) {
    super(message);
    this.name = "ReferralSchemaNotReadyError";
    this.missingElements = missingElements;
  }
}

// =============================================================================
// TYPES & INTERFACES
// =============================================================================

export type ReferralStatus = "active" | "paused" | "revoked" | "expired";
export type ReferrerType = "partner" | "user";
export type AttributionStatus = "attributed" | "pending_verification" | "invalid" | "revoked";
export type CaptureChannel = "landing_cookie" | "direct_link" | "registration_param" | "admin_assigned";

export interface SchemaReadinessResult {
  compatible: boolean;
  status: "compatible" | "incompatible" | "pool_timeout" | "connection_failure" | "operational_error";
  tablesExist: boolean;
  missingElements: string[];
  error?: string;
}

export interface ReferralCodeRecord {
  id: string;
  code: string;
  referrer_type: ReferrerType;
  referrer_id: string;
  partner_id: string | null;
  owner_user_id: string | null;
  status: ReferralStatus;
  click_count: number;
  signup_count: number;
  metadata: Record<string, any>;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface ReferralVisitRecord {
  id: string;
  referral_code_id: string;
  referral_code: string;
  visitor_session_id: string;
  landing_path: string;
  ip_hash: string | null;
  user_agent_category: string;
  converted_to_signup: boolean;
  referred_user_id: string | null;
  created_at: Date | string;
}

export interface ReferralAttributionRecord {
  id: string;
  referred_user_id: string;
  referral_code_id: string;
  referral_code: string;
  referrer_type: ReferrerType;
  referrer_id: string;
  partner_id: string | null;
  attribution_status: AttributionStatus;
  capture_channel: CaptureChannel;
  attribution_metadata: Record<string, any>;
  captured_at: Date | string;
  attributed_at: Date | string;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface CaptureReferralVisitDTO {
  referralCode: string;
  visitorSessionId: string;
  landingPath?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface RecordSignupAttributionDTO {
  referredUserId: string;
  referralCode: string;
  visitorSessionId?: string;
  captureChannel?: CaptureChannel;
  metadata?: Record<string, any>;
}

export interface ReferralCodeValidationResult {
  valid: boolean;
  code: string;
  status: ReferralStatus;
  referrerType: ReferrerType;
  referrerName?: string;
  message?: string;
}

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class ReferralService {
  private static schemaReadinessCache: SchemaReadinessResult | null = null;
  private static lastSchemaCheckAt = 0;
  private static readonly SCHEMA_CHECK_CACHE_TTL_MS = 60000;
  private static schemaCompatibilityOverride: Partial<SchemaReadinessResult> | null = null;

  // Mock store for unit and integration testing when migration 0065 is not applied
  private static mockStoreOverride: {
    codes: Map<string, ReferralCodeRecord>;
    visits: Map<string, ReferralVisitRecord>;
    attributions: Map<string, ReferralAttributionRecord>;
    partnerUserMap: Map<string, string>; // partnerId -> userId
  } | null = null;

  /**
   * Reset schema check cache
   */
  static resetSchemaCheckCache(): void {
    ReferralService.schemaReadinessCache = null;
    ReferralService.lastSchemaCheckAt = 0;
  }

  /**
   * Set compatibility override for testing without mutating live DB
   */
  static setSchemaCompatibilityOverride(override: Partial<SchemaReadinessResult> | null): void {
    ReferralService.schemaCompatibilityOverride = override;
  }

  /**
   * Enable in-memory mock store for test environments without live tables
   */
  static setMockStoreOverride(enabled: boolean): void {
    if (enabled) {
      ReferralService.mockStoreOverride = {
        codes: new Map(),
        visits: new Map(),
        attributions: new Map(),
        partnerUserMap: new Map(),
      };
    } else {
      ReferralService.mockStoreOverride = null;
    }
  }

  /**
   * Check whether referral attribution tables exist and are compatible
   */
  static async checkSchemaReadiness(forceRefresh = false): Promise<SchemaReadinessResult> {
    if (ReferralService.schemaCompatibilityOverride) {
      return {
        compatible: ReferralService.schemaCompatibilityOverride.compatible ?? true,
        status: ReferralService.schemaCompatibilityOverride.status ?? "compatible",
        tablesExist: ReferralService.schemaCompatibilityOverride.tablesExist ?? true,
        missingElements: ReferralService.schemaCompatibilityOverride.missingElements ?? [],
        error: ReferralService.schemaCompatibilityOverride.error,
      };
    }

    const now = Date.now();
    if (!forceRefresh && ReferralService.schemaReadinessCache && (now - ReferralService.lastSchemaCheckAt) < ReferralService.SCHEMA_CHECK_CACHE_TTL_MS) {
      return ReferralService.schemaReadinessCache;
    }

    try {
      const pool = getDbPool();
      const requiredTables = ["referral_codes", "referral_visits", "referral_attributions"];

      const queryResult = await pool.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = ANY($1)
      `, [requiredTables]);

      const foundTables = new Set(queryResult.rows.map((r: any) => r.table_name));
      const missing = requiredTables.filter((t) => !foundTables.has(t));

      const isReady = missing.length === 0;
      const result: SchemaReadinessResult = {
        compatible: isReady,
        status: isReady ? "compatible" : "incompatible",
        tablesExist: isReady,
        missingElements: missing,
      };

      ReferralService.schemaReadinessCache = result;
      ReferralService.lastSchemaCheckAt = now;
      return result;
    } catch (err: any) {
      logger.warn("[ReferralService.checkSchemaReadiness] Database check failed, falling back to mock / safe mode:", err.message);
      return {
        compatible: false,
        status: "operational_error",
        tablesExist: false,
        missingElements: ["referral_codes", "referral_visits", "referral_attributions"],
        error: err.message,
      };
    }
  }

  /**
   * Format canonical referral code (e.g. REF-PARTNER10)
   */
  static formatCanonicalCode(raw: string): string {
    const cleaned = (raw || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!cleaned) {
      throw new ReferralValidationError("Referral code cannot be empty.");
    }
    return cleaned;
  }

  /**
   * Helper to anonymize IP address via salted SHA-256 hash
   */
  static hashIpAddress(ip?: string): string | null {
    if (!ip) return null;
    const salt = process.env.REFERRAL_HASH_SALT || "prefix4mock_referral_salt_2026";
    return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
  }

  /**
   * Categorize user agent into high-level device category
   */
  static categorizeUserAgent(ua?: string): string {
    if (!ua) return "desktop";
    const lower = ua.toLowerCase();
    if (lower.includes("mobile") || lower.includes("android") || lower.includes("iphone")) {
      return "mobile";
    }
    if (lower.includes("ipad") || lower.includes("tablet")) {
      return "tablet";
    }
    if (lower.includes("bot") || lower.includes("crawl") || lower.includes("spider")) {
      return "bot";
    }
    return "desktop";
  }

  /**
   * Get or generate a canonical referral code for an active partner.
   * Format: REF-[PARTNER_CODE]
   */
  static async getOrCreatePartnerReferralCode(
    partnerId: string,
    partnerCode: string,
    partnerUserId?: string
  ): Promise<ReferralCodeRecord> {
    const canonicalCode = `REF-${partnerCode.toUpperCase().replace(/[^A-Z0-9]/g, "")}`;

    // Mock store bypass
    if (ReferralService.mockStoreOverride) {
      for (const record of ReferralService.mockStoreOverride.codes.values()) {
        if (record.partner_id === partnerId && record.status === "active") {
          return record;
        }
      }

      const newRecord: ReferralCodeRecord = {
        id: crypto.randomUUID(),
        code: canonicalCode,
        referrer_type: "partner",
        referrer_id: partnerId,
        partner_id: partnerId,
        owner_user_id: partnerUserId || null,
        status: "active",
        click_count: 0,
        signup_count: 0,
        metadata: { generatedBy: "PartnerReferralProvisioner" },
        created_at: new Date(),
        updated_at: new Date(),
      };
      ReferralService.mockStoreOverride.codes.set(newRecord.id, newRecord);
      if (partnerUserId) {
        ReferralService.mockStoreOverride.partnerUserMap.set(partnerId, partnerUserId);
      }
      return newRecord;
    }

    const readiness = await ReferralService.checkSchemaReadiness();
    if (!readiness.compatible) {
      throw new ReferralSchemaNotReadyError("Referral schema migration is required before issuing referral codes.", readiness.missingElements);
    }

    const pool = getDbPool();

    // 1. Check existing code
    const existing = await pool.query(`
      SELECT *
      FROM public.referral_codes
      WHERE partner_id = $1 AND status = 'active'
      LIMIT 1
    `, [partnerId]);

    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      return {
        id: row.id,
        code: row.code,
        referrer_type: row.referrer_type,
        referrer_id: row.referrer_id,
        partner_id: row.partner_id,
        owner_user_id: row.owner_user_id,
        status: row.status,
        click_count: row.click_count,
        signup_count: row.signup_count,
        metadata: row.metadata || {},
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    }

    // 2. Insert new referral code
    const inserted = await pool.query(`
      INSERT INTO public.referral_codes (
        code,
        referrer_type,
        referrer_id,
        partner_id,
        owner_user_id,
        status,
        click_count,
        signup_count,
        metadata
      ) VALUES ($1, 'partner', $2, $2, $3, 'active', 0, 0, $4)
      ON CONFLICT (code) DO UPDATE
        SET status = 'active', updated_at = NOW()
      RETURNING *
    `, [
      canonicalCode,
      partnerId,
      partnerUserId || null,
      JSON.stringify({ autoGenerated: true, source: "partner_dashboard_v1" })
    ]);

    const row = inserted.rows[0];
    return {
      id: row.id,
      code: row.code,
      referrer_type: row.referrer_type,
      referrer_id: row.referrer_id,
      partner_id: row.partner_id,
      owner_user_id: row.owner_user_id,
      status: row.status,
      click_count: row.click_count,
      signup_count: row.signup_count,
      metadata: row.metadata || {},
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Get referral identity for the current user/partner
   */
  static async getReferralIdentityForUser(userId: string): Promise<{
    hasReferralCode: boolean;
    referralCode?: ReferralCodeRecord;
    partner?: { id: string; partnerCode: string; displayName: string };
  }> {
    // In mock mode
    if (ReferralService.mockStoreOverride) {
      for (const code of ReferralService.mockStoreOverride.codes.values()) {
        if (code.owner_user_id === userId && code.status === "active") {
          return {
            hasReferralCode: true,
            referralCode: code,
          };
        }
      }
      return { hasReferralCode: false };
    }

    const pool = getDbPool();

    // Check if user is an ACTIVE partner (paused/suspended/terminated partners are restricted)
    const partnerRes = await pool.query(`
      SELECT id, partner_code, display_name, status
      FROM public.partners
      WHERE user_id = $1
        AND status = 'active'
      LIMIT 1
    `, [userId]).catch(() => ({ rows: [] }));

    if (partnerRes.rows.length > 0) {
      const partner = partnerRes.rows[0];
      const codeRecord = await ReferralService.getOrCreatePartnerReferralCode(
        partner.id,
        partner.partner_code,
        userId
      );

      return {
        hasReferralCode: true,
        referralCode: codeRecord,
        partner: {
          id: partner.id,
          partnerCode: partner.partner_code,
          displayName: partner.display_name,
        },
      };
    }

    // Check if user has an individual user referral code
    const readiness = await ReferralService.checkSchemaReadiness();
    if (!readiness.compatible) {
      return { hasReferralCode: false };
    }

    const userCodeRes = await pool.query(`
      SELECT *
      FROM public.referral_codes
      WHERE owner_user_id = $1 AND status = 'active'
      LIMIT 1
    `, [userId]);

    if (userCodeRes.rows.length > 0) {
      const row = userCodeRes.rows[0];
      return {
        hasReferralCode: true,
        referralCode: {
          id: row.id,
          code: row.code,
          referrer_type: row.referrer_type,
          referrer_id: row.referrer_id,
          partner_id: row.partner_id,
          owner_user_id: row.owner_user_id,
          status: row.status,
          click_count: row.click_count,
          signup_count: row.signup_count,
          metadata: row.metadata || {},
          created_at: row.created_at,
          updated_at: row.updated_at,
        },
      };
    }

    return { hasReferralCode: false };
  }

  /**
   * Validate a referral code publicly (safe response without sensitive data)
   */
  static async validateReferralCode(rawCode: string): Promise<ReferralCodeValidationResult> {
    const code = ReferralService.formatCanonicalCode(rawCode);

    // Mock store
    if (ReferralService.mockStoreOverride) {
      for (const rec of ReferralService.mockStoreOverride.codes.values()) {
        if (rec.code === code) {
          if (rec.status !== "active") {
            return {
              valid: false,
              code,
              status: rec.status,
              referrerType: rec.referrer_type,
              message: "This referral code is no longer active.",
            };
          }
          return {
            valid: true,
            code,
            status: rec.status,
            referrerType: rec.referrer_type,
            referrerName: "Official Partner",
            message: "Valid referral code.",
          };
        }
      }
      return {
        valid: false,
        code,
        status: "revoked",
        referrerType: "partner",
        message: "Referral code not found.",
      };
    }

    const readiness = await ReferralService.checkSchemaReadiness();
    if (!readiness.compatible) {
      return {
        valid: false,
        code,
        status: "revoked",
        referrerType: "partner",
        message: "Referral service is temporarily unavailable.",
      };
    }

    const pool = getDbPool();
    const result = await pool.query(`
      SELECT rc.*, p.display_name AS partner_name, p.status AS partner_status
      FROM public.referral_codes rc
      LEFT JOIN public.partners p ON rc.partner_id = p.id
      WHERE rc.code = $1
      LIMIT 1
    `, [code]);

    if (result.rows.length === 0) {
      return {
        valid: false,
        code,
        status: "revoked",
        referrerType: "partner",
        message: "Referral code not found.",
      };
    }

    const row = result.rows[0];
    if (row.status !== "active") {
      return {
        valid: false,
        code,
        status: row.status,
        referrerType: row.referrer_type,
        message: `Referral code is ${row.status}.`,
      };
    }

    if (row.partner_id && row.partner_status && row.partner_status !== "active") {
      return {
        valid: false,
        code,
        status: "paused",
        referrerType: row.referrer_type,
        message: `Referral code partner account is ${row.partner_status}.`,
      };
    }

    return {
      valid: true,
      code,
      status: "active",
      referrerType: row.referrer_type,
      referrerName: row.partner_name || "Partner",
      message: "Valid referral code.",
    };
  }

  /**
   * Record a referral landing visit (privacy-preserving)
   */
  static async recordReferralVisit(dto: CaptureReferralVisitDTO): Promise<{
    recorded: boolean;
    referralCode: string;
    visitId?: string;
  }> {
    const code = ReferralService.formatCanonicalCode(dto.referralCode);
    const sessionToken = (dto.visitorSessionId || "").trim();
    if (!sessionToken) {
      throw new ReferralValidationError("Visitor session ID is required for visit capture.");
    }

    const ipHash = ReferralService.hashIpAddress(dto.ipAddress);
    const deviceCategory = ReferralService.categorizeUserAgent(dto.userAgent);

    // Mock store
    if (ReferralService.mockStoreOverride) {
      let codeRecord: ReferralCodeRecord | undefined;
      for (const rec of ReferralService.mockStoreOverride.codes.values()) {
        if (rec.code === code) {
          codeRecord = rec;
          break;
        }
      }

      if (!codeRecord) {
        throw new ReferralNotFoundError(`Referral code '${code}' not found.`);
      }

      if (codeRecord.status !== "active") {
        throw new ReferralInactiveError(`Referral code '${code}' is inactive.`);
      }

      codeRecord.click_count += 1;
      codeRecord.updated_at = new Date();

      const visit: ReferralVisitRecord = {
        id: crypto.randomUUID(),
        referral_code_id: codeRecord.id,
        referral_code: code,
        visitor_session_id: sessionToken,
        landing_path: dto.landingPath || "/",
        ip_hash: ipHash,
        user_agent_category: deviceCategory,
        converted_to_signup: false,
        referred_user_id: null,
        created_at: new Date(),
      };
      ReferralService.mockStoreOverride.visits.set(visit.id, visit);

      return {
        recorded: true,
        referralCode: code,
        visitId: visit.id,
      };
    }

    const readiness = await ReferralService.checkSchemaReadiness();
    if (!readiness.compatible) {
      logger.warn("[recordReferralVisit] Schema not ready, skipping visit logging.");
      return { recorded: false, referralCode: code };
    }

    const pool = getDbPool();

    // 1. Validate code exists and owning partner (if partner-owned) is active
    const codeCheck = await pool.query(`
      SELECT rc.id, rc.status, rc.partner_id, p.status AS partner_status
      FROM public.referral_codes rc
      LEFT JOIN public.partners p ON rc.partner_id = p.id
      WHERE rc.code = $1
      LIMIT 1
    `, [code]);

    if (codeCheck.rows.length === 0) {
      throw new ReferralNotFoundError(`Referral code '${code}' not found.`);
    }

    const codeRow = codeCheck.rows[0];
    if (codeRow.status !== "active") {
      throw new ReferralInactiveError(`Referral code '${code}' is ${codeRow.status}.`);
    }
    if (codeRow.partner_id && codeRow.partner_status && codeRow.partner_status !== "active") {
      throw new ReferralInactiveError(`Referral code '${code}' belongs to a ${codeRow.partner_status} partner.`);
    }

    // 2. Increment click count and insert visit in transaction
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(`
        UPDATE public.referral_codes
        SET click_count = click_count + 1, updated_at = NOW()
        WHERE id = $1
      `, [codeRow.id]);

      const insertRes = await client.query(`
        INSERT INTO public.referral_visits (
          referral_code_id,
          referral_code,
          visitor_session_id,
          landing_path,
          ip_hash,
          user_agent_category,
          converted_to_signup
        ) VALUES ($1, $2, $3, $4, $5, $6, FALSE)
        RETURNING id
      `, [
        codeRow.id,
        code,
        sessionToken,
        dto.landingPath || "/",
        ipHash,
        deviceCategory,
      ]);

      await client.query("COMMIT");
      return {
        recorded: true,
        referralCode: code,
        visitId: insertRes.rows[0]?.id,
      };
    } catch (err: any) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Record registration/signup attribution for a newly registered user
   */
  static async recordSignupAttribution(dto: RecordSignupAttributionDTO): Promise<ReferralAttributionRecord> {
    const code = ReferralService.formatCanonicalCode(dto.referralCode);
    const userId = (dto.referredUserId || "").trim();

    if (!userId) {
      throw new ReferralValidationError("Referred user ID is required.");
    }

    // Mock store
    if (ReferralService.mockStoreOverride) {
      // 1. Check single attribution invariant
      for (const attr of ReferralService.mockStoreOverride.attributions.values()) {
        if (attr.referred_user_id === userId) {
          throw new ReferralConflictError("User is already attributed to a referrer.");
        }
      }

      // 2. Check referral code
      let codeRecord: ReferralCodeRecord | undefined;
      for (const rec of ReferralService.mockStoreOverride.codes.values()) {
        if (rec.code === code) {
          codeRecord = rec;
          break;
        }
      }

      if (!codeRecord) {
        throw new ReferralNotFoundError(`Referral code '${code}' not found.`);
      }

      if (codeRecord.status !== "active") {
        throw new ReferralInactiveError(`Referral code '${code}' is ${codeRecord.status}.`);
      }

      // 3. Self-referral prevention
      if (codeRecord.owner_user_id === userId) {
        throw new SelfReferralError();
      }
      if (codeRecord.partner_id) {
        const partnerOwnerId = ReferralService.mockStoreOverride.partnerUserMap.get(codeRecord.partner_id);
        if (partnerOwnerId === userId) {
          throw new SelfReferralError();
        }
      }

      // 4. Update code count
      codeRecord.signup_count += 1;
      codeRecord.updated_at = new Date();

      // 5. Update visit conversion if session match
      if (dto.visitorSessionId) {
        for (const visit of ReferralService.mockStoreOverride.visits.values()) {
          if (visit.visitor_session_id === dto.visitorSessionId && visit.referral_code_id === codeRecord.id) {
            visit.converted_to_signup = true;
            visit.referred_user_id = userId;
            break;
          }
        }
      }

      const attribution: ReferralAttributionRecord = {
        id: crypto.randomUUID(),
        referred_user_id: userId,
        referral_code_id: codeRecord.id,
        referral_code: code,
        referrer_type: codeRecord.referrer_type,
        referrer_id: codeRecord.referrer_id,
        partner_id: codeRecord.partner_id,
        attribution_status: "attributed",
        capture_channel: dto.captureChannel || "landing_cookie",
        attribution_metadata: dto.metadata || {},
        captured_at: new Date(),
        attributed_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      ReferralService.mockStoreOverride.attributions.set(attribution.id, attribution);
      return attribution;
    }

    const readiness = await ReferralService.checkSchemaReadiness();
    if (!readiness.compatible) {
      throw new ReferralSchemaNotReadyError("Referral attribution schema migration is required.", readiness.missingElements);
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // 1. Check existing attribution (Single Attribution Invariant)
      const existing = await client.query(`
        SELECT id, referral_code
        FROM public.referral_attributions
        WHERE referred_user_id = $1
        LIMIT 1
      `, [userId]);

      if (existing.rows.length > 0) {
        throw new ReferralConflictError("User is already attributed to a referrer.");
      }

      // 2. Fetch code details and partner info (enforce active partner status)
      const codeRes = await client.query(`
        SELECT rc.*, p.user_id AS partner_user_id, p.status AS partner_status
        FROM public.referral_codes rc
        LEFT JOIN public.partners p ON rc.partner_id = p.id
        WHERE rc.code = $1
        LIMIT 1
      `, [code]);

      if (codeRes.rows.length === 0) {
        throw new ReferralNotFoundError(`Referral code '${code}' not found.`);
      }

      const codeRow = codeRes.rows[0];
      if (codeRow.status !== "active") {
        throw new ReferralInactiveError(`Referral code '${code}' is ${codeRow.status}.`);
      }
      if (codeRow.partner_id && codeRow.partner_status && codeRow.partner_status !== "active") {
        throw new ReferralInactiveError(`Referral code '${code}' partner account is ${codeRow.partner_status}.`);
      }

      // 3. Prevent self-referral
      if (codeRow.owner_user_id === userId || codeRow.partner_user_id === userId) {
        throw new SelfReferralError();
      }

      // 4. Increment signup count
      await client.query(`
        UPDATE public.referral_codes
        SET signup_count = signup_count + 1, updated_at = NOW()
        WHERE id = $1
      `, [codeRow.id]);

      // 5. Update visit conversion if visitorSessionId provided
      if (dto.visitorSessionId) {
        await client.query(`
          UPDATE public.referral_visits
          SET converted_to_signup = TRUE, referred_user_id = $1
          WHERE visitor_session_id = $2 AND referral_code_id = $3
        `, [userId, dto.visitorSessionId, codeRow.id]);
      }

      // 6. Insert attribution record
      const attrRes = await client.query(`
        INSERT INTO public.referral_attributions (
          referred_user_id,
          referral_code_id,
          referral_code,
          referrer_type,
          referrer_id,
          partner_id,
          attribution_status,
          capture_channel,
          attribution_metadata,
          captured_at,
          attributed_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 'attributed', $7, $8, NOW(), NOW())
        RETURNING *
      `, [
        userId,
        codeRow.id,
        code,
        codeRow.referrer_type,
        codeRow.referrer_id,
        codeRow.partner_id,
        dto.captureChannel || "landing_cookie",
        JSON.stringify(dto.metadata || {}),
      ]);

      await client.query("COMMIT");

      const row = attrRes.rows[0];
      return {
        id: row.id,
        referred_user_id: row.referred_user_id,
        referral_code_id: row.referral_code_id,
        referral_code: row.referral_code,
        referrer_type: row.referrer_type,
        referrer_id: row.referrer_id,
        partner_id: row.partner_id,
        attribution_status: row.attribution_status,
        capture_channel: row.capture_channel,
        attribution_metadata: row.attribution_metadata || {},
        captured_at: row.captured_at,
        attributed_at: row.attributed_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    } catch (err: any) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Check attribution status for a user
   */
  static async getUserAttributionStatus(userId: string): Promise<{
    isAttributed: boolean;
    attribution?: {
      referralCode: string;
      referrerType: ReferrerType;
      attributionStatus: AttributionStatus;
      attributedAt: Date | string;
    };
  }> {
    if (ReferralService.mockStoreOverride) {
      for (const attr of ReferralService.mockStoreOverride.attributions.values()) {
        if (attr.referred_user_id === userId) {
          return {
            isAttributed: true,
            attribution: {
              referralCode: attr.referral_code,
              referrerType: attr.referrer_type,
              attributionStatus: attr.attribution_status,
              attributedAt: attr.attributed_at,
            },
          };
        }
      }
      return { isAttributed: false };
    }

    const readiness = await ReferralService.checkSchemaReadiness();
    if (!readiness.compatible) {
      return { isAttributed: false };
    }

    const pool = getDbPool();
    const res = await pool.query(`
      SELECT referral_code, referrer_type, attribution_status, attributed_at
      FROM public.referral_attributions
      WHERE referred_user_id = $1
      LIMIT 1
    `, [userId]);

    if (res.rows.length === 0) {
      return { isAttributed: false };
    }

    const row = res.rows[0];
    return {
      isAttributed: true,
      attribution: {
        referralCode: row.referral_code,
        referrerType: row.referrer_type,
        attributionStatus: row.attribution_status,
        attributedAt: row.attributed_at,
      },
    };
  }

  /**
   * List attributions for a partner (for the Partner Dashboard Referrals tab)
   */
  static async listAttributionsForPartner(partnerId: string, params?: { page?: number; limit?: number }): Promise<{
    attributions: Array<{
      id: string;
      referralCode: string;
      status: AttributionStatus;
      capturedAt: Date | string;
      attributedAt: Date | string;
      maskedUser: string;
    }>;
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Math.max(1, params?.page || 1);
    const limit = Math.min(100, Math.max(1, params?.limit || 20));

    if (ReferralService.mockStoreOverride) {
      const list: Array<{
        id: string;
        referralCode: string;
        status: AttributionStatus;
        capturedAt: Date | string;
        attributedAt: Date | string;
        maskedUser: string;
      }> = [];

      for (const attr of ReferralService.mockStoreOverride.attributions.values()) {
        if (attr.partner_id === partnerId) {
          list.push({
            id: attr.id,
            referralCode: attr.referral_code,
            status: attr.attribution_status,
            capturedAt: attr.captured_at,
            attributedAt: attr.attributed_at,
            maskedUser: `User ${attr.referred_user_id.slice(0, 4)}***`,
          });
        }
      }

      return {
        attributions: list.slice((page - 1) * limit, page * limit),
        total: list.length,
        page,
        limit,
      };
    }

    const readiness = await ReferralService.checkSchemaReadiness();
    if (!readiness.compatible) {
      return { attributions: [], total: 0, page, limit };
    }

    const offset = (page - 1) * limit;
    const pool = getDbPool();

    const [rowsRes, countRes] = await Promise.all([
      pool.query(`
        SELECT 
          ra.id,
          ra.referral_code,
          ra.attribution_status,
          ra.captured_at,
          ra.attributed_at,
          up.display_name,
          u.email
        FROM public.referral_attributions ra
        LEFT JOIN public.users u ON ra.referred_user_id = u.id
        LEFT JOIN public.user_profiles up ON up.user_id = ra.referred_user_id
        WHERE ra.partner_id = $1
        ORDER BY ra.attributed_at DESC
        LIMIT $2 OFFSET $3
      `, [partnerId, limit, offset]),
      pool.query(`
        SELECT COUNT(*)::int AS total
        FROM public.referral_attributions
        WHERE partner_id = $1
      `, [partnerId]),
    ]);

    const attributions = rowsRes.rows.map((row: any) => {
      let maskedUser = "Referred Learner";
      if (row.email && typeof row.email === "string" && row.email.includes("@")) {
        const [name, domain] = row.email.split("@");
        const prefix = name.length <= 2 ? `${name[0] || "*"}*` : `${name.slice(0, 2)}***`;
        maskedUser = `${prefix}@${domain}`;
      } else if (row.display_name && typeof row.display_name === "string") {
        const trimmed = row.display_name.trim();
        if (trimmed.length > 0) {
          maskedUser = trimmed.length <= 2 ? `${trimmed[0]}***` : `${trimmed.slice(0, 2)}***`;
        }
      }
      return {
        id: row.id,
        referralCode: row.referral_code,
        status: row.attribution_status as AttributionStatus,
        capturedAt: row.captured_at,
        attributedAt: row.attributed_at,
        maskedUser,
      };
    });

    return {
      attributions,
      total: countRes.rows[0]?.total || 0,
      page,
      limit,
    };
  }

  /**
   * Get partner referral summary metrics (clicks, unique visitors, signups by status, conversion rate)
   */
  static async getPartnerReferralSummary(partnerId: string): Promise<{
    referralCode: string;
    totalClicks: number;
    uniqueVisitors: number;
    totalSignups: number;
    pendingAttributions: number;
    invalidOrRevokedAttributions: number;
    conversionRatePercent: number;
  }> {
    if (ReferralService.mockStoreOverride) {
      let referralCode = "";
      let totalClicks = 0;
      const uniqueSessions = new Set<string>();

      for (const rec of ReferralService.mockStoreOverride.codes.values()) {
        if (rec.partner_id === partnerId) {
          if (!referralCode || rec.status === "active") {
            referralCode = rec.code;
          }
          totalClicks += Number(rec.click_count || 0);
        }
      }

      for (const visit of ReferralService.mockStoreOverride.visits.values()) {
        if (
          ReferralService.mockStoreOverride.codes.get(visit.referral_code_id)?.partner_id === partnerId
        ) {
          uniqueSessions.add(visit.visitor_session_id);
        }
      }

      let attributedCount = 0;
      let pendingCount = 0;
      let invalidCount = 0;
      for (const attr of ReferralService.mockStoreOverride.attributions.values()) {
        if (attr.partner_id === partnerId) {
          if (attr.attribution_status === "attributed") attributedCount++;
          else if (attr.attribution_status === "pending_verification") pendingCount++;
          else invalidCount++;
        }
      }

      const rate = totalClicks > 0 ? (attributedCount / totalClicks) * 100 : 0;
      return {
        referralCode,
        totalClicks,
        uniqueVisitors: uniqueSessions.size,
        totalSignups: attributedCount,
        pendingAttributions: pendingCount,
        invalidOrRevokedAttributions: invalidCount,
        conversionRatePercent: Math.round(rate * 100) / 100,
      };
    }

    const readiness = await ReferralService.checkSchemaReadiness();
    if (!readiness.compatible) {
      return {
        referralCode: "",
        totalClicks: 0,
        uniqueVisitors: 0,
        totalSignups: 0,
        pendingAttributions: 0,
        invalidOrRevokedAttributions: 0,
        conversionRatePercent: 0,
      };
    }

    const pool = getDbPool();
    const [codeRes, visitRes, attrRes] = await Promise.all([
      pool.query(`
        SELECT code, click_count, signup_count
        FROM public.referral_codes
        WHERE partner_id = $1
        ORDER BY (status = 'active') DESC, created_at DESC
        LIMIT 1
      `, [partnerId]),
      pool.query(`
        SELECT
          COUNT(rv.id)::int AS total_clicks,
          COUNT(DISTINCT rv.visitor_session_id)::int AS unique_visitors
        FROM public.referral_visits rv
        JOIN public.referral_codes rc ON rc.id = rv.referral_code_id
        WHERE rc.partner_id = $1
      `, [partnerId]),
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE attribution_status = 'attributed')::int AS attributed_signups,
          COUNT(*) FILTER (WHERE attribution_status = 'pending_verification')::int AS pending_attributions,
          COUNT(*) FILTER (WHERE attribution_status IN ('invalid', 'revoked'))::int AS invalid_or_revoked_attributions
        FROM public.referral_attributions
        WHERE partner_id = $1
      `, [partnerId]),
    ]);

    const codeRow = codeRes.rows[0];
    const visitRow = visitRes.rows[0];
    const attrRow = attrRes.rows[0];

    const totalClicks = Number(visitRow?.total_clicks ?? codeRow?.click_count ?? 0);
    const uniqueVisitors = Number(visitRow?.unique_visitors ?? 0);
    const totalSignups = Number(attrRow?.attributed_signups ?? codeRow?.signup_count ?? 0);
    const pendingAttributions = Number(attrRow?.pending_attributions ?? 0);
    const invalidOrRevokedAttributions = Number(attrRow?.invalid_or_revoked_attributions ?? 0);

    const rate = totalClicks > 0 ? (totalSignups / totalClicks) * 100 : 0;

    return {
      referralCode: codeRow?.code || "",
      totalClicks,
      uniqueVisitors,
      totalSignups,
      pendingAttributions,
      invalidOrRevokedAttributions,
      conversionRatePercent: Math.round(rate * 100) / 100,
    };
  }
}
