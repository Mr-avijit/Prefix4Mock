// backend/src/controllers/admin-financial-control.controller.ts
import { Request, Response } from 'express';
import { AdminFinancialControlService } from '../services/admin-financial-control.service';
import { LedgerMaturationService } from '../services/ledger-maturation.service';
import { ReferralOutboxService } from '../services/referral-outbox.service';
import { FinancialReconciliationService } from '../services/financial-reconciliation.service';
import { FinancialPolicyGovernanceService, ReviewerRole } from '../services/financial-policy-governance.service';
import { FinancialPolicyRBACService } from '../services/financial-policy-rbac.service';
import { sendSuccess, sendError } from '../utils/response';
import { logger } from '../utils/logger';

export class AdminFinancialControlController {
  /**
   * GET /api/admin/financial-controls/overview
   */
  static async getOverview(req: Request, res: Response): Promise<void> {
    try {
      const overview = await AdminFinancialControlService.getOverviewMetrics();
      sendSuccess(res, overview, 'Financial subsystem overview metrics retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getOverview] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve financial overview', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/attributions
   */
  static async listAttributions(req: Request, res: Response): Promise<void> {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const source = req.query.source as string;
      const status = req.query.status as string;
      const partnerId = req.query.partnerId as string;
      const search = req.query.search as string;

      const result = await AdminFinancialControlService.listAttributions({
        page,
        limit,
        source,
        status,
        partnerId,
        search,
      });

      sendSuccess(res, result, 'Attribution audit records retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.listAttributions] Error:', err.message || err);
      sendError(res, err.message || 'Failed to list attribution records', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/attributions/:id
   */
  static async getAttributionDetails(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const details = await AdminFinancialControlService.getAttributionDetails(id);
      if (!details) {
        sendError(res, `Attribution record with ID '${id}' not found`, 404);
        return;
      }
      sendSuccess(res, details, 'Attribution details retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getAttributionDetails] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve attribution details', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/ledger
   */
  static async listLedgerEvents(req: Request, res: Response): Promise<void> {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const partnerId = req.query.partnerId as string;
      const eventType = req.query.eventType as string;
      const earningId = req.query.earningId as string;

      const result = await AdminFinancialControlService.listLedgerEvents({
        page,
        limit,
        partnerId,
        eventType,
        earningId,
      });

      sendSuccess(res, result, 'Ledger events retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.listLedgerEvents] Error:', err.message || err);
      sendError(res, err.message || 'Failed to list ledger events', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/refunds
   */
  static async listRefundReversals(req: Request, res: Response): Promise<void> {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const partnerId = req.query.partnerId as string;
      const paymentId = req.query.paymentId as string;

      const result = await AdminFinancialControlService.listRefundReversals({
        page,
        limit,
        partnerId,
        paymentId,
      });

      sendSuccess(res, result, 'Refund reversals retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.listRefundReversals] Error:', err.message || err);
      sendError(res, err.message || 'Failed to list refund reversals', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policy
   */
  static async getPolicyMatrix(req: Request, res: Response): Promise<void> {
    try {
      const matrix = AdminFinancialControlService.getPolicyDecisionMatrix();
      sendSuccess(res, matrix, 'Business policy decision matrix retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getPolicyMatrix] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve policy matrix', 500);
    }
  }

  /**
   * POST /api/admin/financial-controls/policy/simulate
   */
  static async simulatePolicy(req: Request, res: Response): Promise<void> {
    try {
      const { grossAmountINR, sharePercentage, gstRatePercent, isRenewal, refundAmountINR } = req.body;

      if (!grossAmountINR || isNaN(Number(grossAmountINR)) || Number(grossAmountINR) <= 0) {
        sendError(res, 'Valid positive grossAmountINR is required', 400);
        return;
      }

      if (sharePercentage === undefined || isNaN(Number(sharePercentage)) || Number(sharePercentage) < 0 || Number(sharePercentage) > 100) {
        sendError(res, 'sharePercentage must be a number between 0 and 100', 400);
        return;
      }

      const simulation = AdminFinancialControlService.simulatePolicyCalculation({
        grossAmountINR: Number(grossAmountINR),
        sharePercentage: Number(sharePercentage),
        gstRatePercent: gstRatePercent !== undefined ? Number(gstRatePercent) : undefined,
        isRenewal: Boolean(isRenewal),
        refundAmountINR: refundAmountINR !== undefined ? Number(refundAmountINR) : undefined,
      });

      sendSuccess(res, simulation, 'Policy simulation calculated successfully (simulation only)');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.simulatePolicy] Error:', err.message || err);
      sendError(res, err.message || 'Failed to execute policy simulation', 500);
    }
  }

  /**
   * POST /api/admin/financial-controls/maturation/process
   */
  static async triggerMaturationBatch(req: Request, res: Response): Promise<void> {
    try {
      const limit = req.body.limit ? parseInt(req.body.limit, 10) : 50;
      const result = await LedgerMaturationService.processMaturationBatch(limit);
      sendSuccess(res, result, 'Ledger maturation batch triggered');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.triggerMaturationBatch] Error:', err.message || err);
      sendError(res, err.message || 'Failed to trigger maturation batch', 500);
    }
  }

  /**
   * POST /api/admin/financial-controls/outbox/process
   */
  static async triggerOutboxBatch(req: Request, res: Response): Promise<void> {
    try {
      const limit = req.body.limit ? parseInt(req.body.limit, 10) : 50;
      const result = await ReferralOutboxService.processOutboxQueue(limit);
      sendSuccess(res, result, 'Referral outbox processing triggered');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.triggerOutboxBatch] Error:', err.message || err);
      sendError(res, err.message || 'Failed to trigger outbox batch', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/outbox/metrics
   */
  static async getOutboxMetrics(req: Request, res: Response): Promise<void> {
    try {
      const metrics = await ReferralOutboxService.getOutboxMetrics();
      sendSuccess(res, metrics, 'Referral outbox metrics retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getOutboxMetrics] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve outbox metrics', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/reconciliation/overview
   */
  static async getReconciliationOverview(req: Request, res: Response): Promise<void> {
    try {
      const overview = await FinancialReconciliationService.getOverviewMetrics();
      sendSuccess(res, overview, 'Reconciliation overview metrics retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getReconciliationOverview] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve reconciliation overview', 500);
    }
  }

  /**
   * POST /api/admin/financial-controls/reconciliation/run
   */
  static async triggerReconciliationRun(req: Request, res: Response): Promise<void> {
    try {
      const runType = req.body.runType || 'full';
      const scopeFilter = req.body.scopeFilter || {};
      const batchSize = req.body.batchSize ? parseInt(req.body.batchSize, 10) : 100;
      const triggeredBy = (req as any).user?.id || 'admin-console';

      const runResult = await FinancialReconciliationService.runReconciliation({
        runType,
        scopeFilter,
        batchSize,
        triggeredBy,
      });

      const serialized = FinancialReconciliationService.serializeRun(runResult);
      sendSuccess(res, serialized, `Reconciliation run '${runResult.id}' completed with status: ${runResult.status}`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.triggerReconciliationRun] Error:', err.message || err);
      sendError(res, err.message || 'Failed to trigger reconciliation run', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/reconciliation/runs
   */
  static async listReconciliationRuns(req: Request, res: Response): Promise<void> {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const status = req.query.status as string;
      const runType = req.query.runType as string;

      const result = await FinancialReconciliationService.getReconciliationRuns({
        page,
        limit,
        status,
        runType,
      });

      sendSuccess(res, result, 'Reconciliation runs retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.listReconciliationRuns] Error:', err.message || err);
      sendError(res, err.message || 'Failed to list reconciliation runs', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/reconciliation/runs/:id
   */
  static async getReconciliationRunDetails(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const details = await FinancialReconciliationService.getRunDetails(id);
      if (!details) {
        sendError(res, `Reconciliation run with ID '${id}' not found`, 404);
        return;
      }
      sendSuccess(res, details, 'Reconciliation run details retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getReconciliationRunDetails] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve reconciliation run details', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/discrepancies
   */
  static async listDiscrepancies(req: Request, res: Response): Promise<void> {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const runId = req.query.runId as string;
      const category = req.query.category as string;
      const severity = req.query.severity as string;
      const status = req.query.status as string;
      const partnerId = req.query.partnerId as string;

      const result = await FinancialReconciliationService.getDiscrepancies({
        page,
        limit,
        runId,
        category,
        severity,
        status,
        partnerId,
      });

      sendSuccess(res, result, 'Discrepancies retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.listDiscrepancies] Error:', err.message || err);
      sendError(res, err.message || 'Failed to list discrepancies', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/discrepancies/:id
   */
  static async getDiscrepancyDetails(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const details = await FinancialReconciliationService.getDiscrepancyDetails(id);
      if (!details) {
        sendError(res, `Discrepancy with ID '${id}' not found`, 404);
        return;
      }
      sendSuccess(res, details, 'Discrepancy details retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getDiscrepancyDetails] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve discrepancy details', 500);
    }
  }

  /**
   * PATCH /api/admin/financial-controls/discrepancies/:id/status
   */
  static async updateDiscrepancyStatus(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { status, notes } = req.body;
      const reviewedBy = (req as any).user?.id || 'admin-console';

      if (!status || !notes) {
        sendError(res, 'Both status and review notes are required for discrepancy audit review', 400);
        return;
      }

      const updated = await FinancialReconciliationService.updateDiscrepancyStatus({
        discrepancyId: id,
        status,
        reviewNotes: notes,
        reviewedBy,
      });

      const serialized = FinancialReconciliationService.serializeDiscrepancy(updated);
      sendSuccess(res, serialized, `Discrepancy '${id}' status updated to '${status}'`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.updateDiscrepancyStatus] Error:', err.message || err);
      sendError(res, err.message || 'Failed to update discrepancy status', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/settlement/readiness
   */
  static async getSettlementReadiness(req: Request, res: Response): Promise<void> {
    try {
      const partnerId = req.query.partnerId as string | undefined;
      const assessments = await FinancialReconciliationService.assessSettlementReadiness(partnerId);
      sendSuccess(res, assessments, 'Settlement readiness assessment retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getSettlementReadiness] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve settlement readiness', 500);
    }
  }

  // ===========================================================================
  // FINANCIAL POLICY GOVERNANCE & APPROVAL WORKFLOW (Phase 17)
  // ===========================================================================

  /**
   * GET /api/admin/financial-controls/policies/overview
   */
  static async getPolicyGovernanceOverview(req: Request, res: Response): Promise<void> {
    try {
      const overview = await FinancialPolicyGovernanceService.getOverviewMetrics();
      sendSuccess(res, overview, 'Policy governance overview retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getPolicyGovernanceOverview] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve policy governance overview', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies
   */
  static async listPolicies(req: Request, res: Response): Promise<void> {
    try {
      const category = req.query.category as string | undefined;
      const status = req.query.status as string | undefined;
      const risk = req.query.risk as string | undefined;
      const search = req.query.search as string | undefined;

      const policies = await FinancialPolicyGovernanceService.getPolicies({
        category,
        status,
        risk,
        search,
      });

      sendSuccess(res, policies, 'Canonical policy registry retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.listPolicies] Error:', err.message || err);
      sendError(res, err.message || 'Failed to list financial policies', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies/:id
   */
  static async getPolicyById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const policy = await FinancialPolicyGovernanceService.getPolicyById(id);
      if (!policy) {
        sendError(res, `Policy '${id}' not found`, 404);
        return;
      }
      sendSuccess(res, policy, 'Policy details retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getPolicyById] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve policy details', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies/:id/versions
   */
  static async listPolicyVersions(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const versions = await FinancialPolicyGovernanceService.getPolicyVersions(id);
      sendSuccess(res, versions, `Policy versions retrieved for '${id}'`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.listPolicyVersions] Error:', err.message || err);
      sendError(res, err.message || 'Failed to list policy versions', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies/:id/versions/:versionNumber
   */
  static async getPolicyVersion(req: Request, res: Response): Promise<void> {
    try {
      const { id, versionNumber } = req.params;
      const verNum = parseInt(versionNumber, 10);
      if (isNaN(verNum)) {
        sendError(res, 'Invalid version number', 400);
        return;
      }

      const version = await FinancialPolicyGovernanceService.getPolicyVersion(id, verNum);
      if (!version) {
        sendError(res, `Version '${versionNumber}' for policy '${id}' not found`, 404);
        return;
      }

      sendSuccess(res, version, 'Policy version snapshot retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getPolicyVersion] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve policy version snapshot', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies/:id/versions/:versionNumber/evaluation
   */
  static async evaluatePolicyVersion(req: Request, res: Response): Promise<void> {
    try {
      const { id, versionNumber } = req.params;
      const verNum = parseInt(versionNumber, 10);
      if (isNaN(verNum)) {
        sendError(res, 'Invalid version number', 400);
        return;
      }

      const evaluation = await FinancialPolicyGovernanceService.evaluateVersionApprovalStatus(id, verNum);
      sendSuccess(res, evaluation, `Approval eligibility evaluation retrieved for ${id} v${verNum}`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.evaluatePolicyVersion] Error:', err.message || err);
      sendError(res, err.message || 'Failed to evaluate policy version approval status', 500);
    }
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/versions/:versionNumber/endorsements/:endorsementId/invalidate
   */
  static async invalidatePolicyEndorsement(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      const { id, versionNumber, endorsementId } = req.params;
      const { reason } = req.body;
      const verNum = parseInt(versionNumber, 10);
      if (isNaN(verNum)) {
        sendError(res, 'Invalid version number', 400);
        return;
      }
      if (!reason || typeof reason !== 'string' || !reason.trim()) {
        sendError(res, 'Invalidation reason is required and must be non-empty', 400);
        return;
      }

      const result = await FinancialPolicyGovernanceService.invalidateEndorsement({
        policyId: id,
        versionNumber: verNum,
        endorsementId,
        reason: reason.trim(),
        actorId: ctx.userId,
        actorRole: ctx.roles[0],
      });

      sendSuccess(res, result, `Endorsement '${endorsementId}' invalidated successfully`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.invalidatePolicyEndorsement] Error:', err.message || err);
      sendError(res, err.message || 'Failed to invalidate policy endorsement', 400);
    }
  }

  /**
   * Helper: Resolves authenticated reviewer identity and server-side roles.
   * Strictly enforces Fail-Closed policy: unauthenticated or role-less requests are rejected.
   */
  private static async getAuthenticatedReviewerContext(
    req: Request,
    res: Response
  ): Promise<{ userId: string; roles: ReviewerRole[] } | null> {
    const userId = (req as any).user?.id;
    if (!userId) {
      sendError(res, 'Authorization required. Please log in.', 401);
      return null;
    }

    const roles = await FinancialPolicyRBACService.getUserReviewerRoles(userId);
    if (!roles || roles.length === 0) {
      sendError(res, 'Forbidden: User lacks financial policy governance permissions.', 403);
      return null;
    }

    return { userId, roles };
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/versions
   */
  static async createPolicyDraft(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      if (!FinancialPolicyRBACService.canCreateDraft(ctx.roles)) {
        sendError(res, 'Forbidden: Insufficient permissions to create policy draft.', 403);
        return;
      }

      const { id } = req.params;
      const { configuredValue, rationale, parameters } = req.body;

      if (!configuredValue || typeof configuredValue !== 'string' || !configuredValue.trim()) {
        sendError(res, 'Configured value is required and must be non-empty', 400);
        return;
      }
      if (!rationale || typeof rationale !== 'string' || !rationale.trim()) {
        sendError(res, 'Business rationale is required and must be non-empty', 400);
        return;
      }

      const draft = await FinancialPolicyGovernanceService.createDraftVersion({
        policyId: id,
        configuredValue: configuredValue.trim(),
        rationale: rationale.trim(),
        parameters,
        createdBy: ctx.userId,
        actorRole: ctx.roles[0],
      });

      sendSuccess(res, draft, `Draft version ${draft.versionNumber} created for '${id}'`, 201);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.createPolicyDraft] Error:', err.message || err);
      sendError(res, err.message || 'Failed to create policy draft', 400);
    }
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/submit-review
   */
  static async submitPolicyForReview(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      if (!FinancialPolicyRBACService.canSubmitForReview(ctx.roles)) {
        sendError(res, 'Forbidden: Insufficient permissions to submit policy for review.', 403);
        return;
      }

      const { id } = req.params;
      const { versionNumber, notes } = req.body;
      const verNum = Number(versionNumber);

      if (isNaN(verNum) || verNum < 1) {
        sendError(res, 'Invalid version number: must be positive integer', 400);
        return;
      }

      const version = await FinancialPolicyGovernanceService.submitForReview({
        policyId: id,
        versionNumber: verNum,
        notes: (notes || '').trim(),
        actorId: ctx.userId,
        actorRole: ctx.roles[0],
      });

      sendSuccess(res, version, `Version ${versionNumber} of '${id}' submitted for review`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.submitPolicyForReview] Error:', err.message || err);
      sendError(res, err.message || 'Failed to submit policy for review', 400);
    }
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/start-review
   */
  static async startPolicyReview(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      const { id } = req.params;
      const { versionNumber, notes } = req.body;
      const verNum = Number(versionNumber);

      if (isNaN(verNum) || verNum < 1) {
        sendError(res, 'Invalid version number: must be positive integer', 400);
        return;
      }

      const policy = await FinancialPolicyGovernanceService.getPolicyById(id);
      if (!policy) {
        sendError(res, `Policy '${id}' not found`, 404);
        return;
      }

      if (!FinancialPolicyRBACService.canStartReview(ctx.roles, policy)) {
        sendError(res, 'Forbidden: Insufficient permissions to review this policy.', 403);
        return;
      }

      const version = await FinancialPolicyGovernanceService.startReview({
        policyId: id,
        versionNumber: verNum,
        notes: (notes || '').trim(),
        actorId: ctx.userId,
        actorRole: ctx.roles[0],
      });

      sendSuccess(res, version, `Review started for version ${versionNumber} of '${id}'`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.startPolicyReview] Error:', err.message || err);
      sendError(res, err.message || 'Failed to start policy review', 400);
    }
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/request-revision
   */
  static async requestPolicyRevision(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      const { id } = req.params;
      const { versionNumber, notes } = req.body;
      const verNum = Number(versionNumber);

      if (isNaN(verNum) || verNum < 1) {
        sendError(res, 'Invalid version number: must be positive integer', 400);
        return;
      }
      if (!notes || typeof notes !== 'string' || !notes.trim()) {
        sendError(res, 'Revision notes are required and must be non-empty', 400);
        return;
      }

      const policy = await FinancialPolicyGovernanceService.getPolicyById(id);
      if (!policy) {
        sendError(res, `Policy '${id}' not found`, 404);
        return;
      }

      if (!FinancialPolicyRBACService.canRequestRevision(ctx.roles, policy)) {
        sendError(res, 'Forbidden: Insufficient permissions to request revision on this policy.', 403);
        return;
      }

      const version = await FinancialPolicyGovernanceService.requestRevision({
        policyId: id,
        versionNumber: verNum,
        notes: notes.trim(),
        actorId: ctx.userId,
        actorRole: ctx.roles[0],
      });

      sendSuccess(res, version, `Revision requested for version ${versionNumber} of '${id}'`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.requestPolicyRevision] Error:', err.message || err);
      sendError(res, err.message || 'Failed to request policy revision', 400);
    }
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/reject
   */
  static async rejectPolicyVersion(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      const { id } = req.params;
      const { versionNumber, reason } = req.body;
      const verNum = Number(versionNumber);

      if (isNaN(verNum) || verNum < 1) {
        sendError(res, 'Invalid version number: must be positive integer', 400);
        return;
      }
      if (!reason || typeof reason !== 'string' || !reason.trim()) {
        sendError(res, 'Rejection reason is required and must be non-empty', 400);
        return;
      }

      const policy = await FinancialPolicyGovernanceService.getPolicyById(id);
      if (!policy) {
        sendError(res, `Policy '${id}' not found`, 404);
        return;
      }

      if (!FinancialPolicyRBACService.canReject(ctx.roles, policy)) {
        sendError(res, 'Forbidden: Insufficient permissions to reject this policy.', 403);
        return;
      }

      const version = await FinancialPolicyGovernanceService.rejectPolicyVersion({
        policyId: id,
        versionNumber: verNum,
        reason: reason.trim(),
        actorId: ctx.userId,
        actorRole: ctx.roles[0],
      });

      sendSuccess(res, version, `Version ${versionNumber} of '${id}' rejected`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.rejectPolicyVersion] Error:', err.message || err);
      sendError(res, err.message || 'Failed to reject policy version', 400);
    }
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/endorse
   */
  static async endorsePolicyVersion(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      const { id } = req.params;
      const { versionNumber, notes, checklistConfirmations } = req.body;
      const verNum = Number(versionNumber);

      if (isNaN(verNum) || verNum < 1) {
        sendError(res, 'Invalid version number: must be positive integer', 400);
        return;
      }
      if (!notes || typeof notes !== 'string' || !notes.trim()) {
        sendError(res, 'Endorsement / approval notes are mandatory for policy audit documentation', 400);
        return;
      }

      const policy = await FinancialPolicyGovernanceService.getPolicyById(id);
      if (!policy) {
        sendError(res, `Policy '${id}' not found`, 404);
        return;
      }

      const endorsementCheck = FinancialPolicyRBACService.canEndorse(ctx.roles, policy);
      if (!endorsementCheck.authorized) {
        sendError(
          res,
          `Forbidden: Reviewer lacks authorized role to endorse policy '${id}'. Required: ${policy.requiredReviewerRoles.join(', ')}`,
          403
        );
        return;
      }

      const version = await FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: id,
        versionNumber: verNum,
        notes: notes.trim(),
        actorId: ctx.userId,
        actorRole: endorsementCheck.matchingRole!,
        checklistConfirmations,
      });

      const isFullyApproved = version.status === 'approved';
      sendSuccess(
        res,
        version,
        isFullyApproved
          ? `Version ${versionNumber} of '${id}' fully approved`
          : `Endorsement recorded for version ${versionNumber} of '${id}' (${version.satisfiedApprovalCount}/${version.requiredApprovalCount} completed)`
      );
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.endorsePolicyVersion] Error:', err.message || err);
      sendError(res, err.message || 'Failed to endorse policy version', 400);
    }
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/approve (Alias to endorsePolicyVersion)
   */
  static async approvePolicyVersion(req: Request, res: Response): Promise<void> {
    return AdminFinancialControlController.endorsePolicyVersion(req, res);
  }

  /**
   * POST /api/admin/financial-controls/policies/:id/archive
   */
  static async archivePolicyVersion(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      if (!FinancialPolicyRBACService.canArchive(ctx.roles)) {
        sendError(res, 'Forbidden: Insufficient permissions to archive policy version.', 403);
        return;
      }

      const { id } = req.params;
      const { versionNumber, notes } = req.body;
      const verNum = Number(versionNumber);

      if (isNaN(verNum) || verNum < 1) {
        sendError(res, 'Invalid version number: must be positive integer', 400);
        return;
      }

      const version = await FinancialPolicyGovernanceService.archivePolicyVersion({
        policyId: id,
        versionNumber: verNum,
        notes: (notes || '').trim(),
        actorId: ctx.userId,
        actorRole: ctx.roles[0],
      });

      sendSuccess(res, version, `Version ${versionNumber} of '${id}' archived`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.archivePolicyVersion] Error:', err.message || err);
      sendError(res, err.message || 'Failed to archive policy version', 400);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies/registry/integrity
   */
  static async getRegistryIntegrity(req: Request, res: Response): Promise<void> {
    try {
      const integrity = FinancialPolicyGovernanceService.validateCanonicalRegistryIntegrity();
      sendSuccess(res, integrity, 'Canonical policy registry integrity verified');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getRegistryIntegrity] Error:', err.message || err);
      sendError(res, err.message || 'Failed to verify registry integrity', 500);
    }
  }

  /**
   * POST /api/admin/financial-controls/policies/registry/sync
   */
  static async syncPolicyRegistry(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await AdminFinancialControlController.getAuthenticatedReviewerContext(req, res);
      if (!ctx) return;

      if (!ctx.roles.includes('system_administrator') && !ctx.roles.includes('executive_approver')) {
        sendError(res, 'Forbidden: System Administrator or Executive privileges required to sync policy registry.', 403);
        return;
      }

      const { dryRun } = req.body || {};
      const result = await FinancialPolicyGovernanceService.synchronizeDatabaseRegistry({ dryRun: Boolean(dryRun) });
      sendSuccess(res, result, 'Policy registry synchronization executed');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.syncPolicyRegistry] Error:', err.message || err);
      sendError(res, err.message || 'Failed to sync policy registry', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies/:id/dependencies
   */
  static async getPolicyDependencies(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const deps = await FinancialPolicyGovernanceService.getPolicyDependencies(id);
      sendSuccess(res, deps, `Dependencies retrieved for '${id}'`);
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getPolicyDependencies] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve policy dependencies', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies/audit-trail
   */
  static async getGovernanceAuditTrail(req: Request, res: Response): Promise<void> {
    try {
      const policyId = req.query.policyId as string | undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;

      const events = await FinancialPolicyGovernanceService.getGovernanceAuditTrail({
        policyId,
        limit,
      });

      sendSuccess(res, events, 'Governance audit trail retrieved');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getGovernanceAuditTrail] Error:', err.message || err);
      sendError(res, err.message || 'Failed to retrieve governance audit trail', 500);
    }
  }

  /**
   * GET /api/admin/financial-controls/policies/activation-gate
   */
  static async getActivationGateStatus(req: Request, res: Response): Promise<void> {
    try {
      const gateStatus = FinancialPolicyGovernanceService.evaluateMasterActivationGate();
      sendSuccess(res, gateStatus, 'Master activation safety gate evaluated (FAIL-CLOSED: UNAUTHORIZED)');
    } catch (err: any) {
      logger.error('[AdminFinancialControlController.getActivationGateStatus] Error:', err.message || err);
      sendError(res, err.message || 'Failed to evaluate activation safety gate', 500);
    }
  }
}
