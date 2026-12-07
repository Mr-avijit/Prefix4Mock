// backend/src/services/partner.service.ts
import { getPrismaClient } from "../config/prisma";
import { getDbPool } from "../config/db";
import { logger } from "../utils/logger";

// =============================================================================
// ERROR HIERARCHY
// =============================================================================

export class PartnerValidationError extends Error {
  readonly statusCode = 400;
  readonly code = "PARTNER_VALIDATION_ERROR";
  constructor(message: string) {
    super(message);
    this.name = "PartnerValidationError";
  }
}

export class PartnerNotFoundError extends Error {
  readonly statusCode = 404;
  readonly code = "PARTNER_NOT_FOUND";
  constructor(message: string) {
    super(message);
    this.name = "PartnerNotFoundError";
  }
}

export class PartnerConflictError extends Error {
  readonly statusCode = 409;
  readonly code = "PARTNER_CONFLICT";
  constructor(message: string) {
    super(message);
    this.name = "PartnerConflictError";
  }
}

export class PartnerLifecycleError extends Error {
  readonly statusCode = 400;
  readonly code = "INVALID_LIFECYCLE_TRANSITION";
  constructor(message: string) {
    super(message);
    this.name = "PartnerLifecycleError";
  }
}

export class PartnerSchemaNotReadyError extends Error {
  readonly statusCode = 503;
  readonly code = "SCHEMA_MIGRATION_REQUIRED";
  readonly missingElements: string[];
  constructor(message: string, missingElements: string[] = []) {
    super(message);
    this.name = "PartnerSchemaNotReadyError";
    this.missingElements = missingElements;
  }
}

export class PartnerForbiddenError extends Error {
  readonly statusCode = 403;
  readonly code = "PARTNER_ELIGIBILITY_DENIED";
  constructor(message: string) {
    super(message);
    this.name = "PartnerForbiddenError";
  }
}

// =============================================================================
// TYPES & INTERFACES
// =============================================================================

export type PartnerStatus = "active" | "paused" | "suspended" | "terminated";

export interface SchemaReadinessResult {
  compatible: boolean;
  status: "compatible" | "incompatible" | "pool_timeout" | "connection_failure" | "operational_error";
  tablesExist: boolean;
  missingElements: string[];
  error?: string;
}

export interface PartnerRecord {
  id: string;
  user_id: string;
  partner_code: string;
  display_name: string;
  contact_email: string;
  contact_phone: string | null;
  share_percentage: number | string;
  status: PartnerStatus;
  bank_account_details: Record<string, any>;
  notes: string | null;
  created_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface CreatePartnerDTO {
  mode?: "link_expert";
  userId: string;
  partnerCode: string;
  displayName: string;
  contactEmail: string;
  contactPhone?: string | null;
  sharePercentage: number;
  bankAccountDetails?: Record<string, any>;
  notes?: string | null;
}

export interface CreateNewPartnerUserDTO {
  mode: "create_user";
  partnerCode: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  contactEmail: string;
  contactPhone?: string | null;
  sharePercentage: number;
  notes?: string | null;
}

export interface PartnerMockUserRecord {
  id: string;
  email: string;
  phone?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  account_status: string;
  onboarding_completed: boolean;
  roles: string[];
  expert_profile?: {
    id?: string;
    verification_status: string;
    specialization?: string | null;
    designation?: string | null;
  } | null;
}

export interface EligibleExpertCandidate {
  id: string;
  email: string;
  phone: string | null;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  primary_role: string;
  roles: string[];
  account_status: string;
  onboarding_completed: boolean;
  expert_profile_exists: boolean;
  verification_status: string | null;
  existing_partner_id: string | null;
  existing_partner_code: string | null;
  existing_partner_status: PartnerStatus | null;
  eligible: boolean;
  ineligibility_reason: string | null;
}

export interface UpdatePartnerProfileDTO {
  displayName?: string;
  contactEmail?: string;
  contactPhone?: string | null;
  bankAccountDetails?: Record<string, any>;
  notes?: string | null;
}

export interface ListPartnersParams {
  status?: PartnerStatus;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: "created_at" | "display_name" | "share_percentage" | "status";
  sortOrder?: "asc" | "desc";
}

export interface PartnerCouponsSummary {
  id: string;
  partner_id: string;
  coupon_id: string;
  assigned_at: Date | string;
  assigned_by: string | null;
  coupon_code?: string;
  discount_type?: string;
  discount_value?: number;
  coupon_status?: string;
  usage_limit?: number | null;
  per_user_limit?: number | null;
  starts_at?: Date | string | null;
  ends_at?: Date | string | null;
  times_redeemed?: number;
  max_discount?: number | string | null;
  minimum_order_value?: number | string | null;
  display_title?: string | null;
  campaign_name?: string | null;
}

// Valid lifecycle state machine transitions
const ALLOWED_TRANSITIONS: Record<PartnerStatus, PartnerStatus[]> = {
  active: ["paused", "suspended", "terminated"],
  paused: ["active", "suspended", "terminated"],
  suspended: ["active", "paused", "terminated"],
  terminated: [], // Terminal status: cannot transition out
};

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class PartnerService {
  private static schemaReadinessCache: SchemaReadinessResult | null = null;
  private static lastSchemaCheckAt = 0;
  private static readonly SCHEMA_CHECK_CACHE_TTL_MS = 60000;
  private static schemaCompatibilityOverride: Partial<SchemaReadinessResult> | null = null;

  // Mock store and optional DB pool override for isolated testing
  private static mockStoreOverride: {
    partners: Map<string, PartnerRecord>;
    partnerCoupons: Map<string, PartnerCouponsSummary>;
    auditLogs: Array<any>;
    users: Map<string, PartnerMockUserRecord>;
  } | null = null;
  private static dbPoolOverride: ReturnType<typeof getDbPool> | null = null;

  public static resolveDbPool(): ReturnType<typeof getDbPool> {
    return PartnerService.dbPoolOverride || getDbPool();
  }

  /**
   * Inject a custom PostgreSQL pool (used in tests to verify real SQL & TX rollback behavior).
   */
  static setDbPoolOverride(pool: any | null): void {
    PartnerService.dbPoolOverride = pool as ReturnType<typeof getDbPool> | null;
  }

  /**
   * Reset schema check cache
   */
  static resetSchemaCheckCache(): void {
    PartnerService.schemaReadinessCache = null;
    PartnerService.lastSchemaCheckAt = 0;
  }

  /**
   * Set compatibility override (used for testing without mutating live DB)
   */
  static setSchemaCompatibilityOverride(override: Partial<SchemaReadinessResult> | null): void {
    PartnerService.schemaCompatibilityOverride = override;
  }

  /**
   * Enable in-memory mock store for test environments without live tables
   */
  static setMockStoreOverride(enabled: boolean): void {
    if (enabled) {
      PartnerService.mockStoreOverride = {
        partners: new Map(),
        partnerCoupons: new Map(),
        auditLogs: [],
        users: new Map(),
      };
    } else {
      PartnerService.mockStoreOverride = null;
    }
  }

  static seedMockUser(user: PartnerMockUserRecord): void {
    if (!PartnerService.mockStoreOverride) {
      PartnerService.setMockStoreOverride(true);
    }
    PartnerService.mockStoreOverride!.users.set(user.id, {
      ...user,
      email: user.email.trim().toLowerCase(),
      roles: user.roles.map((r) => r.toLowerCase()),
    });
  }

  static getMockUsers(): PartnerMockUserRecord[] {
    return PartnerService.mockStoreOverride
      ? Array.from(PartnerService.mockStoreOverride.users.values())
      : [];
  }

  /**
   * Inspect audit logs captured in mock store
   */
  static getMockAuditLogs(): Array<any> {
    return PartnerService.mockStoreOverride?.auditLogs || [];
  }

  /**
   * Check whether database schema contains required Phase 1 Partner tables
   */
  static async checkSchemaCompatibility(forceRefresh = false): Promise<SchemaReadinessResult> {
    if (PartnerService.schemaCompatibilityOverride) {
      return {
        compatible: PartnerService.schemaCompatibilityOverride.compatible ?? false,
        status: PartnerService.schemaCompatibilityOverride.status ?? "incompatible",
        tablesExist: PartnerService.schemaCompatibilityOverride.tablesExist ?? false,
        missingElements: PartnerService.schemaCompatibilityOverride.missingElements ?? [],
        error: PartnerService.schemaCompatibilityOverride.error,
      };
    }

    const now = Date.now();
    if (
      !forceRefresh &&
      PartnerService.schemaReadinessCache &&
      now - PartnerService.lastSchemaCheckAt < PartnerService.SCHEMA_CHECK_CACHE_TTL_MS
    ) {
      return PartnerService.schemaReadinessCache;
    }

    try {
      const pool = PartnerService.resolveDbPool();
      const res = await pool.query<{ table_name: string }>(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN ('partners', 'partner_coupons', 'partner_earnings', 'partner_payouts')
      `);

      const existingTables = new Set(res.rows.map((r) => r.table_name.toLowerCase()));
      const required = ["partners", "partner_coupons", "partner_earnings", "partner_payouts"];
      const missingElements = required
        .filter((tbl) => !existingTables.has(tbl))
        .map((tbl) => `table public.${tbl}`);

      const compatible = missingElements.length === 0;
      const result: SchemaReadinessResult = {
        compatible,
        status: compatible ? "compatible" : "incompatible",
        tablesExist: existingTables.has("partners"),
        missingElements,
      };

      PartnerService.schemaReadinessCache = result;
      PartnerService.lastSchemaCheckAt = now;
      return result;
    } catch (err: any) {
      logger.error("[PartnerService] Schema check query failed:", err.message || err);
      return {
        compatible: false,
        status: "operational_error",
        tablesExist: false,
        missingElements: [],
        error: err.message || String(err),
      };
    }
  }

  /**
   * Guard checking schema readiness before database operations
   */
  static async assertSchemaReady(): Promise<void> {
    const readiness = await PartnerService.checkSchemaCompatibility();
    if (!readiness.compatible) {
      throw new PartnerSchemaNotReadyError(
        `Partner management system requires Migration 0063 to be applied. Missing: ${readiness.missingElements.join(", ") || "schema tables"}`,
        readiness.missingElements
      );
    }
  }

  // ===========================================================================
  // VALIDATION HELPERS
  // ===========================================================================

  /**
   * Validate Partner Code format: 3-50 chars, alphanumeric with dashes/underscores
   */
  static normalizeAndValidatePartnerCode(code: string): string {
    if (!code || typeof code !== "string") {
      throw new PartnerValidationError("Partner code is required and must be a string");
    }
    const normalized = code.trim().toUpperCase();
    if (normalized.length < 3 || normalized.length > 50) {
      throw new PartnerValidationError("Partner code must be between 3 and 50 characters");
    }
    const validPattern = /^[A-Z0-9_-]+$/;
    if (!validPattern.test(normalized)) {
      throw new PartnerValidationError(
        "Partner code may only contain uppercase letters, numbers, hyphens, and underscores"
      );
    }
    return normalized;
  }

  /**
   * Validate Share Percentage: 0.00 to 100.00, maximum 2 decimal places
   */
  static validateSharePercentage(share: number): number {
    if (typeof share !== "number" || isNaN(share)) {
      throw new PartnerValidationError("Share percentage must be a valid number");
    }
    if (share < 0 || share > 100) {
      throw new PartnerValidationError("Share percentage must be between 0.00 and 100.00 percent");
    }
    // Check max 2 decimal places
    const factor = Math.round(share * 100);
    if (Math.abs(share - factor / 100) > 0.00001) {
      throw new PartnerValidationError("Share percentage cannot have more than 2 decimal places");
    }
    return Number(share.toFixed(2));
  }

  /**
   * Validate Email format
   */
  static validateEmail(email: string): string {
    if (!email || typeof email !== "string") {
      throw new PartnerValidationError("Contact email is required");
    }
    const normalized = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalized) || normalized.length > 320) {
      throw new PartnerValidationError("Contact email must be a valid email address");
    }
    return normalized;
  }

  /**
   * Validate optional contact phone format (max 20 chars for PostgreSQL VARCHAR(20)).
   */
  static validateContactPhone(phone?: string | null): string | null {
    if (phone === undefined || phone === null) {
      return null;
    }
    if (typeof phone !== "string") {
      throw new PartnerValidationError("Contact phone must be a string");
    }
    const trimmed = phone.trim();
    if (!trimmed) {
      return null;
    }
    if (trimmed.length > 20 || !/^\+?[0-9\s()-]{7,20}$/.test(trimmed)) {
      throw new PartnerValidationError(
        "Contact phone must be 7-20 characters containing digits, spaces, parentheses, hyphens, or leading +"
      );
    }
    const digits = trimmed.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) {
      throw new PartnerValidationError("Contact phone must contain between 7 and 15 digits");
    }
    return trimmed;
  }

  private static validatePartnerBaseConfig(input: {
    partnerCode: string;
    displayName: string;
    contactEmail: string;
    contactPhone?: string | null;
    sharePercentage: number;
    notes?: string | null;
  }) {
    const partnerCode = PartnerService.normalizeAndValidatePartnerCode(input.partnerCode);
    const contactEmail = PartnerService.validateEmail(input.contactEmail);
    const contactPhone = PartnerService.validateContactPhone(input.contactPhone);
    const sharePercentage = PartnerService.validateSharePercentage(input.sharePercentage);

    if (!input.displayName || typeof input.displayName !== "string" || input.displayName.trim().length === 0) {
      throw new PartnerValidationError("Display name is required");
    }
    const displayName = input.displayName.trim();
    if (displayName.length > 150) {
      throw new PartnerValidationError("Display name cannot exceed 150 characters");
    }

    const notes =
      typeof input.notes === "string" && input.notes.trim().length > 0
        ? input.notes.trim()
        : null;
    if (notes && notes.length > 2000) {
      throw new PartnerValidationError("Administrative notes cannot exceed 2000 characters");
    }

    return { partnerCode, contactEmail, contactPhone, sharePercentage, displayName, notes };
  }

  private static splitDisplayName(displayName: string, explicitFirst?: string, explicitLast?: string): {
    firstName: string;
    lastName: string;
    profileDisplayName: string;
  } {
    const cleanedDisplay = displayName.trim().slice(0, 100);
    if (explicitFirst && explicitFirst.trim()) {
      return {
        firstName: explicitFirst.trim().slice(0, 100),
        lastName: (explicitLast || "").trim().slice(0, 100),
        profileDisplayName: cleanedDisplay,
      };
    }
    const parts = displayName.trim().split(/\s+/).filter(Boolean);
    const firstName = (parts[0] || "Partner").slice(0, 100);
    const lastName = parts.slice(1).join(" ").slice(0, 100);
    return { firstName, lastName, profileDisplayName: cleanedDisplay };
  }

  /**
   * Authoritative server-side Mode B Expert eligibility evaluation.
   * Note: PostgreSQL `verification_status_enum` supports `verified` (no `approved` enum value).
   */
  static evaluateExpertEligibility(input: {
    accountStatus?: string | null;
    onboardingCompleted?: boolean | null;
    roles: string[];
    hasExpertProfile: boolean;
    verificationStatus?: string | null;
    existingPartnerStatus?: string | null;
    existingPartnerCode?: string | null;
  }): {
    eligible: boolean;
    reason: string | null;
    httpStatus: 400 | 403 | 409 | null;
  } {
    const normalizedRoles = Array.from(new Set(input.roles.map((r) => r.trim().toLowerCase()).filter(Boolean)));
    const accountStatus = (input.accountStatus || "").toLowerCase();
    const verifStatus = input.verificationStatus ? input.verificationStatus.toLowerCase() : null;
    const partnerStatus = input.existingPartnerStatus ? input.existingPartnerStatus.toLowerCase() : null;

    if (partnerStatus === "terminated") {
      const codeInfo = input.existingPartnerCode ? ` (${input.existingPartnerCode})` : "";
      return {
        eligible: false,
        reason: `Cannot designate user: existing partner designation${codeInfo} is permanently terminated.`,
        httpStatus: 409,
      };
    }

    if (partnerStatus) {
      return {
        eligible: false,
        reason: `User is already designated as a partner (${partnerStatus}).`,
        httpStatus: 409,
      };
    }

    if (!["active", "approved"].includes(accountStatus)) {
      return {
        eligible: false,
        reason: `User account status is '${accountStatus || "unknown"}'; an active account is required.`,
        httpStatus: 403,
      };
    }

    if (normalizedRoles.includes("admin")) {
      return {
        eligible: false,
        reason: "Administrative accounts cannot be designated as Partners.",
        httpStatus: 403,
      };
    }

    if (!normalizedRoles.includes("expert")) {
      return {
        eligible: false,
        reason: "Only users holding the 'expert' role can be designated as Partners.",
        httpStatus: 403,
      };
    }

    if (input.onboardingCompleted !== true) {
      return {
        eligible: false,
        reason: "Target Expert must complete onboarding before Partner designation.",
        httpStatus: 400,
      };
    }

    if (!input.hasExpertProfile) {
      return {
        eligible: false,
        reason: "Expert profile not found. Complete verified Expert credentials are required.",
        httpStatus: 400,
      };
    }

    if (verifStatus === "rejected") {
      return {
        eligible: false,
        reason: "Expert credentials verification was rejected.",
        httpStatus: 403,
      };
    }

    if (verifStatus !== "verified") {
      return {
        eligible: false,
        reason: `Expert verification status is '${verifStatus || "pending"}'; 'verified' status is required.`,
        httpStatus: 409,
      };
    }

    return { eligible: true, reason: null, httpStatus: null };
  }

  private static throwEligibilityError(evaluation: {
    reason: string | null;
    httpStatus: 400 | 403 | 409 | null;
  }): never {
    const message = evaluation.reason || "User is not eligible for Partner designation";
    if (evaluation.httpStatus === 409) {
      throw new PartnerConflictError(message);
    }
    if (evaluation.httpStatus === 403) {
      throw new PartnerForbiddenError(message);
    }
    throw new PartnerValidationError(message);
  }

  /**
   * Record operation in audit_logs
   */
  static async recordAuditLog(
    actorUserId: string | null,
    action: string,
    resourceId: string,
    beforeData: any,
    afterData: any
  ): Promise<void> {
    try {
      if (PartnerService.mockStoreOverride) {
        PartnerService.mockStoreOverride.auditLogs.push({
          actor_user_id: actorUserId,
          actor_role: "admin",
          action,
          resource_type: "partner",
          resource_id: resourceId,
          before_data: beforeData,
          after_data: afterData,
          created_at: new Date().toISOString(),
        });
        return;
      }

      const pool = PartnerService.resolveDbPool();
      await pool.query(
        `INSERT INTO public.audit_logs (
          actor_user_id, actor_role, action, resource_type, resource_id, before_data, after_data, created_at
        ) VALUES ($1, 'admin', $2, 'partner', $3, $4, $5, NOW())`,
        [
          actorUserId,
          action,
          resourceId,
          beforeData ? JSON.stringify(beforeData) : null,
          afterData ? JSON.stringify(afterData) : null,
        ]
      );
    } catch (err: any) {
      logger.warn(`[PartnerService] Failed to record audit log: ${err.message || err}`);
    }
  }

  // ===========================================================================
  // PARTNER CREATION & DESIGNATION (MODE A & MODE B)
  // ===========================================================================

  /**
   * Mode A: Create a brand-new Partner-only user (passwordless) and Partner designation atomically.
   * Assigns NO Student/Aspirant/Expert/Admin role so access stays isolated to Partner Workspace.
   */
  static async createPartnerUser(
    adminUserId: string,
    dto: CreateNewPartnerUserDTO
  ): Promise<
    PartnerRecord & {
      mode: "create_user";
      user: {
        id: string;
        email: string;
        phone: string | null;
        account_status: string;
        onboarding_completed: boolean;
        roles: string[];
        registration_method: string;
      };
    }
  > {
    if (!adminUserId || typeof adminUserId !== "string") {
      throw new PartnerValidationError("Authenticated administrator ID is required");
    }

    const { partnerCode, contactEmail, contactPhone, sharePercentage, displayName, notes } =
      PartnerService.validatePartnerBaseConfig(dto);
    const { firstName, lastName, profileDisplayName } = PartnerService.splitDisplayName(
      displayName,
      dto.firstName,
      dto.lastName
    );

    if (PartnerService.mockStoreOverride) {
      for (const existingUser of PartnerService.mockStoreOverride.users.values()) {
        if (existingUser.email.toLowerCase() === contactEmail) {
          throw new PartnerConflictError(
            `A user with email '${contactEmail}' already exists. If they are a verified Expert, switch to Mode B to designate them.`
          );
        }
        if (contactPhone && existingUser.phone && existingUser.phone === contactPhone) {
          throw new PartnerConflictError("A user with this contact phone number already exists.");
        }
      }
      for (const p of PartnerService.mockStoreOverride.partners.values()) {
        if (p.partner_code === partnerCode) {
          throw new PartnerConflictError(`Partner code '${partnerCode}' is already in use`);
        }
      }

      const newUserId = `mock-user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const mockUser: PartnerMockUserRecord = {
        id: newUserId,
        email: contactEmail,
        phone: contactPhone,
        first_name: firstName,
        last_name: lastName,
        display_name: profileDisplayName,
        account_status: "active",
        onboarding_completed: true,
        roles: [],
        expert_profile: null,
      };
      const newPartner: PartnerRecord = {
        id: `mock-partner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        user_id: newUserId,
        partner_code: partnerCode,
        display_name: displayName,
        contact_email: contactEmail,
        contact_phone: contactPhone,
        share_percentage: sharePercentage,
        status: "active",
        bank_account_details: {},
        notes,
        created_by: adminUserId,
        created_at: new Date(),
        updated_at: new Date(),
      };

      PartnerService.mockStoreOverride.users.set(newUserId, mockUser);
      PartnerService.mockStoreOverride.partners.set(newPartner.id, newPartner);
      await PartnerService.recordAuditLog(adminUserId, "PARTNER_USER_CREATED", newPartner.id, null, {
        mode: "create_user",
        user_id: newUserId,
        partner_code: partnerCode,
        share_percentage: sharePercentage,
        status: "active",
      });

      return {
        ...newPartner,
        mode: "create_user",
        user: {
          id: newUserId,
          email: contactEmail,
          phone: contactPhone,
          account_status: "active",
          onboarding_completed: true,
          roles: [],
          registration_method: "admin_created",
        },
      };
    }

    await PartnerService.assertSchemaReady();
    const pool = PartnerService.resolveDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [contactEmail]);

      const emailCheck = await client.query(
        "SELECT id FROM public.users WHERE LOWER(email) = $1 FOR UPDATE",
        [contactEmail]
      );
      if (emailCheck.rowCount && emailCheck.rowCount > 0) {
        throw new PartnerConflictError(
          `A user with email '${contactEmail}' already exists. If they are a verified Expert, switch to Mode B to designate them.`
        );
      }

      if (contactPhone) {
        const phoneCheck = await client.query(
          "SELECT id FROM public.users WHERE phone = $1 FOR UPDATE",
          [contactPhone]
        );
        if (phoneCheck.rowCount && phoneCheck.rowCount > 0) {
          throw new PartnerConflictError("A user with this contact phone number already exists.");
        }
      }

      const existingCode = await client.query(
        "SELECT id FROM public.partners WHERE UPPER(partner_code) = $1 FOR UPDATE",
        [partnerCode]
      );
      if (existingCode.rowCount && existingCode.rowCount > 0) {
        throw new PartnerConflictError(`Partner code '${partnerCode}' is already in use`);
      }

      const userInsertRes = await client.query<{ id: string }>(
        `INSERT INTO public.users (
          id, email, phone, account_status,
          email_verified_at, onboarding_completed, onboarding_step,
          registration_method, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), $1, $2, 'active',
          NOW(), true, 'completed',
          'admin_created', NOW(), NOW()
        ) RETURNING id`,
        [contactEmail, contactPhone]
      );
      const createdUserId = userInsertRes.rows[0].id;

      await client.query(
        `INSERT INTO public.user_profiles (
          id, user_id, first_name, last_name, display_name,
          onboarding_completed, onboarding_step, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, $4,
          true, 'completed', NOW(), NOW()
        )`,
        [createdUserId, firstName, lastName, profileDisplayName]
      );

      // Mode A creates a Partner-only designation without assigning student/aspirant/expert/admin roles.
      const insertPartnerRes = await client.query<PartnerRecord>(
        `INSERT INTO public.partners (
          user_id, partner_code, display_name, contact_email, contact_phone,
          share_percentage, status, bank_account_details, notes, created_by,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 'active', '{}'::jsonb, $7, $8, NOW(), NOW())
        RETURNING *`,
        [
          createdUserId,
          partnerCode,
          displayName,
          contactEmail,
          contactPhone,
          sharePercentage,
          notes,
          adminUserId,
        ]
      );
      const createdPartner = insertPartnerRes.rows[0];

      await client.query(
        `INSERT INTO public.audit_logs (
          actor_user_id, actor_role, action, resource_type, resource_id, after_data, created_at
        ) VALUES ($1, 'admin', 'PARTNER_USER_CREATED', 'partner', $2, $3, NOW())`,
        [
          adminUserId,
          createdPartner.id,
          JSON.stringify({
            mode: "create_user",
            user_id: createdUserId,
            partner_code: partnerCode,
            share_percentage: sharePercentage,
            status: "active",
            registration_method: "admin_created",
          }),
        ]
      );

      await client.query("COMMIT");

      return {
        ...createdPartner,
        mode: "create_user",
        user: {
          id: createdUserId,
          email: contactEmail,
          phone: contactPhone,
          account_status: "active",
          onboarding_completed: true,
          roles: [],
          registration_method: "admin_created",
        },
      };
    } catch (err: any) {
      await client.query("ROLLBACK").catch(() => {});
      if (err?.code === "23505") {
        if (err.constraint?.includes("email")) {
          throw new PartnerConflictError(
            `A user with email '${contactEmail}' already exists.`
          );
        }
        if (err.constraint?.includes("phone")) {
          throw new PartnerConflictError("A user with this contact phone number already exists.");
        }
        if (err.constraint === "uq_partners_user_id") {
          throw new PartnerConflictError("This user is already designated as a partner");
        }
        if (err.constraint === "uq_partners_partner_code") {
          throw new PartnerConflictError(`Partner code '${partnerCode}' is already in use`);
        }
      }
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Mode B: Designate an existing verified Expert user as a Partner.
   * Preserves the existing Expert role and dashboard workflows atomically.
   */
  static async designatePartner(
    adminUserId: string,
    dto: CreatePartnerDTO
  ): Promise<PartnerRecord> {
    // 1. Validate UUID format
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!dto.userId || !UUID_RE.test(dto.userId)) {
      throw new PartnerValidationError("Invalid user ID: must be a valid UUID");
    }

    // 2. Validate input fields
    const { partnerCode, contactEmail, contactPhone, sharePercentage, displayName, notes } =
      PartnerService.validatePartnerBaseConfig(dto);

    // 3. Mock store path for unit tests
    if (PartnerService.mockStoreOverride) {
      let existingPartnerForUser: PartnerRecord | null = null;
      for (const p of PartnerService.mockStoreOverride.partners.values()) {
        if (p.user_id === dto.userId) {
          existingPartnerForUser = p;
        }
        if (p.partner_code === partnerCode) {
          throw new PartnerConflictError(`Partner code '${partnerCode}' is already in use`);
        }
      }

      // If mock users are registered in this test run, enforce full Mode B eligibility rules
      if (PartnerService.mockStoreOverride.users.size > 0) {
        const mockUser = PartnerService.mockStoreOverride.users.get(dto.userId);
        if (!mockUser) {
          throw new PartnerNotFoundError(`Target user with ID '${dto.userId}' does not exist`);
        }
        const eligibility = PartnerService.evaluateExpertEligibility({
          accountStatus: mockUser.account_status,
          onboardingCompleted: mockUser.onboarding_completed,
          roles: mockUser.roles,
          hasExpertProfile: Boolean(mockUser.expert_profile),
          verificationStatus: mockUser.expert_profile?.verification_status || null,
          existingPartnerStatus: existingPartnerForUser?.status || null,
          existingPartnerCode: existingPartnerForUser?.partner_code || null,
        });
        if (!eligibility.eligible) {
          PartnerService.throwEligibilityError(eligibility);
        }
      } else if (existingPartnerForUser) {
        if (existingPartnerForUser.status === "terminated") {
          throw new PartnerConflictError(
            "Cannot designate user: existing partner designation is permanently terminated"
          );
        }
        throw new PartnerConflictError("This user is already designated as a partner");
      }

      const newPartner: PartnerRecord = {
        id: `mock-partner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        user_id: dto.userId,
        partner_code: partnerCode,
        display_name: displayName,
        contact_email: contactEmail,
        contact_phone: contactPhone,
        share_percentage: sharePercentage,
        status: "active",
        bank_account_details: dto.bankAccountDetails || {},
        notes,
        created_by: adminUserId,
        created_at: new Date(),
        updated_at: new Date(),
      };

      PartnerService.mockStoreOverride.partners.set(newPartner.id, newPartner);
      await PartnerService.recordAuditLog(adminUserId, "PARTNER_CREATED", newPartner.id, null, {
        mode: "link_expert",
        partner_code: partnerCode,
        user_id: dto.userId,
        share_percentage: sharePercentage,
        status: "active",
      });

      return newPartner;
    }

    // 4. Database transactional execution
    await PartnerService.assertSchemaReady();
    const pool = PartnerService.resolveDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Lock user row to prevent concurrent duplicate designation / status race conditions
      const userCheck = await client.query<{
        id: string;
        email: string;
        account_status: string;
        onboarding_completed: boolean;
      }>(
        `SELECT id, email, account_status::text AS account_status, onboarding_completed
         FROM public.users
         WHERE id = $1
         FOR UPDATE`,
        [dto.userId]
      );
      if (userCheck.rowCount === 0) {
        throw new PartnerNotFoundError(`Target user with ID '${dto.userId}' does not exist`);
      }
      const targetUser = userCheck.rows[0];

      // Resolve authoritative user roles, expert profile, and existing partner record inside transaction
      const [rolesRes, expertRes, existingUserPartner] = await Promise.all([
        client.query<{ code: string }>(
          `SELECT LOWER(r.code) AS code
           FROM public.user_roles ur
           JOIN public.roles r ON r.id = ur.role_id
           WHERE ur.user_id = $1`,
          [dto.userId]
        ),
        client.query<{ id: string; verification_status: string }>(
          `SELECT id, verification_status::text AS verification_status
           FROM public.expert_profiles
           WHERE user_id = $1
           LIMIT 1`,
          [dto.userId]
        ),
        client.query<{ id: string; status: string; partner_code: string }>(
          `SELECT id, status, partner_code
           FROM public.partners
           WHERE user_id = $1
           FOR UPDATE`,
          [dto.userId]
        ),
      ]);

      const roles = rolesRes.rows.map((r: { code: string }) => r.code);
      const expertRow = expertRes.rows[0] || null;
      const partnerRow = existingUserPartner.rows[0] || null;

      const eligibility = PartnerService.evaluateExpertEligibility({
        accountStatus: targetUser.account_status,
        onboardingCompleted: targetUser.onboarding_completed,
        roles,
        hasExpertProfile: Boolean(expertRow),
        verificationStatus: expertRow?.verification_status || null,
        existingPartnerStatus: partnerRow?.status || null,
        existingPartnerCode: partnerRow?.partner_code || null,
      });

      if (!eligibility.eligible) {
        PartnerService.throwEligibilityError(eligibility);
      }

      // Check if partner_code is already taken (normalized uppercase)
      const existingCode = await client.query(
        "SELECT id FROM public.partners WHERE UPPER(partner_code) = $1 FOR UPDATE",
        [partnerCode]
      );
      if (existingCode.rowCount && existingCode.rowCount > 0) {
        throw new PartnerConflictError(`Partner code '${partnerCode}' is already in use`);
      }

      // Insert partner record (status strictly locked to 'active' server-side)
      const insertRes = await client.query<PartnerRecord>(
        `INSERT INTO public.partners (
          user_id, partner_code, display_name, contact_email, contact_phone,
          share_percentage, status, bank_account_details, notes, created_by,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8, $9, NOW(), NOW())
        RETURNING *`,
        [
          dto.userId,
          partnerCode,
          displayName,
          contactEmail,
          contactPhone,
          sharePercentage,
          JSON.stringify(dto.bankAccountDetails || {}),
          notes,
          adminUserId,
        ]
      );

      const createdPartner = insertRes.rows[0];

      // Record audit log atomically inside the transaction
      await client.query(
        `INSERT INTO public.audit_logs (
          actor_user_id, actor_role, action, resource_type, resource_id, after_data, created_at
        ) VALUES ($1, 'admin', 'PARTNER_CREATED', 'partner', $2, $3, NOW())`,
        [
          adminUserId,
          createdPartner.id,
          JSON.stringify({
            mode: "link_expert",
            partner_code: partnerCode,
            user_id: dto.userId,
            share_percentage: sharePercentage,
            status: "active",
            verified_expert_profile_id: expertRow?.id || null,
          }),
        ]
      );

      await client.query("COMMIT");
      return createdPartner;
    } catch (err: any) {
      await client.query("ROLLBACK").catch(() => {});
      if (err?.code === "23505") {
        if (err.constraint === "uq_partners_user_id") {
          throw new PartnerConflictError("This user is already designated as a partner");
        }
        if (err.constraint === "uq_partners_partner_code") {
          throw new PartnerConflictError(`Partner code '${partnerCode}' is already in use`);
        }
      }
      throw err;
    } finally {
      client.release();
    }
  }

  // ===========================================================================
  // PARTNER PROFILE MANAGEMENT
  // ===========================================================================

  /**
   * Update Partner profile details (display name, contact details, notes).
   */
  static async updatePartnerProfile(
    adminUserId: string,
    partnerId: string,
    dto: UpdatePartnerProfileDTO
  ): Promise<PartnerRecord> {
    if (PartnerService.mockStoreOverride) {
      const partner = PartnerService.mockStoreOverride.partners.get(partnerId);
      if (!partner) throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
      if (partner.status === "terminated") {
        throw new PartnerLifecycleError("Cannot update profile of a terminated partner");
      }

      const beforeData = { ...partner };

      if (dto.displayName !== undefined) {
        const name = dto.displayName.trim();
        if (name.length === 0 || name.length > 150) {
          throw new PartnerValidationError("Display name must be between 1 and 150 characters");
        }
        partner.display_name = name;
      }

      if (dto.contactEmail !== undefined) {
        partner.contact_email = PartnerService.validateEmail(dto.contactEmail);
      }

      if (dto.contactPhone !== undefined) {
        partner.contact_phone = dto.contactPhone ? dto.contactPhone.trim() : null;
      }

      if (dto.notes !== undefined) {
        partner.notes = dto.notes ? dto.notes.trim() : null;
      }

      if (dto.bankAccountDetails !== undefined) {
        partner.bank_account_details = dto.bankAccountDetails;
      }

      partner.updated_at = new Date();
      await PartnerService.recordAuditLog(
        adminUserId,
        "PARTNER_PROFILE_UPDATED",
        partnerId,
        beforeData,
        partner
      );
      return partner;
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();

    // Check partner existence & status
    const current = await pool.query<PartnerRecord>(
      "SELECT * FROM public.partners WHERE id = $1",
      [partnerId]
    );
    if (current.rowCount === 0) {
      throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
    }
    const partner = current.rows[0];
    if (partner.status === "terminated") {
      throw new PartnerLifecycleError("Cannot update profile of a terminated partner");
    }

    const updates: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (dto.displayName !== undefined) {
      const name = dto.displayName.trim();
      if (name.length === 0 || name.length > 150) {
        throw new PartnerValidationError("Display name must be between 1 and 150 characters");
      }
      updates.push(`display_name = $${idx++}`);
      values.push(name);
    }

    if (dto.contactEmail !== undefined) {
      updates.push(`contact_email = $${idx++}`);
      values.push(PartnerService.validateEmail(dto.contactEmail));
    }

    if (dto.contactPhone !== undefined) {
      updates.push(`contact_phone = $${idx++}`);
      values.push(dto.contactPhone ? dto.contactPhone.trim() : null);
    }

    if (dto.notes !== undefined) {
      updates.push(`notes = $${idx++}`);
      values.push(dto.notes ? dto.notes.trim() : null);
    }

    if (dto.bankAccountDetails !== undefined) {
      updates.push(`bank_account_details = $${idx++}`);
      values.push(JSON.stringify(dto.bankAccountDetails));
    }

    if (updates.length === 0) {
      return partner;
    }

    updates.push(`updated_at = NOW()`);
    values.push(partnerId);

    const updateRes = await pool.query<PartnerRecord>(
      `UPDATE public.partners SET ${updates.join(", ")} WHERE id = $${idx} RETURNING *`,
      values
    );

    const updated = updateRes.rows[0];
    await PartnerService.recordAuditLog(
      adminUserId,
      "PARTNER_PROFILE_UPDATED",
      partnerId,
      partner,
      updated
    );

    return updated;
  }

  // ===========================================================================
  // PARTNER STATUS & LIFECYCLE MANAGEMENT
  // ===========================================================================

  /**
   * Update Partner lifecycle status.
   * Validates state transitions:
   *   active -> paused, suspended, terminated
   *   paused -> active, suspended, terminated
   *   suspended -> active, paused, terminated
   *   terminated -> (terminal, cannot transition)
   */
  static async updatePartnerStatus(
    adminUserId: string,
    partnerId: string,
    newStatus: PartnerStatus,
    reason?: string
  ): Promise<PartnerRecord> {
    const validStatuses: PartnerStatus[] = ["active", "paused", "suspended", "terminated"];
    if (!validStatuses.includes(newStatus)) {
      throw new PartnerValidationError(
        `Invalid status '${newStatus}'. Allowed: ${validStatuses.join(", ")}`
      );
    }

    if (PartnerService.mockStoreOverride) {
      const partner = PartnerService.mockStoreOverride.partners.get(partnerId);
      if (!partner) throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);

      if (partner.status === newStatus) {
        return partner;
      }

      const allowed = ALLOWED_TRANSITIONS[partner.status] || [];
      if (!allowed.includes(newStatus)) {
        throw new PartnerLifecycleError(
          `Invalid status transition from '${partner.status}' to '${newStatus}'. Terminated status is final.`
        );
      }

      const beforeData = { status: partner.status };
      partner.status = newStatus;
      partner.updated_at = new Date();

      await PartnerService.recordAuditLog(
        adminUserId,
        "PARTNER_STATUS_CHANGED",
        partnerId,
        beforeData,
        { status: newStatus, reason: reason || null }
      );

      return partner;
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();

    const current = await pool.query<PartnerRecord>(
      "SELECT * FROM public.partners WHERE id = $1",
      [partnerId]
    );
    if (current.rowCount === 0) {
      throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
    }

    const partner = current.rows[0];
    if (partner.status === newStatus) {
      return partner;
    }

    const allowed = ALLOWED_TRANSITIONS[partner.status as PartnerStatus] || [];
    if (!allowed.includes(newStatus)) {
      throw new PartnerLifecycleError(
        `Invalid status transition from '${partner.status}' to '${newStatus}'. Terminated status is final.`
      );
    }

    const updateRes = await pool.query<PartnerRecord>(
      `UPDATE public.partners
       SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [newStatus, partnerId]
    );

    const updated = updateRes.rows[0];
    await PartnerService.recordAuditLog(
      adminUserId,
      "PARTNER_STATUS_CHANGED",
      partnerId,
      { status: partner.status },
      { status: newStatus, reason: reason || null }
    );

    return updated;
  }

  // ===========================================================================
  // PARTNER SHARE PERCENTAGE MANAGEMENT
  // ===========================================================================

  /**
   * Update Partner commission share percentage.
   * Preserves historical earnings snapshots!
   */
  static async updatePartnerSharePercentage(
    adminUserId: string,
    partnerId: string,
    newSharePercentage: number,
    reason?: string
  ): Promise<PartnerRecord> {
    const validatedShare = PartnerService.validateSharePercentage(newSharePercentage);

    if (PartnerService.mockStoreOverride) {
      const partner = PartnerService.mockStoreOverride.partners.get(partnerId);
      if (!partner) throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
      if (partner.status === "terminated") {
        throw new PartnerLifecycleError("Cannot update share percentage of a terminated partner");
      }

      const beforeData = { share_percentage: partner.share_percentage };
      partner.share_percentage = validatedShare;
      partner.updated_at = new Date();

      await PartnerService.recordAuditLog(
        adminUserId,
        "PARTNER_SHARE_PERCENTAGE_UPDATED",
        partnerId,
        beforeData,
        { share_percentage: validatedShare, reason: reason || null }
      );

      return partner;
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();

    const current = await pool.query<PartnerRecord>(
      "SELECT * FROM public.partners WHERE id = $1",
      [partnerId]
    );
    if (current.rowCount === 0) {
      throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
    }

    const partner = current.rows[0];
    if (partner.status === "terminated") {
      throw new PartnerLifecycleError("Cannot update share percentage of a terminated partner");
    }

    const updateRes = await pool.query<PartnerRecord>(
      `UPDATE public.partners
       SET share_percentage = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [validatedShare, partnerId]
    );

    const updated = updateRes.rows[0];
    await PartnerService.recordAuditLog(
      adminUserId,
      "PARTNER_SHARE_PERCENTAGE_UPDATED",
      partnerId,
      { share_percentage: partner.share_percentage },
      { share_percentage: validatedShare, reason: reason || null }
    );

    return updated;
  }

  // ===========================================================================
  // PARTNER LOOKUP & LISTING
  // ===========================================================================

  /**
   * Fetch Partner details by ID with associated user profile and assigned coupons count
   */
  static async getPartnerById(partnerId: string): Promise<any> {
    if (PartnerService.mockStoreOverride) {
      const partner = PartnerService.mockStoreOverride.partners.get(partnerId);
      if (!partner) throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);

      const coupons = Array.from(PartnerService.mockStoreOverride.partnerCoupons.values()).filter(
        (pc) => pc.partner_id === partnerId
      );

      return {
        ...partner,
        user: {
          id: partner.user_id,
          email: partner.contact_email,
          role: "expert",
        },
        assignedCouponsCount: coupons.length,
        financialSummary: {
          lifetimeEarnedPaise: "0",
          pendingEarningsPaise: "0",
          paidEarningsPaise: "0",
          totalAttributedOrders: 0,
        },
      };
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();

    const res = await pool.query(
      `SELECT
        p.*,
        u.email as user_email,
        u.phone as user_phone,
        up.first_name,
        up.last_name,
        COALESCE(
          json_agg(DISTINCT jsonb_build_object(
            'id', pc.id,
            'coupon_id', pc.coupon_id,
            'coupon_code', c.code,
            'discount_type', c.discount_type,
            'discount_value', c.discount_value,
            'status', c.status,
            'assigned_at', pc.assigned_at
          )) FILTER (WHERE pc.id IS NOT NULL),
          '[]'
        ) as assigned_coupons,
        (
          SELECT json_build_object(
            'lifetimeEarnedPaise', COALESCE(SUM(pe.earned_amount_paise), 0)::text,
            'pendingEarningsPaise', COALESCE(SUM(CASE WHEN pe.status = 'pending' THEN pe.earned_amount_paise ELSE 0 END), 0)::text,
            'paidEarningsPaise', COALESCE(SUM(CASE WHEN pe.status = 'paid' THEN pe.earned_amount_paise ELSE 0 END), 0)::text,
            'totalAttributedOrders', COUNT(pe.id)
          )
          FROM public.partner_earnings pe
          WHERE pe.partner_id = p.id
        ) as financial_summary
      FROM public.partners p
      JOIN public.users u ON u.id = p.user_id
      LEFT JOIN public.user_profiles up ON up.user_id = u.id
      LEFT JOIN public.partner_coupons pc ON pc.partner_id = p.id
      LEFT JOIN public.coupons c ON c.id = pc.coupon_id
      WHERE p.id = $1
      GROUP BY p.id, u.id, up.first_name, up.last_name`,
      [partnerId]
    );

    if (res.rowCount === 0) {
      throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
    }

    return res.rows[0];
  }

  /**
   * List Partners with search, status filtering, and pagination
   */
  static async listPartners(params: ListPartnersParams = {}): Promise<{
    items: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const offset = (page - 1) * limit;

    if (PartnerService.mockStoreOverride) {
      let all = Array.from(PartnerService.mockStoreOverride.partners.values());

      if (params.status) {
        all = all.filter((p) => p.status === params.status);
      }

      if (params.search) {
        const q = params.search.toLowerCase();
        all = all.filter(
          (p) =>
            p.partner_code.toLowerCase().includes(q) ||
            p.display_name.toLowerCase().includes(q) ||
            p.contact_email.toLowerCase().includes(q)
        );
      }

      const total = all.length;
      const paged = all.slice(offset, offset + limit);

      return {
        items: paged,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();

    const conditions: string[] = ["1=1"];
    const values: any[] = [];
    let idx = 1;

    if (params.status) {
      conditions.push(`p.status = $${idx++}`);
      values.push(params.status);
    }

    if (params.search) {
      conditions.push(
        `(p.partner_code ILIKE $${idx} OR p.display_name ILIKE $${idx} OR p.contact_email ILIKE $${idx})`
      );
      values.push(`%${params.search}%`);
      idx++;
    }

    const whereClause = conditions.join(" AND ");

    // Total count query
    const countRes = await pool.query<{ count: string }>(
      `SELECT COUNT(*) FROM public.partners p WHERE ${whereClause}`,
      values
    );
    const total = parseInt(countRes.rows[0]?.count || "0", 10);

    // Sorting
    const sortFieldMap: Record<string, string> = {
      created_at: "p.created_at",
      display_name: "p.display_name",
      share_percentage: "p.share_percentage",
      status: "p.status",
    };
    const sortCol = sortFieldMap[params.sortBy || "created_at"] || "p.created_at";
    const sortDir = params.sortOrder?.toLowerCase() === "asc" ? "ASC" : "DESC";

    values.push(limit);
    values.push(offset);

    const query = `
      SELECT
        p.*,
        u.email as user_email,
        COUNT(pc.id) as assigned_coupons_count
      FROM public.partners p
      JOIN public.users u ON u.id = p.user_id
      LEFT JOIN public.partner_coupons pc ON pc.partner_id = p.id
      WHERE ${whereClause}
      GROUP BY p.id, u.email
      ORDER BY ${sortCol} ${sortDir}
      LIMIT $${idx++} OFFSET $${idx++}
    `;

    const itemsRes = await pool.query(query, values);

    return {
      items: itemsRes.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Search Expert candidates for Mode B Partner designation.
   * Distinct per user (no multi-role duplicates), defaults strictly to role='expert',
   * evaluates verification_status='verified', account_status IN ('active','approved'),
   * onboarding_completed=true, and flags existing Partner status (including terminated).
   */
  static async searchEligibleUsers(
    query?: string,
    role: string = "expert",
    limit: number = 20,
    options: { eligibleOnly?: boolean } = {}
  ): Promise<EligibleExpertCandidate[]> {
    const cappedLimit = Math.min(50, Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 20));
    const normalizedRole = role && typeof role === "string" && role.trim() ? role.trim().toLowerCase() : "expert";
    const eligibleOnly = Boolean(options.eligibleOnly);

    if (PartnerService.mockStoreOverride) {
      if (PartnerService.mockStoreOverride.users.size === 0) {
        return [
          {
            id: "mock-user-1",
            email: "expert.eligible@example.com",
            phone: null,
            first_name: "Mock",
            last_name: "Expert",
            display_name: "Mock Expert",
            primary_role: "expert",
            roles: ["expert"],
            account_status: "active",
            onboarding_completed: true,
            expert_profile_exists: true,
            verification_status: "verified",
            existing_partner_id: null,
            existing_partner_code: null,
            existing_partner_status: null,
            eligible: true,
            ineligibility_reason: null,
          },
        ];
      }

      const partnerByUserId = new Map<string, PartnerRecord>();
      for (const p of PartnerService.mockStoreOverride.partners.values()) {
        partnerByUserId.set(p.user_id, p);
      }

      const qLower = query ? query.trim().toLowerCase() : "";
      const candidates: EligibleExpertCandidate[] = [];

      for (const u of PartnerService.mockStoreOverride.users.values()) {
        if (!u.roles.includes(normalizedRole)) continue;
        if (qLower) {
          const fullName = `${u.first_name || ""} ${u.last_name || ""} ${u.display_name || ""}`.toLowerCase();
          if (!u.email.toLowerCase().includes(qLower) && !fullName.includes(qLower)) {
            continue;
          }
        }
        const existingPartner = partnerByUserId.get(u.id) || null;
        const evalRes = PartnerService.evaluateExpertEligibility({
          accountStatus: u.account_status,
          onboardingCompleted: u.onboarding_completed,
          roles: u.roles,
          hasExpertProfile: Boolean(u.expert_profile),
          verificationStatus: u.expert_profile?.verification_status || null,
          existingPartnerStatus: existingPartner?.status || null,
          existingPartnerCode: existingPartner?.partner_code || null,
        });
        if (eligibleOnly && !evalRes.eligible) continue;

        candidates.push({
          id: u.id,
          email: u.email,
          phone: u.phone || null,
          first_name: u.first_name || null,
          last_name: u.last_name || null,
          display_name: u.display_name || null,
          primary_role: normalizedRole,
          roles: u.roles,
          account_status: u.account_status,
          onboarding_completed: u.onboarding_completed,
          expert_profile_exists: Boolean(u.expert_profile),
          verification_status: u.expert_profile?.verification_status || null,
          existing_partner_id: existingPartner?.id || null,
          existing_partner_code: existingPartner?.partner_code || null,
          existing_partner_status: existingPartner?.status || null,
          eligible: evalRes.eligible,
          ineligibility_reason: evalRes.reason,
        });
      }

      candidates.sort((a, b) => Number(b.eligible) - Number(a.eligible));
      return candidates.slice(0, cappedLimit);
    }

    const pool = PartnerService.resolveDbPool();
    const conditions: string[] = [
      `EXISTS (
        SELECT 1
        FROM public.user_roles ur_target
        JOIN public.roles r_target ON r_target.id = ur_target.role_id
        WHERE ur_target.user_id = u.id AND LOWER(r_target.code) = $1
      )`,
    ];
    const values: any[] = [normalizedRole];
    let idx = 2;

    if (eligibleOnly) {
      conditions.push(`p.id IS NULL`);
      conditions.push(`u.account_status::text IN ('active', 'approved')`);
      conditions.push(`u.onboarding_completed = true`);
      conditions.push(`ep.verification_status = 'verified'`);
      conditions.push(
        `NOT EXISTS (
          SELECT 1
          FROM public.user_roles ur_admin
          JOIN public.roles r_admin ON r_admin.id = ur_admin.role_id
          WHERE ur_admin.user_id = u.id AND LOWER(r_admin.code) = 'admin'
        )`
      );
    }

    if (query && query.trim()) {
      conditions.push(
        `(u.email ILIKE $${idx} OR up.first_name ILIKE $${idx} OR up.last_name ILIKE $${idx} OR up.display_name ILIKE $${idx})`
      );
      values.push(`%${query.trim()}%`);
      idx++;
    }

    values.push(cappedLimit);

    const sql = `
      SELECT
        u.id,
        u.email,
        u.phone,
        u.account_status::text AS account_status,
        u.onboarding_completed,
        up.first_name,
        up.last_name,
        up.display_name,
        (ep.id IS NOT NULL) AS expert_profile_exists,
        ep.verification_status::text AS verification_status,
        p.id AS existing_partner_id,
        p.partner_code AS existing_partner_code,
        p.status AS existing_partner_status,
        COALESCE(
          ARRAY_AGG(DISTINCT LOWER(r.code)) FILTER (WHERE r.code IS NOT NULL),
          ARRAY[]::text[]
        ) AS roles
      FROM public.users u
      LEFT JOIN public.partners p ON p.user_id = u.id
      LEFT JOIN public.user_profiles up ON up.user_id = u.id
      LEFT JOIN public.expert_profiles ep ON ep.user_id = u.id
      LEFT JOIN public.user_roles ur ON ur.user_id = u.id
      LEFT JOIN public.roles r ON r.id = ur.role_id
      WHERE ${conditions.join(" AND ")}
      GROUP BY
        u.id, u.email, u.phone, u.account_status, u.onboarding_completed, u.created_at,
        up.first_name, up.last_name, up.display_name,
        ep.id, ep.verification_status,
        p.id, p.partner_code, p.status
      ORDER BY
        CASE
          WHEN p.id IS NULL
           AND u.account_status::text IN ('active', 'approved')
           AND u.onboarding_completed = true
           AND ep.verification_status = 'verified'
           AND NOT ('admin' = ANY(COALESCE(ARRAY_AGG(DISTINCT LOWER(r.code)) FILTER (WHERE r.code IS NOT NULL), ARRAY[]::text[])))
          THEN 0
          ELSE 1
        END ASC,
        u.created_at DESC
      LIMIT $${idx}
    `;

    const res = await pool.query(sql, values);
    return (res.rows || []).map((row: any) => {
      const rolesList: string[] = Array.isArray(row.roles) ? row.roles : [];
      const evalRes = PartnerService.evaluateExpertEligibility({
        accountStatus: row.account_status,
        onboardingCompleted: Boolean(row.onboarding_completed),
        roles: rolesList,
        hasExpertProfile: Boolean(row.expert_profile_exists),
        verificationStatus: row.verification_status || null,
        existingPartnerStatus: row.existing_partner_status || null,
        existingPartnerCode: row.existing_partner_code || null,
      });

      return {
        id: row.id,
        email: row.email,
        phone: row.phone || null,
        first_name: row.first_name || null,
        last_name: row.last_name || null,
        display_name: row.display_name || null,
        primary_role: rolesList.includes("expert") ? "expert" : rolesList[0] || normalizedRole,
        roles: rolesList,
        account_status: row.account_status,
        onboarding_completed: Boolean(row.onboarding_completed),
        expert_profile_exists: Boolean(row.expert_profile_exists),
        verification_status: row.verification_status || null,
        existing_partner_id: row.existing_partner_id || null,
        existing_partner_code: row.existing_partner_code || null,
        existing_partner_status: row.existing_partner_status || null,
        eligible: evalRes.eligible,
        ineligibility_reason: evalRes.reason,
      };
    });
  }

  // ===========================================================================
  // PARTNER COUPON ASSIGNMENT
  // ===========================================================================

  /**
   * Assign an existing coupon to a Partner.
   * Enforces UNIQUE(coupon_id) constraint: a coupon can only belong to one partner at a time.
   */
  static async assignCouponToPartner(
    adminUserId: string,
    partnerId: string,
    couponId: string
  ): Promise<PartnerCouponsSummary> {
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_RE.test(couponId)) {
      throw new PartnerValidationError("Invalid coupon ID: must be a valid UUID");
    }

    if (PartnerService.mockStoreOverride) {
      const partner = PartnerService.mockStoreOverride.partners.get(partnerId);
      if (!partner) throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);

      if (partner.status === "terminated") {
        throw new PartnerLifecycleError("Cannot assign coupons to a terminated partner");
      }
      if (partner.status === "suspended") {
        throw new PartnerLifecycleError("Cannot assign coupons to a suspended partner");
      }

      // Check if coupon is already assigned
      for (const pc of PartnerService.mockStoreOverride.partnerCoupons.values()) {
        if (pc.coupon_id === couponId) {
          throw new PartnerConflictError(
            `Coupon '${couponId}' is already assigned to a partner. Multi-partner coupon assignment is prohibited.`
          );
        }
      }

      const mapping: PartnerCouponsSummary = {
        id: `mock-pc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        partner_id: partnerId,
        coupon_id: couponId,
        assigned_by: adminUserId,
        assigned_at: new Date(),
        coupon_code: "MOCKCOUPON",
        coupon_status: "active",
      };

      PartnerService.mockStoreOverride.partnerCoupons.set(mapping.id, mapping);
      await PartnerService.recordAuditLog(
        adminUserId,
        "PARTNER_COUPON_ASSIGNED",
        partnerId,
        null,
        { partner_id: partnerId, coupon_id: couponId }
      );

      return mapping;
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Verify partner exists and is eligible
      const partnerRes = await client.query<PartnerRecord>(
        "SELECT id, status, partner_code FROM public.partners WHERE id = $1",
        [partnerId]
      );
      if (partnerRes.rowCount === 0) {
        throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
      }
      const partner = partnerRes.rows[0];
      if (partner.status === "terminated") {
        throw new PartnerLifecycleError("Cannot assign coupons to a terminated partner");
      }
      if (partner.status === "suspended") {
        throw new PartnerLifecycleError("Cannot assign coupons to a suspended partner");
      }

      // Verify coupon exists in public.coupons
      const couponRes = await client.query(
        "SELECT id, code, status, discount_type, discount_value FROM public.coupons WHERE id = $1",
        [couponId]
      );
      if (couponRes.rowCount === 0) {
        throw new PartnerNotFoundError(`Coupon '${couponId}' does not exist`);
      }
      const coupon = couponRes.rows[0];

      // Check if coupon is already assigned to another partner
      const existingAssignment = await client.query(
        `SELECT pc.id, p.partner_code
         FROM public.partner_coupons pc
         JOIN public.partners p ON p.id = pc.partner_id
         WHERE pc.coupon_id = $1`,
        [couponId]
      );
      if (existingAssignment.rowCount && existingAssignment.rowCount > 0) {
        const assignedCode = existingAssignment.rows[0].partner_code;
        throw new PartnerConflictError(
          `Coupon '${coupon.code}' is already assigned to partner '${assignedCode}'. Multi-partner coupon assignment is prohibited.`
        );
      }

      // Insert mapping
      const insertRes = await client.query<PartnerCouponsSummary>(
        `INSERT INTO public.partner_coupons (
          partner_id, coupon_id, assigned_by, assigned_at, created_at, updated_at
        ) VALUES ($1, $2, $3, NOW(), NOW(), NOW())
        RETURNING *`,
        [partnerId, couponId, adminUserId]
      );

      const created = insertRes.rows[0];

      // Record audit log
      await client.query(
        `INSERT INTO public.audit_logs (
          actor_user_id, actor_role, action, resource_type, resource_id, after_data, created_at
        ) VALUES ($1, 'admin', 'PARTNER_COUPON_ASSIGNED', 'partner_coupon', $2, $3, NOW())`,
        [
          adminUserId,
          created.id,
          JSON.stringify({
            partner_id: partnerId,
            coupon_id: couponId,
            coupon_code: coupon.code,
          }),
        ]
      );

      await client.query("COMMIT");
      return {
        ...created,
        coupon_code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        coupon_status: coupon.status,
      };
    } catch (err: any) {
      await client.query("ROLLBACK");
      if (err.code === "23505" && err.constraint === "uq_partner_coupons_coupon") {
        throw new PartnerConflictError(
          "Coupon is already assigned to a partner. Multi-partner coupon assignment is prohibited."
        );
      }
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Unassign coupon from Partner.
   * Historical partner_earnings are preserved; only future attribution is detached.
   */
  static async unassignCouponFromPartner(
    adminUserId: string,
    partnerId: string,
    couponId: string,
    reason?: string
  ): Promise<{ success: boolean; message: string }> {
    if (PartnerService.mockStoreOverride) {
      let foundKey: string | null = null;
      for (const [key, pc] of PartnerService.mockStoreOverride.partnerCoupons.entries()) {
        if (pc.partner_id === partnerId && pc.coupon_id === couponId) {
          foundKey = key;
          break;
        }
      }

      if (!foundKey) {
        throw new PartnerNotFoundError(
          `Coupon '${couponId}' is not assigned to partner '${partnerId}'`
        );
      }

      PartnerService.mockStoreOverride.partnerCoupons.delete(foundKey);
      await PartnerService.recordAuditLog(
        adminUserId,
        "PARTNER_COUPON_UNASSIGNED",
        partnerId,
        { coupon_id: couponId },
        { reason: reason || null }
      );

      return { success: true, message: "Coupon unassigned successfully" };
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Verify assignment exists
      const checkRes = await client.query(
        "SELECT id FROM public.partner_coupons WHERE partner_id = $1 AND coupon_id = $2",
        [partnerId, couponId]
      );
      if (checkRes.rowCount === 0) {
        throw new PartnerNotFoundError(
          `Coupon '${couponId}' is not assigned to partner '${partnerId}'`
        );
      }

      const mappingId = checkRes.rows[0].id;

      // Delete mapping
      await client.query(
        "DELETE FROM public.partner_coupons WHERE id = $1",
        [mappingId]
      );

      // Record audit log
      await client.query(
        `INSERT INTO public.audit_logs (
          actor_user_id, actor_role, action, resource_type, resource_id, before_data, after_data, created_at
        ) VALUES ($1, 'admin', 'PARTNER_COUPON_UNASSIGNED', 'partner_coupon', $2, $3, $4, NOW())`,
        [
          adminUserId,
          mappingId,
          JSON.stringify({ partner_id: partnerId, coupon_id: couponId }),
          JSON.stringify({ reason: reason || null }),
        ]
      );

      await client.query("COMMIT");
      return { success: true, message: "Coupon unassigned successfully" };
    } catch (err: any) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Get all coupons assigned to a partner
   */
  static async getPartnerCoupons(partnerId: string): Promise<PartnerCouponsSummary[]> {
    if (PartnerService.mockStoreOverride) {
      return Array.from(PartnerService.mockStoreOverride.partnerCoupons.values()).filter(
        (pc) => pc.partner_id === partnerId
      );
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();

    const res = await pool.query(
      `SELECT
        pc.id,
        pc.partner_id,
        pc.coupon_id,
        pc.assigned_at,
        pc.assigned_by,
        c.code as coupon_code,
        c.discount_type,
        c.discount_value,
        c.status as coupon_status,
        c.usage_limit,
        c.per_user_limit,
        c.starts_at,
        c.ends_at,
        c.times_redeemed,
        c.max_discount,
        c.minimum_order_value,
        c.display_title,
        c.campaign_name
      FROM public.partner_coupons pc
      JOIN public.coupons c ON c.id = pc.coupon_id
      WHERE pc.partner_id = $1
      ORDER BY pc.assigned_at DESC`,
      [partnerId]
    );

    return res.rows;
  }

  /**
   * Get coupons available for assignment (coupons not currently assigned to any partner)
   */
  static async getAvailableCoupons(search?: string, limit: number = 20): Promise<any[]> {
    const cappedLimit = Math.min(50, Math.max(1, limit));

    if (PartnerService.mockStoreOverride) {
      return [
        {
          id: "mock-avail-coupon-1",
          code: "SUMMER50",
          discount_type: "percentage",
          discount_value: 50,
          status: "active",
        },
      ];
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();

    const conditions: string[] = ["pc.id IS NULL"];
    const values: any[] = [];
    let idx = 1;

    if (search) {
      conditions.push(`c.code ILIKE $${idx}`);
      values.push(`%${search}%`);
      idx++;
    }

    values.push(cappedLimit);

    const query = `
      SELECT
        c.id,
        c.code,
        c.discount_type,
        c.discount_value,
        c.max_discount,
        c.status,
        c.starts_at,
        c.ends_at
      FROM public.coupons c
      LEFT JOIN public.partner_coupons pc ON pc.coupon_id = c.id
      WHERE ${conditions.join(" AND ")}
      ORDER BY c.created_at DESC
      LIMIT $${idx}
    `;

    const res = await pool.query(query, values);
    return res.rows;
  }

  // ===========================================================================
  // PARTNER SELF-SERVICE & AUTH CONTEXT
  // ===========================================================================

  /**
   * Resolve Partner context for an authenticated user ID.
   * Safe for use in /api/auth/me: returns isPartner: false when schema is unmigrated or user is not a partner.
   */
  static async getPartnerContextForUser(userId: string): Promise<{
    isPartner: boolean;
    partnerStatus: PartnerStatus | null;
    partnerProfile: {
      id: string;
      partnerCode: string;
      displayName: string;
      contactEmail: string;
      contactPhone: string | null;
      sharePercentage: number;
      status: PartnerStatus;
      createdAt: Date | string;
    } | null;
    partnerDashboardEligible: boolean;
    schemaReady: boolean;
  }> {
    try {
      const readiness = await PartnerService.checkSchemaCompatibility();
      if (!readiness.compatible) {
        return {
          isPartner: false,
          partnerStatus: null,
          partnerProfile: null,
          partnerDashboardEligible: false,
          schemaReady: false,
        };
      }

      if (PartnerService.mockStoreOverride) {
        let partner: PartnerRecord | null = null;
        for (const p of PartnerService.mockStoreOverride.partners.values()) {
          if (p.user_id === userId) {
            partner = p;
            break;
          }
        }
        if (!partner) {
          return {
            isPartner: false,
            partnerStatus: null,
            partnerProfile: null,
            partnerDashboardEligible: false,
            schemaReady: true,
          };
        }

        return {
          isPartner: true,
          partnerStatus: partner.status,
          partnerProfile: {
            id: partner.id,
            partnerCode: partner.partner_code,
            displayName: partner.display_name,
            contactEmail: partner.contact_email,
            contactPhone: partner.contact_phone || null,
            sharePercentage: Number(partner.share_percentage),
            status: partner.status,
            createdAt: partner.created_at,
          },
          partnerDashboardEligible: partner.status === "active",
          schemaReady: true,
        };
      }

      const pool = getDbPool();
      const res = await pool.query(
        `SELECT id, user_id, partner_code, display_name, contact_email, contact_phone,
                share_percentage, status, created_at
         FROM public.partners
         WHERE user_id = $1
         LIMIT 1`,
        [userId]
      );

      if (res.rowCount === 0) {
        return {
          isPartner: false,
          partnerStatus: null,
          partnerProfile: null,
          partnerDashboardEligible: false,
          schemaReady: true,
        };
      }

      const partner = res.rows[0];
      return {
        isPartner: true,
        partnerStatus: partner.status as PartnerStatus,
        partnerProfile: {
          id: partner.id,
          partnerCode: partner.partner_code,
          displayName: partner.display_name,
          contactEmail: partner.contact_email,
          contactPhone: partner.contact_phone || null,
          sharePercentage: Number(partner.share_percentage),
          status: partner.status as PartnerStatus,
          createdAt: partner.created_at,
        },
        partnerDashboardEligible: partner.status === "active",
        schemaReady: true,
      };
    } catch (err: any) {
      logger.error("[PartnerService.getPartnerContextForUser] Error:", err.message || err);
      return {
        isPartner: false,
        partnerStatus: null,
        partnerProfile: null,
        partnerDashboardEligible: false,
        schemaReady: false,
      };
    }
  }

  /**
   * Fetch sanitized Partner profile for self-service workspace.
   * Derives data strictly from verified partnerId. Never leaks admin notes or sensitive credentials.
   */
  static async getSelfProfile(partnerId: string): Promise<any> {
    if (PartnerService.mockStoreOverride) {
      const partner = PartnerService.mockStoreOverride.partners.get(partnerId);
      if (!partner) throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
      return {
        id: partner.id,
        partnerCode: partner.partner_code,
        displayName: partner.display_name,
        contactEmail: partner.contact_email,
        contactPhone: partner.contact_phone || null,
        sharePercentage: Number(partner.share_percentage),
        status: partner.status,
        createdAt: partner.created_at,
      };
    }

    await PartnerService.assertSchemaReady();
    const pool = getDbPool();
    const res = await pool.query(
      `SELECT id, partner_code, display_name, contact_email, contact_phone,
              share_percentage, status, created_at
       FROM public.partners
       WHERE id = $1`,
      [partnerId]
    );

    if (res.rowCount === 0) {
      throw new PartnerNotFoundError(`Partner '${partnerId}' not found`);
    }

    const partner = res.rows[0];
    return {
      id: partner.id,
      partnerCode: partner.partner_code,
      displayName: partner.display_name,
      contactEmail: partner.contact_email,
      contactPhone: partner.contact_phone || null,
      sharePercentage: Number(partner.share_percentage),
      status: partner.status,
      createdAt: partner.created_at,
    };
  }

  /**
   * Fetch coupons assigned to the authenticated Partner with tenant isolation.
   */
  static async getSelfCoupons(partnerId: string): Promise<PartnerCouponsSummary[]> {
    return PartnerService.getPartnerCoupons(partnerId);
  }

  /**
   * Bootstrap context for the Partner Dashboard.
   */
  static async getSelfDashboardContext(partnerId: string): Promise<any> {
    const profile = await PartnerService.getSelfProfile(partnerId);
    const coupons = await PartnerService.getSelfCoupons(partnerId);

    return {
      partner: profile,
      assignedCouponsCount: coupons.length,
      dashboardEligible: profile.status === "active",
      status: profile.status,
      capabilities: {
        canViewCoupons: true,
        canViewEarnings: true,
      },
    };
  }

  /**
   * Performance summary and operational analytics for self-service workspace.
   * Delegates to PartnerAnalyticsService; returns safe empty baseline in mockStoreOverride or unmigrated DB.
   */
  static async getSelfPerformanceSummary(
    partnerId: string,
    queryParams?: {
      range?: string;
      from?: string;
      to?: string;
      groupBy?: string;
      timezone?: string;
    }
  ): Promise<any> {
    const { PartnerAnalyticsService } = await import("./partner-analytics.service");
    return PartnerAnalyticsService.getPartnerPerformanceSummary(partnerId, queryParams);
  }

  /**
   * Read-only Partner Earnings Ledger & Reconciliation summary.
   * Never mutates balances, activates unapproved policies, or reveals payout profile PII.
   */
  static async getSelfEarningsLedger(
    partnerId: string,
    queryParams?: {
      range?: string;
      from?: string;
      to?: string;
      timezone?: string;
      status?: string;
      page?: string;
      limit?: string;
    }
  ): Promise<any> {
    const { PartnerEarningsReadService } = await import("./partner-earnings-read.service");
    return PartnerEarningsReadService.getPartnerEarningsLedger(partnerId, queryParams);
  }

  /**
   * Read-only Partner Payout Eligibility evaluator for self-service workspace.
   */
  static async getSelfPayoutEligibility(partnerId: string): Promise<any> {
    const { PartnerPayoutEligibilityService } = await import("./partner-payout-eligibility.service");
    const dbPool = PartnerService.dbPoolOverride ?? undefined;
    return PartnerPayoutEligibilityService.evaluateEligibility(partnerId, { dbPool });
  }

  /**
   * Read-only Partner Payout History & Audit Timeline for self-service workspace.
   */
  static async getSelfPayoutHistory(
    partnerId: string,
    queryParams?: { page?: string; limit?: string }
  ): Promise<any> {
    const { PartnerPayoutEligibilityService } = await import("./partner-payout-eligibility.service");
    const dbPool = PartnerService.dbPoolOverride ?? undefined;
    return PartnerPayoutEligibilityService.getPartnerPayoutHistory(partnerId, queryParams, { dbPool });
  }
}
