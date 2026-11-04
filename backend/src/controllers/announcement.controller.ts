import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { AnnouncementService } from "../services/announcement.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class AnnouncementController {
  static async getAdminAnnouncements(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const filters = req.query as any;
      if (filters.page) filters.page = parseInt(filters.page, 10);
      if (filters.limit) filters.limit = parseInt(filters.limit, 10);
      const result = await AnnouncementService.getAdminAnnouncements(filters);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.getAdminAnnouncements] Error:", err.message || err);
      sendError(res, err.message || "Failed to load admin announcements", 500);
    }
  }

  static async getDynamicTargetRecipientCount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { audienceType, targetId, specificUserIds } = req.body;
      const count = await AnnouncementService.getDynamicTargetRecipientCount(
        audienceType,
        targetId,
        specificUserIds
      );
      sendSuccess(res, { count });
    } catch (err: any) {
      logger.error("[AnnouncementController.getDynamicTargetRecipientCount] Error:", err.message || err);
      sendError(res, err.message || "Failed to calculate recipient count", 500);
    }
  }

  static async getTaxonomyForTargeting(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const taxonomy = await AnnouncementService.getTaxonomyForTargeting();
      sendSuccess(res, taxonomy);
    } catch (err: any) {
      logger.error("[AnnouncementController.getTaxonomyForTargeting] Error:", err.message || err);
      sendError(res, err.message || "Failed to load targeting taxonomy", 500);
    }
  }

  static async createAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await AnnouncementService.createAnnouncement(req.user.id, req.body);
      sendSuccess(res, result, "Announcement created successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.createAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to create announcement", 500);
    }
  }

  static async updateAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await AnnouncementService.updateAnnouncement(id, req.body);
      sendSuccess(res, result, "Announcement updated successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.updateAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to update announcement", 500);
    }
  }

  static async duplicateAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementService.duplicateAnnouncement(id, req.user.id);
      sendSuccess(res, result, "Announcement duplicated successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.duplicateAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to duplicate announcement", 500);
    }
  }

  static async togglePinAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { isPinned } = req.body;
      const result = await AnnouncementService.togglePinAnnouncement(id, Boolean(isPinned));
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.togglePinAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to toggle pin state", 500);
    }
  }

  static async updateAnnouncementStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const result = await AnnouncementService.updateAnnouncementStatus(id, status);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.updateAnnouncementStatus] Error:", err.message || err);
      sendError(res, err.message || "Failed to update announcement status", 500);
    }
  }

  static async deleteAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await AnnouncementService.deleteAnnouncement(id);
      sendSuccess(res, result, "Announcement deleted successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.deleteAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete announcement", 500);
    }
  }

  static async getAnnouncementAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const analytics = await AnnouncementService.getAnnouncementAnalytics(id);
      sendSuccess(res, analytics);
    } catch (err: any) {
      logger.error("[AnnouncementController.getAnnouncementAnalytics] Error:", err.message || err);
      sendError(res, err.message || "Failed to load announcement analytics", 500);
    }
  }

  static async getUserAnnouncements(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const filters = req.query as any;
      if (filters.page) filters.page = parseInt(filters.page, 10);
      if (filters.limit) filters.limit = parseInt(filters.limit, 10);
      const result = await AnnouncementService.getUserAnnouncements(
        { id: req.user.id, role: req.user.role },
        filters
      );
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.getUserAnnouncements] Error:", err.message || err);
      sendError(res, err.message || "Failed to load user announcements", 500);
    }
  }

  static async markAnnouncementAsRead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementService.markAnnouncementAsRead(id, req.user.id);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.markAnnouncementAsRead] Error:", err.message || err);
      sendError(res, err.message || "Failed to mark as read", 500);
    }
  }

  static async acknowledgeAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementService.acknowledgeAnnouncement(id, req.user.id);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.acknowledgeAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to acknowledge announcement", 500);
    }
  }

  static async getUserUnreadAnnouncementCount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const count = await AnnouncementService.getUserUnreadAnnouncementCount({
        id: req.user.id,
        role: req.user.role,
      });
      sendSuccess(res, { count });
    } catch (err: any) {
      logger.error("[AnnouncementController.getUserUnreadAnnouncementCount] Error:", err.message || err);
      sendError(res, err.message || "Failed to count unread announcements", 500);
    }
  }

  static async getSingleUserAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const announcement = await AnnouncementService.getSingleUserAnnouncement(id, {
        id: req.user.id,
        role: req.user.role,
      });
      sendSuccess(res, { announcement });
    } catch (err: any) {
      logger.error("[AnnouncementController.getSingleUserAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to load announcement", 500);
    }
  }
}

