import { Response } from "express";
import { getAdminClient } from "../config/supabase";
import { prisma } from "../config/prisma";
import { query } from "../config/db";
import { MockService } from "../services/mock.service";
import { ReservationService } from "../services/reservation.service";
import { QuizKeyService } from "../services/quiz-key.service";
import { ControlRoomService } from "../services/control-room.service";
import { MockAnalyticsService } from "../services/mock-analytics.service";
import { SchoolService } from "../services/school.service";
import { CouponService } from "../services/coupon.service";
import { SubscriptionService } from "../services/subscription.service";
import { AdminUsersService } from "../services/admin-users.service";
import { GuardianVerificationService } from "../services/guardian-verification.service";
import { SessionService } from "../services/session.service";
import { StorageService } from "../services/storage.service";
import { r2Client, R2_BUCKET } from "../config/r2";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import { DateRangeValidationError } from "../utils/dateRange";

export class AdminController {
  // ── Mocks & Sessions Management ──

  static async getSessionSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const date_range = (req.query.date_range as string) || undefined;
      const start_date = (req.query.start_date as string) || undefined;
      const end_date = (req.query.end_date as string) || undefined;

      const result = await MockService.getSessionDashboardSummary(
        {
          userId: req.user.id,
          role: req.user.role,
        },
        {
          date_range,
          start_date,
          end_date,
        }
      );
      sendSuccess(res, result.summary);
    } catch (err: any) {
      if (err instanceof DateRangeValidationError) {
        sendError(res, err.message, 400);
        return;
      }
      logger.error("[AdminController.getSessionSummary] Error:", err.message || err);
      sendError(res, err.message || "Failed to load session summary", 500);
    }
  }

  static async getMocks(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const status = (req.query.status as string) || "all";
      const session_type = (req.query.session_type as string) || "all";
      const search = (req.query.search as string) || "";
      const class_id = (req.query.class_id as string) || undefined;
      const subject_id = (req.query.subject_id as string) || undefined;
      const exam_category_id = (req.query.exam_category_id as string) || undefined;
      const target_role = (req.query.target_role as string) || undefined;
      const creator_role = (req.query.creator_role as string) || undefined;
      const created_by = (req.query.created_by as string) || undefined;
      const creator_scope = (req.query.creator_scope as string) || undefined;
      const date = (req.query.date as string) || undefined;
      const date_range = (req.query.date_range as string) || undefined;
      const start_date = (req.query.start_date as string) || undefined;
      const end_date = (req.query.end_date as string) || undefined;
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);

      const result = await MockService.getMocksList({
        role: "admin",
        userId: req.user!.id,
        session_type,
        status,
        search,
        class_id,
        subject_id,
        exam_category_id,
        target_role,
        creator_role,
        created_by,
        creator_scope,
        date,
        date_range,
        start_date,
        end_date,
        page,
        limit,
      });
      sendSuccess(res, result);
    } catch (err: any) {
      if (err instanceof DateRangeValidationError) {
        sendError(res, err.message, 400);
        return;
      }
      logger.error("[AdminController.getMocks] Error:", err.message || err);
      sendError(res, err.message || "Failed to load mocks", 500);
    }
  }

  static async getSessionCreators(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const creators = await MockService.getSessionCreators();
      sendSuccess(res, { creators });
    } catch (err: any) {
      logger.error("[AdminController.getSessionCreators] Error:", err.message || err);
      sendError(res, err.message || "Failed to load creators", 500);
    }
  }

  static async saveDraftSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const mock = await MockService.saveDraftSession({
        ...req.body,
        userId: req.user!.id,
        role: "admin",
      });
      sendSuccess(res, { mock }, "Draft session saved successfully");
    } catch (err: any) {
      logger.error("[AdminController.saveDraftSession] Error:", err.message || err);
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

  static async reserveSessionQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const questionIds = Array.isArray(req.body?.question_ids)
        ? req.body.question_ids
        : req.body?.question_id
          ? [req.body.question_id]
          : [];
      const result = await ReservationService.reserveQuestionsForSession({
        sessionId: id,
        questionIds,
        userId: req.user!.id,
        role: "admin",
      });
      sendSuccess(res, result, "Questions reserved for session");
    } catch (err: any) {
      logger.error("[AdminController.reserveSessionQuestions] Error:", err.message || err);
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

  static async releaseSessionQuestion(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id, questionId } = req.params;
      const result = await ReservationService.removeQuestionFromSession({
        sessionId: id,
        questionId,
        userId: req.user!.id,
        role: "admin",
      });
      sendSuccess(res, result, "Question removed and unlocked");
    } catch (err: any) {
      logger.error("[AdminController.releaseSessionQuestion] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to remove question", status);
    }
  }

  static async reorderSessionQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const orderedIds = Array.isArray(req.body?.question_ids) ? req.body.question_ids : [];
      const result = await ReservationService.reorderSessionQuestions({
        sessionId: id,
        orderedQuestionIds: orderedIds,
        userId: req.user!.id,
        role: "admin",
      });
      sendSuccess(res, result, "Questions reordered");
    } catch (err: any) {
      logger.error("[AdminController.reorderSessionQuestions] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to reorder questions", status);
    }
  }

  static async discardDraftSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await MockService.discardDraftSession(id, req.user!.id, "admin");
      sendSuccess(res, { success: true }, "Draft discarded and questions unlocked");
    } catch (err: any) {
      logger.error("[AdminController.discardDraftSession] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to discard draft", status);
    }
  }

  static async heartbeatSessionQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await ReservationService.renewSessionReservationLease({
        sessionId: id,
        userId: req.user!.id,
        role: "admin",
      });
      sendSuccess(res, result, "Session question reservation lease renewed");
    } catch (err: any) {
      logger.error("[AdminController.heartbeatSessionQuestions] Error:", err.message || err);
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

  static async createMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const body = req.body;
      if (!body.title) {
        sendError(res, "Title is required", 400);
        return;
      }
      const mock = await MockService.createMock({
        ...body,
        created_by: req.user!.id,
        owner_role: "admin",
      });
      sendSuccess(res, { mock }, "Mock created successfully");
    } catch (err: any) {
      logger.error("[AdminController.createMock] Error:", err.message || err);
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

  static async getMockById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Mock not found", 404);
        return;
      }
      sendSuccess(res, { mock });
    } catch (err: any) {
      logger.error("[AdminController.getMockById] Error:", err.message || err);
      sendError(res, err.message || "Failed to load mock", 500);
    }
  }

  static async updateMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updated = await MockService.updateMock(id, {
        ...req.body,
        updated_by: req.user!.id,
        user_role: "admin",
      });
      sendSuccess(res, { mock: updated }, "Session updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateMock] Error:", err.message || err);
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

  static async deleteMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await MockService.deleteMock(id, req.user!.id, "admin");
      sendSuccess(res, { success: true }, "Session deleted successfully");
    } catch (err: any) {
      logger.error("[AdminController.deleteMock] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to delete session", status);
    }
  }

  static async getControlRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!id || !UUID_REGEX.test(id)) {
        sendError(res, "Invalid mock session ID format. A valid UUID is required.", 400);
        return;
      }

      const data = await ControlRoomService.getControlRoomOverview(id);
      if (!data) {
        sendError(res, "Mock session not found.", 404);
        return;
      }

      sendSuccess(res, data);
    } catch (err: any) {
      logger.error("[AdminController.getControlRoom] Error:", err.message || err);
      sendError(res, "Failed to load control room overview", 500);
    }
  }

  static async postControlRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!id || !UUID_REGEX.test(id)) {
        sendError(res, "Invalid mock session ID format. A valid UUID is required.", 400);
        return;
      }

      const { isBroadcast, action, payload, broadcast } = req.body;

      if (isBroadcast) {
        if (!broadcast?.message) {
          sendError(res, "Broadcast message is required", 400);
          return;
        }
        const broadcastRes = await ControlRoomService.sendBroadcast(id, req.user!.id, broadcast);
        sendSuccess(res, { broadcast: broadcastRes });
        return;
      }

      if (!action) {
        sendError(res, "Action is required", 400);
        return;
      }

      const actionRes = await ControlRoomService.executeAction(
        id,
        req.user!.id,
        action,
        payload || {},
        req.user?.role || "admin"
      );
      sendSuccess(res, actionRes);
    } catch (err: any) {
      logger.error("[AdminController.postControlRoom] Error:", err.message || err);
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
      sendError(res, msg || "Control room action failed", 500);
    }
  }

  static async getMockAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const data = await MockAnalyticsService.getMockAnalytics(id, {
        role: "admin",
        maskCandidatePii: false,
      });
      sendSuccess(res, data);
    } catch (err: any) {
      logger.error("[AdminController.getMockAnalytics] Error:", err.message || err);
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

  static async getEntryKey(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Session not found", 404);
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
      logger.error("[AdminController.getEntryKey] Error:", err.message || err);
      sendError(res, "Failed to retrieve Quiz Entry Key", 500);
    }
  }

  static async regenerateEntryKey(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Session not found", 404);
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
      logger.error("[AdminController.regenerateEntryKey] Error:", err.message || err);
      sendError(res, "Failed to regenerate Quiz Entry Key", 500);
    }
  }

  static async handleMockApproval(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = req.body.id || req.body.mock_id;
      const { action, feedback } = req.body;
      if (!id || !action) {
        sendError(res, "Mock ID and action (approve/reject) are required", 400);
        return;
      }

      if (action === "approve") {
        const result = await MockService.approveMock(id, req.user!.id);
        sendSuccess(res, result, "Mock approved successfully");
      } else if (action === "reject") {
        if (!feedback?.reason) {
          sendError(res, "Rejection reason is required", 400);
          return;
        }
        const result = await MockService.rejectMock(id, req.user!.id, feedback);
        sendSuccess(res, result, "Mock rejected successfully");
      } else {
        sendError(res, "Invalid action. Use approve or reject", 400);
      }
    } catch (err: any) {
      logger.error("[AdminController.handleMockApproval] Error:", err.message || err);
      const status =
        err.statusCode ||
        (err.message?.includes("Quiz sessions are direct-published") ||
          err.message?.includes("not in a reviewable status")
          ? 409
          : 500);
      sendError(res, err.message || "Approval action failed", status);
    }
  }

  static async getPendingApprovalsCount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const count = await MockService.getPendingApprovalsCount();
      sendSuccess(res, { pendingCount: count });
    } catch (err: any) {
      logger.error("[AdminController.getPendingApprovalsCount] Error:", err.message || err);
      sendError(res, err.message || "Failed to get pending approvals count", 500);
    }
  }

  // ── Questions ──

  static async getQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = (req.query.search as string) || "";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "20", 10);
      const from = (page - 1) * limit;

      const where: any = { is_active: true };
      if (search) {
        where.OR = [
          { statement: { contains: search, mode: "insensitive" } },
          { question_code: { contains: search, mode: "insensitive" } },
        ];
      }

      const [questions, count] = await Promise.all([
        prisma.questions.findMany({
          where,
          include: {
            languages: { select: { id: true, name: true, code: true } },
            difficulties: { select: { id: true, name: true, code: true } },
            question_options: {
              select: {
                id: true,
                option_key: true,
                option_text: true,
                option_html: true,
                is_correct: true,
                sort_order: true,
              },
              orderBy: { sort_order: "asc" },
            },
          },
          orderBy: { created_at: "desc" },
          skip: from,
          take: limit,
        }),
        prisma.questions.count({ where }),
      ]);

      const formattedQuestions = questions.map((q) => ({
        id: q.id,
        question_code: q.question_code,
        statement: q.statement,
        statement_html: q.statement_html,
        explanation: q.explanation,
        question_type: q.question_type,
        marks: Number(q.marks),
        negative_marks: Number(q.negative_marks),
        status: q.status,
        created_at: q.created_at,
        created_by: q.created_by,
        language: q.languages,
        difficulty: q.difficulties,
        options: q.question_options,
      }));

      sendSuccess(res, {
        questions: formattedQuestions,
        total: count || 0,
        page,
        limit,
        totalPages: Math.ceil((count || 0) / limit),
      });
    } catch (err: any) {
      logger.error("[AdminController.getQuestions] Error:", err.message || err);
      sendError(res, err.message || "Failed to load questions", 500);
    }
  }

  // ── Schools Content ──

  static async getSchools(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = (req.query.search as string) || "";
      const district = (req.query.district as string) || "all";
      const block = (req.query.block as string) || "all";
      const management = (req.query.management as string) || "all";
      const category = (req.query.category as string) || "all";
      const status = (req.query.status as string) || "all";
      const pin_code = (req.query.pin_code as string) || "";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);
      const sortBy = (req.query.sortBy as string) || "name";
      const sortOrder = ((req.query.sortOrder as string) || "ASC").toUpperCase() === "DESC" ? "DESC" : "ASC";

      const result = await SchoolService.getSchoolsList({
        search,
        district,
        block,
        management,
        category,
        status,
        pin_code,
        page,
        limit,
        sortBy,
        sortOrder,
      });
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminController.getSchools] Error:", err.message || err);
      sendError(res, err.message || "Failed to load schools", 500);
    }
  }

  static async getSchoolDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const school = await SchoolService.getSchoolDetails(id);
      sendSuccess(res, { school });
    } catch (err: any) {
      logger.error("[AdminController.getSchoolDetails] Error:", err.message || err);
      sendError(res, err.message || "Failed to load school details", 500);
    }
  }

  static async createSchool(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const school = await SchoolService.createSchool(req.user!.id, req.body);
      sendSuccess(res, { school }, "School created successfully");
    } catch (err: any) {
      logger.error("[AdminController.createSchool] Error:", err.message || err);
      sendError(res, err.message || "Failed to create school", 500);
    }
  }

  static async updateSchool(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const school = await SchoolService.updateSchool(req.user!.id, id, req.body);
      sendSuccess(res, { school }, "School updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateSchool] Error:", err.message || err);
      sendError(res, err.message || "Failed to update school", 500);
    }
  }

  static async getSchoolMetadata(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const metadata = await SchoolService.getDistinctMetadata();
      sendSuccess(res, metadata);
    } catch (err: any) {
      logger.error("[AdminController.getSchoolMetadata] Error:", err.message || err);
      sendError(res, err.message || "Failed to load school metadata", 500);
    }
  }

  static async getSchoolBlocks(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const district = (req.query.district as string) || "";
      const blocks = await SchoolService.getDistinctBlocks(district);
      sendSuccess(res, { blocks });
    } catch (err: any) {
      logger.error("[AdminController.getSchoolBlocks] Error:", err.message || err);
      sendError(res, err.message || "Failed to load school blocks", 500);
    }
  }

  // ── Coupons ──

  static async generateCouponCode(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { prefix, length } = req.body || {};
      const code = await CouponService.generateUniqueCouponCode({ prefix, length });
      sendSuccess(res, { code }, "Unique coupon code generated successfully");
    } catch (err: any) {
      logger.error("[AdminController.generateCouponCode] Error:", err.message || err);
      const statusCode = err.name === "CouponValidationError" ? 400 : 500;
      sendError(res, err.message || "Failed to generate coupon code", statusCode);
    }
  }

  static async getCoupons(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = (req.query.search as string) || "";
      const status = (req.query.status as string) || "all";
      const discountType = (req.query.discount_type as string) || "all";
      const visibility = (req.query.visibility as string) || undefined;
      const campaignName = (req.query.campaign_name as string) || undefined;
      const partnerAssignment = (req.query.partner_assignment as string) || undefined;
      const portalRole = (req.query.portal_role as string) || undefined;
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);

      const result = await CouponService.getCouponsList({
        search,
        status,
        discount_type: discountType,
        visibility,
        campaign_name: campaignName,
        partner_assignment: partnerAssignment,
        portal_role: portalRole,
        page,
        limit,
      });
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminController.getCoupons] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupons", 500);
    }
  }

  static async getCouponById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const coupon = await CouponService.getCouponById(id);
      sendSuccess(res, { coupon });
    } catch (err: any) {
      logger.error("[AdminController.getCouponById] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupon", 500);
    }
  }

  static async createCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const couponId = await CouponService.createCoupon(req.user!.id, req.body);
      const coupon = await CouponService.getCouponById(couponId);
      sendSuccess(res, { coupon, id: couponId }, "Coupon created successfully");
    } catch (err: any) {
      logger.error("[AdminController.createCoupon] Error:", err.message || err);
      const statusCode = err.name === "CouponValidationError" ? 400 : 500;
      sendError(res, err.message || "Failed to create coupon", statusCode);
    }
  }

  static async updateCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const coupon = await CouponService.updateCoupon(req.user!.id, id, req.body);
      sendSuccess(res, { coupon }, "Coupon updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateCoupon] Error:", err.message || err);
      const statusCode = err.name === "CouponHistoricalIntegrityError" ? 400 : 500;
      sendError(res, err.message || "Failed to update coupon", statusCode);
    }
  }

  static async deleteCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await CouponService.deleteCoupon(req.user!.id, id);
      sendSuccess(res, null, "Coupon deleted successfully");
    } catch (err: any) {
      logger.error("[AdminController.deleteCoupon] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete coupon", 500);
    }
  }

  static async getCouponOverview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const kpis = await CouponService.getCouponKPIs();
      sendSuccess(res, kpis);
    } catch (err: any) {
      logger.error("[AdminController.getCouponOverview] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupon KPIs", 500);
    }
  }

  static async getCouponAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const analytics = await CouponService.getCouponAnalytics();
      sendSuccess(res, analytics);
    } catch (err: any) {
      logger.error("[AdminController.getCouponAnalytics] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupon analytics", 500);
    }
  }

  static async getCouponMetadata(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const [plans, coupons] = await Promise.all([
        prisma.subscription_plans.findMany({
          where: { status: "active" as any },
          select: { id: true, name: true, code: true, price: true, duration_days: true },
          orderBy: { price: "asc" },
        }),
        prisma.coupons.findMany({
          where: { is_deleted: false, status: "active" as any },
          select: { id: true, code: true, starts_at: true, ends_at: true },
          orderBy: { code: "asc" },
        }),
      ]);

      sendSuccess(res, {
        plans: plans || [],
        coupons: coupons || [],
      });
    } catch (err: any) {
      logger.error("[AdminController.getCouponMetadata] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupon metadata", 500);
    }
  }

  // ── Subscriptions Overview & Operations ──

  static async getSubscriptionOverview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

      const [
        activePlansCount,
        totalSubscribers,
        activeSubscriptions,
        expiredSubscriptions,
        pendingRenewals,
        revData,
        auditLogs,
      ] = await Promise.all([
        prisma.subscription_plans.count({ where: { status: "active" } }),
        prisma.user_subscriptions.count(),
        prisma.user_subscriptions.count({ where: { status: "active" as any } }),
        prisma.user_subscriptions.count({ where: { status: "expired" as any } }),
        prisma.user_subscriptions.count({
          where: { status: { in: ["renewal_pending" as any, "grace_period" as any] } },
        }),
        prisma.payments.findMany({
          where: {
            status: { in: ["paid" as any, "authorized" as any] },
            created_at: { gte: thirtyDaysAgo },
          },
          select: { amount: true },
        }),
        prisma.subscription_audit_logs.findMany({
          select: { id: true, user_id: true, subscription_id: true, action: true, details: true, created_at: true },
          orderBy: { created_at: "desc" },
          take: 8,
        }),
      ]);

      const monthlyRevenue = revData.reduce((acc, row) => acc + Number(row.amount), 0);

      sendSuccess(res, {
        kpis: {
          activePlansCount: activePlansCount || 0,
          totalSubscribers: totalSubscribers || 0,
          activeSubscriptions: activeSubscriptions || 0,
          expiredSubscriptions: expiredSubscriptions || 0,
          pendingRenewals: pendingRenewals || 0,
          monthlyRevenue,
        },
        recentActivities: auditLogs || [],
      });
    } catch (err: any) {
      logger.error("[AdminController.getSubscriptionOverview] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscription overview", 500);
    }
  }

  static async getSubscriptionSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const settings = await SubscriptionService.getSettings();
      sendSuccess(res, settings);
    } catch (err: any) {
      logger.error("[AdminController.getSubscriptionSettings] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscription settings", 500);
    }
  }

  static async updateSubscriptionSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const updated = await SubscriptionService.updateSettings(req.body);
      sendSuccess(res, updated, "Settings updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateSubscriptionSettings] Error:", err.message || err);
      sendError(res, err.message || "Failed to update subscription settings", 500);
    }
  }

  static async getSubscriptionPlans(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const plans = await prisma.subscription_plans.findMany({
        orderBy: { display_order: "asc" },
      });
      sendSuccess(res, { plans: plans || [] });
    } catch (err: any) {
      logger.error("[AdminController.getSubscriptionPlans] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscription plans", 500);
    }
  }

  static async getSubscribers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);
      const status = (req.query.status as string) || "all";
      const from = (page - 1) * limit;

      const where: any = {};
      if (status !== "all") {
        where.status = status as any;
      }

      const [subscribers, count] = await Promise.all([
        prisma.user_subscriptions.findMany({
          where,
          include: {
            subscription_plans: { select: { name: true, price: true, currency: true } },
            users: {
              select: {
                id: true,
                email: true,
                user_profiles: { select: { display_name: true, first_name: true, last_name: true } },
              },
            },
          },
          orderBy: { created_at: "desc" },
          skip: from,
          take: limit,
        }),
        prisma.user_subscriptions.count({ where }),
      ]);

      const formattedSubscribers = subscribers.map((s) => ({
        id: s.id,
        user_id: s.user_id,
        plan_id: s.plan_id,
        status: s.status,
        starts_at: s.starts_at,
        ends_at: s.ends_at,
        auto_renew: s.auto_renew,
        created_at: s.created_at,
        plan: s.subscription_plans,
        user: { id: s.users.id, email: s.users.email },
        profile: s.users.user_profiles?.[0] || null,
      }));

      sendSuccess(res, {
        subscribers: formattedSubscribers,
        total: count || 0,
        page,
        limit,
        totalPages: Math.ceil((count || 0) / limit),
      });
    } catch (err: any) {
      logger.error("[AdminController.getSubscribers] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscribers", 500);
    }
  }

  static async suspendSubscriber(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { subscriptionId, reason = "Admin suspension" } = req.body;
      if (!subscriptionId) {
        sendError(res, "subscriptionId is required", 400);
        return;
      }

      const sub = await prisma.user_subscriptions.findUnique({
        where: { id: subscriptionId },
        select: { id: true, status: true, user_id: true },
      });

      if (!sub) {
        sendError(res, "Subscription not found", 404);
        return;
      }

      await prisma.user_subscriptions.update({
        where: { id: subscriptionId },
        data: {
          status: "suspended" as any,
          updated_at: new Date(),
        },
      });

      await prisma.subscription_audit_logs.create({
        data: {
          user_id: sub.user_id,
          subscription_id: subscriptionId,
          action: "SUSPENDED",
          details: JSON.stringify({ reason, suspended_by: req.user!.id }),
        },
      });

      sendSuccess(res, null, "Subscription suspended successfully");
    } catch (err: any) {
      logger.error("[AdminController.suspendSubscriber] Error:", err.message || err);
      sendError(res, err.message || "Failed to suspend subscription", 500);
    }
  }

  static async cancelSubscriber(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { subscriptionId, reason = "Admin action", cancelType = "immediate" } = req.body;
      if (!subscriptionId) {
        sendError(res, "subscriptionId is required", 400);
        return;
      }

      const sub = await prisma.user_subscriptions.findUnique({
        where: { id: subscriptionId },
      });

      if (!sub) {
        sendError(res, "Subscription not found", 404);
        return;
      }

      const cancellableStatuses = ["active", "grace_period", "renewal_pending", "suspended"];
      if (sub.status === "cancelled") {
        sendError(res, "Subscription is already cancelled", 400);
        return;
      }
      if (!cancellableStatuses.includes(sub.status)) {
        sendError(res, `Cannot cancel subscription with status '${sub.status}'`, 400);
        return;
      }

      const now = new Date();
      const newStatus = cancelType === "period_end" ? "cancel_at_period_end" : "cancelled";

      await prisma.user_subscriptions.update({
        where: { id: subscriptionId },
        data: {
          status: newStatus as any,
          auto_renew: false,
          cancelled_at: cancelType === "immediate" ? now : undefined,
          cancelled_reason: reason,
          updated_at: now,
        },
      });

      try {
        await prisma.razorpay_subscriptions.updateMany({
          where: { subscription_id: subscriptionId },
          data: {
            cancel_at_period_end: cancelType === "period_end",
            auto_renew_enabled: false,
            auto_renew_status: "cancelled",
            updated_at: now,
          },
        });
      } catch (_) { }

      await prisma.subscription_audit_logs.create({
        data: {
          user_id: sub.user_id,
          admin_user_id: req.user!.id,
          subscription_id: subscriptionId,
          action: "admin_cancel",
          previous_state: { status: sub.status, ends_at: sub.ends_at },
          new_state: { status: newStatus, cancelled_at: now.toISOString(), reason },
          details: `Subscription ${cancelType === "period_end" ? "scheduled for cancellation at period end" : "immediately cancelled"} by Admin (${req.user!.id}). Reason: ${reason}`,
        },
      });

      sendSuccess(res, {
        cancelType,
        newStatus,
        message: cancelType === "period_end"
          ? "Subscription will be cancelled at the end of the billing period."
          : "Subscription cancelled immediately.",
      });
    } catch (err: any) {
      logger.error("[AdminController.cancelSubscriber] Error:", err.message || err);
      sendError(res, err.message || "Failed to cancel subscription", 500);
    }
  }

  static async extendSubscriber(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const EXTENSION_DAYS_MAP: Record<string, number> = {
        "1m": 30,
        "3m": 90,
        "6m": 183,
        "12m": 365,
      };

      const { subscriptionId, extensionType, days: legacyDays, reason = "Admin extension" } = req.body;
      if (!subscriptionId) {
        sendError(res, "subscriptionId is required", 400);
        return;
      }

      let daysToAdd = 0;
      if (extensionType && EXTENSION_DAYS_MAP[extensionType]) {
        daysToAdd = EXTENSION_DAYS_MAP[extensionType];
      } else if (typeof legacyDays === "number" && legacyDays > 0) {
        daysToAdd = legacyDays;
      } else {
        sendError(res, "Provide extensionType (1m/3m/6m/12m) or positive days", 400);
        return;
      }

      const sub = await prisma.user_subscriptions.findUnique({
        where: { id: subscriptionId },
      });

      if (!sub) {
        sendError(res, "Subscription not found", 404);
        return;
      }

      const currentEndsAt = new Date(sub.ends_at);
      const baseDate = currentEndsAt > new Date() ? currentEndsAt : new Date();
      const newEndsAt = new Date(baseDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000);

      await prisma.user_subscriptions.update({
        where: { id: subscriptionId },
        data: {
          ends_at: newEndsAt,
          status: "active" as any,
          updated_at: new Date(),
        },
      });

      await prisma.subscription_audit_logs.create({
        data: {
          user_id: sub.user_id,
          admin_user_id: req.user!.id,
          subscription_id: subscriptionId,
          action: "admin_extend",
          previous_state: { ends_at: sub.ends_at, status: sub.status },
          new_state: { ends_at: newEndsAt.toISOString(), daysAdded: daysToAdd, reason },
          details: `Subscription extended by ${daysToAdd} days by Admin (${req.user!.id}). Reason: ${reason}`,
        },
      });

      sendSuccess(res, {
        newEndsAt: newEndsAt.toISOString(),
        daysAdded: daysToAdd,
      }, "Subscription extended successfully");
    } catch (err: any) {
      logger.error("[AdminController.extendSubscriber] Error:", err.message || err);
      sendError(res, err.message || "Failed to extend subscription", 500);
    }
  }

  static async reactivateSubscriber(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { subscriptionId, reason = "Admin reactivation" } = req.body;
      if (!subscriptionId) {
        sendError(res, "subscriptionId is required", 400);
        return;
      }

      const sub = await prisma.user_subscriptions.findUnique({
        where: { id: subscriptionId },
      });

      if (!sub) {
        sendError(res, "Subscription not found", 404);
        return;
      }

      if (sub.status !== "suspended") {
        sendError(res, `Cannot reactivate subscription with status '${sub.status}'`, 400);
        return;
      }

      const now = new Date();
      let newEndsAt = new Date(sub.ends_at);
      if (newEndsAt <= now) {
        newEndsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      }

      await prisma.user_subscriptions.update({
        where: { id: subscriptionId },
        data: {
          status: "active" as any,
          ends_at: newEndsAt,
          updated_at: now,
        },
      });

      await prisma.subscription_audit_logs.create({
        data: {
          user_id: sub.user_id,
          admin_user_id: req.user!.id,
          subscription_id: subscriptionId,
          action: "admin_reactivate",
          previous_state: { status: sub.status, ends_at: sub.ends_at },
          new_state: { status: "active", ends_at: newEndsAt.toISOString(), reason },
          details: `Subscription reactivated by Admin (${req.user!.id}). Reason: ${reason}`,
        },
      });

      sendSuccess(res, {
        status: "active",
        endsAt: newEndsAt.toISOString(),
      }, "Subscription reactivated successfully");
    } catch (err: any) {
      logger.error("[AdminController.reactivateSubscriber] Error:", err.message || err);
      sendError(res, err.message || "Failed to reactivate subscription", 500);
    }
  }

  static async getBilling(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const limit = Math.min(500, Math.max(1, parseInt(String(req.query.limit || "250"), 10) || 250));
      const invoices = await prisma.billing_invoices.findMany({
        orderBy: { invoice_date: "desc" },
        take: limit,
      });

      const userIds = Array.from(new Set(invoices.map((i) => i.user_id)));
      const users = await prisma.public_users.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          email: true,
          user_profiles: {
            select: { display_name: true, first_name: true, last_name: true },
          },
        },
      });

      const userMap = new Map(
        users.map((u) => {
          const prof = u.user_profiles?.[0];
          const name = prof?.display_name || `${prof?.first_name || ""} ${prof?.last_name || ""}`.trim() || "User";
          return [u.id, { full_name: name, email: u.email }];
        })
      );

      const formattedInvoices = invoices.map((inv) => {
        const u = userMap.get(inv.user_id) || { full_name: "Unknown User", email: "unknown@user.com" };
        return {
          id: inv.id,
          invoice_id: inv.invoice_id,
          full_name: u.full_name,
          email: u.email,
          plan_name: inv.plan_name,
          amount: Number(inv.amount),
          gst: Number(inv.gst),
          discount: Number(inv.discount || 0),
          final_amount: Number(inv.final_amount ?? inv.amount),
          status: inv.status,
          invoice_date: inv.invoice_date,
        };
      });

      sendSuccess(res, formattedInvoices);
    } catch (err: any) {
      logger.error("[AdminController.getBilling] Error:", err.message || err);
      sendError(res, err.message || "Failed to load billing invoices", 500);
    }
  }

  static async refundBillingInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { invoiceId, reason, amount } = req.body;
      if (!invoiceId) {
        sendError(res, "invoiceId is required", 400);
        return;
      }

      const result = await SubscriptionService.processRefund(req.user!.id, {
        invoiceId,
        amount: amount ? Number(amount) : undefined,
        reason: reason || "Admin refund request",
      });

      sendSuccess(res, result, result.message);
    } catch (err: any) {
      logger.error("[AdminController.refundBillingInvoice] Error:", err.message || err);
      sendError(res, err.message || "Failed to process refund", 400);
    }
  }

  static async processRefund(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { paymentId, invoiceId, refundRequestId, amount, reason } = req.body;
      if (!paymentId && !invoiceId && !refundRequestId) {
        sendError(res, "paymentId, invoiceId, or refundRequestId is required", 400);
        return;
      }

      const result = await SubscriptionService.processRefund(req.user!.id, {
        paymentId,
        invoiceId,
        refundRequestId,
        amount: amount ? Number(amount) : undefined,
        reason: reason || "Admin refund request",
      });

      sendSuccess(res, result, result.message);
    } catch (err: any) {
      logger.error("[AdminController.processRefund] Error:", err.message || err);
      sendError(res, err.message || "Failed to process refund", 400);
    }
  }

  static async getRefunds(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "20", 10);
      const status = (req.query.status as string) || "all";
      const from = (page - 1) * limit;

      const where: any = {};
      if (status !== "all") {
        where.status = status;
      }

      const [refunds, total] = await Promise.all([
        prisma.payment_refunds.findMany({
          where,
          include: {
            payments: {
              include: {
                users: {
                  select: { id: true, email: true },
                },
              },
            },
            users: {
              select: { id: true, email: true },
            },
          },
          orderBy: { created_at: "desc" },
          skip: from,
          take: limit,
        }),
        prisma.payment_refunds.count({ where }),
      ]);

      sendSuccess(res, {
        refunds,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      });
    } catch (err: any) {
      logger.error("[AdminController.getRefunds] Error:", err.message || err);
      sendError(res, err.message || "Failed to load refunds", 500);
    }
  }

  static async getPayments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const limit = Math.min(500, Math.max(1, parseInt(String(req.query.limit || "250"), 10) || 250));
      const payments = await prisma.payments.findMany({
        include: {
          billing_invoices: {
            select: {
              id: true,
              invoice_id: true,
            },
          },
          user_subscriptions: {
            select: {
              plan_id: true,
              duration_type: true,
              subscription_plans: { select: { name: true } },
            },
          },
        },
        orderBy: { created_at: "desc" },
        take: limit,
      });

      const userIds = Array.from(new Set(payments.map((p) => p.user_id)));
      const users = await prisma.public_users.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          email: true,
          user_profiles: {
            select: { display_name: true, first_name: true, last_name: true },
          },
        },
      });

      const userMap = new Map(
        users.map((u) => {
          const prof = u.user_profiles?.[0];
          const name = prof?.display_name || `${prof?.first_name || ""} ${prof?.last_name || ""}`.trim() || "User";
          return [u.id, { full_name: name, email: u.email }];
        })
      );

      const formattedPayments = payments.map((p) => {
        const u = userMap.get(p.user_id) || { full_name: "Unknown User", email: "unknown@user.com" };
        const sub = p.user_subscriptions;
        const planName = sub?.subscription_plans?.name || "Manual Adjustment";
        const durationType = sub?.duration_type || "N/A";

        return {
          id: p.id,
          transaction_id: p.gateway_payment_id || `trx_${p.id.slice(0, 8).toUpperCase()}`,
          invoice_record_id: p.billing_invoices?.id || null,
          invoice_id: p.billing_invoices?.invoice_id || "None",
          full_name: u.full_name,
          email: u.email,
          plan_name: planName,
          duration_type: durationType,
          amount: Number(p.amount),
          gateway: p.gateway,
          status: p.status,
          created_at: p.created_at,
        };
      });

      sendSuccess(res, formattedPayments);
    } catch (err: any) {
      logger.error("[AdminController.getPayments] Error:", err.message || err);
      sendError(res, err.message || "Failed to load payments", 500);
    }
  }

  // ── Taxonomy Options & Uploads ──

  static async getTaxonomyOptions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const [languages, difficulties, classes, subjects, exams, categories] = await Promise.all([
        prisma.languages.findMany({
          where: { status: "active" as any },
          select: { id: true, name: true, code: true },
          orderBy: { name: "asc" },
        }),
        prisma.difficulties.findMany({
          select: { id: true, name: true, code: true },
          orderBy: { weight: "asc" },
        }),
        prisma.classes.findMany({
          where: { status: "active" as any },
          select: { id: true, name: true, code: true },
          orderBy: { sort_order: "asc" },
        }),
        prisma.subjects.findMany({
          where: { status: "active" as any },
          select: { id: true, name: true, code: true },
          orderBy: { name: "asc" },
        }),
        prisma.exams.findMany({
          where: { status: "active" as any },
          select: { id: true, name: true, code: true, exam_type: true },
          orderBy: { name: "asc" },
        }),
        prisma.exam_categories.findMany({
          where: { status: "active" as any },
          select: { id: true, exam_id: true, name: true, code: true },
          orderBy: { name: "asc" },
        }),
      ]);

      sendSuccess(res, {
        languages: languages || [],
        difficulties: difficulties || [],
        classes: classes || [],
        subjects: subjects || [],
        exams: exams || [],
        categories: categories || [],
      });
    } catch (err: any) {
      logger.error("[AdminController.getTaxonomyOptions] Error:", err.message || err);
      sendError(res, err.message || "Failed to load taxonomy options", 500);
    }
  }

  static async uploadMockMedia(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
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
        userId: req.user!.id,
        role: req.user!.role,
      });
      sendSuccess(res, result, "Media uploaded successfully to Cloudflare R2");
    } catch (err: any) {
      logger.error("[AdminController.uploadMockMedia] Error:", err.message || err);
      const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
      sendError(res, err.message || "Failed to upload session media", status);
    }
  }

  static async uploadMedia(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { base64Data, fileName, mimeType } = req.body;

      if (!base64Data || !fileName) {
        sendError(res, "base64Data and fileName are required", 400);
        return;
      }

      const fileExt = fileName.split(".").pop() || "png";
      const buffer = Buffer.from(base64Data, "base64");
      const storageKey = StorageService.generateStorageKey("general", `.${fileExt}`);

      if (StorageService.isConfigured()) {
        const putCmd = new PutObjectCommand({
          Bucket: R2_BUCKET,
          Key: storageKey,
          Body: buffer,
          ContentType: mimeType || "image/png",
        });
        await r2Client.send(putCmd);

        const downloadInfo = await StorageService.generateDownloadUrl({ key: storageKey });

        const media = await prisma.question_media.create({
          data: {
            media_type: "image",
            storage_key: storageKey,
            public_url: downloadInfo.downloadUrl,
            mime_type: mimeType || "image/png",
            file_size: BigInt(buffer.length),
            created_by: req.user?.id || null,
          },
        });

        sendSuccess(res, {
          url: downloadInfo.downloadUrl,
          storageKey,
          id: media.id,
        }, "Media uploaded successfully to R2");
        return;
      }

      const adminClient = getAdminClient();
      const filePath = `questions/${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`;

      const { error } = await adminClient.storage
        .from("question-media")
        .upload(filePath, buffer, {
          contentType: mimeType || "image/png",
          upsert: true,
        });

      if (error) {
        sendError(res, error.message, 500);
        return;
      }

      const { data: publicUrlData } = adminClient.storage
        .from("question-media")
        .getPublicUrl(filePath);

      sendSuccess(res, {
        url: publicUrlData.publicUrl,
        storageKey: filePath,
      }, "Media uploaded successfully");
    } catch (err: any) {
      logger.error("[AdminController.uploadMedia] Error:", err.message || err);
      sendError(res, err.message || "Failed to upload media", 500);
    }
  }

  static async getDrivers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await query("SELECT * FROM public.system_settings;");
      sendSuccess(res, { data: result.rows });
    } catch (err: any) {
      logger.error("[AdminController.getDrivers] Error:", err.message || err);
      sendError(res, err.message || "Failed to load driver settings", 500);
    }
  }

  static async updateDriver(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { key, active, future } = req.body;
      if (!key || !active) {
        sendError(res, "key and active parameters are required", 400);
        return;
      }

      const payload = { active, future: future || [] };
      const sql = `
        INSERT INTO public.system_settings (key, value, is_public, updated_by, updated_at)
        VALUES ($1, $2, false, $3, NOW())
        ON CONFLICT (key) DO UPDATE
        SET value = EXCLUDED.value,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()
        RETURNING *;
      `;
      const result = await query(sql, [key, JSON.stringify(payload), req.user?.id || null]);
      sendSuccess(res, { setting: result.rows[0] }, "Driver configuration updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateDriver] Error:", err.message || err);
      sendError(res, err.message || "Failed to update driver configuration", 500);
    }
  }

  static async getDashboardSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user || req.user.role !== "admin") {
        sendError(res, "Access denied: Administrative privileges required.", 403);
        return;
      }

      // Query real PostgreSQL statistics via pg.Pool
      const usersRes = await query("SELECT count(*)::int as count FROM public.users");
      const studentsRes = await query(
        "SELECT count(DISTINCT ur.user_id)::int as count FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE r.code = $1",
        ["student"]
      );
      const expertsRes = await query(
        "SELECT count(DISTINCT ur.user_id)::int as count FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE r.code = $1",
        ["expert"]
      );
      const aspirantsRes = await query(
        "SELECT count(DISTINCT ur.user_id)::int as count FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE r.code = $1",
        ["aspirant"]
      );
      const adminsRes = await query(
        "SELECT count(DISTINCT ur.user_id)::int as count FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE r.code = $1",
        ["admin"]
      );
      const pendingApprovalsRes = await query(
        "SELECT count(*)::int as count FROM public.users WHERE account_status = $1",
        ["pending"]
      );
      const pendingExpertsRes = await query(
        "SELECT count(DISTINCT u.id)::int as count FROM public.users u JOIN public.user_roles ur ON u.id = ur.user_id JOIN public.roles r ON ur.role_id = r.id WHERE u.account_status = $1 AND r.code = $2",
        ["pending", "expert"]
      );
      const pendingAspirantsRes = await query(
        "SELECT count(DISTINCT u.id)::int as count FROM public.users u JOIN public.user_roles ur ON u.id = ur.user_id JOIN public.roles r ON ur.role_id = r.id WHERE u.account_status = $1 AND r.code = $2",
        ["pending", "aspirant"]
      );

      const questionsRes = await query(
        "SELECT count(*)::int as total, count(*) FILTER (WHERE status = $1)::int as approved, count(*) FILTER (WHERE status = $2)::int as pending, count(*) FILTER (WHERE status = $3)::int as draft, count(*) FILTER (WHERE status = $4)::int as rejected FROM public.questions",
        ["approved", "pending_review", "draft", "rejected"]
      );
      const mocksRes = await query(
        "SELECT count(*)::int as total, count(*) FILTER (WHERE status = $1)::int as live, count(*) FILTER (WHERE status = $2)::int as scheduled, count(*) FILTER (WHERE status = $3)::int as approved FROM public.mocks",
        ["live", "scheduled", "approved"]
      );
      const todaySessions = await query(
        "SELECT count(*)::int as count FROM public.test_sessions WHERE status IN ($1, $2) AND submitted_at >= CURRENT_DATE",
        ["submitted", "force_submitted"]
      );

      // Dynamic registration growth distribution based on window
      const windowParam = (req.query.window as string) || "7d";
      let intervalDays = 6;
      let dateFormat = "Dy";
      if (windowParam === "30d") {
        intervalDays = 29;
        dateFormat = "DD Mon";
      } else if (windowParam === "90d") {
        intervalDays = 89;
        dateFormat = "DD Mon";
      }

      const growthRes = await query(
        `
        WITH days AS (
          SELECT generate_series(
            date_trunc('day', NOW() - ($1 || ' days')::interval),
            date_trunc('day', NOW()),
            '1 day'::interval
          ) AS day
        )
        SELECT 
          to_char(d.day, $2) as name,
          count(DISTINCT u_exp.id)::int as "Experts",
          count(DISTINCT u_asp.id)::int as "Aspirants"
        FROM days d
        LEFT JOIN public.users u_exp ON date_trunc('day', u_exp.created_at) = d.day 
          AND EXISTS (
            SELECT 1 FROM public.user_roles ur 
            JOIN public.roles r ON ur.role_id = r.id 
            WHERE ur.user_id = u_exp.id AND r.code = 'expert'
          )
        LEFT JOIN public.users u_asp ON date_trunc('day', u_asp.created_at) = d.day 
          AND EXISTS (
            SELECT 1 FROM public.user_roles ur 
            JOIN public.roles r ON ur.role_id = r.id 
            WHERE ur.user_id = u_asp.id AND r.code = 'aspirant'
          )
        GROUP BY d.day
        ORDER BY d.day ASC;
      `,
        [intervalDays.toString(), dateFormat]
      );

      const stats = {
        totalUsers: usersRes.rows[0]?.count || 0,
        studentsCount: studentsRes.rows[0]?.count || 0,
        expertsCount: expertsRes.rows[0]?.count || 0,
        aspirantsCount: aspirantsRes.rows[0]?.count || 0,
        adminsCount: adminsRes.rows[0]?.count || 0,
        totalQuestions: questionsRes.rows[0]?.total || 0,
        pendingApprovals: pendingApprovalsRes.rows[0]?.count || 0,
        pendingExperts: pendingExpertsRes.rows[0]?.count || 0,
        pendingAspirants: pendingAspirantsRes.rows[0]?.count || 0,
        activeExams: mocksRes.rows[0]?.total || 0,
        approvedQuestions: questionsRes.rows[0]?.approved || 0,
        pendingQuestions: questionsRes.rows[0]?.pending || 0,
        draftQuestions: questionsRes.rows[0]?.draft || 0,
        rejectedQuestions: questionsRes.rows[0]?.rejected || 0,
        liveExams: mocksRes.rows[0]?.live || 0,
        scheduledExams: mocksRes.rows[0]?.scheduled || 0,
        pausedExams: 0,
        completedExamsToday: todaySessions.rows[0]?.count || 0,
      };

      sendSuccess(res, { stats, growthData: growthRes.rows }, "Admin dashboard summary loaded successfully");
    } catch (err: any) {
      logger.error("[AdminController.getDashboardSummary] Error:", err.message || err);
      sendError(res, "Failed to load admin dashboard summary", 500);
    }
  }

  static async approveUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user || req.user.role !== "admin") {
        sendError(res, "Access denied: Administrative privileges required.", 403);
        return;
      }

      const { id } = req.params;
      const { action } = req.body;
      if (!id || (action !== "approve" && action !== "reject")) {
        sendError(res, "Valid user ID and action ('approve' | 'reject') are required", 400);
        return;
      }

      const targetStatus = action === "approve" ? "approved" : "rejected";

      // Atomic update in PostgreSQL
      const updateRes = await query(
        `UPDATE public.users SET account_status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, email, account_status`,
        [targetStatus, id]
      );

      if (updateRes.rows.length === 0) {
        sendError(res, "User not found", 404);
        return;
      }

      // If user has an expert profile, update verification status too
      if (action === "approve") {
        await query(
          `UPDATE public.expert_profiles SET verification_status = 'verified', updated_at = NOW() WHERE user_id = $1`,
          [id]
        );
      } else {
        await query(
          `UPDATE public.expert_profiles SET verification_status = 'rejected', updated_at = NOW() WHERE user_id = $1`,
          [id]
        );
      }

      // Record audit log
      await query(
        `INSERT INTO public.audit_logs (actor_user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'user', $3, $4)`,
        [req.user.id, action === "approve" ? "APPROVE_USER" : "REJECT_USER", id, JSON.stringify({ targetStatus })]
      );

      sendSuccess(res, { user: updateRes.rows[0] }, `User application ${action}d successfully`);
    } catch (err: any) {
      logger.error("[AdminController.approveUser] Error:", err.message || err);
      sendError(res, "Failed to update user approval status", 500);
    }
  }

  // ── User Management ──

  static async getUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const role = (req.query.role as "student" | "aspirant" | "expert") || "student";
      const search = (req.query.search as string) || "";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);
      const sort = req.query.sort as string;
      const order = req.query.order as "asc" | "desc";

      const filters = {
        account_status: req.query.account_status as string,
        gender: req.query.gender as string,
        class_id: req.query.class_id as string,
        board_id: req.query.board_id as string,
        target_exam_id: req.query.target_exam_id as string,
        preparation_level: req.query.preparation_level as string,
        verification_status: req.query.verification_status as string,
      };

      const result = await AdminUsersService.getUsersList({
        role,
        search,
        page,
        limit,
        filters,
        sort,
        order,
      });

      sendSuccess(res, result, "Users loaded successfully");
    } catch (err: any) {
      logger.error("[AdminController.getUsers] Error:", err.message || err);
      sendError(res, err.message || "Failed to load users", 500);
    }
  }

  static async getUserStats(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stats = await AdminUsersService.getUserStats();
      sendSuccess(res, stats, "User statistics loaded successfully");
    } catch (err: any) {
      logger.error("[AdminController.getUserStats] Error:", err.message || err);
      sendError(res, err.message || "Failed to load user statistics", 500);
    }
  }

  static async getUserFilterOptions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const options = await AdminUsersService.getFilterOptions();
      sendSuccess(res, options, "Filter options loaded successfully");
    } catch (err: any) {
      logger.error("[AdminController.getUserFilterOptions] Error:", err.message || err);
      sendError(res, err.message || "Failed to load filter options", 500);
    }
  }

  static async getUserById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const user = await AdminUsersService.getUserById(id);
      if (!user) {
        sendError(res, "User not found", 404);
        return;
      }
      sendSuccess(res, { user }, "User profile retrieved successfully");
    } catch (err: any) {
      logger.error("[AdminController.getUserById] Error:", err.message || err);
      sendError(res, err.message || "Failed to get user", 500);
    }
  }

  static async getUserGuardianStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const status = await GuardianVerificationService.getWorkflowStatus(id);
      sendSuccess(res, status, "User guardian workflow status retrieved successfully.");
    } catch (err: any) {
      logger.error("[AdminController.getUserGuardianStatus] Error:", err.message || err);
      sendError(res, "Failed to retrieve user guardian status.", 500);
    }
  }

  static async createUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const body = req.body;
      if (!body.email) {
        sendError(res, "Email address is required", 400);
        return;
      }
      const result = await AdminUsersService.createUser(body, req.user?.id);
      sendSuccess(res, result, "User created successfully", 201);
    } catch (err: any) {
      logger.error("[AdminController.createUser] Error:", err.message || err);
      sendError(res, err.message || "Failed to create user", 400);
    }
  }

  static async updateUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await AdminUsersService.updateUser(id, req.body, req.user?.id);
      sendSuccess(res, { success: true }, "User updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateUser] Error:", err.message || err);
      sendError(res, err.message || "Failed to update user", 400);
    }
  }

  static async updateUserStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { status, reason } = req.body;
      if (!status) {
        sendError(res, "Status is required", 400);
        return;
      }
      await AdminUsersService.updateUserStatus(id, status, reason, req.user?.id);
      sendSuccess(res, { success: true }, `User status updated to ${status}`);
    } catch (err: any) {
      logger.error("[AdminController.updateUserStatus] Error:", err.message || err);
      sendError(res, err.message || "Failed to update user status", 400);
    }
  }

  static async deleteUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await AdminUsersService.deleteUser(id, req.user?.id);
      sendSuccess(res, { success: true }, "User successfully deleted");
    } catch (err: any) {
      logger.error("[AdminController.deleteUser] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete user", 400);
    }
  }

  static async getUserSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const user = await AdminUsersService.getUserById(id);
      if (!user) {
        sendError(res, "User not found", 404);
        return;
      }
      const includeHistorical = req.query.include_historical !== "false";
      const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

      const sessions = await SessionService.getUserSessions(id, undefined, {
        includeHistorical,
        limit,
      });

      const devices = sessions.filter((s) => s.status === "ACTIVE" && !s.isRevoked);

      sendSuccess(
        res,
        {
          userId: id,
          sessions,
          devices,
          loginHistory: sessions,
        },
        "User sessions retrieved successfully"
      );
    } catch (err: any) {
      logger.error("[AdminController.getUserSessions] Error:", err.message || err);
      sendError(res, err.message || "Failed to get user sessions", 500);
    }
  }

  static async revokeUserSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { sessionId } = req.body || {};
      const user = await AdminUsersService.getUserById(id);
      if (!user) {
        sendError(res, "User not found", 404);
        return;
      }

      if (sessionId) {
        await SessionService.revokeSession(sessionId, "ADMIN_REVOKED");
      } else {
        await SessionService.revokeAllUserSessions(id, "ADMIN_REVOKED");
      }

      sendSuccess(res, { success: true }, "User session(s) revoked successfully");
    } catch (err: any) {
      logger.error("[AdminController.revokeUserSessions] Error:", err.message || err);
      sendError(res, err.message || "Failed to revoke user sessions", 500);
    }
  }
}
