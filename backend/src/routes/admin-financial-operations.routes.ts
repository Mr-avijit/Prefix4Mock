// backend/src/routes/admin-financial-operations.routes.ts
import { Router } from "express";
import { AdminFinancialOperationsController } from "../controllers/admin-financial-operations.controller";
import { requirePayoutCapability } from "../middleware/payout-auth.middleware";
import { createRateLimiter, PostgresApiRateLimitStore } from "../middleware/rate-limit.middleware";
import { PAYOUT_CAPABILITIES } from "../services/payout-rbac.service";

export const adminFinancialOperationsRouter = Router();

const pgRateLimitStore = new PostgresApiRateLimitStore();

export const adminFinancialOpsReadLimiter = createRateLimiter({
  namespace: "admin_financial_operations_read",
  maxRequests: 60,
  windowMs: 60 * 1000,
  keyStrategy: "user_and_ip",
  store: pgRateLimitStore,
});

// Strictly read-only, server-RBAC-enforced Admin Financial Operations endpoints (P7)
adminFinancialOperationsRouter.get(
  "/overview",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.getOverview(req as any, res)
);

adminFinancialOperationsRouter.get(
  "/reconciliation",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_RECONCILE),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.getReconciliation(req as any, res)
);

adminFinancialOperationsRouter.get(
  "/policies",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.getPolicies(req as any, res)
);

adminFinancialOperationsRouter.get(
  "/kyc-readiness",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.getKycReadiness(req as any, res)
);

adminFinancialOperationsRouter.get(
  "/audit-history",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.getAuditHistory(req as any, res)
);

adminFinancialOperationsRouter.get(
  "/payouts",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.listPayouts(req as any, res)
);

adminFinancialOperationsRouter.get(
  "/billing-integrity",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.getBillingIntegrity(req as any, res)
);

adminFinancialOperationsRouter.get(
  "/billing-integrity/invoices/:id/pdf",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.downloadBillingInvoicePdf(req as any, res)
);

adminFinancialOperationsRouter.get(
  "/subscription-lifecycle",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ),
  adminFinancialOpsReadLimiter.middleware,
  (req, res) => AdminFinancialOperationsController.getSubscriptionLifecycleOps(req as any, res)
);
