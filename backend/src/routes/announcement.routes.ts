import { Router } from "express";
import { AnnouncementController } from "../controllers/announcement.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const announcementRouter = Router();

// User endpoints (Any authenticated student/aspirant/expert/admin)
announcementRouter.get("/user", requireAuth, AnnouncementController.getUserAnnouncements);
announcementRouter.get("/user/unread-count", requireAuth, AnnouncementController.getUserUnreadAnnouncementCount);
announcementRouter.get("/user/:id", requireAuth, AnnouncementController.getSingleUserAnnouncement);
announcementRouter.post("/:id/read", requireAuth, AnnouncementController.markAnnouncementAsRead);
announcementRouter.post("/:id/ack", requireAuth, AnnouncementController.acknowledgeAnnouncement);

// Admin-only management endpoints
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

