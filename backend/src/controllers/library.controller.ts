// backend/src/controllers/library.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { LibraryService } from "../services/library.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class LibraryController {
  /**
   * Request presigned PUT URL for direct client-side upload to Cloudflare R2
   */
  static async requestUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized. Authentication required.", 401);
        return;
      }

      const { filename, mimeType, fileSizeBytes, category } = req.body;
      if (!filename || !mimeType || !fileSizeBytes) {
        sendError(res, "filename, mimeType, and fileSizeBytes are required.", 400);
        return;
      }

      const result = await LibraryService.requestUploadUrl({
        userId: user.id,
        role: user.role,
        filename,
        mimeType,
        fileSizeBytes: Number(fileSizeBytes),
        category,
      });

      sendSuccess(res, result, "Upload authorization generated successfully.");
    } catch (err: any) {
      logger.error("[LibraryController.requestUpload] Failed:", err.message);
      sendError(res, err.message, err.message.startsWith("FORBIDDEN") ? 403 : 400);
    }
  }

  /**
   * Create resource (Teacher / Expert or Admin action)
   */
  static async createResource(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const resource = await LibraryService.createResource(user.id, user.role, req.body);
      sendSuccess(res, resource, "Resource created successfully.", 201);
    } catch (err: any) {
      logger.error("[LibraryController.createResource] Failed:", err.message);
      sendError(res, err.message, err.message.startsWith("FORBIDDEN") ? 403 : 400);
    }
  }

  /**
   * Student Library catalog
   */
  static async getStudentCatalog(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { search, subject_id, resource_type, access_type, category_tab, page, limit } = req.query;
      const data = await LibraryService.getStudentResources(user.id, {
        search: search as string,
        subject_id: subject_id as string,
        resource_type: resource_type as string,
        access_type: access_type as string,
        category_tab: category_tab as any,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 20,
      });

      sendSuccess(res, data, "Student library resources retrieved.");
    } catch (err: any) {
      logger.error("[LibraryController.getStudentCatalog] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Aspirant Library catalog
   */
  static async getAspirantCatalog(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const {
        search,
        exam_id,
        exam_category_id,
        subject_id,
        topic_id,
        resource_type,
        access_type,
        download_policy,
        target_year,
        category_tab,
        sort,
        page,
        limit,
      } = req.query;

      const data = await LibraryService.getAspirantResources(user.id, {
        search: search as string,
        exam_id: exam_id as string,
        exam_category_id: exam_category_id as string,
        subject_id: subject_id as string,
        topic_id: topic_id as string,
        resource_type: resource_type as string,
        access_type: access_type as string,
        download_policy: download_policy as string,
        target_year: target_year as string,
        category_tab: category_tab as any,
        sort: sort as any,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 20,
      });

      sendSuccess(res, data, "Aspirant library resources retrieved.");
    } catch (err: any) {
      logger.error("[LibraryController.getAspirantCatalog] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Aspirant Library summary & taxonomy discovery
   */
  static async getAspirantSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const data = await LibraryService.getAspirantSummary(user.id);
      sendSuccess(res, data, "Aspirant library summary retrieved.");
    } catch (err: any) {
      logger.error("[LibraryController.getAspirantSummary] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Single Resource Details & Entitlement Check
   */
  static async getResourceDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { id } = req.params;
      const data = await LibraryService.getResourceDetails(user.id, user.role, id);
      sendSuccess(res, data, "Library resource details retrieved.");
    } catch (err: any) {
      logger.error("[LibraryController.getResourceDetails] Failed:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else if (err.message.startsWith("FORBIDDEN") || err.message.startsWith("ROLE_ISOLATION")) {
        sendError(res, err.message, 403);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * Expert Library catalog
   */
  static async getExpertCatalog(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { search, resource_type, access_type, class_id, subject_id, status, page, limit } = req.query;
      const data = await LibraryService.getExpertResources(user.id, {
        search: search as string,
        resource_type: resource_type as string,
        access_type: access_type as string,
        class_id: class_id as string,
        subject_id: subject_id as string,
        status: status as string,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 20,
      });

      sendSuccess(res, data, "Expert resources retrieved.");
    } catch (err: any) {
      logger.error("[LibraryController.getExpertCatalog] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Expert Creator Hub & Quota Analytics
   */
  static async getExpertAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const analytics = await LibraryService.getExpertAnalytics(user.id);
      sendSuccess(res, analytics, "Expert library analytics retrieved successfully.");
    } catch (err: any) {
      logger.error("[LibraryController.getExpertAnalytics] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * Submit draft resource for Admin moderation review
   */
  static async submitForModeration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const resourceId = req.params.id;
      const resource = await LibraryService.submitForModeration(user.id, user.role, resourceId);
      sendSuccess(res, resource, "Resource submitted for moderation review successfully.");
    } catch (err: any) {
      logger.error("[LibraryController.submitForModeration] Failed:", err.message);
      const isNotFound = err.message.startsWith("NOT_FOUND");
      const isForbidden = err.message.startsWith("FORBIDDEN");
      sendError(res, err.message, isNotFound ? 404 : isForbidden ? 403 : 400);
    }
  }

  /**
   * Update resource (Author/Expert or Admin)
   */
  static async updateResource(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const resourceId = req.params.id;
      const resource = await LibraryService.updateResource(user.id, user.role, resourceId, req.body);
      sendSuccess(res, resource, "Resource updated successfully.");
    } catch (err: any) {
      logger.error("[LibraryController.updateResource] Failed:", err.message);
      const isNotFound = err.message.startsWith("NOT_FOUND");
      const isForbidden = err.message.startsWith("FORBIDDEN");
      sendError(res, err.message, isNotFound ? 404 : isForbidden ? 403 : 400);
    }
  }

  /**
   * Delete resource (Drafts for Experts, or any for Admin)
   */
  static async deleteResource(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const resourceId = req.params.id;
      const result = await LibraryService.deleteResource(user.id, user.role, resourceId);
      sendSuccess(res, result, "Resource removed successfully.");
    } catch (err: any) {
      logger.error("[LibraryController.deleteResource] Failed:", err.message);
      const isNotFound = err.message.startsWith("NOT_FOUND");
      const isForbidden = err.message.startsWith("FORBIDDEN");
      sendError(res, err.message, isNotFound ? 404 : isForbidden ? 403 : 400);
    }
  }

  /**
   * Request Presigned Preview or Download Access
   */
  static async getResourceAccess(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const resourceId = req.params.id;
      const mode = (req.query.mode as "preview" | "download") || "preview";

      const ipAddress = (req.headers["x-forwarded-for"] as string) || req.ip || undefined;
      const userAgent = req.headers["user-agent"] || undefined;

      const access = await LibraryService.getResourceAccess({
        userId: user.id,
        role: user.role,
        resourceId,
        mode,
        ipAddress,
        userAgent,
      });

      sendSuccess(res, access, `Access granted for ${mode}.`);
    } catch (err: any) {
      logger.warn("[LibraryController.getResourceAccess] Access denied:", err.message);
      const isForbidden =
        err.message.startsWith("SUBSCRIPTION") ||
        err.message.startsWith("DOWNLOAD_DISABLED") ||
        err.message.startsWith("PREVIEW_ONLY");
      sendError(res, err.message, isForbidden ? 403 : err.message.startsWith("NOT_FOUND") ? 404 : 400);
    }
  }

  /**
   * Toggle Bookmark
   */
  static async toggleBookmark(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const resourceId = req.params.id;
      const result = await LibraryService.toggleBookmark(user.id, resourceId);
      sendSuccess(res, result, result.bookmarked ? "Bookmarked successfully." : "Bookmark removed.");
    } catch (err: any) {
      logger.error("[LibraryController.toggleBookmark] Failed:", err.message);
      sendError(res, err.message, 500);
    }
  }
}
