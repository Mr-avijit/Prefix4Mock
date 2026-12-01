import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { QuestionService } from "../services/question.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class QuestionController {
  static async getQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);
      let filters: any = undefined;
      if (req.query.filters) {
        try {
          filters = typeof req.query.filters === "string" ? JSON.parse(req.query.filters) : req.query.filters;
        } catch (_) { }
      } else {
        filters = {
          search: req.query.search as string,
          availability: req.query.availability as string,
          difficulty_id: req.query.difficulty_id as string,
          language_id: req.query.language_id as string,
          class_id: req.query.class_id as string,
          subject_id: req.query.subject_id as string,
          topic_id: req.query.topic_id as string,
          exam_id: req.query.exam_id as string,
          exam_category_id: req.query.exam_category_id as string,
          question_type: req.query.question_type as string,
          session_type: req.query.session_type as string,
          audience: req.query.audience as string,
          exclude_reserved: req.query.exclude_reserved as string,
          session_builder_id: req.query.session_builder_id as string,
          sort_by: req.query.sort_by as string,
          mine: req.query.mine as string,
        };
      }

      // Explicit query parameters always take precedence to ensure server-side isolation
      if (req.query.expert_only !== undefined) {
        if (!filters) filters = {};
        filters.expert_only = String(req.query.expert_only) === "true";
      }

      const result = await QuestionService.getQuestionsList(
        { userId: req.user.id, role: req.user.role },
        { page, limit, filters }
      );
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[QuestionController.getQuestions] Error:", err.message || err);
      sendError(res, err.message || "Failed to load questions", 500);
    }
  }

  static async getQuestionById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await QuestionService.getQuestionById(
        { userId: req.user.id, role: req.user.role },
        id
      );
      if (!result.success) {
        const statusCode =
          result.error?.includes("Forbidden") || result.error?.includes("isolated")
            ? 403
            : result.error?.includes("not found")
              ? 404
              : 400;
        sendError(res, result.error || "Failed to load question", statusCode);
        return;
      }
      sendSuccess(res, result.question);
    } catch (err: any) {
      logger.error("[QuestionController.getQuestionById] Error:", err.message || err);
      sendError(res, err.message || "Failed to load question", 500);
    }
  }

  static async getQuestionMetadata(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const metadata = await QuestionService.getQuestionMetadata();
      sendSuccess(res, metadata);
    } catch (err: any) {
      logger.error("[QuestionController.getQuestionMetadata] Error:", err.message || err);
      sendError(res, err.message || "Failed to load question metadata", 500);
    }
  }

  static async getQuestionStats(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const stats = await QuestionService.getQuestionStats({
        userId: req.user.id,
        role: req.user.role,
      });
      sendSuccess(res, stats);
    } catch (err: any) {
      logger.error("[QuestionController.getQuestionStats] Error:", err.message || err);
      sendError(res, err.message || "Failed to load question stats", 500);
    }
  }

  static async createQuestion(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await QuestionService.createQuestion(
        { userId: req.user.id, role: req.user.role },
        req.body
      );
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to create question", statusCode);
        return;
      }
      sendSuccess(res, result, "Question created successfully");
    } catch (err: any) {
      logger.error("[QuestionController.createQuestion] Error:", err.message || err);
      sendError(res, err.message || "Failed to create question", 500);
    }
  }

  static async bulkCreateQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { questions, autoApprove, source, isUpload } = req.body || {};
      if (!Array.isArray(questions) || questions.length === 0) {
        sendError(res, "Invalid request. An array of questions is required.", 400);
        return;
      }
      const result = await QuestionService.bulkCreateQuestions(
        { userId: req.user.id, role: req.user.role },
        {
          questions,
          autoApprove: Boolean(autoApprove && req.user.role === "admin"),
          source: source || (isUpload ? "bulk_upload" : "bulk_entry")
        }
      );
      if (!result.success) {
        sendError(res, result.error || "Failed to bulk import questions", 400);
        return;
      }
      sendSuccess(res, result, `Successfully processed bulk question upload: ${result.imported} imported, ${result.skipped} skipped.`);
    } catch (err: any) {
      logger.error("[QuestionController.bulkCreateQuestions] Error:", err.message || err);
      sendError(res, err.message || "Failed to bulk upload questions", 500);
    }
  }

  static async updateQuestion(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await QuestionService.updateQuestion(
        { userId: req.user.id, role: req.user.role },
        id,
        req.body
      );
      if (!result.success) {
        const statusCode =
          result.error?.includes("Unauthorized") || result.error?.includes("read-only")
            ? 403
            : result.error?.includes("not found")
              ? 404
              : 400;
        sendError(res, result.error || "Failed to update question", statusCode);
        return;
      }
      sendSuccess(res, result, "Question updated successfully");
    } catch (err: any) {
      logger.error("[QuestionController.updateQuestion] Error:", err.message || err);
      sendError(res, err.message || "Failed to update question", 500);
    }
  }

  static async deleteQuestion(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await QuestionService.deleteQuestion(
        { userId: req.user.id, role: req.user.role },
        id
      );
      if (!result.success) {
        const statusCode =
          result.error?.includes("Unauthorized") || result.error?.includes("cannot be deleted")
            ? 403
            : result.error?.includes("not found")
              ? 404
              : 400;
        sendError(res, result.error || "Failed to delete question", statusCode);
        return;
      }
      sendSuccess(res, result, "Question deleted successfully");
    } catch (err: any) {
      logger.error("[QuestionController.deleteQuestion] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete question", 500);
    }
  }

  static async updateQuestionStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const { status, comment } = req.body;
      const result = await QuestionService.updateQuestionStatus(
        { userId: req.user.id, role: req.user.role },
        id,
        status,
        comment
      );
      if (!result.success) {
        const statusCode =
          result.error?.includes("Unauthorized") || result.error?.includes("administrators")
            ? 403
            : result.error?.includes("not found")
              ? 404
              : 400;
        sendError(res, result.error || "Failed to update question status", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[QuestionController.updateQuestionStatus] Error:", err.message || err);
      sendError(res, err.message || "Failed to update question status", 500);
    }
  }

  static async updateMultipleQuestionsStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { ids, status, comment } = req.body;
      const result = await QuestionService.updateMultipleQuestionsStatus(
        { userId: req.user.id, role: req.user.role },
        ids,
        status,
        comment
      );
      if (!result.success) {
        const statusCode =
          result.error?.includes("Unauthorized") || result.error?.includes("administrators")
            ? 403
            : 400;
        sendError(res, result.error || "Failed to update questions status", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[QuestionController.updateMultipleQuestionsStatus] Error:", err.message || err);
      sendError(res, err.message || "Failed to update questions status", 500);
    }
  }

  static async createSubject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { name, code, description, classIds, examCategoryIds } = req.body;
      const result = await QuestionService.createSubject(
        { userId: req.user.id, role: req.user.role },
        name,
        code,
        description || "",
        { classIds, examCategoryIds }
      );
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to create subject", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to create subject", 500);
    }
  }

  static async updateSubject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { id } = req.params;
      const { name, code, description, classIds, examCategoryIds } = req.body;
      const result = await QuestionService.updateSubject(
        { userId: req.user.id, role: req.user.role },
        id,
        name,
        code,
        description,
        { classIds, examCategoryIds }
      );
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to update subject", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to update subject", 500);
    }
  }

  static async deleteSubject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { id } = req.params;
      const result = await QuestionService.deleteSubject(
        { userId: req.user.id, role: req.user.role },
        id
      );
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to delete subject", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to delete subject", 500);
    }
  }

  static async createTopic(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { name, subjectId, description } = req.body;
      const result = await QuestionService.createTopic(
        { userId: req.user.id, role: req.user.role },
        name,
        subjectId,
        description || ""
      );
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to create topic", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to create topic", 500);
    }
  }

  static async updateTopic(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { id } = req.params;
      const { name, subjectId, description } = req.body;
      const result = await QuestionService.updateTopic(
        { userId: req.user.id, role: req.user.role },
        id,
        name,
        subjectId,
        description
      );
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to update topic", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to update topic", 500);
    }
  }

  static async deleteTopic(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { id } = req.params;
      const result = await QuestionService.deleteTopic(
        { userId: req.user.id, role: req.user.role },
        id
      );
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to delete topic", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to delete topic", 500);
    }
  }

  static async createClass(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { name, code } = req.body;
      const result = await QuestionService.createClass({ userId: req.user.id, role: req.user.role }, name, code);
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to create class", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to create class", 500);
    }
  }

  static async updateClass(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { id } = req.params;
      const { name, code } = req.body;
      const result = await QuestionService.updateClass({ userId: req.user.id, role: req.user.role }, id, name, code);
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to update class", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to update class", 500);
    }
  }

  static async deleteClass(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { id } = req.params;
      const result = await QuestionService.deleteClass({ userId: req.user.id, role: req.user.role }, id);
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to delete class", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to delete class", 500);
    }
  }

  static async createExamCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { name, code, examId } = req.body;
      const result = await QuestionService.createExamCategory({ userId: req.user.id, role: req.user.role }, name, code, examId);
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to create exam category", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to create exam category", 500);
    }
  }

  static async updateExamCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { id } = req.params;
      const { name, code, examId } = req.body;
      const result = await QuestionService.updateExamCategory({ userId: req.user.id, role: req.user.role }, id, name, code, examId);
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to update exam category", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to update exam category", 500);
    }
  }

  static async deleteExamCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) return;
      const { id } = req.params;
      const result = await QuestionService.deleteExamCategory({ userId: req.user.id, role: req.user.role }, id);
      if (!result.success) {
        const statusCode = result.error?.includes("Unauthorized") ? 403 : 400;
        sendError(res, result.error || "Failed to delete exam category", statusCode);
        return;
      }
      sendSuccess(res, result);
    } catch (err: any) {
      sendError(res, err.message || "Failed to delete exam category", 500);
    }
  }
}

