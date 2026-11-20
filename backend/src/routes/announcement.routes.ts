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
announcementRouter.get("/expert/my", requireRole(["expert", "admin"]), AnnouncementController.getExpertAnnouncements);
announcementRouter.post("/expert", requireRole(["expert", "admin"]), AnnouncementController.createExpertAnnouncement);
announcementRouter.put("/expert/:id", requireRole(["expert", "admin"]), AnnouncementController.updateExpertAnnouncement);
announcementRouter.delete("/expert/:id", requireRole(["expert", "admin"]), AnnouncementController.deleteExpertAnnouncement);
announcementRouter.post("/expert/job", requireRole(["expert", "admin"]), AnnouncementController.createExpertJobUpdate);
announcementRouter.put("/expert/job/:id", requireRole(["expert", "admin"]), AnnouncementController.updateExpertJobUpdate);
announcementRouter.get("/expert/:id/analytics", requireRole(["expert", "admin"]), AnnouncementController.getAnnouncementAnalytics);

// =============================================================================
// 3. Admin-Only Control Center Endpoints
// =============================================================================
announcementRouter.get("/admin", requireRole(["admin"]), AnnouncementController.getAdminAnnouncements);
announcementRouter.post("/target-count", requireRole(["admin"]), AnnouncementController.getDynamicTargetRecipientCount);
announcementRouter.get("/taxonomy", requireRole(["admin"]), AnnouncementController.getTaxonomyForTargeting);
announcementRouter.post("/", requireRole(["admin"]), AnnouncementController.createAnnouncement);
announcementRouter.put("/:id", requireRole(["admin"]), AnnouncementController.updateAnnouncement);
announcementRouter.post("/:id/duplicate", requireRole(["admin"]), AnnouncementController.duplicateAnnouncement);
announcementRouter.post("/:id/pin", requireRole(["admin"]), AnnouncementController.togglePinAnnouncement);
announcementRouter.patch("/:id/status", requireRole(["admin"]), AnnouncementController.updateAnnouncementStatus);
announcementRouter.delete("/:id", requireRole(["admin"]), AnnouncementController.deleteAnnouncement);
announcementRouter.get("/:id/analytics", requireRole(["admin"]), AnnouncementController.getAnnouncementAnalytics);

// Admin Moderation & Approval
announcementRouter.get("/admin/analytics/overview", requireRole(["admin"]), AnnouncementController.getAdminOverviewAnalytics);
announcementRouter.get("/admin/:id", requireRole(["admin"]), AnnouncementController.getAdminAnnouncementById);
announcementRouter.patch("/admin/:id/review", requireRole(["admin"]), AnnouncementController.reviewExpertAnnouncement);
announcementRouter.post("/admin/:id/verify-job", requireRole(["admin"]), AnnouncementController.verifyJobUpdate);
announcementRouter.get("/admin/:id/verification-history", requireRole(["admin"]), AnnouncementController.getJobVerificationHistory);
announcementRouter.get("/admin/reports", requireRole(["admin"]), AnnouncementController.getAdminReports);
announcementRouter.patch("/admin/reports/:reportId", requireRole(["admin"]), AnnouncementController.resolveReport);
announcementRouter.delete("/admin/comments/:commentId", requireRole(["admin"]), AnnouncementController.adminDeleteComment);

// =============================================================================
// 4. Cloudflare R2 Upload & Secure Attachment Access Endpoints
// =============================================================================
announcementRouter.post("/request-upload", requireRole(["expert", "admin"]), AnnouncementController.requestUpload);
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
