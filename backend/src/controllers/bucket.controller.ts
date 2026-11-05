import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { BucketService } from "../services/bucket.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class BucketController {
  /**
   * GET /api/questions/buckets
   * List submission buckets (Experts see their own; Admins see all)
   */
  static async getBuckets(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);
      const status = req.query.status as string | undefined;
      const mock_id = req.query.mock_id as string | undefined;
      const expert_id = req.query.expert_id as string | undefined;
      const search = req.query.search as string | undefined;
      const difficulty = req.query.difficulty as string | undefined;

      const result = await BucketService.getBuckets(
        { userId: req.user.id, role: req.user.role },
        { page, limit, status, mock_id, expert_id, search, difficulty }
      );

      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[BucketController.getBuckets] Error:", err.message || err);
      sendError(res, err.message || "Failed to load submission buckets", 500);
    }
  }

  /**
   * GET /api/questions/buckets/:id
   * Get detailed bucket data with all questions in order
   */
  static async getBucketDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const { id } = req.params;
      const result = await BucketService.getBucketDetails(
        { userId: req.user.id, role: req.user.role },
        id
      );

      if (!result.success) {
        sendError(res, result.error || "Failed to fetch bucket", 400);
        return;
      }

      sendSuccess(res, result.bucket);
    } catch (err: any) {
      logger.error("[BucketController.getBucketDetails] Error:", err.message || err);
      sendError(res, err.message || "Failed to load bucket details", 500);
    }
  }

  /**
   * POST /api/questions/buckets/:id/submit
   * Expert submits completed bucket for Admin approval
   */
  static async submitBucket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const { id } = req.params;
      const result = await BucketService.submitBucket(
        { userId: req.user.id, role: req.user.role },
        id
      );

      if (!result.success) {
        sendError(res, result.error || "Failed to submit bucket", 400);
        return;
      }

      sendSuccess(res, result, result.message);
    } catch (err: any) {
      logger.error("[BucketController.submitBucket] Error:", err.message || err);
      sendError(res, err.message || "Failed to submit bucket", 500);
    }
  }

  /**
   * PATCH /api/questions/buckets/:id/questions/:questionId/review
   * Admin approves or rejects individual question with mandatory feedback on rejection
   */
  static async reviewQuestion(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      if (req.user.role !== "admin") {
        sendError(res, "Forbidden. Only platform administrators can review questions.", 403);
        return;
      }

      const { id, questionId } = req.params;
      const { action, comment } = req.body;

      if (!action || (action !== "approved" && action !== "rejected")) {
        sendError(res, "Valid 'action' ('approved' or 'rejected') is required.", 400);
        return;
      }

      const result = await BucketService.reviewQuestion(
        { userId: req.user.id, role: req.user.role },
        { bucketId: id, questionId, action, comment }
      );

      if (!result.success) {
        sendError(res, result.error || "Failed to review question", 400);
        return;
      }

      sendSuccess(res, result, result.message);
    } catch (err: any) {
      logger.error("[BucketController.reviewQuestion] Error:", err.message || err);
      sendError(res, err.message || "Failed to review question", 500);
    }
  }

  /**
   * PATCH /api/questions/buckets/:id/approve-all
   * Admin bulk-approves all pending questions in the entire bucket
   */
  static async approveEntireBucket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      if (req.user.role !== "admin") {
        sendError(res, "Forbidden. Only platform administrators can approve buckets.", 403);
        return;
      }

      const { id } = req.params;
      const result = await BucketService.approveEntireBucket(
        { userId: req.user.id, role: req.user.role },
        id
      );

      if (!result.success) {
        sendError(res, result.error || "Failed to approve bucket", 400);
        return;
      }

      sendSuccess(res, result, result.message);
    } catch (err: any) {
      logger.error("[BucketController.approveEntireBucket] Error:", err.message || err);
      sendError(res, err.message || "Failed to approve entire bucket", 500);
    }
  }
}

