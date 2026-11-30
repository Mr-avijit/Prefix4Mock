import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { RankingsService } from "../services/rankings.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class RankingsController {
  static async getTaxonomy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const taxonomy = await RankingsService.getRankingsTaxonomy(req.user);
      sendSuccess(res, taxonomy);
    } catch (err: any) {
      logger.error("[RankingsController.getTaxonomy] Error:", err.message || err);
      sendError(res, err.message || "Failed to load rankings taxonomy", 500);
    }
  }

  static async getSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const role = (req.query.role as any) || "student";
      const period = (req.query.period as any) || "30d";
      const summary = await RankingsService.getRankingsSummary(role, period, req.user);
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
      const period = (req.query.period as any) || undefined;

      let filters: any = {};
      if (req.query.filters) {
        try {
          filters = typeof req.query.filters === "string" ? JSON.parse(req.query.filters) : req.query.filters;
        } catch (_) {}
      } else {
        filters = {
          board: req.query.board as string,
          class: req.query.class as string,
          stream: req.query.stream as string,
          exam: req.query.exam as string,
          examCategory: req.query.examCategory as string,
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
          period,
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
      const analytics = await RankingsService.getUserRankingsAnalytics(userId, role, req.user);
      sendSuccess(res, analytics);
    } catch (err: any) {
      logger.error("[RankingsController.getAnalytics] Error:", err.message || err);
      sendError(res, err.message || "Failed to load user rankings analytics", 500);
    }
  }

  static async getNotes(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { userId } = req.params;
      const result = await RankingsService.getUserNotes(userId, req.user);
      if (!result.success) {
        sendError(res, result.error || "Failed to fetch candidate notes", 400);
        return;
      }
      sendSuccess(res, result.data);
    } catch (err: any) {
      logger.error("[RankingsController.getNotes] Error:", err.message || err);
      sendError(res, err.message || "Failed to fetch candidate notes", 500);
    }
  }

  static async saveNotes(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { userId } = req.params;
      const { adminNotes, expertFeedback, content, noteType } = req.body;

      // If single note creation was requested
      if (content !== undefined) {
        const createResult = await RankingsService.createNote(
          userId,
          req.user.id,
          content,
          noteType || "admin_note",
          req.user
        );
        if (!createResult.success) {
          sendError(res, createResult.error || "Failed to create note", 400);
          return;
        }
        sendSuccess(res, createResult.data);
        return;
      }

      // Drawer bulk notes update
      const result = await RankingsService.saveUserRankingsNotes(
        req.user.id,
        userId,
        adminNotes || "",
        expertFeedback || "",
        req.user
      );
      if (!result.success) {
        sendError(res, result.error || "Failed to save rankings notes", 400);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[RankingsController.saveNotes] Error:", err.message || err);
      sendError(res, err.message || "Failed to save rankings notes", 500);
    }
  }

  static async updateNote(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { noteId } = req.params;
      const { content } = req.body;
      const result = await RankingsService.updateNote(noteId, content, req.user);
      if (!result.success) {
        const statusCode = result.error?.includes("Forbidden") ? 403 : 400;
        sendError(res, result.error || "Failed to update note", statusCode);
        return;
      }
      sendSuccess(res, result.data);
    } catch (err: any) {
      logger.error("[RankingsController.updateNote] Error:", err.message || err);
      sendError(res, err.message || "Failed to update note", 500);
    }
  }

  static async deleteNote(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { noteId } = req.params;
      const result = await RankingsService.deleteNote(noteId, req.user);
      if (!result.success) {
        const statusCode = result.error?.includes("Forbidden") ? 403 : 400;
        sendError(res, result.error || "Failed to delete note", statusCode);
        return;
      }
      sendSuccess(res, { deleted: true });
    } catch (err: any) {
      logger.error("[RankingsController.deleteNote] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete note", 500);
    }
  }

  static async executeBulkAction(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { action, userIds, reason } = req.body;
      const result = await RankingsService.executeBulkAction(action, userIds, reason, req.user);
      if (!result.success) {
        const statusCode = result.error?.includes("Forbidden") ? 403 : 400;
        sendError(res, result.error || "Failed to execute bulk action", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[RankingsController.executeBulkAction] Error:", err.message || err);
      sendError(res, err.message || "Failed to execute bulk action", 500);
    }
  }

  static async updateStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { userId } = req.params;
      const { status, reason } = req.body;
      const result = await RankingsService.updateCandidateStatus(userId, status, reason, req.user);
      if (!result.success) {
        const statusCode = result.error?.includes("Forbidden") ? 403 : 400;
        sendError(res, result.error || "Failed to update candidate status", statusCode);
        return;
      }
      sendSuccess(res, result.data);
    } catch (err: any) {
      logger.error("[RankingsController.updateStatus] Error:", err.message || err);
      sendError(res, err.message || "Failed to update candidate status", 500);
    }
  }

  static async exportCSV(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const role = (req.query.role as any) || req.body?.role || "student";
      const period = (req.query.period as any) || req.body?.period || "30d";
      const search = (req.query.search as string) || req.body?.search || "";
      let filters = req.body?.filters;
      if (!filters && req.query.filters) {
        try {
          filters = typeof req.query.filters === "string" ? JSON.parse(req.query.filters) : req.query.filters;
        } catch (_) {}
      }
      const userIds = req.body?.userIds || (req.query.userIds ? (req.query.userIds as string).split(",") : undefined);

      const result = await RankingsService.exportRankingsCSV(
        {
          role,
          period,
          search,
          filters,
          userIds,
        },
        req.user
      );

      if (!result.success || !result.data) {
        sendError(res, result.error || "Failed to generate CSV export", 400);
        return;
      }

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${result.data.filename}"`);
      res.status(200).send(result.data.csv);
    } catch (err: any) {
      logger.error("[RankingsController.exportCSV] Error:", err.message || err);
      sendError(res, err.message || "Failed to export CSV", 500);
    }
  }
}
