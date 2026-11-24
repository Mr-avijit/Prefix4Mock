// backend/src/routes/admin-financial-control.routes.ts
import { Router } from 'express';
import { AdminFinancialControlController } from '../controllers/admin-financial-control.controller';
import { requireAdmin } from '../middleware/admin-auth.middleware';

export const adminFinancialControlRouter = Router();

// Enforce centralized admin authorization guard on all financial control endpoints
adminFinancialControlRouter.use(requireAdmin);

// Overview & KPIs
adminFinancialControlRouter.get('/overview', AdminFinancialControlController.getOverview);

// Attribution Audit Table & Detail View
adminFinancialControlRouter.get('/attributions', AdminFinancialControlController.listAttributions);
adminFinancialControlRouter.get('/attributions/:id', AdminFinancialControlController.getAttributionDetails);

// Append-Only Ledger Explorer
adminFinancialControlRouter.get('/ledger', AdminFinancialControlController.listLedgerEvents);

// Refund Reversal Audit View
adminFinancialControlRouter.get('/refunds', AdminFinancialControlController.listRefundReversals);

// Policy Review & Pure Simulation (NO ACTIVATION ALLOWED)
adminFinancialControlRouter.get('/policy', AdminFinancialControlController.getPolicyMatrix);
adminFinancialControlRouter.post('/policy/simulate', AdminFinancialControlController.simulatePolicy);

// Manual Batch Processing Triggers (Admin Controlled)
adminFinancialControlRouter.post('/maturation/process', AdminFinancialControlController.triggerMaturationBatch);
adminFinancialControlRouter.post('/outbox/process', AdminFinancialControlController.triggerOutboxBatch);
adminFinancialControlRouter.get('/outbox/metrics', AdminFinancialControlController.getOutboxMetrics);

// Financial Reconciliation, Integrity & Settlement Readiness (Phase 16)
adminFinancialControlRouter.get('/reconciliation/overview', AdminFinancialControlController.getReconciliationOverview);
adminFinancialControlRouter.post('/reconciliation/run', AdminFinancialControlController.triggerReconciliationRun);
adminFinancialControlRouter.get('/reconciliation/runs', AdminFinancialControlController.listReconciliationRuns);
adminFinancialControlRouter.get('/reconciliation/runs/:id', AdminFinancialControlController.getReconciliationRunDetails);
adminFinancialControlRouter.get('/discrepancies', AdminFinancialControlController.listDiscrepancies);
adminFinancialControlRouter.get('/discrepancies/:id', AdminFinancialControlController.getDiscrepancyDetails);
adminFinancialControlRouter.patch('/discrepancies/:id/status', AdminFinancialControlController.updateDiscrepancyStatus);
adminFinancialControlRouter.get('/settlement/readiness', AdminFinancialControlController.getSettlementReadiness);

// Financial Policy Governance, Approval Workflow & Activation Safety (Phase 17 & Phase 18)
// Note: Register literal routes BEFORE parameterized :id routes to prevent route collision
adminFinancialControlRouter.get('/policies/overview', AdminFinancialControlController.getPolicyGovernanceOverview);
adminFinancialControlRouter.get('/policies/audit-trail', AdminFinancialControlController.getGovernanceAuditTrail);
adminFinancialControlRouter.get('/policies/activation-gate', AdminFinancialControlController.getActivationGateStatus);
adminFinancialControlRouter.get('/policies/registry/integrity', AdminFinancialControlController.getRegistryIntegrity);
adminFinancialControlRouter.post('/policies/registry/sync', AdminFinancialControlController.syncPolicyRegistry);
adminFinancialControlRouter.get('/policies', AdminFinancialControlController.listPolicies);
adminFinancialControlRouter.get('/policies/:id', AdminFinancialControlController.getPolicyById);
adminFinancialControlRouter.get('/policies/:id/versions', AdminFinancialControlController.listPolicyVersions);
adminFinancialControlRouter.get('/policies/:id/versions/:versionNumber', AdminFinancialControlController.getPolicyVersion);
adminFinancialControlRouter.get('/policies/:id/versions/:versionNumber/evaluation', AdminFinancialControlController.evaluatePolicyVersion);
adminFinancialControlRouter.post('/policies/:id/versions/:versionNumber/endorsements/:endorsementId/invalidate', AdminFinancialControlController.invalidatePolicyEndorsement);
adminFinancialControlRouter.post('/policies/:id/versions', AdminFinancialControlController.createPolicyDraft);
adminFinancialControlRouter.post('/policies/:id/submit-review', AdminFinancialControlController.submitPolicyForReview);
adminFinancialControlRouter.post('/policies/:id/start-review', AdminFinancialControlController.startPolicyReview);
adminFinancialControlRouter.post('/policies/:id/request-revision', AdminFinancialControlController.requestPolicyRevision);
adminFinancialControlRouter.post('/policies/:id/reject', AdminFinancialControlController.rejectPolicyVersion);
adminFinancialControlRouter.post('/policies/:id/endorse', AdminFinancialControlController.endorsePolicyVersion);
adminFinancialControlRouter.post('/policies/:id/approve', AdminFinancialControlController.approvePolicyVersion);
adminFinancialControlRouter.post('/policies/:id/archive', AdminFinancialControlController.archivePolicyVersion);
adminFinancialControlRouter.get('/policies/:id/dependencies', AdminFinancialControlController.getPolicyDependencies);
