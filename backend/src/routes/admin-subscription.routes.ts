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
  "/policies/minor",
  AdminSubscriptionController.getMinorSubscriptionPolicy
);

adminSubscriptionRouter.put(
  "/policies/minor",
  AdminSubscriptionController.updateMinorSubscriptionPolicy
);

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

// =============================================================================
// MODULE G: USER TRIAL MIGRATION & ADMIN OPERATIONS (PHASE 1D.3)
// =============================================================================
adminSubscriptionRouter.get(
  ["/migration/metrics", "/migrations/metrics"],
  AdminSubscriptionController.getMigrationMetrics
);

adminSubscriptionRouter.get(
  ["/migration/users", "/migrations/users"],
  AdminSubscriptionController.listUsersForMigration
);

adminSubscriptionRouter.post(
  ["/migration/preview", "/migrations/preview"],
  AdminSubscriptionController.generateMigrationPreview
);

adminSubscriptionRouter.post(
  ["/migration/jobs", "/migrations/jobs"],
  AdminSubscriptionController.createMigrationJob
);

adminSubscriptionRouter.get(
  ["/migration/jobs", "/migrations/jobs"],
  AdminSubscriptionController.listMigrationJobs
);

adminSubscriptionRouter.get(
  ["/migration/jobs/:id", "/migrations/jobs/:id"],
  AdminSubscriptionController.getMigrationJobById
);

adminSubscriptionRouter.post(
  ["/migration/jobs/:id/cancel", "/migrations/jobs/:id/cancel"],
  AdminSubscriptionController.cancelMigrationJob
);

adminSubscriptionRouter.get(
  "/users/:userId/trial",
  AdminSubscriptionController.getUserTrialDetails
);

adminSubscriptionRouter.post(
  "/users/:userId/trial/override",
  AdminSubscriptionController.overrideUserTrialQuota
);

adminSubscriptionRouter.post(
  "/users/:userId/trial/migrate",
  AdminSubscriptionController.migrateIndividualUser
);

adminSubscriptionRouter.get(
  "/users/:userId/frequency-status",
  AdminSubscriptionController.getUserFrequencyStatus
);

adminSubscriptionRouter.post(
  "/users/:userId/frequency-reset",
  AdminSubscriptionController.resetUserFrequencyLock
);

// =============================================================================
// MODULE H: REFUND MANAGEMENT
// =============================================================================
adminSubscriptionRouter.post("/refunds/process", AdminSubscriptionController.processRefund);
adminSubscriptionRouter.get("/refunds", AdminSubscriptionController.getRefunds);

// =============================================================================
// MODULE I: LIBRARY ENTITLEMENT OPTIONS
// =============================================================================
adminSubscriptionRouter.get(
  "/library-options",
  AdminSubscriptionController.getLibraryOptions
);

// =============================================================================
// MODULE J: SUBSCRIPTION LIFECYCLE & GRACE PERIOD INSPECTION (PHASE 4)
// =============================================================================
adminSubscriptionRouter.get(
  "/users/:userId/lifecycle",
  AdminSubscriptionController.getUserSubscriptionLifecycle
);

// =============================================================================
// MODULE K: PAYMENT READINESS, IDEMPOTENCY & RECONCILIATION (PHASE 8)
// =============================================================================
adminSubscriptionRouter.get(
  "/payments/reconciliation",
  AdminSubscriptionController.getPaymentReconciliation
);

adminSubscriptionRouter.get(
  "/payments/lifecycle/:paymentId",
  AdminSubscriptionController.getPaymentLifecycle
);

adminSubscriptionRouter.get(
  "/operational-health",
  AdminSubscriptionController.getOperationalHealth
);


