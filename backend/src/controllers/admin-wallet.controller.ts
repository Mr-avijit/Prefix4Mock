// backend/src/controllers/admin-wallet.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { WalletService, WalletAuthorizationError, EXCLUDED_ADMIN_ROLES } from "../services/wallet.service";
import { MathGuard, MathGuardError } from "../services/mathguard.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import {
  WalletTableMissingError,
  DatabaseOutageError,
  isDatabaseConnectionError,
  isTableMissingError,
} from "../utils/db-error-classifier";

function handleAdminWalletError(res: Response, err: any, action: string, defaultStatus = 500): void {
  if (err instanceof WalletAuthorizationError) {
    logger.warn(`[AdminWalletController.${action}] Authorization policy blocked (${err.code}):`, err.message);
    sendError(res, err.message, err.statusCode || 403, err.code);
    return;
  }
  if (err instanceof MathGuardError) {
    logger.warn(`[AdminWalletController.${action}] Domain validation (${err.code}):`, err.message);
    sendError(res, err.message, 400, err.code);
    return;
  }
  if (err instanceof WalletTableMissingError || isTableMissingError(err)) {
    logger.warn(`[AdminWalletController.${action}] Wallet table missing:`, err.message);
    sendError(res, "Wallet infrastructure unavailable: database migration 0055 pending.", 503, "WALLET_TABLE_NOT_FOUND");
    return;
  }
  if (err instanceof DatabaseOutageError || isDatabaseConnectionError(err)) {
    logger.warn(`[AdminWalletController.${action}] Database unavailable:`, err.message);
    sendError(res, "Database service temporarily unavailable. Please retry.", 503, "DATABASE_UNAVAILABLE");
    return;
  }
  logger.error(`[AdminWalletController.${action}] Failed:`, err.message);
  sendError(res, err.message, defaultStatus);
}

export class AdminWalletController {
  /**
   * Get Library Financial & Contributor Policy
   */
  static async getFinancialPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const policy = await WalletService.getFinancialPolicy();
      sendSuccess(res, {
        ...policy,
        fixed_reward_per_premium_inr: MathGuard.toINR(policy.fixed_reward_per_premium_paise),
        max_monthly_earnings_inr: MathGuard.toINR(policy.max_monthly_earnings_paise),
        max_single_adjustment_inr: MathGuard.toINR(policy.max_single_adjustment_paise),
      }, "Financial policy retrieved successfully.");
    } catch (err: any) {
      handleAdminWalletError(res, err, "getFinancialPolicy", 500);
    }
  }

  /**
   * Update Library Financial & Contributor Policy
   */
  static async updateFinancialPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const admin = req.user!;
      const { change_summary, ...updates } = req.body;

      // Handle INR to Paise conversion if passed in INR
      if (updates.fixed_reward_per_premium_inr !== undefined) {
        updates.fixed_reward_per_premium_paise = Number(
          MathGuard.toPaise(updates.fixed_reward_per_premium_inr)
        );
      }
      if (updates.max_monthly_earnings_inr !== undefined) {
        updates.max_monthly_earnings_paise = Number(
          MathGuard.toPaise(updates.max_monthly_earnings_inr)
        );
      }
      if (updates.max_single_adjustment_inr !== undefined) {
        updates.max_single_adjustment_paise = Number(
          MathGuard.toPaise(updates.max_single_adjustment_inr)
        );
      }

      const updated = await WalletService.updateFinancialPolicy(
        admin.id,
        updates,
        change_summary
      );

      sendSuccess(res, {
        ...updated,
        fixed_reward_per_premium_inr: MathGuard.toINR(updated.fixed_reward_per_premium_paise),
        max_monthly_earnings_inr: MathGuard.toINR(updated.max_monthly_earnings_paise),
        max_single_adjustment_inr: MathGuard.toINR(updated.max_single_adjustment_paise),
      }, "Financial policy updated successfully.");
    } catch (err: any) {
      handleAdminWalletError(res, err, "updateFinancialPolicy", 400);
    }
  }

  /**
   * List all user wallets with filters and search
   */
  static async listWallets(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { role, isFrozen, search, page, limit } = req.query;
      const normalizedRole = role ? String(role).trim().toLowerCase() : undefined;
      if (normalizedRole && EXCLUDED_ADMIN_ROLES.has(normalizedRole)) {
        sendError(
          res,
          "Admin and SuperAdmin accounts are excluded from the beneficiary wallet directory.",
          400,
          "ADMIN_WALLET_ROLE_EXCLUDED"
        );
        return;
      }

      const result = await WalletService.adminListWallets({
        role: normalizedRole,
        isFrozen: isFrozen !== undefined ? isFrozen === 'true' : undefined,
        search: search ? String(search) : undefined,
        page: page ? parseInt(String(page), 10) : 1,
        limit: limit ? parseInt(String(limit), 10) : 20,
      });

      sendSuccess(res, result, "Wallets retrieved successfully.");
    } catch (err: any) {
      handleAdminWalletError(res, err, "listWallets", 500);
    }
  }

  /**
   * Admin manual adjustment (Credit or Debit) for eligible non-admin beneficiaries only.
   */
  static async adjustWallet(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const admin = req.user!;
      const { targetUserId, amount, amountInr, direction, targetBalance, reason, notes, idempotencyKey: bodyIdempotencyKey } = req.body;
      const headerIdempotencyKey = req.headers["idempotency-key"];
      const idempotencyKey =
        (typeof headerIdempotencyKey === "string" && headerIdempotencyKey.trim()) ||
        (typeof bodyIdempotencyKey === "string" && bodyIdempotencyKey.trim()) ||
        undefined;

      if (!targetUserId) {
        sendError(res, "targetUserId is required.", 400);
        return;
      }
      if (String(targetUserId).trim() === admin.id) {
        sendError(
          res,
          "Administrators cannot credit, debit, or adjust their own wallet.",
          403,
          "SELF_WALLET_ADJUSTMENT_FORBIDDEN"
        );
        return;
      }
      if (!reason || !reason.trim()) {
        sendError(res, "Mandatory audit reason is required for adjustments.", 400);
        return;
      }
      if (direction !== 'credit' && direction !== 'debit') {
        sendError(res, "direction must be 'credit' or 'debit'.", 400);
        return;
      }

      let amountPaise: bigint;
      if (amountInr !== undefined) {
        amountPaise = MathGuard.toPaise(amountInr);
      } else if (amount !== undefined) {
        amountPaise = BigInt(amount);
      } else {
        sendError(res, "amountInr or amount (paise) must be provided.", 400);
        return;
      }

      const tx = await WalletService.adminAdjustWallet(admin.id, targetUserId, {
        amountPaise,
        direction,
        targetBalance: targetBalance || 'available',
        reason,
        notes,
        idempotencyKey,
      });

      sendSuccess(res, {
        ...tx,
        amount_inr: MathGuard.toINR(tx.amount_paise),
        balance_after_inr: MathGuard.toINR(tx.balance_after_paise),
      }, `Wallet ${direction}ed successfully.`);
    } catch (err: any) {
      handleAdminWalletError(res, err, "adjustWallet", 400);
    }
  }

  /**
   * Toggle Freeze / Unfreeze wallet status
   */
  static async toggleFreeze(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const admin = req.user!;
      const { targetUserId, isFrozen, freezeReason } = req.body;

      if (!targetUserId) {
        sendError(res, "targetUserId is required.", 400);
        return;
      }
      if (typeof isFrozen !== 'boolean') {
        sendError(res, "isFrozen boolean flag is required.", 400);
        return;
      }

      const updated = await WalletService.setWalletFreezeStatus(
        admin.id,
        targetUserId,
        isFrozen,
        freezeReason
      );

      sendSuccess(
        res,
        updated,
        `Wallet ${isFrozen ? "frozen" : "unfrozen"} successfully.`
      );
    } catch (err: any) {
      handleAdminWalletError(res, err, "toggleFreeze", 400);
    }
  }

  /**
   * Trigger batch release of matured pending rewards
   */
  static async releaseMaturedRewards(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { expertUserId } = req.body;
      const result = await WalletService.releaseMaturePendingRewards(expertUserId);

      sendSuccess(res, {
        releasedCount: result.releasedCount,
        totalReleasedInr: MathGuard.toINR(result.totalReleasedPaise),
        formattedTotalReleased: MathGuard.formatINR(result.totalReleasedPaise),
      }, `Released ${result.releasedCount} matured rewards.`);
    } catch (err: any) {
      handleAdminWalletError(res, err, "releaseMaturedRewards", 500);
    }
  }
}
