import { Router } from "express";
import { SupportController } from "../controllers/support.controller";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const supportRouter = Router();

// Public / Help Knowledgebase
supportRouter.get("/help/public", SupportController.getPublicHelpData);
supportRouter.get("/help/search", SupportController.searchHelpContent);
supportRouter.get("/help/article/:slug", SupportController.getHelpArticleBySlug);
supportRouter.get("/help/user", optionalAuth, SupportController.getUserHelpData);

// Authenticated User Tickets
supportRouter.get("/tickets", requireAuth, SupportController.getUserTickets);
supportRouter.get("/tickets/:id", requireAuth, SupportController.getTicketDetails);
supportRouter.post("/tickets", requireAuth, SupportController.createSupportTicket);
supportRouter.post("/tickets/:id/message", requireAuth, SupportController.addTicketMessage);
supportRouter.post("/tickets/:id/close", requireAuth, SupportController.closeUserTicket);

// Admin Support Operations
supportRouter.get("/admin/kpis", requireRole(["admin"]), SupportController.getAdminSupportDashboardKPIs);
supportRouter.get("/admin/tickets", requireRole(["admin"]), SupportController.getAdminTickets);
supportRouter.post("/admin/tickets/:id/reply", requireRole(["admin"]), SupportController.replyAdminTicket);
supportRouter.patch("/admin/tickets/:id/status", requireRole(["admin"]), SupportController.updateTicketStatus);
supportRouter.patch("/admin/tickets/:id/priority", requireRole(["admin"]), SupportController.updateTicketPriority);
supportRouter.patch("/admin/tickets/:id/assign", requireRole(["admin"]), SupportController.assignTicket);

// Admin Knowledgebase Management
supportRouter.get("/admin/articles", requireRole(["admin"]), SupportController.getAdminArticles);
supportRouter.post("/admin/articles", requireRole(["admin"]), SupportController.createArticle);
supportRouter.put("/admin/articles/:id", requireRole(["admin"]), SupportController.updateArticle);
supportRouter.delete("/admin/articles/:id", requireRole(["admin"]), SupportController.deleteArticle);

supportRouter.get("/admin/faqs", requireRole(["admin"]), SupportController.getAdminFAQs);
supportRouter.post("/admin/faqs", requireRole(["admin"]), SupportController.createFAQ);
supportRouter.put("/admin/faqs/:id", requireRole(["admin"]), SupportController.updateFAQ);
supportRouter.delete("/admin/faqs/:id", requireRole(["admin"]), SupportController.deleteFAQ);

