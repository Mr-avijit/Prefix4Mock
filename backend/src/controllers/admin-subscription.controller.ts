// backend/src/controllers/admin-subscription.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import { AdminSubscriptionService } from "../services/admin-subscription.service";
import { PaymentReconciliationService } from "../services/payment-reconciliation.service";
import { PaymentLifecycleService } from "../services/payment-lifecycle.service";
import { SubscriptionPaymentRecoveryService } from "../services/subscription-payment-recovery.service";
import { AdminFinancialSubscriptionOpsQuerySchema } from "../validators/admin-financial-operations.schema";
import {
  PublishTrialPolicySchema,
  DeactivateTrialPolicySchema,
  UpsertFrequencyPolicySchema,
  ToggleFrequencyPolicyStatusSchema,
  CreateSubscriptionPlanSchema,
  UpdateSubscriptionPlanSchema,
  TogglePlanStatusSchema,
} from "../validators/admin-subscription.schema";

function formatZodErrors(error: any): string {
  if (error && Array.isArray(error.issues)) {
    return error.issues.map((i: any) => i.message).join("; ");
  }
  if (error && Array.isArray(error.errors)) {
    return error.errors.map((e: any) => e.message).join("; ");
  }
  return error?.message || "Validation failed";
}

export class AdminSubscriptionController {
  // ===========================================================================
  // MODULE B: TRIAL POLICY MANAGEMENT
  // ===========================================================================

  static async getCurrentTrialPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { role } = req.params;
      if (role !== "student" && role !== "aspirant") {
        sendError(res, "Role must be 'student' or 'aspirant'", 400);
        return;
      }

      const policy = await AdminSubscriptionService.getCurrentTrialPolicy(role);
      sendSuccess(res, policy);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getCurrentTrialPolicy] Error:", err.message || err);
      sendError(res, "Failed to retrieve current trial policy", 500);
    }
  }

  static async getTrialPolicyHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { role } = req.params;
      if (role !== "student" && role !== "aspirant") {
        sendError(res, "Role must be 'student' or 'aspirant'", 400);
        return;
      }

      const history = await AdminSubscriptionService.getTrialPolicyHistory(role);
      sendSuccess(res, history);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getTrialPolicyHistory] Error:", err.message || err);
      sendError(res, "Failed to retrieve trial policy history", 500);
    }
  }

  static async publishTrialPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const parseResult = PublishTrialPolicySchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const adminUserId = req.user!.id;
      const revision = await AdminSubscriptionService.publishTrialPolicyRevision(adminUserId, parseResult.data);

      sendSuccess(res, revision, undefined, 201);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.publishTrialPolicy] Error:", err.message || err);
      sendError(res, err.message || "Failed to publish trial policy revision", 400);
    }
  }

  static async deactivateTrialPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const parseResult = DeactivateTrialPolicySchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const adminUserId = req.user!.id;
      const revision = await AdminSubscriptionService.deactivateTrialPolicy(
        adminUserId,
        parseResult.data.role,
        parseResult.data.reason
      );

      sendSuccess(res, revision);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.deactivateTrialPolicy] Error:", err.message || err);
      sendError(res, err.message || "Failed to deactivate trial policy", 400);
    }
  }

  // ===========================================================================
  // MODULE C: ASSESSMENT FREQUENCY LIMITS
  // ===========================================================================

  static async listFrequencyPolicies(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const policies = await AdminSubscriptionService.listFrequencyPolicies();
      sendSuccess(res, policies);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.listFrequencyPolicies] Error:", err.message || err);
      sendError(res, "Failed to list frequency policies", 500);
    }
  }

  static async getFrequencyPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { role, appliesTo } = req.params;
      if (role !== "student" && role !== "aspirant") {
        sendError(res, "Role must be 'student' or 'aspirant'", 400);
        return;
      }
      if (appliesTo !== "all" && appliesTo !== "trial" && appliesTo !== "paid") {
        sendError(res, "appliesTo must be 'all', 'trial', or 'paid'", 400);
        return;
      }

      const policy = await AdminSubscriptionService.getFrequencyPolicy(role, appliesTo);
      if (!policy) {
        sendError(res, `No frequency policy found for role '${role}' and scope '${appliesTo}'`, 404);
        return;
      }

      sendSuccess(res, policy);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getFrequencyPolicy] Error:", err.message || err);
      sendError(res, "Failed to retrieve frequency policy", 500);
    }
  }

  static async upsertFrequencyPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const parseResult = UpsertFrequencyPolicySchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const adminUserId = req.user!.id;
      const policy = await AdminSubscriptionService.upsertFrequencyPolicy(adminUserId, parseResult.data);

      sendSuccess(res, policy);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.upsertFrequencyPolicy] Error:", err.message || err);
      sendError(res, err.message || "Failed to upsert frequency policy", 400);
    }
  }

  static async toggleFrequencyPolicyStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const parseResult = ToggleFrequencyPolicyStatusSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const adminUserId = req.user!.id;
      const policy = await AdminSubscriptionService.toggleFrequencyPolicyStatus(
        adminUserId,
        parseResult.data.role,
        parseResult.data.applies_to,
        parseResult.data.is_enabled
      );

      sendSuccess(res, policy);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.toggleFrequencyPolicyStatus] Error:", err.message || err);
      sendError(res, err.message || "Failed to update frequency policy status", 400);
    }
  }

  // ===========================================================================
  // MODULE D & E: SUBSCRIPTION PLANS & EXPERT PERMISSIONS
  // ===========================================================================

  static async listSubscriptionPlans(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const visibilityType = req.query.visibility_type as string | undefined;
      const status = req.query.status as string | undefined;
      const includeArchived = req.query.include_archived === "true";

      const plans = await AdminSubscriptionService.listSubscriptionPlans({
        visibilityType,
        status,
        includeArchived,
      });

      sendSuccess(res, plans);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.listSubscriptionPlans] Error:", err.message || err);
      sendError(res, "Failed to list subscription plans", 500);
    }
  }

  static async getSubscriptionPlanById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const plan = await AdminSubscriptionService.getSubscriptionPlanById(id);
      if (!plan) {
        sendError(res, `Subscription plan '${id}' not found`, 404);
        return;
      }

      sendSuccess(res, plan);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getSubscriptionPlanById] Error:", err.message || err);
      sendError(res, "Failed to retrieve subscription plan", 500);
    }
  }

  static async createSubscriptionPlan(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const parseResult = CreateSubscriptionPlanSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const adminUserId = req.user!.id;
      const plan = await AdminSubscriptionService.createSubscriptionPlan(adminUserId, parseResult.data);

      sendSuccess(res, plan, undefined, 201);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.createSubscriptionPlan] Error:", err.message || err);
      sendError(res, err.message || "Failed to create subscription plan", 400);
    }
  }

  static async updateSubscriptionPlan(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const parseResult = UpdateSubscriptionPlanSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const adminUserId = req.user!.id;
      const plan = await AdminSubscriptionService.updateSubscriptionPlan(adminUserId, id, parseResult.data);

      sendSuccess(res, plan);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.updateSubscriptionPlan] Error:", err.message || err);
      sendError(res, err.message || "Failed to update subscription plan", 400);
    }
  }

  static async toggleSubscriptionPlanStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const parseResult = TogglePlanStatusSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const adminUserId = req.user!.id;
      const plan = await AdminSubscriptionService.toggleSubscriptionPlanStatus(
        adminUserId,
        id,
        parseResult.data.status
      );

      sendSuccess(res, plan);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.toggleSubscriptionPlanStatus] Error:", err.message || err);
      sendError(res, err.message || "Failed to update subscription plan status", 400);
    }
  }

  // ===========================================================================
  // MODULE F: AUDIT LOGS QUERY API
  // ===========================================================================

  static async getAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const resourceType = req.query.resource_type as string | undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

      const result = await AdminSubscriptionService.getAuditLogs({
        resourceType,
        limit,
        offset,
      });

      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getAuditLogs] Error:", err.message || err);
      sendError(res, "Failed to retrieve administrative audit logs", 500);
    }
  }

  // ===========================================================================
  // MODULE G: USER TRIAL MIGRATION & ADMIN OPERATIONS (PHASE 1D.3)
  // ===========================================================================

  static async getMigrationMetrics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const metrics = await AdminTrialMigrationService.getMigrationMetrics();
      sendSuccess(res, metrics);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getMigrationMetrics] Error:", err.message || err);
      sendError(res, "Failed to retrieve user migration operational metrics", 500);
    }
  }

  static async listUsersForMigration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const search = req.query.search as string | undefined;
      const role = req.query.role as any;
      const status = req.query.status as string | undefined;
      const revisionId = req.query.revision_id as string | undefined;
      const fromDate = req.query.from_date as string | undefined;
      const toDate = req.query.to_date as string | undefined;

      const result = await AdminTrialMigrationService.listUsersForMigration({
        page,
        limit,
        search,
        role,
        status,
        revisionId,
        fromDate,
        toDate,
      });

      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.listUsersForMigration] Error:", err.message || err);
      sendError(res, "Failed to list users for migration", 500);
    }
  }

  static async generateMigrationPreview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { MigrationPreviewSchema } = await import("../validators/admin-subscription.schema");
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");

      const parseResult = MigrationPreviewSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const preview = await AdminTrialMigrationService.generateMigrationPreview(
        req.user!.id,
        parseResult.data
      );

      sendSuccess(res, preview);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.generateMigrationPreview] Error:", err.message || err);
      sendError(res, err.message || "Failed to generate migration preview", 400);
    }
  }

  static async createMigrationJob(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { CreateMigrationJobSchema } = await import("../validators/admin-subscription.schema");
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");

      const parseResult = CreateMigrationJobSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const result = await AdminTrialMigrationService.createAndExecuteMigrationJob(
        req.user!.id,
        parseResult.data
      );

      sendSuccess(res, result, undefined, 201);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.createMigrationJob] Error:", err.message || err);
      sendError(res, err.message || "Failed to create migration job", 400);
    }
  }

  static async listMigrationJobs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

      const jobs = await AdminTrialMigrationService.listMigrationJobs(page, limit);
      sendSuccess(res, jobs);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.listMigrationJobs] Error:", err.message || err);
      sendError(res, "Failed to retrieve migration jobs", 500);
    }
  }

  static async getMigrationJobById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const { id } = req.params;

      const job = await AdminTrialMigrationService.getMigrationJobById(id);
      sendSuccess(res, job);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getMigrationJobById] Error:", err.message || err);
      sendError(res, err.message || "Failed to retrieve migration job details", 404);
    }
  }

  static async cancelMigrationJob(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const { id } = req.params;
      const reason = req.body?.reason;

      const job = await AdminTrialMigrationService.cancelMigrationJob(req.user!.id, id, reason);
      sendSuccess(res, job);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.cancelMigrationJob] Error:", err.message || err);
      sendError(res, err.message || "Failed to cancel migration job", 400);
    }
  }

  static async getUserTrialDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const { userId } = req.params;

      const details = await AdminTrialMigrationService.getUserTrialDetails(userId);
      sendSuccess(res, details);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getUserTrialDetails] Error:", err.message || err);
      sendError(res, err.message || "Failed to retrieve user trial details", 404);
    }
  }

  static async overrideUserTrialQuota(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { UserTrialOverrideSchema } = await import("../validators/admin-subscription.schema");
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const { userId } = req.params;

      const parseResult = UserTrialOverrideSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const updated = await AdminTrialMigrationService.overrideUserTrialQuota(
        req.user!.id,
        userId,
        parseResult.data
      );

      sendSuccess(res, updated);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.overrideUserTrialQuota] Error:", err.message || err);
      sendError(res, err.message || "Failed to override user trial quota", 400);
    }
  }

  static async migrateIndividualUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { IndividualUserMigrateSchema } = await import("../validators/admin-subscription.schema");
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const { userId } = req.params;

      const parseResult = IndividualUserMigrateSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const result = await AdminTrialMigrationService.migrateIndividualUser(
        req.user!.id,
        userId,
        parseResult.data
      );

      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.migrateIndividualUser] Error:", err.message || err);
      sendError(res, err.message || "Failed to migrate individual user", 400);
    }
  }

  static async getUserFrequencyStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const { userId } = req.params;
      const role = req.query.role as string | undefined;

      const status = await AdminTrialMigrationService.getUserFrequencyStatus(userId, role);
      sendSuccess(res, status);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getUserFrequencyStatus] Error:", err.message || err);
      sendError(res, "Failed to inspect user frequency lock status", 500);
    }
  }

  static async resetUserFrequencyLock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { FrequencyResetSchema } = await import("../validators/admin-subscription.schema");
      const { AdminTrialMigrationService } = await import("../services/admin-trial-migration.service");
      const { userId } = req.params;

      const parseResult = FrequencyResetSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const result = await AdminTrialMigrationService.resetUserFrequencyLock(
        req.user!.id,
        userId,
        parseResult.data.role,
        parseResult.data.admin_reason
      );

      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.resetUserFrequencyLock] Error:", err.message || err);
      sendError(res, err.message || "Failed to reset user frequency lock", 400);
    }
  }

  // ===========================================================================
  // MODULE H: REFUND MANAGEMENT
  // ===========================================================================

  static async processRefund(req: AuthenticatedRequest, res: Response): Promise<void> {
    const { AdminController } = await import("./admin.controller");
    return AdminController.processRefund(req, res);
  }

  static async getRefunds(req: AuthenticatedRequest, res: Response): Promise<void> {
    const { AdminController } = await import("./admin.controller");
    return AdminController.getRefunds(req, res);
  }

  // ===========================================================================
  // MODULE I: LIBRARY ENTITLEMENT OPTIONS
  // ===========================================================================

  static async getLibraryOptions(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const options = await AdminSubscriptionService.getLibraryOptions();
      sendSuccess(res, options);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getLibraryOptions] Error:", err.message || err);
      sendError(res, "Failed to load library options", 500);
    }
  }

  // ===========================================================================
  // MODULE J: USER SUBSCRIPTION LIFECYCLE & BILLING VISIBILITY (PHASE 4)
  // ===========================================================================

  static async getUserSubscriptionLifecycle(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      if (!userId) {
        sendError(res, "userId parameter is required", 400);
        return;
      }

      const lifecycle = await AdminSubscriptionService.getUserSubscriptionLifecycle(userId);
      sendSuccess(res, lifecycle);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getUserSubscriptionLifecycle] Error:", err.message || err);
      sendError(res, err.message || "Failed to retrieve user subscription lifecycle", 404);
    }
  }

  // ===========================================================================
  // MODULE K: MINOR SUBSCRIPTION & GUARDIAN POLICY (PHASE 7)
  // ===========================================================================

  static async getMinorSubscriptionPolicy(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const policy = await AdminSubscriptionService.getMinorPolicy();
      sendSuccess(res, policy);
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getMinorSubscriptionPolicy] Error:", err.message || err);
      sendError(res, "Failed to load minor subscription policy", 500);
    }
  }

  static async updateMinorSubscriptionPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { UpdateMinorSubscriptionPolicySchema } = await import("../validators/admin-subscription.schema");
      const parseResult = UpdateMinorSubscriptionPolicySchema.safeParse(req.body);
      if (!parseResult.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parseResult.error)}`, 400);
        return;
      }

      const clientIp = (req.ip || req.headers?.["x-forwarded-for"]?.toString() || "127.0.0.1").split(",")[0].trim();
      const userAgent = req.headers?.["user-agent"] || "unknown";

      const updated = await AdminSubscriptionService.updateMinorPolicy(
        parseResult.data,
        req.user!.id,
        { ipAddress: clientIp, userAgent }
      );

      sendSuccess(res, updated, "Minor subscription policy updated successfully");
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.updateMinorSubscriptionPolicy] Error:", err.message || err);
      sendError(res, err.message || "Failed to update minor subscription policy", 400);
    }
  }

  // =============================================================================
  // MODULE K: PAYMENT READINESS, IDEMPOTENCY & RECONCILIATION (PHASE 8)
  // =============================================================================

  static async getPaymentReconciliation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const discrepancyType = req.query.discrepancyType as any;
      const orderId = req.query.orderId as string | undefined;
      const findings = await PaymentReconciliationService.listFindings({ discrepancyType, orderId });
      sendSuccess(res, findings, "Payment reconciliation findings retrieved successfully");
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getPaymentReconciliation] Error:", err.message || err);
      sendError(res, err.message || "Failed to retrieve reconciliation findings", 500);
    }
  }

  static async getPaymentLifecycle(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { paymentId } = req.params;
      const transitions = await PaymentLifecycleService.getTransitions(paymentId);
      sendSuccess(res, transitions, "Payment lifecycle transitions retrieved successfully");
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getPaymentLifecycle] Error:", err.message || err);
      sendError(res, err.message || "Failed to retrieve payment lifecycle", 500);
    }
  }

  static async getOperationalHealth(req: AuthenticatedRequest, res: Response): Promise<void> {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    try {
      const parsed = AdminFinancialSubscriptionOpsQuerySchema.safeParse(req.query ?? {});
      if (!parsed.success) {
        sendError(res, `Validation failed: ${formatZodErrors(parsed.error)}`, 400);
        return;
      }

      const report = await SubscriptionPaymentRecoveryService.getOperationsReport(parsed.data);
      sendSuccess(
        res,
        report,
        "Read-only subscription and payment operational health retrieved successfully"
      );
    } catch (err: any) {
      logger.error("[AdminSubscriptionController.getOperationalHealth] Error:", err?.message || err);
      sendError(res, "Failed to retrieve subscription operational health", 500);
    }
  }
}
