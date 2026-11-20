import { Router } from "express";
import { AnnouncementController } from "../controllers/announcement.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const announcementRouter = Router();

// =============================================================================
// 1. User Endpoints (Student, Aspirant, Expert, Admin)
// =============================================================================
announcementRouter.get("/user", requireAuth, AnnouncementController.getUserAnnouncements);
announcementRouter.get("/user/unread-count", requireAuth, AnnouncementController.getUserUnreadAnnouncementCount);
announcementRouter.get("/user/:id", requireAuth, AnnouncementController.getSingleUserAnnouncement);
announcementRouter.post("/:id/read", requireAuth, AnnouncementController.markAnnouncementAsRead);
announcementRouter.post("/:id/ack", requireAuth, AnnouncementController.acknowledgeAnnouncement);

// Candidate Job Hub Endpoints
announcementRouter.get("/candidate-jobs", requireAuth, AnnouncementController.getCandidateJobHub);
announcementRouter.get("/candidate-jobs/:id", requireAuth, AnnouncementController.getSingleCandidateOpportunity);

// Interactions: Reactions, Comments, Bookmarks, Reporting
announcementRouter.post("/:id/reaction", requireAuth, AnnouncementController.toggleReaction);
announcementRouter.get("/:id/comments", requireAuth, AnnouncementController.getAnnouncementComments);
announcementRouter.post("/:id/comments", requireAuth, AnnouncementController.createComment);
announcementRouter.put("/comments/:commentId", requireAuth, AnnouncementController.editComment);
announcementRouter.delete("/comments/:commentId", requireAuth, AnnouncementController.deleteComment);
announcementRouter.post("/:id/bookmark", requireAuth, AnnouncementController.toggleBookmark);
announcementRouter.post("/:id/report", requireAuth, AnnouncementController.reportContent);

// =============================================================================
// 2. Expert Announcement Studio Endpoints
// =============================================================================
announcementRouter.get("/expert/my", requireAuth, requireRole(["expert", "admin"]), AnnouncementController.getExpertAnnouncements);
announcementRouter.post("/expert", requireAuth, requireRole(["expert", "admin"]), AnnouncementController.createExpertAnnouncement);
announcementRouter.put("/expert/:id", requireAuth, requireRole(["expert", "admin"]), AnnouncementController.updateExpertAnnouncement);
announcementRouter.delete("/expert/:id", requireAuth, requireRole(["expert", "admin"]), AnnouncementController.deleteExpertAnnouncement);
announcementRouter.post("/expert/job", requireAuth, requireRole(["expert", "admin"]), AnnouncementController.createExpertJobUpdate);
announcementRouter.put("/expert/job/:id", requireAuth, requireRole(["expert", "admin"]), AnnouncementController.updateExpertJobUpdate);
announcementRouter.get("/expert/:id/analytics", requireAuth, requireRole(["expert", "admin"]), AnnouncementController.getAnnouncementAnalytics);

// =============================================================================
// 3. Admin-Only Control Center Endpoints
// =============================================================================
announcementRouter.get("/admin", requireAuth, requireRole(["admin"]), AnnouncementController.getAdminAnnouncements);
announcementRouter.post("/target-count", requireAuth, requireRole(["admin"]), AnnouncementController.getDynamicTargetRecipientCount);
announcementRouter.get("/taxonomy", requireAuth, requireRole(["admin"]), AnnouncementController.getTaxonomyForTargeting);
announcementRouter.post("/", requireAuth, requireRole(["admin"]), AnnouncementController.createAnnouncement);
announcementRouter.put("/:id", requireAuth, requireRole(["admin"]), AnnouncementController.updateAnnouncement);
announcementRouter.post("/:id/duplicate", requireAuth, requireRole(["admin"]), AnnouncementController.duplicateAnnouncement);
announcementRouter.post("/:id/pin", requireAuth, requireRole(["admin"]), AnnouncementController.togglePinAnnouncement);
announcementRouter.patch("/:id/status", requireAuth, requireRole(["admin"]), AnnouncementController.updateAnnouncementStatus);
announcementRouter.delete("/:id", requireAuth, requireRole(["admin"]), AnnouncementController.deleteAnnouncement);
announcementRouter.get("/:id/analytics", requireAuth, requireRole(["admin"]), AnnouncementController.getAnnouncementAnalytics);

// Admin Moderation & Approval
announcementRouter.get("/admin/analytics/overview", requireAuth, requireRole(["admin"]), AnnouncementController.getAdminOverviewAnalytics);
announcementRouter.get("/admin/:id", requireAuth, requireRole(["admin"]), AnnouncementController.getAdminAnnouncementById);
announcementRouter.patch("/admin/:id/review", requireAuth, requireRole(["admin"]), AnnouncementController.reviewExpertAnnouncement);
announcementRouter.post("/admin/:id/verify-job", requireAuth, requireRole(["admin"]), AnnouncementController.verifyJobUpdate);
announcementRouter.get("/admin/:id/verification-history", requireAuth, requireRole(["admin"]), AnnouncementController.getJobVerificationHistory);
announcementRouter.get("/admin/reports", requireAuth, requireRole(["admin"]), AnnouncementController.getAdminReports);
announcementRouter.patch("/admin/reports/:reportId", requireAuth, requireRole(["admin"]), AnnouncementController.resolveReport);
announcementRouter.delete("/admin/comments/:commentId", requireAuth, requireRole(["admin"]), AnnouncementController.adminDeleteComment);

// =============================================================================
// 4. Cloudflare R2 Upload & Secure Attachment Access Endpoints
// =============================================================================
announcementRouter.post("/request-upload", requireAuth, requireRole(["expert", "admin"]), AnnouncementController.requestUpload);
announcementRouter.get("/attachments/:id/access", requireAuth, AnnouncementController.getAttachmentAccess);

// =============================================================================
// 5. Phase 5: Notification Preferences, In-App Inbox & Engagement Analytics
// =============================================================================
// User Notification Preferences
announcementRouter.get("/notifications/preferences", requireAuth, AnnouncementController.getNotificationPreferences);
announcementRouter.put("/notifications/preferences", requireAuth, AnnouncementController.updateNotificationPreferences);

// User In-App Notification Inbox
announcementRouter.get("/notifications/inbox", requireAuth, AnnouncementController.getUserNotificationInbox);
announcementRouter.patch("/notifications/inbox/:id/read", requireAuth, AnnouncementController.markNotificationAsRead);
announcementRouter.post("/notifications/inbox/read-all", requireAuth, AnnouncementController.markAllNotificationsAsRead);

// Engagement Event Tracking
announcementRouter.post("/:id/engage", requireAuth, AnnouncementController.trackEngagement);
