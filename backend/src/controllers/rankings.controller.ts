import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { RankingsService } from "../services/rankings.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class RankingsController {
  static async getSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const role = (req.query.role as any) || "student";
      const summary = await RankingsService.getRankingsSummary(role);
      sendSuccess(res, summary);
    } catch (err: any) {
      logger.error("[RankingsController.getSummary] Error:", err.message || err);
      sendError(res, err.message || "Failed to load rankings summary", 500);
    }
  }

  static async getList(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const role = (req.query.role as any) || "student";
      const search = (req.query.search as string) || "";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);
      const sortBy = (req.query.sortBy as string) || (req.query.sort as string) || "rank";
      const sortOrder = (((req.query.sortOrder as string) || (req.query.order as string) || "ASC").toUpperCase() as "ASC" | "DESC");

      let filters: any = {};
      if (req.query.filters) {
        try {
          filters = typeof req.query.filters === "string" ? JSON.parse(req.query.filters) : req.query.filters;
        } catch (_) {}
      } else {
        filters = {
          class: req.query.class as string,
          subject: req.query.subject as string,
          language: req.query.language as string,
          status: req.query.status as string,
          state: req.query.state as string,
          country: req.query.country as string,
        };
      }

      const result = await RankingsService.getRankingsList(
        {
          role,
          search,
          page,
          limit,
          sortBy,
          sortOrder,
          filters,
        },
        req.user
      );

      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[RankingsController.getList] Error:", err.message || err);
      sendError(res, err.message || "Failed to load rankings list", 500);
    }
  }

  static async getAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const role = (req.query.role as any) || "student";
      const analytics = await RankingsService.getUserRankingsAnalytics(userId, role);
      sendSuccess(res, analytics);
    } catch (err: any) {
      logger.error("[RankingsController.getAnalytics] Error:", err.message || err);
      sendError(res, err.message || "Failed to load user rankings analytics", 500);
    }
  }

  static async saveNotes(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { userId } = req.params;
      const { adminNotes, expertFeedback } = req.body;
      const result = await RankingsService.saveUserRankingsNotes(req.user.id, userId, adminNotes || "", expertFeedback || "");
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[RankingsController.saveNotes] Error:", err.message || err);
      sendError(res, err.message || "Failed to save rankings notes", 500);
    }
  }
}
