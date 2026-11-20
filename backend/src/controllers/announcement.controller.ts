import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { AnnouncementService } from "../services/announcement.service";
import { AnnouncementNotificationService } from "../services/announcement-notification.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import { CandidateJobFilters } from "../types/announcements";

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

  static async toggleReaction(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const { reactionType } = req.body;
      const result = await AnnouncementService.toggleReaction(req.user.id, req.user.role, id, reactionType);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.toggleReaction] Error:", err.message || err);
      sendError(res, err.message || "Failed to toggle reaction", 400);
    }
  }

  static async getAnnouncementComments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const comments = await AnnouncementService.getAnnouncementComments(id, {
        id: req.user.id,
        role: req.user.role,
      });
      sendSuccess(res, { comments });
    } catch (err: any) {
      logger.error("[AnnouncementController.getAnnouncementComments] Error:", err.message || err);
      sendError(res, err.message || "Failed to load comments", 500);
    }
  }

  static async createComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const { content, parentId } = req.body;
      const comment = await AnnouncementService.createComment(
        req.user.id,
        req.user.role,
        id,
        content,
        parentId
      );
      sendSuccess(res, { comment }, "Comment posted successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.createComment] Error:", err.message || err);
      sendError(res, err.message || "Failed to create comment", 400);
    }
  }

  static async editComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { commentId } = req.params;
      const { content } = req.body;
      const result = await AnnouncementService.editComment(req.user.id, commentId, content);
      sendSuccess(res, result, "Comment updated successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.editComment] Error:", err.message || err);
      sendError(res, err.message || "Failed to edit comment", 400);
    }
  }

  static async deleteComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { commentId } = req.params;
      const result = await AnnouncementService.deleteComment(req.user.id, req.user.role, commentId);
      sendSuccess(res, result, "Comment deleted successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.deleteComment] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete comment", 400);
    }
  }

  static async toggleBookmark(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementService.toggleBookmark(req.user.id, req.user.role, id);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.toggleBookmark] Error:", err.message || err);
      sendError(res, err.message || "Failed to toggle bookmark", 400);
    }
  }

  static async reportContent(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await AnnouncementService.reportContent(req.user.id, req.body);
      sendSuccess(res, result, result.message);
    } catch (err: any) {
      logger.error("[AnnouncementController.reportContent] Error:", err.message || err);
      sendError(res, err.message || "Failed to submit report", 400);
    }
  }

  static async getAdminReports(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const filters = req.query as any;
      if (filters.page) filters.page = parseInt(filters.page, 10);
      if (filters.limit) filters.limit = parseInt(filters.limit, 10);
      const result = await AnnouncementService.getAdminReports(filters);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.getAdminReports] Error:", err.message || err);
      sendError(res, err.message || "Failed to load moderation reports", 500);
    }
  }

  static async resolveReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { reportId } = req.params;
      const { action, resolutionNote } = req.body;
      const result = await AnnouncementService.resolveReport(req.user.id, reportId, action, resolutionNote);
      sendSuccess(res, result, "Report resolved successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.resolveReport] Error:", err.message || err);
      sendError(res, err.message || "Failed to resolve report", 400);
    }
  }

  static async adminDeleteComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { commentId } = req.params;
      const result = await AnnouncementService.adminDeleteComment(req.user.id, commentId);
      sendSuccess(res, result, "Comment removed by moderation");
    } catch (err: any) {
      logger.error("[AnnouncementController.adminDeleteComment] Error:", err.message || err);
      sendError(res, err.message || "Failed to remove comment", 500);
    }
  }

  static async createExpertAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await AnnouncementService.createExpertAnnouncement(req.user.id, req.body);
      sendSuccess(res, result, "Expert announcement created successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.createExpertAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to create expert announcement", 400);
    }
  }

  static async getExpertAnnouncements(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const filters = req.query as any;
      if (filters.page) filters.page = parseInt(filters.page, 10);
      if (filters.limit) filters.limit = parseInt(filters.limit, 10);
      const result = await AnnouncementService.getExpertAnnouncements(req.user.id, filters);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AnnouncementController.getExpertAnnouncements] Error:", err.message || err);
      sendError(res, err.message || "Failed to load expert announcements", 500);
    }
  }

  static async updateExpertAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementService.updateExpertAnnouncement(req.user.id, id, req.body);
      sendSuccess(res, result, "Expert announcement updated successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.updateExpertAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to update expert announcement", 400);
    }
  }

  static async deleteExpertAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementService.deleteExpertAnnouncement(req.user.id, id);
      sendSuccess(res, result, "Expert announcement deleted successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.deleteExpertAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete expert announcement", 400);
    }
  }

  static async reviewExpertAnnouncement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const { action, reason } = req.body;
      const result = await AnnouncementService.reviewExpertAnnouncement(req.user.id, id, action, reason);
      sendSuccess(res, result, `Announcement ${action}d successfully`);
    } catch (err: any) {
      logger.error("[AnnouncementController.reviewExpertAnnouncement] Error:", err.message || err);
      sendError(res, err.message || "Failed to review expert announcement", 400);
    }
  }

  static async createExpertJobUpdate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await AnnouncementService.createExpertJobUpdate(req.user.id, req.body);
      sendSuccess(res, result, "Job update submitted successfully", 201);
    } catch (err: any) {
      logger.error("[AnnouncementController.createExpertJobUpdate] Error:", err.message || err);
      sendError(res, err.message || "Failed to create job update", 400);
    }
  }

  static async updateExpertJobUpdate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementService.updateExpertJobUpdate(req.user.id, id, req.body);
      sendSuccess(res, result, "Job update updated successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.updateExpertJobUpdate] Error:", err.message || err);
      sendError(res, err.message || "Failed to update job update", 400);
    }
  }

  static async getAdminAnnouncementById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await AnnouncementService.getAdminAnnouncementById(id);
      sendSuccess(res, result, "Announcement retrieved successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.getAdminAnnouncementById] Error:", err.message || err);
      sendError(res, err.message || "Failed to retrieve announcement", 404);
    }
  }

  static async verifyJobUpdate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const { is_verified, note } = req.body;
      const result = await AnnouncementService.verifyJobUpdate(req.user.id, id, { is_verified, note });
      sendSuccess(
        res,
        result,
        is_verified ? "Job update verified successfully" : "Job update verification removed"
      );
    } catch (err: any) {
      logger.error("[AnnouncementController.verifyJobUpdate] Error:", err.message || err);
      sendError(res, err.message || "Failed to update job verification", 400);
    }
  }

  static async getJobVerificationHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await AnnouncementService.getJobVerificationHistory(id);
      sendSuccess(res, result, "Verification history retrieved successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.getJobVerificationHistory] Error:", err.message || err);
      sendError(res, err.message || "Failed to retrieve verification history", 400);
    }
  }

  static async requestUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { filename, mimeType, fileSizeBytes, category } = req.body;
      if (!filename || !mimeType || !fileSizeBytes) {
        sendError(res, "filename, mimeType, and fileSizeBytes are required.", 400);
        return;
      }

      const result = await AnnouncementService.requestAnnouncementUpload({
        userId: req.user.id,
        role: req.user.role,
        filename,
        mimeType,
        fileSizeBytes: Number(fileSizeBytes),
        category,
      });

      sendSuccess(res, result, "Upload authorization generated successfully.");
    } catch (err: any) {
      logger.error("[AnnouncementController.requestUpload] Error:", err.message || err);
      sendError(res, err.message || "Failed to request upload authorization", 400);
    }
  }

  static async getAttachmentAccess(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const asAttachment = req.query.asAttachment === "true";
      const result = await AnnouncementService.getAttachmentAccessUrl(
        id,
        req.user.id,
        req.user.role,
        asAttachment
      );
      sendSuccess(res, result, "Attachment access URL generated successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.getAttachmentAccess] Error:", err.message || err);
      sendError(res, err.message || "Failed to get attachment access URL", 403);
    }
  }

  static async getCandidateJobHub(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const filters: CandidateJobFilters = {
        search: typeof req.query.search === "string" ? req.query.search : undefined,
        opportunity_type: typeof req.query.opportunity_type === "string" ? (req.query.opportunity_type as any) : undefined,
        job_sector: typeof req.query.job_sector === "string" ? (req.query.job_sector as any) : undefined,
        job_type: typeof req.query.job_type === "string" ? (req.query.job_type as any) : undefined,
        location: typeof req.query.location === "string" ? req.query.location : undefined,
        is_verified: req.query.is_verified === "true" ? true : req.query.is_verified === "false" ? false : undefined,
        status: typeof req.query.status === "string" ? (req.query.status as any) : undefined,
        saved_only: req.query.saved_only === "true",
        sort_by: typeof req.query.sort_by === "string" ? (req.query.sort_by as any) : undefined,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 12,
      };

      const result = await AnnouncementService.getCandidateJobHub(req.user, filters);
      sendSuccess(res, result, "Candidate opportunities loaded successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.getCandidateJobHub] Error:", err.message || err);
      sendError(res, err.message || "Failed to load candidate opportunities", 500);
    }
  }

  static async getSingleCandidateOpportunity(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementService.getSingleCandidateOpportunity(id, req.user);
      sendSuccess(res, result, "Opportunity details loaded successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.getSingleCandidateOpportunity] Error:", err.message || err);
      sendError(res, err.message || "Failed to load opportunity details", 404);
    }
  }

  // =========================================================================
  // Phase 5: Notification Preferences, In-App Inbox & Engagement Tracking
  // =========================================================================

  static async getNotificationPreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await AnnouncementNotificationService.getNotificationPreferences(req.user.id);
      sendSuccess(res, result, "Notification preferences retrieved successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.getNotificationPreferences] Error:", err.message || err);
      sendError(res, err.message || "Failed to load notification preferences", 500);
    }
  }

  static async updateNotificationPreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await AnnouncementNotificationService.updateNotificationPreferences(req.user.id, req.body);
      sendSuccess(res, result, "Notification preferences updated successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.updateNotificationPreferences] Error:", err.message || err);
      sendError(res, err.message || "Failed to update notification preferences", 400);
    }
  }

  static async getUserNotificationInbox(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 15;
      const result = await AnnouncementNotificationService.getUserNotificationInbox(req.user.id, page, limit);
      sendSuccess(res, result, "Notifications retrieved successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.getUserNotificationInbox] Error:", err.message || err);
      sendError(res, err.message || "Failed to load notifications", 500);
    }
  }

  static async markNotificationAsRead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await AnnouncementNotificationService.markNotificationAsRead(req.user.id, id);
      sendSuccess(res, result, "Notification marked as read");
    } catch (err: any) {
      logger.error("[AnnouncementController.markNotificationAsRead] Error:", err.message || err);
      sendError(res, err.message || "Failed to mark notification as read", 400);
    }
  }

  static async markAllNotificationsAsRead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await AnnouncementNotificationService.markAllNotificationsAsRead(req.user.id);
      sendSuccess(res, result, "All notifications marked as read");
    } catch (err: any) {
      logger.error("[AnnouncementController.markAllNotificationsAsRead] Error:", err.message || err);
      sendError(res, err.message || "Failed to mark notifications as read", 400);
    }
  }

  static async trackEngagement(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const { event_type, metadata } = req.body;
      const result = await AnnouncementNotificationService.trackEngagementEvent(req.user.id, {
        announcement_id: id,
        event_type,
        metadata,
      });
      sendSuccess(res, result, "Engagement tracked successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.trackEngagement] Error:", err.message || err);
      sendError(res, err.message || "Failed to track engagement", 400);
    }
  }

  static async getAdminOverviewAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await AnnouncementNotificationService.getAdminOverviewAnalytics();
      sendSuccess(res, result, "Announcement analytics retrieved successfully");
    } catch (err: any) {
      logger.error("[AnnouncementController.getAdminOverviewAnalytics] Error:", err.message || err);
      sendError(res, err.message || "Failed to load analytics", 500);
    }
  }
}

