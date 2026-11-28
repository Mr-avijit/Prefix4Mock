// backend/src/services/minor-subscription-eligibility.service.ts
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";
import {
  AgeClassificationService,
  AgeClassification,
  AgeClassificationResult,
} from "./age-classification.service";
import {
  GuardianVerificationService,
  GuardianWorkflowState,
} from "./guardian-verification.service";

// =============================================================================
// TYPES & CONTRACTS
// =============================================================================

export type MinorActionType =
  | "checkout"
  | "subscription"
  | "trial"
  | "assessment"
  | "entitlement";

export interface MinorPolicyConfig {
  policyCode: string;
  policyVersion: string;
  isEnforced: boolean;
  requireConsentForCheckout: boolean;
  requireConsentForTrial: boolean;
  requireConsentForAssessment: boolean;
  allowAgeUnknownCheckout: boolean;
  allowAgeUnknownTrial: boolean;
  allowAgeUnknownAssessment: boolean;
  description?: string;
  updatedAt?: Date;
  updatedBy?: string | null;
}

export interface EligibilityDecision {
  isEligible: boolean;
  userId: string;
  role: string;
  action: MinorActionType;
  ageClassification: AgeClassification;
  age: number | null;
  dobFormatted: string | null;
  guardianConsentRequired: boolean;
  guardianWorkflowStatus: GuardianWorkflowState | "NONE";
  guardianConsentStatus:
    | "CONSENT_GRANTED"
    | "CONSENT_DECLINED"
    | "CONSENT_REVOKED"
    | "PENDING_GUARDIAN_AUTHORIZATION"
    | "NOT_STARTED"
    | "NONE";
  canCheckout: boolean;
  canStartTrial: boolean;
  canAttemptAssessment: boolean;
  restrictionCode?: string;
  restrictionMessage?: string;
  policyVersion: string;
  policyEnforced: boolean;
}

// =============================================================================
// DEFAULT SAFE POLICY CONFIGURATION
// =============================================================================

const DEFAULT_POLICY_CONFIG: MinorPolicyConfig = {
  policyCode: "DEFAULT_MINOR_POLICY",
  policyVersion: "POL-GUARDIAN-CONSENT-2026.1",
  isEnforced: true,
  requireConsentForCheckout: true,
  requireConsentForTrial: false,
  requireConsentForAssessment: false,
  allowAgeUnknownCheckout: false,
  allowAgeUnknownTrial: true,
  allowAgeUnknownAssessment: true,
  description: "Default server-authoritative minor subscription policy requiring guardian consent for paid checkout.",
};

// =============================================================================
// CENTRALIZED MINOR SUBSCRIPTION ELIGIBILITY SERVICE
// =============================================================================

export class MinorSubscriptionEligibilityService {
  private static activePolicy: MinorPolicyConfig = { ...DEFAULT_POLICY_CONFIG };
  private static isResetForTesting = false;

  /**
   * Resets active policy configuration to defaults (for deterministic test isolation).
   */
  public static resetPolicyForTesting(): void {
    this.activePolicy = { ...DEFAULT_POLICY_CONFIG };
    this.isResetForTesting = true;
  }

  /**
   * Retrieves the currently active minor subscription policy configuration.
   * Tries database lookup with automatic fallback to memory/defaults.
   */
  public static async getPolicy(): Promise<MinorPolicyConfig> {
    try {
      const prisma = getPrismaClient();

      // If test isolation requested a reset, synchronize database to default configuration
      if (this.isResetForTesting) {
        try {
          await (prisma as any).minor_subscription_policies?.upsert({
            where: { policy_code: "DEFAULT_MINOR_POLICY" },
            update: {
              policy_version: DEFAULT_POLICY_CONFIG.policyVersion,
              is_enforced: DEFAULT_POLICY_CONFIG.isEnforced,
              require_consent_for_checkout: DEFAULT_POLICY_CONFIG.requireConsentForCheckout,
              require_consent_for_trial: DEFAULT_POLICY_CONFIG.requireConsentForTrial,
              require_consent_for_assessment: DEFAULT_POLICY_CONFIG.requireConsentForAssessment,
              allow_age_unknown_checkout: DEFAULT_POLICY_CONFIG.allowAgeUnknownCheckout,
              allow_age_unknown_trial: DEFAULT_POLICY_CONFIG.allowAgeUnknownTrial,
              allow_age_unknown_assessment: DEFAULT_POLICY_CONFIG.allowAgeUnknownAssessment,
              description: DEFAULT_POLICY_CONFIG.description,
              updated_by: null,
              updated_at: new Date(),
            },
            create: {
              policy_code: "DEFAULT_MINOR_POLICY",
              policy_version: DEFAULT_POLICY_CONFIG.policyVersion,
              is_enforced: DEFAULT_POLICY_CONFIG.isEnforced,
              require_consent_for_checkout: DEFAULT_POLICY_CONFIG.requireConsentForCheckout,
              require_consent_for_trial: DEFAULT_POLICY_CONFIG.requireConsentForTrial,
              require_consent_for_assessment: DEFAULT_POLICY_CONFIG.requireConsentForAssessment,
              allow_age_unknown_checkout: DEFAULT_POLICY_CONFIG.allowAgeUnknownCheckout,
              allow_age_unknown_trial: DEFAULT_POLICY_CONFIG.allowAgeUnknownTrial,
              allow_age_unknown_assessment: DEFAULT_POLICY_CONFIG.allowAgeUnknownAssessment,
              description: DEFAULT_POLICY_CONFIG.description,
              updated_by: null,
            },
          });
        } catch (syncErr: any) {
          logger.warn(`[MinorSubscriptionEligibilityService] Notice resetting DB policy: ${syncErr?.message || syncErr}`);
        }
        this.isResetForTesting = false;
      }

      const dbPolicy = await (prisma as any).minor_subscription_policies?.findUnique({
        where: { policy_code: "DEFAULT_MINOR_POLICY" },
      });

      if (dbPolicy) {
        this.activePolicy = {
          policyCode: dbPolicy.policy_code,
          policyVersion: dbPolicy.policy_version,
          isEnforced: dbPolicy.is_enforced,
          requireConsentForCheckout: dbPolicy.require_consent_for_checkout,
          requireConsentForTrial: dbPolicy.require_consent_for_trial,
          requireConsentForAssessment: dbPolicy.require_consent_for_assessment,
          allowAgeUnknownCheckout: dbPolicy.allow_age_unknown_checkout,
          allowAgeUnknownTrial: dbPolicy.allow_age_unknown_trial,
          allowAgeUnknownAssessment: dbPolicy.allow_age_unknown_assessment,
          description: dbPolicy.description || undefined,
          updatedAt: dbPolicy.updated_at,
          updatedBy: dbPolicy.updated_by,
        };
      }
    } catch (err: any) {
      // Graceful fallback to in-memory active policy if DB table is unmigrated
      logger.warn(`[MinorSubscriptionEligibilityService] Notice reading DB policy: ${err?.message || err}`);
    }

    return { ...this.activePolicy };
  }

  /**
   * Administrative update of the minor subscription policy.
   */
  public static async updatePolicy(
    updates: Partial<MinorPolicyConfig>,
    adminUserId: string
  ): Promise<MinorPolicyConfig> {
    const updated: MinorPolicyConfig = {
      ...this.activePolicy,
      ...updates,
      policyCode: "DEFAULT_MINOR_POLICY",
      updatedAt: new Date(),
      updatedBy: adminUserId,
    };

    this.activePolicy = updated;
    this.isResetForTesting = false;

    try {
      const prisma = getPrismaClient();
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminUserId || "");
      let dbAdminId: string | null = isUuid ? adminUserId : null;

      const executeUpsert = async (actorId: string | null) => {
        await (prisma as any).minor_subscription_policies?.upsert({
          where: { policy_code: "DEFAULT_MINOR_POLICY" },
          update: {
            policy_version: updated.policyVersion,
            is_enforced: updated.isEnforced,
            require_consent_for_checkout: updated.requireConsentForCheckout,
            require_consent_for_trial: updated.requireConsentForTrial,
            require_consent_for_assessment: updated.requireConsentForAssessment,
            allow_age_unknown_checkout: updated.allowAgeUnknownCheckout,
            allow_age_unknown_trial: updated.allowAgeUnknownTrial,
            allow_age_unknown_assessment: updated.allowAgeUnknownAssessment,
            description: updated.description,
            updated_by: actorId,
            updated_at: new Date(),
          },
          create: {
            policy_code: "DEFAULT_MINOR_POLICY",
            policy_version: updated.policyVersion,
            is_enforced: updated.isEnforced,
            require_consent_for_checkout: updated.requireConsentForCheckout,
            require_consent_for_trial: updated.requireConsentForTrial,
            require_consent_for_assessment: updated.requireConsentForAssessment,
            allow_age_unknown_checkout: updated.allowAgeUnknownCheckout,
            allow_age_unknown_trial: updated.allowAgeUnknownTrial,
            allow_age_unknown_assessment: updated.allowAgeUnknownAssessment,
            description: updated.description,
            updated_by: actorId,
          },
        });
      };

      try {
        await executeUpsert(dbAdminId);
      } catch (upsertErr: any) {
        // If actorId foreign key fails (e.g. test UUID not in users table), retry with null actor
        if (dbAdminId && (upsertErr?.code === 'P2003' || String(upsertErr?.message).includes('foreign key'))) {
          await executeUpsert(null);
        } else {
          throw upsertErr;
        }
      }
    } catch (err: any) {
      logger.warn(`[MinorSubscriptionEligibilityService] Failed to persist policy in DB: ${err?.message || err}`);
    }

    return { ...this.activePolicy };
  }

  /**
   * Authoritative evaluation of minor subscription eligibility.
   *
   * Gating Rules:
   * 1. ADULT: Zero restrictions. Always eligible for checkout, trial, and assessments.
   * 2. MINOR:
   *    - If policy.requireConsentForCheckout:
   *      - CONSENT_GRANTED -> Eligible for checkout.
   *      - CONSENT_DECLINED -> Blocked (GUARDIAN_CONSENT_DECLINED).
   *      - CONSENT_REVOKED -> Blocked (GUARDIAN_CONSENT_REVOKED).
   *      - GUARDIAN_CONTACT_VERIFIED (awaiting token action) -> Blocked (GUARDIAN_CONSENT_PENDING).
   *      - NOT_STARTED / other -> Blocked (GUARDIAN_CONSENT_REQUIRED).
   * 3. AGE_UNKNOWN:
   *    - Checkout: If allowAgeUnknownCheckout is false -> Blocked (DOB_REQUIRED).
   *    - Trial & Assessment: Governed by allowAgeUnknownTrial / allowAgeUnknownAssessment.
   */
  public static async evaluateUserEligibility(params: {
    userId: string;
    role?: string;
    userDob?: Date | string | null;
    action?: MinorActionType;
  }): Promise<EligibilityDecision> {
    const { userId, role = "student", userDob, action = "checkout" } = params;
    const policy = await this.getPolicy();

    // 1. Authoritative Age Classification
    let ageResult: AgeClassificationResult;
    if (userDob !== undefined) {
      ageResult = AgeClassificationService.calculateAge(userDob);
    } else {
      ageResult = await AgeClassificationService.getUserAgeClassification(userId);
    }

    const { classification, age, dobFormatted } = ageResult;

    // 2. Scenario A: ADULT (18+)
    if (classification === "ADULT") {
      return {
        isEligible: true,
        userId,
        role,
        action,
        ageClassification: "ADULT",
        age,
        dobFormatted,
        guardianConsentRequired: false,
        guardianWorkflowStatus: "NONE",
        guardianConsentStatus: "NONE",
        canCheckout: true,
        canStartTrial: true,
        canAttemptAssessment: true,
        policyVersion: policy.policyVersion,
        policyEnforced: policy.isEnforced,
      };
    }

    // 3. Scenario B: AGE_UNKNOWN (Missing or Invalid DOB)
    if (classification === "AGE_UNKNOWN") {
      const canCheckout = policy.allowAgeUnknownCheckout;
      const canStartTrial = policy.allowAgeUnknownTrial;
      const canAttemptAssessment = policy.allowAgeUnknownAssessment;

      let isEligible = true;
      let restrictionCode: string | undefined;
      let restrictionMessage: string | undefined;

      if (action === "checkout" && !canCheckout) {
        isEligible = false;
        restrictionCode = "DOB_REQUIRED";
        restrictionMessage =
          "Date of Birth is required before purchasing a subscription. Please update your Date of Birth in your Profile to verify eligibility.";
      } else if (action === "trial" && !canStartTrial) {
        isEligible = false;
        restrictionCode = "DOB_REQUIRED";
        restrictionMessage =
          "Date of Birth is required before starting a trial. Please update your Profile.";
      } else if (action === "assessment" && !canAttemptAssessment) {
        isEligible = false;
        restrictionCode = "DOB_REQUIRED";
        restrictionMessage =
          "Date of Birth is required before starting assessments. Please update your Profile.";
      }

      return {
        isEligible,
        userId,
        role,
        action,
        ageClassification: "AGE_UNKNOWN",
        age: null,
        dobFormatted: null,
        guardianConsentRequired: false,
        guardianWorkflowStatus: "NONE",
        guardianConsentStatus: "NONE",
        canCheckout,
        canStartTrial,
        canAttemptAssessment,
        restrictionCode,
        restrictionMessage,
        policyVersion: policy.policyVersion,
        policyEnforced: policy.isEnforced,
      };
    }

    // 4. Scenario C: MINOR (< 18)
    const guardianStatus = await GuardianVerificationService.getWorkflowStatus(userId, userDob);
    const workflowState = guardianStatus.state;

    // Map workflow state to guardianConsentStatus
    let guardianConsentStatus: EligibilityDecision["guardianConsentStatus"] = "NOT_STARTED";
    if (workflowState === "CONSENT_GRANTED") {
      guardianConsentStatus = "CONSENT_GRANTED";
    } else if (workflowState === "CONSENT_DECLINED") {
      guardianConsentStatus = "CONSENT_DECLINED";
    } else if (workflowState === "CONSENT_REVOKED") {
      guardianConsentStatus = "CONSENT_REVOKED";
    } else if (workflowState === "GUARDIAN_CONTACT_VERIFIED" || guardianStatus.pendingGuardianAuthorization) {
      guardianConsentStatus = "PENDING_GUARDIAN_AUTHORIZATION";
    }

    const hasGrantedConsent = guardianConsentStatus === "CONSENT_GRANTED";

    // Action capabilities based on policy
    const canCheckout = policy.requireConsentForCheckout ? hasGrantedConsent : true;
    const canStartTrial = policy.requireConsentForTrial ? hasGrantedConsent : true;
    const canAttemptAssessment = policy.requireConsentForAssessment ? hasGrantedConsent : true;

    // Determine eligibility for requested action
    let isEligible = true;
    let restrictionCode: string | undefined;
    let restrictionMessage: string | undefined;

    const requiresConsentForCurrentAction =
      (action === "checkout" || action === "subscription") ? policy.requireConsentForCheckout :
      action === "trial" ? policy.requireConsentForTrial :
      action === "assessment" ? policy.requireConsentForAssessment :
      policy.requireConsentForCheckout;

    if (requiresConsentForCurrentAction && !hasGrantedConsent) {
      isEligible = false;

      if (guardianConsentStatus === "CONSENT_DECLINED") {
        restrictionCode = "GUARDIAN_CONSENT_DECLINED";
        restrictionMessage =
          "Subscription checkout is restricted because guardian consent was explicitly declined. Please contact your guardian to initiate a new authorization request.";
      } else if (guardianConsentStatus === "CONSENT_REVOKED") {
        restrictionCode = "GUARDIAN_CONSENT_REVOKED";
        restrictionMessage =
          "Subscription checkout is restricted because guardian consent was revoked. Re-authorization from a guardian is required.";
      } else if (guardianConsentStatus === "PENDING_GUARDIAN_AUTHORIZATION") {
        restrictionCode = "GUARDIAN_CONSENT_PENDING";
        restrictionMessage =
          "Guardian contact has been verified, but affirmative guardian consent is pending. Your guardian must review and authorize your subscription via the link sent to them.";
      } else {
        restrictionCode = "GUARDIAN_CONSENT_REQUIRED";
        restrictionMessage =
          "Guardian consent is required for users under 18 years old before purchasing subscriptions. Please add and verify a guardian in your profile.";
      }
    }

    return {
      isEligible,
      userId,
      role,
      action,
      ageClassification: "MINOR",
      age,
      dobFormatted,
      guardianConsentRequired: true,
      guardianWorkflowStatus: workflowState,
      guardianConsentStatus,
      canCheckout,
      canStartTrial,
      canAttemptAssessment,
      restrictionCode,
      restrictionMessage,
      policyVersion: policy.policyVersion,
      policyEnforced: policy.isEnforced,
    };
  }

  /**
   * Fast evaluation for checkout endpoints.
   */
  public static async evaluateCheckoutEligibility(
    userId: string,
    role?: string,
    userDob?: Date | string | null
  ): Promise<EligibilityDecision> {
    return this.evaluateUserEligibility({ userId, role, userDob, action: "checkout" });
  }

  /**
   * Fast evaluation for assessment endpoints.
   */
  public static async evaluateAssessmentEligibility(
    userId: string,
    role?: string,
    userDob?: Date | string | null
  ): Promise<EligibilityDecision> {
    return this.evaluateUserEligibility({ userId, role, userDob, action: "assessment" });
  }

  /**
   * Fast evaluation for trial endpoints.
   */
  public static async evaluateTrialEligibility(
    userId: string,
    role?: string,
    userDob?: Date | string | null
  ): Promise<EligibilityDecision> {
    return this.evaluateUserEligibility({ userId, role, userDob, action: "trial" });
  }
}
