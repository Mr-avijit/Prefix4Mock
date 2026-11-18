// backend/src/controllers/admin-subscription.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import { AdminSubscriptionService } from "../services/admin-subscription.service";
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
}
