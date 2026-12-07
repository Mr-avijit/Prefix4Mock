// backend/src/services/payout-rbac.service.ts
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";
import { PAYOUT_ERROR_CODES, PartnerPayoutDomainError, PayoutUuidSchema } from "../validators/partner-payout.schema";

export const PAYOUT_CAPABILITIES = {
  PAYOUT_READ: "PAYOUT_READ",
  PAYOUT_RECONCILE: "PAYOUT_RECONCILE",
  PAYOUT_KYC_VIEW: "PAYOUT_KYC_VIEW",
  PAYOUT_KYC_REVEAL: "PAYOUT_KYC_REVEAL",
  PAYOUT_KYC_VERIFY: "PAYOUT_KYC_VERIFY",
  PAYOUT_REVIEW: "PAYOUT_REVIEW",
  PAYOUT_APPROVE: "PAYOUT_APPROVE",
  PAYOUT_SETTLE: "PAYOUT_SETTLE",
  PAYOUT_REVERSE: "PAYOUT_REVERSE",
} as const;

export type PayoutCapability = (typeof PAYOUT_CAPABILITIES)[keyof typeof PAYOUT_CAPABILITIES];

export type PayoutRole =
  | "financial_reviewer"
  | "financial_approver"
  | "settlement_operator"
  | "super_admin";

export interface PayoutAuthorizationContext {
  userId: string;
  roles: PayoutRole[];
  capabilities: PayoutCapability[];
  explicitlyDeniedCapabilities: PayoutCapability[];
  source: "database" | "mock_test_registry";
}

export interface SettlementDualControlContext {
  payoutId: string;
  partnerUserId: string | null | undefined;
  reviewedBy?: string | null;
  approvedBy?: string | null;
}

export interface TwoActorVerificationContext {
  /** Trusted authenticated actor UUID verifying or approving the KYC/payout case (req.user.id). */
  trustedActorUserId: string | null | undefined;
  /** Trusted persisted Stage-1 reviewer UUID read from PostgreSQL (e.g. partner_payout_profiles.reviewed_by). */
  persistedReviewerUserId: string | null | undefined;
  /** Trusted persisted Partner owner UUID read from public.partners.user_id. */
  partnerOwnerUserId: string | null | undefined;
  /** Safe domain context description used in non-sensitive error responses. */
  entityDescription?: string;
}

export interface TrustedTwoActorWorkflowInput {
  /** Trusted authenticated server-side actor UUID (never sourced from client payloads). */
  authUserId: string | null | undefined;
  /** Required workflow capability (e.g. PAYOUT_KYC_VERIFY or PAYOUT_APPROVE). */
  requiredCapability: PayoutCapability;
  /** Trusted persisted record carrying Stage-1 reviewer UUID. */
  persistedRecord: {
    reviewed_by: string | null | undefined;
  };
  /** Trusted persisted Partner row carrying ownership UUID. */
  persistedPartner: {
    user_id: string | null | undefined;
  };
  entityDescription?: string;
}

const VALID_CAPABILITY_SET = new Set<string>(Object.values(PAYOUT_CAPABILITIES));

/**
 * Role-to-capability matrix aligned with P2C.3 Section 5 separation-of-duties design.
 * Notice:
 *  - financial_reviewer CANNOT reveal raw PII, approve payouts, settle, or reverse.
 *  - financial_approver CANNOT settle payouts (strict approver/operator separation).
 *  - settlement_operator CANNOT approve/reject payouts or view/verify KYC.
 *  - Generic admins with no explicit financial payout role receive ZERO capabilities.
 */
const ROLE_CAPABILITY_MATRIX: Record<PayoutRole, readonly PayoutCapability[]> = {
  financial_reviewer: [
    PAYOUT_CAPABILITIES.PAYOUT_READ,
    PAYOUT_CAPABILITIES.PAYOUT_RECONCILE,
    PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW,
    PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
    PAYOUT_CAPABILITIES.PAYOUT_REVIEW,
  ],
  financial_approver: [
    PAYOUT_CAPABILITIES.PAYOUT_READ,
    PAYOUT_CAPABILITIES.PAYOUT_RECONCILE,
    PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW,
    PAYOUT_CAPABILITIES.PAYOUT_KYC_REVEAL,
    PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
    PAYOUT_CAPABILITIES.PAYOUT_REVIEW,
    PAYOUT_CAPABILITIES.PAYOUT_APPROVE,
    PAYOUT_CAPABILITIES.PAYOUT_REVERSE,
  ],
  settlement_operator: [
    PAYOUT_CAPABILITIES.PAYOUT_READ,
    PAYOUT_CAPABILITIES.PAYOUT_SETTLE,
  ],
  super_admin: Object.values(PAYOUT_CAPABILITIES),
};

interface MockUserGrant {
  roles?: PayoutRole[];
  allowCapabilities?: PayoutCapability[];
  denyCapabilities?: PayoutCapability[];
}

/**
 * Fail-Closed Financial Payout RBAC & Separation-of-Duties Service.
 *
 * Compatible cleanly with existing tables (`public.admin_profiles`, `public.user_roles`,
 * `public.roles`, `public.role_permissions`, `public.user_permissions`, `public.permissions`)
 * without requiring schema modifications.
 */
export class PayoutRbacService {
  private static mockGrants: Map<string, MockUserGrant> | null = null;

  public static setMockStoreOverride(enabled: boolean): void {
    this.mockGrants = enabled ? new Map() : null;
  }

  public static setMockUserAuthorization(userId: string, grant: MockUserGrant): void {
    if (!this.mockGrants) {
      this.mockGrants = new Map();
    }
    this.mockGrants.set(userId, {
      roles: grant.roles ? [...grant.roles] : [],
      allowCapabilities: grant.allowCapabilities ? [...grant.allowCapabilities] : [],
      denyCapabilities: grant.denyCapabilities ? [...grant.denyCapabilities] : [],
    });
  }

  /**
   * Computes final capabilities cleanly from roles + explicit allows - explicit denies (deny wins).
   */
  public static resolveEffectiveCapabilities(
    roles: PayoutRole[],
    allowCapabilities: PayoutCapability[] = [],
    denyCapabilities: PayoutCapability[] = []
  ): PayoutCapability[] {
    const allowed = new Set<PayoutCapability>();
    const denied = new Set<PayoutCapability>(denyCapabilities);

    for (const role of roles) {
      const granted = ROLE_CAPABILITY_MATRIX[role];
      if (!granted) continue;
      for (const cap of granted) {
        if (!denied.has(cap)) {
          allowed.add(cap);
        }
      }
    }

    for (const cap of allowCapabilities) {
      if (VALID_CAPABILITY_SET.has(cap) && !denied.has(cap)) {
        allowed.add(cap);
      }
    }

    return Array.from(allowed);
  }

  /**
   * Resolves verified server-side payout authorization for an authenticated user ID.
   * Fail-closed: returns empty capability list when data is missing or unmapped.
   * Never grants payout privileges merely for Expert, Partner, or generic Admin membership.
   */
  public static async getUserAuthorizationContext(userId: string): Promise<PayoutAuthorizationContext & { dependencyErrorCode?: "RBAC_DEPENDENCY_UNAVAILABLE" }> {
    if (!userId || typeof userId !== "string") {
      return {
        userId: "",
        roles: [],
        capabilities: [],
        explicitlyDeniedCapabilities: [],
        source: "database",
      };
    }

    if (this.mockGrants) {
      const mock = this.mockGrants.get(userId);
      if (!mock) {
        return {
          userId,
          roles: [],
          capabilities: [],
          explicitlyDeniedCapabilities: [],
          source: "mock_test_registry",
        };
      }
      const roles = mock.roles || [];
      const allows = mock.allowCapabilities || [];
      const denies = mock.denyCapabilities || [];
      return {
        userId,
        roles,
        capabilities: this.resolveEffectiveCapabilities(roles, allows, denies),
        explicitlyDeniedCapabilities: denies,
        source: "mock_test_registry",
      };
    }

    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
    if (!isValidUuid) {
      return {
        userId,
        roles: [],
        capabilities: [],
        explicitlyDeniedCapabilities: [],
        source: "database",
      };
    }

    const rolesSet = new Set<PayoutRole>();
    const allowSet = new Set<PayoutCapability>();
    const denySet = new Set<PayoutCapability>();

    try {
      const prisma = getPrismaClient();

      // 1. Inspect admin_profiles (strict mapping; generic admin_level='admin' grants NONE)
      const profile = await prisma.admin_profiles.findFirst({
        where: { user_id: userId },
        select: { admin_level: true, department: true, designation: true },
      });

      if (profile) {
        const level = (profile.admin_level || "").toLowerCase().trim();
        const dept = (profile.department || "").toLowerCase().trim();
        const desig = (profile.designation || "").toLowerCase().trim();

        if (level === "super_admin") {
          rolesSet.add("super_admin");
        }
        if (dept === "executive" || desig.includes("executive approver") || desig.includes("cfo")) {
          rolesSet.add("financial_approver");
        }
        if (dept === "finance" || desig.includes("financial reviewer") || desig.includes("finance reviewer")) {
          rolesSet.add("financial_reviewer");
        }
        if (dept === "treasury" || dept === "settlements" || desig.includes("settlement operator")) {
          rolesSet.add("settlement_operator");
        }
      }

      // 2. Inspect user_roles -> roles & role_permissions (expert / partner / generic 'admin' grant NONE)
      const userRoles = await prisma.user_roles.findMany({
        where: { user_id: userId },
        include: {
          roles: {
            include: {
              role_permissions: {
                include: { permissions: true },
              },
            },
          },
        },
      });

      for (const ur of userRoles) {
        const roleCode = (ur.roles?.code || "").toLowerCase().trim();
        if (roleCode === "financial_reviewer" || roleCode === "finance_reviewer") {
          rolesSet.add("financial_reviewer");
        } else if (roleCode === "financial_approver" || roleCode === "executive_approver") {
          rolesSet.add("financial_approver");
        } else if (roleCode === "settlement_operator") {
          rolesSet.add("settlement_operator");
        } else if (roleCode === "super_admin") {
          rolesSet.add("super_admin");
        }

        for (const rp of ur.roles?.role_permissions || []) {
          const permCode = rp.permissions?.code?.toUpperCase().trim();
          if (permCode && VALID_CAPABILITY_SET.has(permCode)) {
            allowSet.add(permCode as PayoutCapability);
          }
        }
      }

      // 3. Inspect direct non-expired user_permissions (explicit deny overrides role/allow)
      const now = new Date();
      const userPerms = await prisma.user_permissions.findMany({
        where: {
          user_id: userId,
          OR: [{ expires_at: null }, { expires_at: { gt: now } }],
        },
        include: { permissions: true },
      });

      for (const up of userPerms) {
        const permCode = up.permissions?.code?.toUpperCase().trim();
        if (!permCode || !VALID_CAPABILITY_SET.has(permCode)) continue;
        if (up.effect === "deny") {
          denySet.add(permCode as PayoutCapability);
        } else if (up.effect === "allow") {
          allowSet.add(permCode as PayoutCapability);
        }
      }

      const roles = Array.from(rolesSet);
      const denies = Array.from(denySet);
      return {
        userId,
        roles,
        capabilities: this.resolveEffectiveCapabilities(roles, Array.from(allowSet), denies),
        explicitlyDeniedCapabilities: denies,
        source: "database",
      };
    } catch (err: any) {
      // Fail closed on RBAC resolution error with explicit internal classification
      logger.error("[PayoutRbacService] Failed resolving payout permissions (failing closed) [classification=RBAC_DEPENDENCY_UNAVAILABLE]:", err?.message || err);
      return {
        userId,
        roles: [],
        capabilities: [],
        explicitlyDeniedCapabilities: [],
        source: "database",
        dependencyErrorCode: "RBAC_DEPENDENCY_UNAVAILABLE",
      };
    }
  }

  /**
   * Verifies that the authenticated user holds ALL required payout capabilities.
   * Throws PartnerPayoutDomainError (403 INSUFFICIENT_PAYOUT_PERMISSION) on denial.
   */
  public static async assertHasCapabilities(
    userId: string | undefined | null,
    required: PayoutCapability[]
  ): Promise<PayoutAuthorizationContext> {
    if (!userId) {
      throw new PartnerPayoutDomainError(
        "Forbidden: Missing server-side actor identity.",
        403,
        PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
      );
    }

    if (required.length === 0) {
      throw new PartnerPayoutDomainError(
        "Forbidden: Payout endpoint capability requirement is unconfigured.",
        403,
        PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
      );
    }

    const ctx = await this.getUserAuthorizationContext(userId);
    const capSet = new Set(ctx.capabilities);
    const missing = required.filter((cap) => !capSet.has(cap));

    if (missing.length > 0) {
      const domainErr = new PartnerPayoutDomainError(
        `Forbidden: Insufficient payout permissions (missing: ${missing.join(", ")}).`,
        403,
        PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
      ) as PartnerPayoutDomainError & { diagnosticCode?: string };
      if (ctx.dependencyErrorCode) {
        domainErr.diagnosticCode = ctx.dependencyErrorCode;
      }
      throw domainErr;
    }

    return ctx;
  }

  // ===========================================================================
  // TASK C: SELF-ACTION PREVENTION & SEPARATION-OF-DUTIES GUARDS
  // ===========================================================================

  /**
   * Fail-closed guard preventing an Admin from performing privileged KYC or payout actions
   * on their own Partner account (including missing actor or ownership metadata).
   */
  public static assertNotSelfPayoutAction(
    actorUserId: string | null | undefined,
    partnerUserId: string | null | undefined,
    actionDescription = "payout or KYC action"
  ): void {
    if (!actorUserId || !actorUserId.trim() || !partnerUserId || !partnerUserId.trim()) {
      throw new PartnerPayoutDomainError(
        `Forbidden: Cannot verify ownership separation for ${actionDescription} (missing actor or partner owner ID).`,
        403,
        PAYOUT_ERROR_CODES.SELF_ACTION_FORBIDDEN
      );
    }

    if (actorUserId.trim().toLowerCase() === partnerUserId.trim().toLowerCase()) {
      throw new PartnerPayoutDomainError(
        `Forbidden: Self-action is prohibited for ${actionDescription}.`,
        403,
        PAYOUT_ERROR_CODES.SELF_ACTION_FORBIDDEN
      );
    }
  }

  /**
   * Enforces separation of duties before settling a payout:
   *  1. Settlement actor cannot be the Partner owner (assertNotSelfPayoutAction).
   *  2. Settlement actor cannot be the same Admin who performed the prior review/approval.
   */
  public static assertSeparationOfDutiesForSettlement(
    actorUserId: string | null | undefined,
    context: SettlementDualControlContext
  ): void {
    this.assertNotSelfPayoutAction(actorUserId, context.partnerUserId, "payout settlement");

    const normalizedActor = actorUserId!.trim().toLowerCase();
    if (context.reviewedBy && context.reviewedBy.trim().toLowerCase() === normalizedActor) {
      throw new PartnerPayoutDomainError(
        `Dual-control violation: Actor who reviewed payout '${context.payoutId}' cannot settle it.`,
        409,
        PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );
    }

    if (context.approvedBy && context.approvedBy.trim().toLowerCase() === normalizedActor) {
      throw new PartnerPayoutDomainError(
        `Dual-control violation: Actor who approved payout '${context.payoutId}' cannot settle it.`,
        409,
        PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );
    }
  }

  /**
   * Enforces strict two-distinct-actor dual approval (e.g., completed -> reversed bank return).
   */
  public static assertDualControlApproval(
    primaryActorUserId: string | null | undefined,
    secondaryActorUserId: string | null | undefined,
    partnerUserId: string | null | undefined
  ): void {
    this.assertNotSelfPayoutAction(primaryActorUserId, partnerUserId, "dual-control primary authorization");
    this.assertNotSelfPayoutAction(secondaryActorUserId, partnerUserId, "dual-control secondary authorization");

    if (primaryActorUserId!.trim().toLowerCase() === secondaryActorUserId!.trim().toLowerCase()) {
      throw new PartnerPayoutDomainError(
        "Dual-control violation: Secondary approver must be a distinct authorized administrator.",
        409,
        PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );
    }
  }

  private static parseStrictUuid(value: string | null | undefined): string | null {
    if (typeof value !== "string") return null;
    const parsed = PayoutUuidSchema.safeParse(value);
    return parsed.success ? parsed.data.toLowerCase() : null;
  }

  /**
   * Option B Two-Actor Separation-of-Duties Guard (fail-closed, zero role exceptions).
   *
   * Enforces:
   *  1. Trusted authenticated actor identity must be a valid UUID.
   *  2. Partner owner identity must be a valid UUID and distinct from the actor (no self-action).
   *  3. Trusted persisted Stage-1 reviewer identity must be a valid UUID.
   *  4. Approving/verifying actor UUID must differ from Stage-1 reviewer UUID (applies equally to super_admin).
   *
   * Integration point for future P2C.4B.2 Admin KYC workflow: invoke via `authorizeTwoActorVerification`
   * inside the service-layer transaction after acquiring `L1 partners FOR UPDATE -> partner_payout_profiles FOR UPDATE`
   * and reading persisted `reviewed_by` + `partners.user_id`.
   */
  public static assertReviewerNotSameAsApprover(ctx: TwoActorVerificationContext): void {
    const entityDescription = ctx.entityDescription?.trim() || "KYC or payout verification";

    const actorUuid = this.parseStrictUuid(ctx.trustedActorUserId);
    if (!actorUuid) {
      throw new PartnerPayoutDomainError(
        `Forbidden: Valid authenticated actor identity is required for ${entityDescription}.`,
        403,
        PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
      );
    }

    const partnerOwnerUuid = this.parseStrictUuid(ctx.partnerOwnerUserId);
    if (!partnerOwnerUuid) {
      throw new PartnerPayoutDomainError(
        `Forbidden: Cannot verify ownership separation for ${entityDescription} (missing or invalid partner owner identity).`,
        403,
        PAYOUT_ERROR_CODES.SELF_ACTION_FORBIDDEN
      );
    }

    this.assertNotSelfPayoutAction(actorUuid, partnerOwnerUuid, entityDescription);

    const reviewerUuid = this.parseStrictUuid(ctx.persistedReviewerUserId);
    if (!reviewerUuid) {
      throw new PartnerPayoutDomainError(
        `Dual-control violation: Trusted Stage-1 reviewer identity is required before ${entityDescription}.`,
        409,
        PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );
    }

    if (actorUuid === reviewerUuid) {
      throw new PartnerPayoutDomainError(
        `Dual-control violation: Approving actor must be distinct from the Stage-1 reviewer for ${entityDescription}.`,
        409,
        PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );
    }
  }

  /**
   * Service-boundary helper binding server-side RBAC capability enforcement with Option B Two-Actor
   * verification separation. Deliberately accepts ONLY trusted server auth + persisted database records
   * so request body/query identity overrides cannot affect authorization or reviewer comparison.
   */
  public static async authorizeTwoActorVerification(
    input: TrustedTwoActorWorkflowInput
  ): Promise<PayoutAuthorizationContext> {
    const entityDescription = input.entityDescription?.trim() || "KYC or payout verification";
    const trustedActorUuid = this.parseStrictUuid(input.authUserId);
    if (!trustedActorUuid) {
      throw new PartnerPayoutDomainError(
        `Forbidden: Valid authenticated actor identity is required for ${entityDescription}.`,
        403,
        PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
      );
    }

    const authCtx = await this.assertHasCapabilities(trustedActorUuid, [input.requiredCapability]);

    this.assertReviewerNotSameAsApprover({
      trustedActorUserId: trustedActorUuid,
      persistedReviewerUserId: input.persistedRecord?.reviewed_by,
      partnerOwnerUserId: input.persistedPartner?.user_id,
      entityDescription,
    });

    return authCtx;
  }
}
