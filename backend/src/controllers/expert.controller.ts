import { Response } from "express";
import { MockService } from "../services/mock.service";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class ExpertController {
  /**
   * GET /api/expert/mocks
   */
  static async getMocks(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const status = (req.query.status as string) || "all";
      const search = (req.query.search as string) || "";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);

      const result = await MockService.getMocksList({
        role: "expert",
        userId: req.user.id,
        status,
        search,
        page,
        limit,
      });

      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[ExpertController.getMocks] Error:", err.message || err);
      sendError(res, err.message || "Failed to load expert mocks", 500);
    }
  }

  /**
   * POST /api/expert/mocks
   */
  static async createMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const body = req.body;
      if (!body.title) {
        sendError(res, "Title is required", 400);
        return;
      }

      const mock = await MockService.createMock({
        ...body,
        created_by: req.user.id,
        owner_role: "expert",
      });

      sendSuccess(res, { mock }, "Mock created successfully");
    } catch (err: any) {
      logger.error("[ExpertController.createMock] Error:", err.message || err);
      sendError(res, err.message || "Failed to create mock", 500);
    }
  }

  /**
   * GET /api/expert/mocks/:id
   */
  static async getMockById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Mock test not found", 404);
        return;
      }

      if (mock.created_by !== req.user.id && req.user.role !== "admin") {
        sendError(res, "Forbidden: You do not have permission to view this mock", 403);
        return;
      }

      sendSuccess(res, { mock });
    } catch (err: any) {
      logger.error("[ExpertController.getMockById] Error:", err.message || err);
      sendError(res, err.message || "Failed to get mock details", 500);
    }
  }

  /**
   * PUT /api/expert/mocks/:id
   */
  static async updateMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Mock test not found", 404);
        return;
      }

      if (mock.created_by !== req.user.id && req.user.role !== "admin") {
        sendError(res, "Forbidden: You can only edit your own mock submissions", 403);
        return;
      }

      if (!["draft", "rejected"].includes(mock.status) && req.user.role !== "admin") {
        sendError(res, `Cannot edit mock in '${mock.status}' status. Only draft or rejected mocks can be edited`, 400);
        return;
      }

      const updated = await MockService.updateMock(id, req.body);
      sendSuccess(res, { mock: updated }, "Mock updated successfully");
    } catch (err: any) {
      logger.error("[ExpertController.updateMock] Error:", err.message || err);
      sendError(res, err.message || "Failed to update mock", 500);
    }
  }

  /**
   * POST /api/expert/mocks/:id/submit
   */
  static async submitMockForReview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await MockService.submitMockForReview(id, req.user.id);
      sendSuccess(res, result, "Mock test submitted for Admin review successfully");
    } catch (err: any) {
      logger.error("[ExpertController.submitMockForReview] Error:", err.message || err);
      sendError(res, err.message || "Failed to submit mock for review", 500);
    }
  }
}
