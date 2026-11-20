// backend/src/controllers/wallet.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { WalletService } from "../services/wallet.service";
import { MathGuard } from "../services/mathguard.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class WalletController {
  /**
   * Get authenticated user's wallet and balance overview
   */
  static async getMyWallet(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const wallet = await WalletService.getOrCreateWallet(user.id, user.role || 'student');

      sendSuccess(res, {
        id: wallet.id,
        user_id: wallet.user_id,
        role: wallet.role,
        currency: wallet.currency,
        available_balance_inr: MathGuard.toINR(wallet.available_balance_paise),
        pending_balance_inr: MathGuard.toINR(wallet.pending_balance_paise),
        locked_balance_inr: MathGuard.toINR(wallet.locked_balance_paise),
        available_balance_paise: wallet.available_balance_paise.toString(),
        pending_balance_paise: wallet.pending_balance_paise.toString(),
        locked_balance_paise: wallet.locked_balance_paise.toString(),
        formatted_available: MathGuard.formatINR(wallet.available_balance_paise),
        formatted_pending: MathGuard.formatINR(wallet.pending_balance_paise),
        formatted_locked: MathGuard.formatINR(wallet.locked_balance_paise),
        is_frozen: wallet.is_frozen,
        freeze_reason: wallet.freeze_reason,
        updated_at: wallet.updated_at,
      }, "Wallet retrieved successfully.");
    } catch (err: any) {
      logger.error("[WalletController.getMyWallet] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Get statement of ledger transactions for authenticated user
   */
  static async getMyStatement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const { type, startDate, endDate, page, limit } = req.query;

      const statement = await WalletService.getWalletStatement(user.id, {
        type: type ? String(type) : undefined,
        startDate: startDate ? String(startDate) : undefined,
        endDate: endDate ? String(endDate) : undefined,
        page: page ? parseInt(String(page), 10) : 1,
        limit: limit ? parseInt(String(limit), 10) : 20,
      });

      sendSuccess(res, statement, "Wallet statement retrieved successfully.");
    } catch (err: any) {
      logger.error("[WalletController.getMyStatement] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Get monthly quota progress (Expert only)
   */
  static async getMyQuotaProgress(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const { month } = req.query;

      const progress = await WalletService.getExpertMonthlyQuotaProgress(
        user.id,
        month ? String(month) : undefined
      );

      sendSuccess(res, {
        ...progress,
        earningsInr: MathGuard.toINR(progress.earningsPaise),
        maxEarningsInr: MathGuard.toINR(progress.maxEarningsPaise),
        formattedEarnings: MathGuard.formatINR(progress.earningsPaise),
        formattedMaxEarnings: MathGuard.formatINR(progress.maxEarningsPaise),
      }, "Monthly quota progress retrieved successfully.");
    } catch (err: any) {
      logger.error("[WalletController.getMyQuotaProgress] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }
}
