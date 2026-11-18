// backend/src/routes/admin-subscription.routes.ts
import { Router } from "express";
import { AdminSubscriptionController } from "../controllers/admin-subscription.controller";
import { requireAdmin } from "../middleware/admin-auth.middleware";

export const adminSubscriptionRouter = Router();

// Enforce centralized admin authorization guard on all subscription admin endpoints
adminSubscriptionRouter.use(requireAdmin);

// =============================================================================
// MODULE B: TRIAL POLICY MANAGEMENT
// =============================================================================
adminSubscriptionRouter.get(
  "/policies/trial/:role",
  AdminSubscriptionController.getCurrentTrialPolicy
);

adminSubscriptionRouter.get(
  "/policies/trial/:role/history",
  AdminSubscriptionController.getTrialPolicyHistory
);

adminSubscriptionRouter.post(
  "/policies/trial/publish",
  AdminSubscriptionController.publishTrialPolicy
);

adminSubscriptionRouter.post(
  "/policies/trial/deactivate",
  AdminSubscriptionController.deactivateTrialPolicy
);

// =============================================================================
// MODULE C: ASSESSMENT FREQUENCY LIMITS
// =============================================================================
adminSubscriptionRouter.get(
  "/policies/frequency",
  AdminSubscriptionController.listFrequencyPolicies
);

adminSubscriptionRouter.get(
  "/policies/frequency/:role/:appliesTo",
  AdminSubscriptionController.getFrequencyPolicy
);

adminSubscriptionRouter.post(
  "/policies/frequency",
  AdminSubscriptionController.upsertFrequencyPolicy
);

adminSubscriptionRouter.patch(
  "/policies/frequency/status",
  AdminSubscriptionController.toggleFrequencyPolicyStatus
);

// =============================================================================
// MODULE D & E: SUBSCRIPTION PLANS & EXPERT PERMISSIONS
// =============================================================================
adminSubscriptionRouter.get(
  "/plans",
  AdminSubscriptionController.listSubscriptionPlans
);

adminSubscriptionRouter.get(
  "/plans/:id",
  AdminSubscriptionController.getSubscriptionPlanById
);

adminSubscriptionRouter.post(
  "/plans",
  AdminSubscriptionController.createSubscriptionPlan
);

adminSubscriptionRouter.put(
  "/plans/:id",
  AdminSubscriptionController.updateSubscriptionPlan
);

adminSubscriptionRouter.patch(
  "/plans/:id/status",
  AdminSubscriptionController.toggleSubscriptionPlanStatus
);

// =============================================================================
// MODULE F: AUDIT LOGS
// =============================================================================
adminSubscriptionRouter.get(
  "/audit-logs",
  AdminSubscriptionController.getAuditLogs
);

