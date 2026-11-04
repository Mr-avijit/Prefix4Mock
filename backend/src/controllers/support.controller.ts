import { Request, Response } from "express";
import { AuthenticatedRequest } from "../types";
import { SupportService } from "../services/support.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class SupportController {
  // Public help
  static async getPublicHelpData(_req: Request, res: Response): Promise<void> {
    try {
      const data = await SupportService.getPublicHelpData();
      sendSuccess(res, data);
    } catch (err: any) {
      logger.error("[SupportController.getPublicHelpData] Error:", err.message || err);
      sendError(res, err.message || "Failed to load public help data", 500);
    }
  }

  static async searchHelpContent(req: Request, res: Response): Promise<void> {
    try {
      const query = (req.query.query as string) || "";
      const role = (req.query.role as string) || undefined;
      const results = await SupportService.searchHelpContent(query, role);
      sendSuccess(res, results);
    } catch (err: any) {
      logger.error("[SupportController.searchHelpContent] Error:", err.message || err);
      sendError(res, err.message || "Failed to search help content", 500);
    }
  }

  static async getHelpArticleBySlug(req: Request, res: Response): Promise<void> {
    try {
      const { slug } = req.params;
      const article = await SupportService.getHelpArticleBySlug(slug);
      sendSuccess(res, { article });
    } catch (err: any) {
      logger.error("[SupportController.getHelpArticleBySlug] Error:", err.message || err);
      sendError(res, err.message || "Failed to load help article", 500);
    }
  }

  static async getUserHelpData(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const role = req.user?.role || (req.query.role as string) || "student";
      const data = await SupportService.getUserHelpData(role);
      sendSuccess(res, data);
    } catch (err: any) {
      logger.error("[SupportController.getUserHelpData] Error:", err.message || err);
      sendError(res, err.message || "Failed to load user help data", 500);
    }
  }

  // User tickets
  static async getUserTickets(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const tickets = await SupportService.getUserTickets({
        id: req.user.id,
        role: req.user.role,
        email: req.user.email,
      });
      sendSuccess(res, { tickets });
    } catch (err: any) {
      logger.error("[SupportController.getUserTickets] Error:", err.message || err);
      sendError(res, err.message || "Failed to load user tickets", 500);
    }
  }

  static async getTicketDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const details = await SupportService.getTicketDetails(id, {
        id: req.user.id,
        role: req.user.role,
        email: req.user.email,
      });
      sendSuccess(res, details);
    } catch (err: any) {
      logger.error("[SupportController.getTicketDetails] Error:", err.message || err);
      sendError(res, err.message || "Failed to load ticket details", 500);
    }
  }

  static async createSupportTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await SupportService.createSupportTicket(
        { id: req.user.id, role: req.user.role, email: req.user.email },
        req.body
      );
      sendSuccess(res, result, "Support ticket created successfully");
    } catch (err: any) {
      logger.error("[SupportController.createSupportTicket] Error:", err.message || err);
      sendError(res, err.message || "Failed to create support ticket", 500);
    }
  }

  static async addTicketMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const { message, attachments } = req.body;
      const result = await SupportService.addTicketMessage(
        { id: req.user.id, role: req.user.role, email: req.user.email },
        { ticketId: id, message, attachments }
      );
      sendSuccess(res, result, "Message sent successfully");
    } catch (err: any) {
      logger.error("[SupportController.addTicketMessage] Error:", err.message || err);
      sendError(res, err.message || "Failed to send message", 500);
    }
  }

  static async closeUserTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const result = await SupportService.closeUserTicket(id, {
        id: req.user.id,
        role: req.user.role,
        email: req.user.email,
      });
      sendSuccess(res, result, "Ticket closed successfully");
    } catch (err: any) {
      logger.error("[SupportController.closeUserTicket] Error:", err.message || err);
      sendError(res, err.message || "Failed to close ticket", 500);
    }
  }

  // Admin ticket management
  static async getAdminSupportDashboardKPIs(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const kpis = await SupportService.getAdminSupportDashboardKPIs();
      sendSuccess(res, kpis);
    } catch (err: any) {
      logger.error("[SupportController.getAdminSupportDashboardKPIs] Error:", err.message || err);
      sendError(res, err.message || "Failed to load support KPIs", 500);
    }
  }

  static async getAdminTickets(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const filters = req.query as any;
      if (filters.page) filters.page = parseInt(filters.page, 10);
      if (filters.limit) filters.limit = parseInt(filters.limit, 10);
      const result = await SupportService.getAdminTickets(filters);
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[SupportController.getAdminTickets] Error:", err.message || err);
      sendError(res, err.message || "Failed to load admin tickets", 500);
    }
  }

  static async replyAdminTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const { message, isInternal, attachments, newStatus } = req.body;
      const result = await SupportService.replyAdminTicket(
        { id: req.user.id },
        { ticketId: id, message, isInternal, attachments, newStatus }
      );
      sendSuccess(res, result, "Admin reply sent successfully");
    } catch (err: any) {
      logger.error("[SupportController.replyAdminTicket] Error:", err.message || err);
      sendError(res, err.message || "Failed to send admin reply", 500);
    }
  }

  static async updateTicketStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const result = await SupportService.updateTicketStatus({ ticketId: id, status });
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[SupportController.updateTicketStatus] Error:", err.message || err);
      sendError(res, err.message || "Failed to update ticket status", 500);
    }
  }

  static async updateTicketPriority(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { priority } = req.body;
      const result = await SupportService.updateTicketPriority({ ticketId: id, priority });
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[SupportController.updateTicketPriority] Error:", err.message || err);
      sendError(res, err.message || "Failed to update ticket priority", 500);
    }
  }

  static async assignTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { assignedTo } = req.body;
      const result = await SupportService.assignTicket({ ticketId: id, assignedTo });
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[SupportController.assignTicket] Error:", err.message || err);
      sendError(res, err.message || "Failed to assign ticket", 500);
    }
  }

  // Admin Articles & FAQs
  static async getAdminArticles(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = (req.query.search as string) || undefined;
      const articles = await SupportService.getAdminArticles(search);
      sendSuccess(res, { articles });
    } catch (err: any) {
      logger.error("[SupportController.getAdminArticles] Error:", err.message || err);
      sendError(res, err.message || "Failed to load admin articles", 500);
    }
  }

  static async createArticle(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const result = await SupportService.createArticle(req.user.id, req.body);
      sendSuccess(res, result, "Article created successfully");
    } catch (err: any) {
      logger.error("[SupportController.createArticle] Error:", err.message || err);
      sendError(res, err.message || "Failed to create article", 500);
    }
  }

  static async updateArticle(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await SupportService.updateArticle(id, req.body);
      sendSuccess(res, result, "Article updated successfully");
    } catch (err: any) {
      logger.error("[SupportController.updateArticle] Error:", err.message || err);
      sendError(res, err.message || "Failed to update article", 500);
    }
  }

  static async deleteArticle(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await SupportService.deleteArticle(id);
      sendSuccess(res, result, "Article deleted successfully");
    } catch (err: any) {
      logger.error("[SupportController.deleteArticle] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete article", 500);
    }
  }

  static async getAdminFAQs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = (req.query.search as string) || undefined;
      const faqs = await SupportService.getAdminFAQs(search);
      sendSuccess(res, { faqs });
    } catch (err: any) {
      logger.error("[SupportController.getAdminFAQs] Error:", err.message || err);
      sendError(res, err.message || "Failed to load admin FAQs", 500);
    }
  }

  static async createFAQ(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await SupportService.createFAQ(req.body);
      sendSuccess(res, result, "FAQ created successfully");
    } catch (err: any) {
      logger.error("[SupportController.createFAQ] Error:", err.message || err);
      sendError(res, err.message || "Failed to create FAQ", 500);
    }
  }

  static async updateFAQ(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await SupportService.updateFAQ(id, req.body);
      sendSuccess(res, result, "FAQ updated successfully");
    } catch (err: any) {
      logger.error("[SupportController.updateFAQ] Error:", err.message || err);
      sendError(res, err.message || "Failed to update FAQ", 500);
    }
  }

  static async deleteFAQ(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await SupportService.deleteFAQ(id);
      sendSuccess(res, result, "FAQ deleted successfully");
    } catch (err: any) {
      logger.error("[SupportController.deleteFAQ] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete FAQ", 500);
    }
  }
}

