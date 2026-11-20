// backend/src/controllers/admin-wallet.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { WalletService } from "../services/wallet.service";
import { MathGuard } from "../services/mathguard.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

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
      logger.error("[AdminWalletController.getFinancialPolicy] Failed:", err.message);
      sendError(res, err.message, 500);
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
      logger.error("[AdminWalletController.updateFinancialPolicy] Failed:", err.message);
      sendError(res, err.message, 400);
    }
  }

  /**
   * List all user wallets with filters and search
   */
  static async listWallets(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { role, isFrozen, page, limit } = req.query;

      const result = await WalletService.adminListWallets({
        role: role ? String(role) : undefined,
        isFrozen: isFrozen !== undefined ? isFrozen === 'true' : undefined,
        page: page ? parseInt(String(page), 10) : 1,
        limit: limit ? parseInt(String(limit), 10) : 20,
      });

      sendSuccess(res, result, "Wallets retrieved successfully.");
    } catch (err: any) {
      logger.error("[AdminWalletController.listWallets] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Admin manual adjustment (Credit or Debit)
   */
  static async adjustWallet(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const admin = req.user!;
      const { targetUserId, amount, amountInr, direction, targetBalance, reason, notes } = req.body;

      if (!targetUserId) {
        sendError(res, "targetUserId is required.", 400);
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
      });

      sendSuccess(res, {
        ...tx,
        amount_inr: MathGuard.toINR(tx.amount_paise),
        balance_after_inr: MathGuard.toINR(tx.balance_after_paise),
      }, `Wallet ${direction}ed successfully.`);
    } catch (err: any) {
      logger.error("[AdminWalletController.adjustWallet] Failed:", err.message);
      sendError(res, err.message, 400);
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
      logger.error("[AdminWalletController.toggleFreeze] Failed:", err.message);
      sendError(res, err.message, 400);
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
      logger.error("[AdminWalletController.releaseMaturedRewards] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }
}
