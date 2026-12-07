// backend/src/controllers/admin-financial-operations.controller.ts
import { Response } from "express";
import { PayoutAuthorizedRequest } from "../middleware/payout-auth.middleware";
import {
  AdminFinancialOperationsService,
  AdminFinancialOpsDeps,
} from "../services/admin-financial-operations.service";
import { PAYOUT_CAPABILITIES, PayoutCapability } from "../services/payout-rbac.service";
import { logger } from "../utils/logger";
import { sendError, sendSuccess } from "../utils/response";
import {
  AdminFinancialAuditHistoryQuerySchema,
  AdminFinancialBillingIntegrityQuerySchema,
  AdminFinancialPayoutsQuerySchema,
  AdminFinancialPoliciesQuerySchema,
  AdminFinancialReconQuerySchema,
  AdminFinancialSubscriptionOpsQuerySchema,
} from "../validators/admin-financial-operations.schema";
import { PartnerPayoutWorkflowService } from "../services/partner-payout-workflow.service";
import {
  BillingDbPoolLike,
  BillingInvoiceIntegrityService,
} from "../services/billing-invoice-integrity.service";
import { SubscriptionPaymentRecoveryService } from "../services/subscription-payment-recovery.service";
import {
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  PayoutUuidSchema,
  createSafeZodValidationError,
  sendPayoutErrorResponse,
} from "../validators/partner-payout.schema";

function applyFinancialOpsNoStoreHeaders(res: Response): void {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
}

function hasTrustedCapability(
  req: PayoutAuthorizedRequest,
  capability: PayoutCapability
): boolean {
  if (!req.user?.id || !req.payoutAuth?.userId) return false;
  const userUuid = PayoutUuidSchema.safeParse(req.user.id);
  const authUuid = PayoutUuidSchema.safeParse(req.payoutAuth.userId);
  if (!userUuid.success || !authUuid.success) return false;
  if (userUuid.data.toLowerCase() !== authUuid.data.toLowerCase()) return false;
  return (
    Array.isArray(req.payoutAuth.capabilities) &&
    req.payoutAuth.capabilities.includes(capability)
  );
}

export class AdminFinancialOperationsController {
  public static async getOverview(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: AdminFinancialOpsDeps
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_READ)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_READ).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const result = await AdminFinancialOperationsService.getOverview(
        { capabilities: req.payoutAuth!.capabilities },
        deps
      );
      sendSuccess(res, result, "Admin financial operations overview retrieved");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.getOverview] Error:",
        err?.message || err
      );
      sendError(res, "Failed to retrieve financial operations overview", 500);
    }
  }

  public static async getReconciliation(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: AdminFinancialOpsDeps
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_RECONCILE)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_RECONCILE).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const parsed = AdminFinancialReconQuerySchema.safeParse(req.query ?? {});
      if (!parsed.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsed.error));
        return;
      }

      const result = await AdminFinancialOperationsService.getPartnerReconciliation(
        parsed.data,
        deps
      );
      sendSuccess(res, result, "Read-only partner ledger reconciliation retrieved");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.getReconciliation] Error:",
        err?.message || err
      );
      sendError(res, "Failed to run read-only ledger reconciliation", 500);
    }
  }

  public static async getPolicies(
    req: PayoutAuthorizedRequest,
    res: Response
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_READ)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_READ).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const parsed = AdminFinancialPoliciesQuerySchema.safeParse(req.query ?? {});
      if (!parsed.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsed.error));
        return;
      }

      const result = await AdminFinancialOperationsService.listPoliciesReadiness(parsed.data);
      sendSuccess(res, result, "Financial policy readiness retrieved");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.getPolicies] Error:",
        err?.message || err
      );
      sendError(res, "Failed to retrieve financial policy readiness", 500);
    }
  }

  public static async getKycReadiness(
    req: PayoutAuthorizedRequest,
    res: Response
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_KYC_VIEW).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const result = await AdminFinancialOperationsService.getKycWorkflowReadiness();
      sendSuccess(res, result, "KYC workflow readiness retrieved");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.getKycReadiness] Error:",
        err?.message || err
      );
      sendError(res, "Failed to retrieve KYC workflow readiness", 500);
    }
  }

  public static async getAuditHistory(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: AdminFinancialOpsDeps
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_READ)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_READ).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const parsed = AdminFinancialAuditHistoryQuerySchema.safeParse(req.query ?? {});
      if (!parsed.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsed.error));
        return;
      }

      const result = await AdminFinancialOperationsService.getAuditHistory(
        parsed.data,
        { capabilities: req.payoutAuth!.capabilities },
        deps
      );
      sendSuccess(res, result, "Admin financial audit history retrieved");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.getAuditHistory] Error:",
        err?.message || err
      );
      sendError(res, "Failed to retrieve financial audit history", 500);
    }
  }

  public static async listPayouts(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: AdminFinancialOpsDeps
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_READ)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_READ).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const parsed = AdminFinancialPayoutsQuerySchema.safeParse(req.query ?? {});
      if (!parsed.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsed.error));
        return;
      }

      const result = await PartnerPayoutWorkflowService.listAdminPayoutsReadOnly(
        parsed.data,
        { dbPool: deps?.dbPool }
      );
      sendSuccess(res, result, "Read-only admin partner payout queue retrieved");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.listPayouts] Error:",
        err?.message || err
      );
      sendError(res, "Failed to retrieve admin partner payouts", 500);
    }
  }

  public static async getBillingIntegrity(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: { dbPool?: BillingDbPoolLike }
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_READ)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_READ).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const parsed = AdminFinancialBillingIntegrityQuerySchema.safeParse(req.query ?? {});
      if (!parsed.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsed.error));
        return;
      }

      const result = await BillingInvoiceIntegrityService.runReadOnlyBillingAndAuditReport(
        parsed.data,
        req.payoutAuth!.capabilities,
        deps
      );
      sendSuccess(res, result, "Read-only billing, invoice, and audit integrity report retrieved");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.getBillingIntegrity] Error:",
        err?.message || err
      );
      sendError(res, "Failed to retrieve billing and audit integrity report", 500);
    }
  }

  public static async downloadBillingInvoicePdf(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: { dbPool?: BillingDbPoolLike }
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_READ)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_READ).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const invoiceId = String(req.params?.id || "").trim();
      const generated = await BillingInvoiceIntegrityService.generateDeterministicInvoicePdf({
        invoiceIdentifier: invoiceId,
        actorUserId: req.payoutAuth!.userId,
        actorCapabilities: req.payoutAuth!.capabilities,
        maskCustomerPii: true,
        deps,
      });

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${generated.filename}"`);
      res.status(200).send(generated.pdfBytes);
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.downloadBillingInvoicePdf] Error:",
        err?.message || err
      );
      sendError(res, "Failed to generate authorized billing invoice PDF", 500);
    }
  }

  public static async getSubscriptionLifecycleOps(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: { dbPool?: BillingDbPoolLike }
  ): Promise<void> {
    applyFinancialOpsNoStoreHeaders(res);
    try {
      if (!hasTrustedCapability(req, PAYOUT_CAPABILITIES.PAYOUT_READ)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_READ).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const parsed = AdminFinancialSubscriptionOpsQuerySchema.safeParse(req.query ?? {});
      if (!parsed.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsed.error));
        return;
      }

      const result = await SubscriptionPaymentRecoveryService.getOperationsReport(
        parsed.data,
        deps
      );
      sendSuccess(
        res,
        result,
        "Read-only subscription lifecycle and payment recovery diagnostics retrieved"
      );
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error(
        "[AdminFinancialOperationsController.getSubscriptionLifecycleOps] Error:",
        err?.message || err
      );
      sendError(res, "Failed to retrieve subscription lifecycle operations report", 500);
    }
  }
}
