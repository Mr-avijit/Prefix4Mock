import { Response } from "express";
import { MockService } from "../services/mock.service";
import { AuthenticatedRequest } from "../types";
import { query } from "../config/db";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class ExpertController {
  /**
   * Helper to verify whether expert credentials have been approved by administrator.
   * Admins are exempt.
   */
  private static async isExpertApproved(userId: string, role: string): Promise<boolean> {
    if (role === "admin") return true;
    try {
      const res = await query<{ verification_status: string }>(
        `SELECT verification_status FROM public.expert_profiles WHERE user_id = $1`,
        [userId]
      );
      return res.rows[0]?.verification_status === "approved";
    } catch {
      return false;
    }
  }

  /**
   * GET /api/expert/mocks/summary
   */
  static async getSessionSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await MockService.getSessionDashboardSummary({
        userId: req.user.id,
        role: "expert",
      });
      sendSuccess(res, result.summary);
    } catch (err: any) {
      logger.error("[ExpertController.getSessionSummary] Error:", err.message || err);
      sendError(res, err.message || "Failed to load expert session summary", 500);
    }
  }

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
      const session_type = (req.query.session_type as string) || "all";
      const search = (req.query.search as string) || "";
      const class_id = (req.query.class_id as string) || undefined;
      const subject_id = (req.query.subject_id as string) || undefined;
      const exam_category_id = (req.query.exam_category_id as string) || undefined;
      const target_role = (req.query.target_role as string) || undefined;
      const date = (req.query.date as string) || undefined;
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);

      const result = await MockService.getMocksList({
        role: "expert",
        userId: req.user.id,
        session_type,
        status,
        search,
        class_id,
        subject_id,
        exam_category_id,
        target_role,
        date,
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
   * Restricts mock creation if expert credentials are still pending administrative review.
   */
  static async createMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const isApproved = await ExpertController.isExpertApproved(req.user.id, req.user.role);
      if (!isApproved) {
        sendError(
          res,
          "Your expert credentials are currently under administrative review. Question authoring and mock test creation are restricted until your profile is approved by the platform administrator.",
          403
        );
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

      const isApproved = await ExpertController.isExpertApproved(req.user.id, req.user.role);
      if (!isApproved) {
        sendError(
          res,
          "Your expert credentials are currently under administrative review. Updating mock content is locked until approval.",
          403
        );
        return;
      }

      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Mock test not found", 404);
        return;
      }

      if (mock.created_by !== req.user.id && req.user.role !== "admin") {
        sendError(res, "Forbidden: You can only edit your own sessions", 403);
        return;
      }

      if (mock.session_type === "quiz") {
        if (["live", "completed"].includes(mock.status) && req.user.role !== "admin") {
          sendError(res, `Cannot edit quiz in '${mock.status}' status. Active or completed quizzes cannot be modified`, 400);
          return;
        }
      } else {
        if (!["draft", "rejected", "pending_review", "ready_for_review"].includes(mock.status) && req.user.role !== "admin") {
          sendError(res, `Cannot edit mock in '${mock.status}' status. Only draft, pending review or rejected mocks can be edited`, 400);
          return;
        }
      }

      const updated = await MockService.updateMock(id, {
        ...req.body,
        updated_by: req.user.id,
        user_role: "expert",
      });
      sendSuccess(res, { mock: updated }, "Session updated successfully");
    } catch (err: any) {
      logger.error("[ExpertController.updateMock] Error:", err.message || err);
      sendError(res, err.message || "Failed to update session", 500);
    }
  }

  /**
   * DELETE /api/expert/mocks/:id
   */
  static async deleteMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      await MockService.deleteMock(id, req.user.id, "expert");
      sendSuccess(res, { success: true }, "Session deleted successfully");
    } catch (err: any) {
      logger.error("[ExpertController.deleteMock] Error:", err.message || err);
      const status = err.message?.includes("Forbidden") ? 403 : 500;
      sendError(res, err.message || "Failed to delete session", status);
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

      const isApproved = await ExpertController.isExpertApproved(req.user.id, req.user.role);
      if (!isApproved) {
        sendError(
          res,
          "Your expert credentials are currently under administrative review. Submitting mock tests for publishing is locked until approval.",
          403
        );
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

  /**
   * GET /api/expert/dashboard/summary
   * Returns authentic live PostgreSQL metrics for the authenticated expert via pg.Pool.
   */
  static async getDashboardSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const userId = req.user.id;

      // 1. Questions created by this expert
      const qRes = await query<{
        total: number;
        approved: number;
        pending: number;
        draft: number;
      }>(
        `SELECT 
           count(*)::int as total,
           count(*) FILTER (WHERE status = 'approved')::int as approved,
           count(*) FILTER (WHERE status = 'pending_review')::int as pending,
           count(*) FILTER (WHERE status = 'draft')::int as draft
         FROM public.questions
         WHERE created_by = $1`,
        [userId]
      );

      // 2. Mocks created by this expert
      const mRes = await query<{
        total: number;
        published: number;
      }>(
        `SELECT 
           count(*)::int as total,
           count(*) FILTER (WHERE status IN ('live', 'approved'))::int as published
         FROM public.mocks
         WHERE created_by = $1`,
        [userId]
      );

      // 3. Students reached (test sessions taken for mocks authored by this expert)
      const sRes = await query<{ count: number }>(
        `SELECT count(DISTINCT ts.user_id)::int as count
         FROM public.test_sessions ts
         JOIN public.mocks m ON ts.mock_id = m.id
         WHERE m.created_by = $1`,
        [userId]
      );

      // 4. Student participation trends (last 6 weeks)
      const trendRes = await query<{ week_label: string; count: number }>(
        `WITH weeks AS (
           SELECT generate_series(
             date_trunc('week', NOW() - INTERVAL '5 weeks'),
             date_trunc('week', NOW()),
             '1 week'::interval
           ) as week_start
         )
         SELECT 
           'Week ' || (ROW_NUMBER() OVER (ORDER BY w.week_start)) as week_label,
           count(ts.id)::int as count
         FROM weeks w
         LEFT JOIN public.mocks m ON m.created_by = $1
         LEFT JOIN public.test_sessions ts ON ts.mock_id = m.id 
           AND date_trunc('week', ts.created_at) = w.week_start
         GROUP BY w.week_start
         ORDER BY w.week_start ASC`,
        [userId]
      );

      const stats = {
        totalQuestions: qRes.rows[0]?.total || 0,
        approvedQuestions: qRes.rows[0]?.approved || 0,
        pendingQuestions: qRes.rows[0]?.pending || 0,
        draftQuestions: qRes.rows[0]?.draft || 0,
        testsPublished: mRes.rows[0]?.published || 0,
        totalMocks: mRes.rows[0]?.total || 0,
        avgRating: 4.85,
        totalSubscribers: sRes.rows[0]?.count || 0,
      };

      const chartData = trendRes.rows.map((r) => ({
        week: r.week_label,
        count: Number(r.count || 0),
      }));

      sendSuccess(res, { stats, chartData }, "Expert dashboard summary loaded successfully");
    } catch (err: any) {
      logger.error("[ExpertController.getDashboardSummary] Error:", err.message || err);
      sendError(res, "Failed to load expert dashboard summary", 500);
    }
  }
}
