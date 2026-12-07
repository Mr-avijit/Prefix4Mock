// backend/src/controllers/wallet.controller.ts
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

function handleWalletError(res: Response, err: any, action: string): void {
  if (err instanceof WalletAuthorizationError) {
    logger.warn(`[WalletController.${action}] Access blocked (${err.code}):`, err.message);
    sendError(res, err.message, err.statusCode || 403, err.code);
    return;
  }
  if (err instanceof MathGuardError) {
    logger.warn(`[WalletController.${action}] Domain guard (${err.code}):`, err.message);
    sendError(res, err.message, 400, err.code);
    return;
  }
  if (err instanceof WalletTableMissingError || isTableMissingError(err)) {
    logger.warn(`[WalletController.${action}] Wallet table missing:`, err.message);
    sendError(res, "Wallet infrastructure unavailable: database migration 0055 pending.", 503, "WALLET_TABLE_NOT_FOUND");
    return;
  }
  if (err instanceof DatabaseOutageError || isDatabaseConnectionError(err)) {
    logger.warn(`[WalletController.${action}] Database unavailable:`, err.message);
    sendError(res, "Database service temporarily unavailable. Please retry.", 503, "DATABASE_UNAVAILABLE");
    return;
  }
  logger.error(`[WalletController.${action}] Failed:`, err.message);
  sendError(res, err.message, 500);
}

export class WalletController {
  /**
   * Get authenticated user's wallet and balance overview
   */
  static async getMyWallet(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const roleClaim = String(user.role || "").trim().toLowerCase();
      if (EXCLUDED_ADMIN_ROLES.has(roleClaim)) {
        sendError(
          res,
          "Admin and SuperAdmin accounts are excluded from ordinary user wallets.",
          403,
          "ADMIN_WALLET_FORBIDDEN"
        );
        return;
      }

      const wallet = await WalletService.getOrCreateWallet(user.id, roleClaim || "student");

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
      handleWalletError(res, err, "getMyWallet");
    }
  }

  /**
   * Get statement of ledger transactions for authenticated beneficiary user
   */
  static async getMyStatement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      await WalletService.assertBeneficiaryEligible(user.id, { roleClaim: user.role });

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
      handleWalletError(res, err, "getMyStatement");
    }
  }

  /**
   * Authenticated SSE stream notifying the beneficiary user whenever their wallet changes
   */
  static async streamMyWalletEvents(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      await WalletService.assertBeneficiaryEligible(user.id, { roleClaim: user.role });

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      if (typeof (res as any).flushHeaders === "function") {
        (res as any).flushHeaders();
      }

      const sendEvent = (eventName: string, data: Record<string, any>) => {
        if (res.writableEnded) return;
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      const wallet = await WalletService.getWalletByUserId(user.id);
      sendEvent("connected", {
        userId: user.id,
        walletUpdatedAt: wallet?.updated_at || null,
        availablePaise: wallet ? wallet.available_balance_paise.toString() : "0",
        timestamp: new Date().toISOString(),
      });

      const unsubscribe = WalletService.onWalletUpdated(user.id, (payload) => {
        sendEvent("wallet_updated", payload);
      });

      const heartbeat = setInterval(() => {
        if (!res.writableEnded) {
          res.write(`: keepalive ${Date.now()}\n\n`);
        }
      }, 25000);

      const cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };

      req.on("close", cleanup);
      req.on("end", cleanup);
    } catch (err: any) {
      if (!res.headersSent) {
        handleWalletError(res, err, "streamMyWalletEvents");
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  }

  /**
   * Get monthly quota progress (Expert only)
   */
  static async getMyQuotaProgress(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      await WalletService.assertBeneficiaryEligible(user.id, { roleClaim: user.role });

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
      handleWalletError(res, err, "getMyQuotaProgress");
    }
  }
}
