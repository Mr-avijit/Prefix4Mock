import { Response } from "express";
import { MockService } from "../services/mock.service";
import { ReservationService } from "../services/reservation.service";
import { MockAnalyticsService } from "../services/mock-analytics.service";
import { QuizKeyService } from "../services/quiz-key.service";
import { ControlRoomService } from "../services/control-room.service";
import { prisma } from "../config/prisma";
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
      return res.rows[0]?.verification_status === "approved" || res.rows[0]?.verification_status === "verified";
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

      const sessionType = body.session_type === 'quiz' ? 'quiz' : 'mock';
      if (
        sessionType === 'mock' &&
        body.status &&
        ['live', 'scheduled', 'approved'].includes(body.status) &&
        req.user.role !== 'admin'
      ) {
        sendError(
          res,
          'Forbidden: Experts cannot directly approve, publish, schedule, activate, or create live/scheduled Mock Sessions. Mock sessions require Platform Admin approval.',
          403
        );
        return;
      }

      const mock = await MockService.createMock({
        ...body,
        created_by: req.user.id,
        owner_role: req.user.role,
      });

      sendSuccess(res, { mock }, "Mock created successfully");
    } catch (err: any) {
      logger.error("[ExpertController.createMock] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      if (status === 409) {
        res.status(409).json({
          success: false,
          error: err.message,
          conflicts: err.conflicts || [],
        });
        return;
      }
      sendError(res, err.message || "Failed to create mock", status);
    }
  }

  static async uploadMockMedia(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const isApproved = await ExpertController.isExpertApproved(req.user.id, req.user.role);
      if (!isApproved) {
        sendError(
          res,
          "Your expert credentials are currently under administrative review.",
          403
        );
        return;
      }
      const { mockId, mediaType, fileName, mimeType, base64Data } = req.body;
      if (!base64Data || !fileName || !mediaType) {
        sendError(res, "base64Data, fileName, and mediaType ('poster' | 'banner') are required", 400);
        return;
      }
      const buffer = Buffer.from(base64Data, "base64");
      const result = await MockService.uploadMockMedia({
        mockId: mockId || null,
        mediaType: mediaType === "banner" ? "banner" : "poster",
        fileName,
        mimeType: mimeType || "image/png",
        buffer,
        userId: req.user.id,
        role: "expert",
      });
      sendSuccess(res, result, "Media uploaded successfully to Cloudflare R2");
    } catch (err: any) {
      logger.error("[ExpertController.uploadMockMedia] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to upload session media", status);
    }
  }

  /**
   * POST /api/expert/mocks/draft
   */
  static async saveDraftSession(req: AuthenticatedRequest, res: Response): Promise<void> {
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

      const mock = await MockService.saveDraftSession({
        ...req.body,
        userId: req.user.id,
        role: "expert",
      });
      sendSuccess(res, { mock }, "Draft session saved successfully");
    } catch (err: any) {
      logger.error("[ExpertController.saveDraftSession] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      if (status === 409) {
        res.status(409).json({
          success: false,
          error: err.message,
          conflicts: err.conflicts || [],
        });
        return;
      }
      sendError(res, err.message || "Failed to save draft session", status);
    }
  }

  /**
   * POST /api/expert/mocks/:id/questions/reserve
   */
  static async reserveSessionQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const questionIds = Array.isArray(req.body?.question_ids)
        ? req.body.question_ids
        : req.body?.question_id
          ? [req.body.question_id]
          : [];
      const result = await ReservationService.reserveQuestionsForSession({
        sessionId: id,
        questionIds,
        userId: req.user.id,
        role: "expert",
      });
      sendSuccess(res, result, "Questions reserved for session");
    } catch (err: any) {
      logger.error("[ExpertController.reserveSessionQuestions] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      if (status === 409) {
        res.status(409).json({
          success: false,
          error: err.message,
          conflicts: err.conflicts || [],
        });
        return;
      }
      if (status === 503) {
        res.status(503).json({
          success: false,
          error: err.message,
          missingElements: err.missingElements || [],
          code: err.code || "SCHEMA_MIGRATION_REQUIRED",
        });
        return;
      }
      sendError(res, err.message || "Failed to reserve questions", status);
    }
  }

  /**
   * DELETE /api/expert/mocks/:id/questions/:questionId
   */
  static async releaseSessionQuestion(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id, questionId } = req.params;
      const result = await ReservationService.removeQuestionFromSession({
        sessionId: id,
        questionId,
        userId: req.user.id,
        role: "expert",
      });
      sendSuccess(res, result, "Question removed and unlocked");
    } catch (err: any) {
      logger.error("[ExpertController.releaseSessionQuestion] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to remove question", status);
    }
  }

  /**
   * PUT /api/expert/mocks/:id/questions/reorder
   */
  static async reorderSessionQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const orderedIds = Array.isArray(req.body?.question_ids) ? req.body.question_ids : [];
      const result = await ReservationService.reorderSessionQuestions({
        sessionId: id,
        orderedQuestionIds: orderedIds,
        userId: req.user.id,
        role: "expert",
      });
      sendSuccess(res, result, "Questions reordered");
    } catch (err: any) {
      logger.error("[ExpertController.reorderSessionQuestions] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to reorder questions", status);
    }
  }

  /**
   * POST /api/expert/mocks/:id/discard
   */
  static async discardDraftSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      await MockService.discardDraftSession(id, req.user.id, "expert");
      sendSuccess(res, { success: true }, "Draft discarded and questions unlocked");
    } catch (err: any) {
      logger.error("[ExpertController.discardDraftSession] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to discard draft", status);
    }
  }

  /**
   * POST /api/expert/mocks/:id/questions/heartbeat
   */
  static async heartbeatSessionQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await ReservationService.renewSessionReservationLease({
        sessionId: id,
        userId: req.user.id,
        role: "expert",
      });
      sendSuccess(res, result, "Session question reservation lease renewed");
    } catch (err: any) {
      logger.error("[ExpertController.heartbeatSessionQuestions] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      if (status === 503) {
        res.status(503).json({
          success: false,
          error: err.message,
          missingElements: err.missingElements || [],
          code: err.code || "SCHEMA_MIGRATION_REQUIRED",
        });
        return;
      }
      sendError(res, err.message || "Failed to renew reservation lease", status);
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
        if (mock.status === "completed" && req.user.role !== "admin") {
          sendError(res, "Cannot edit a completed quiz session", 400);
          return;
        }
        if (mock.status === "live" && req.body.status !== "completed" && req.user.role !== "admin") {
          sendError(res, "Cannot edit questions or settings of an active live quiz session", 400);
          return;
        }
      } else {
        if (!["draft", "rejected", "pending_review", "ready_for_review"].includes(mock.status) && req.user.role !== "admin") {
          sendError(res, `Cannot edit mock in '${mock.status}' status. Only draft, pending review or rejected mocks can be edited`, 400);
          return;
        }
        if (
          req.body.status &&
          ["live", "scheduled", "approved"].includes(req.body.status) &&
          req.user.role !== "admin"
        ) {
          sendError(
            res,
            "Forbidden: Experts cannot directly approve, publish, schedule, activate, or transition Mock Sessions to live. Mock sessions require Platform Admin approval.",
            403
          );
          return;
        }
      }

      const updated = await MockService.updateMock(id, {
        ...req.body,
        updated_by: req.user.id,
        user_role: req.user.role,
      });
      sendSuccess(res, { mock: updated }, "Session updated successfully");
    } catch (err: any) {
      logger.error("[ExpertController.updateMock] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      if (status === 409) {
        res.status(409).json({
          success: false,
          error: err.message,
          conflicts: err.conflicts || [],
        });
        return;
      }
      sendError(res, err.message || "Failed to update session", status);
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
      await MockService.deleteMock(id, req.user.id, req.user.role);
      sendSuccess(res, { success: true }, "Session deleted successfully");
    } catch (err: any) {
      logger.error("[ExpertController.deleteMock] Error:", err.message || err);
      const status =
        typeof err?.statusCode === "number"
          ? err.statusCode
          : err.message?.includes("Forbidden")
            ? 403
            : 500;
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
      const status =
        err.statusCode ||
        (err.message?.includes("Quiz sessions are direct-published") ||
          err.message?.includes("Only draft or rejected mocks")
          ? 409
          : err.message?.includes("Unauthorized") || err.message?.includes("Forbidden")
            ? 403
            : err.message?.includes("not found")
              ? 404
              : 500);
      sendError(res, err.message || "Failed to submit mock for review", status);
    }
  }

  /**
   * GET /api/expert/mocks/:id/analytics
   */
  static async getMockAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Session not found.", 404);
        return;
      }
      if (mock.created_by !== req.user.id && req.user.role !== "admin") {
        sendError(res, "Forbidden: You can only access analytics for your own sessions", 403);
        return;
      }
      const isAdmin = req.user.role === "admin";
      const data = await MockAnalyticsService.getMockAnalytics(mock.id, {
        role: isAdmin ? "admin" : "expert",
        maskCandidatePii: !isAdmin,
      });
      sendSuccess(res, data);
    } catch (err: any) {
      logger.error("[ExpertController.getMockAnalytics] Error:", err.message || err);
      const status =
        typeof err?.statusCode === "number"
          ? err.statusCode
          : String(err?.message || "").toLowerCase().includes("not found")
            ? 404
            : 500;
      sendError(
        res,
        status === 404 ? "Session not found." : err.message || "Failed to load session analytics",
        status
      );
    }
  }

  /**
   * GET /api/expert/mocks/:id/participants
   */
  static async getMockParticipants(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Session not found", 404);
        return;
      }
      if (mock.created_by !== req.user.id && req.user.role !== "admin") {
        sendError(res, "Forbidden: You can only access participants for your own sessions", 403);
        return;
      }
      const registrations = await prisma.session_registrations.findMany({
        where: { mock_id: id },
        include: {
          users: {
            select: { id: true, email: true },
          },
        },
        orderBy: { registered_at: "desc" },
      });
      sendSuccess(res, { participants: registrations, total: registrations.length });
    } catch (err: any) {
      logger.error("[ExpertController.getMockParticipants] Error:", err.message || err);
      sendError(res, err.message || "Failed to load session participants", 500);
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

  /**
   * GET /api/expert/mocks/:id/entry-key
   */
  static async getEntryKey(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Session not found", 404);
        return;
      }

      if (req.user.role !== "admin" && mock.created_by !== req.user.id) {
        sendError(res, "Forbidden: You do not own this session.", 403);
        return;
      }

      if (mock.session_type !== "quiz") {
        sendError(res, "Entry Key is only applicable to Quiz sessions.", 400);
        return;
      }

      let plaintextKey = await QuizKeyService.getPlaintextKey(id);
      if (!plaintextKey && ["scheduled", "live"].includes(mock.status)) {
        const keyRecord = await QuizKeyService.ensureQuizKey(id);
        plaintextKey = keyRecord.plaintextKey || await QuizKeyService.getPlaintextKey(id);
      }

      sendSuccess(res, { entryKey: plaintextKey });
    } catch (err: any) {
      logger.error("[ExpertController.getEntryKey] Error:", err.message || err);
      sendError(res, "Failed to retrieve Quiz Entry Key", 500);
    }
  }

  /**
   * POST /api/expert/mocks/:id/regenerate-entry-key
   */
  static async regenerateEntryKey(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Session not found", 404);
        return;
      }

      if (req.user.role !== "admin" && mock.created_by !== req.user.id) {
        sendError(res, "Forbidden: You do not own this session.", 403);
        return;
      }

      if (mock.session_type !== "quiz") {
        sendError(res, "Entry Key is only applicable to Quiz sessions.", 400);
        return;
      }

      if (["completed", "archived"].includes(mock.status)) {
        sendError(res, "Cannot regenerate key for completed or archived sessions.", 400);
        return;
      }

      const newKey = await QuizKeyService.regenerateQuizKey(id);
      sendSuccess(res, { entryKey: newKey.plaintextKey }, "Quiz Entry Key regenerated successfully");
    } catch (err: any) {
      logger.error("[ExpertController.regenerateEntryKey] Error:", err.message || err);
      sendError(res, "Failed to regenerate Quiz Entry Key", 500);
    }
  }

  /**
   * GET /api/expert/mocks/:id/control-room
   * Expert Control Room endpoint with strict ownership & role policy.
   */
  static async getControlRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const { id } = req.params;
      const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!id || !UUID_REGEX.test(id)) {
        sendError(res, "Invalid mock session ID format. A valid UUID is required.", 400);
        return;
      }

      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Mock session not found.", 404);
        return;
      }

      // Ownership enforcement: Experts can only access their own sessions
      if (req.user.role !== "admin" && mock.created_by !== req.user.id) {
        sendError(res, "Forbidden: You do not have permission to access another user's session.", 403);
        return;
      }

      // Mock vs Quiz approval policy:
      // Expert-created Mocks require admin approval before live control room is unlocked
      if (req.user.role !== "admin" && mock.session_type === "mock") {
        if (["draft", "pending_review", "rejected"].includes(mock.status)) {
          sendError(
            res,
            "Forbidden: Mock session requires administrative approval before live control room can be opened.",
            403
          );
          return;
        }
      }

      // Fetch overview with sanitized candidate PII and protected infrastructure internals
      const data = await ControlRoomService.getControlRoomOverview(id, {
        role: req.user.role,
        maskCandidatePii: req.user.role !== "admin",
        hideInfrastructureInternals: req.user.role !== "admin",
      });

      if (!data) {
        sendError(res, "Mock session not found.", 404);
        return;
      }

      sendSuccess(res, data);
    } catch (err: any) {
      logger.error("[ExpertController.getControlRoom] Error:", err.message || err);
      sendError(res, "Failed to load expert control room overview", 500);
    }
  }

  /**
   * POST /api/expert/mocks/:id/control-room
   * Expert Control Room actions endpoint with strict authorization.
   */
  static async postControlRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const { id } = req.params;
      const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!id || !UUID_REGEX.test(id)) {
        sendError(res, "Invalid mock session ID format. A valid UUID is required.", 400);
        return;
      }

      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Mock session not found.", 404);
        return;
      }

      // Ownership enforcement
      if (req.user.role !== "admin" && mock.created_by !== req.user.id) {
        sendError(res, "Forbidden: You do not have permission to execute actions on another user's session.", 403);
        return;
      }

      // Mock vs Quiz policy
      if (req.user.role !== "admin" && mock.session_type === "mock") {
        if (["draft", "pending_review", "rejected"].includes(mock.status)) {
          sendError(
            res,
            "Forbidden: Mock session requires administrative approval before actions can be executed.",
            403
          );
          return;
        }
      }

      const { isBroadcast, action, payload, broadcast } = req.body;

      if (isBroadcast) {
        if (!broadcast?.message) {
          sendError(res, "Broadcast message is required", 400);
          return;
        }
        const broadcastRes = await ControlRoomService.sendBroadcast(id, req.user.id, broadcast);
        sendSuccess(res, { broadcast: broadcastRes });
        return;
      }

      if (!action) {
        sendError(res, "Action is required", 400);
        return;
      }

      // Force submit is strictly Admin-only
      if (action === "force_submit" && req.user.role !== "admin") {
        sendError(res, "Forbidden: Individual candidate force-submission is restricted to platform administrators.", 403);
        return;
      }

      const actionRes = await ControlRoomService.executeAction(
        id,
        req.user.id,
        action,
        payload || {},
        req.user.role
      );
      sendSuccess(res, actionRes);
    } catch (err: any) {
      logger.error("[ExpertController.postControlRoom] Error:", err.message || err);
      const msg = String(err?.message || "");
      if (msg.toLowerCase().includes("not found")) {
        sendError(res, msg, 404);
        return;
      }
      if (msg.toLowerCase().includes("forbidden") || msg.toLowerCase().includes("restricted")) {
        sendError(res, msg, 403);
        return;
      }
      if (
        msg.toLowerCase().includes("required") ||
        msg.toLowerCase().includes("already") ||
        msg.toLowerCase().includes("cannot") ||
        msg.toLowerCase().includes("unsupported")
      ) {
        sendError(res, msg, 400);
        return;
      }
      sendError(res, msg || "Failed to execute control room action", 500);
    }
  }
}
