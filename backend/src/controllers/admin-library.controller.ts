// backend/src/controllers/admin-library.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { LibraryService } from "../services/library.service";
import { WalletService } from "../services/wallet.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class AdminLibraryController {
  /**
   * Master Catalog Query
   */
  static async getResources(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        search,
        resource_type,
        audience_type,
        status,
        access_type,
        download_policy,
        school_id,
        class_id,
        subject_id,
        exam_id,
        page,
        limit,
        sortBy,
        sortOrder,
      } = req.query;

      const data = await LibraryService.getAdminResources({
        search: search as string,
        resource_type: resource_type as string,
        audience_type: audience_type as string,
        status: status as string,
        access_type: access_type as string,
        download_policy: download_policy as string,
        school_id: school_id as string,
        class_id: class_id as string,
        subject_id: subject_id as string,
        exam_id: exam_id as string,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 20,
        sortBy: sortBy as string,
        sortOrder: sortOrder as any,
      });

      sendSuccess(res, data, "Admin library resources retrieved.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.getResources] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Create new resource as Admin
   */
  static async createResource(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const resource = await LibraryService.createResource(user.id, "admin", req.body);
      sendSuccess(res, resource, "Master resource created successfully.", 201);
    } catch (err: any) {
      logger.error("[AdminLibraryController.createResource] Failed:", err.message);
      sendError(res, err.message, 400);
    }
  }

  /**
   * Update existing resource metadata or replace file
   */
  static async updateResource(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const resourceId = req.params.id;
      const resource = await LibraryService.updateResource(user.id, "admin", resourceId, req.body);
      sendSuccess(res, resource, "Resource updated successfully.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.updateResource] Failed:", err.message);
      sendError(res, err.message, err.message.startsWith("NOT_FOUND") ? 404 : 400);
    }
  }

  /**
   * Delete resource
   */
  static async deleteResource(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const resourceId = req.params.id;
      const result = await LibraryService.deleteResource(user.id, "admin", resourceId);
      sendSuccess(res, result, "Resource removed successfully.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.deleteResource] Failed:", err.message);
      sendError(res, err.message, err.message.startsWith("NOT_FOUND") ? 404 : 400);
    }
  }

  /**
   * Master Library Analytics Overview
   */
  static async getAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const analytics = await LibraryService.getAdminAnalytics();
      sendSuccess(res, analytics, "Library analytics retrieved.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.getAnalytics] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Get Expert Library Policy
   */
  static async getExpertPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const policy = await LibraryService.getExpertPolicy();
      sendSuccess(res, policy, "Expert library policy retrieved.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.getExpertPolicy] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Update Expert Library Policy
   */
  static async updateExpertPolicy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const updated = await LibraryService.updateExpertPolicy(user.id, req.body);
      sendSuccess(res, updated, "Expert library policy updated successfully.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.updateExpertPolicy] Failed:", err.message);
      sendError(res, err.message, 400);
    }
  }

  /**
   * Get Moderation Queue
   */
  static async getModerationQueue(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { page, limit } = req.query;
      const data = await LibraryService.getModerationQueue({
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 20,
      });
      sendSuccess(res, data, "Moderation queue retrieved.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.getModerationQueue] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Approve Resource Moderation
   */
  static async approveModeration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const resourceId = req.params.id;
      const { access_type, download_policy } = req.body;
      const approved = await LibraryService.approveModeration(user.id, resourceId, {
        access_type,
        download_policy,
      });

      // Phase 3: Trigger Expert Contributor Reward evaluation
      try {
        await WalletService.processExpertResourceReward(resourceId);
      } catch (rewardErr: any) {
        logger.error("[AdminLibraryController.approveModeration] Reward processing failed:", rewardErr.message);
      }

      sendSuccess(res, approved, "Resource approved and published successfully.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.approveModeration] Failed:", err.message);
      sendError(res, err.message, err.message.startsWith("NOT_FOUND") ? 404 : 400);
    }
  }

  /**
   * Reject Resource Moderation
   */
  static async rejectModeration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user!;
      const resourceId = req.params.id;
      const { reason } = req.body;
      if (!reason || typeof reason !== "string" || !reason.trim()) {
        sendError(res, "A valid rejection reason is required.", 400);
        return;
      }
      const rejected = await LibraryService.rejectModeration(user.id, resourceId, reason.trim());
      sendSuccess(res, rejected, "Resource rejected and returned to draft with notes.");
    } catch (err: any) {
      logger.error("[AdminLibraryController.rejectModeration] Failed:", err.message);
      sendError(res, err.message, err.message.startsWith("NOT_FOUND") ? 404 : 400);
    }
  }
}
