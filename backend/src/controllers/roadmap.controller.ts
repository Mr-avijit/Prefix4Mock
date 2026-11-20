// backend/src/controllers/roadmap.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { RoadmapService } from "../services/roadmap.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class RoadmapController {
  /**
   * 1. Public / Aspirant: List Published Roadmaps
   */
  static async listRoadmaps(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { search, exam_id, difficulty, access_type, sort, page, limit } = req.query;
      const userId = req.user?.id;

      const data = await RoadmapService.listPublishedRoadmaps(
        {
          search: search as string,
          exam_id: exam_id as string,
          difficulty: difficulty as string,
          access_type: access_type as string,
          sort: sort as any,
          page: page ? Number(page) : 1,
          limit: limit ? Number(limit) : 20,
        },
        userId
      );

      sendSuccess(res, data, "Roadmaps retrieved successfully.");
    } catch (err: any) {
      logger.error("[RoadmapController.listRoadmaps] Error:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * 2. Public / Aspirant: Get Roadmap Details & Hierarchy
   */
  static async getRoadmapDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      const userRole = req.user?.role;

      const data = await RoadmapService.getRoadmapDetails(id, userId, userRole);
      sendSuccess(res, data, "Roadmap details retrieved.");
    } catch (err: any) {
      logger.error("[RoadmapController.getRoadmapDetails] Error:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else if (err.message.startsWith("FORBIDDEN")) {
        sendError(res, err.message, 403);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 3. Aspirant: Enroll in Roadmap
   */
  static async enroll(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { id } = req.params;
      const { targetDate, dailyGoalMinutes } = req.body;

      const result = await RoadmapService.enroll(user.id, user.role, id, {
        targetDate,
        dailyGoalMinutes,
      });

      sendSuccess(res, result.enrollment, result.message);
    } catch (err: any) {
      logger.error("[RoadmapController.enroll] Error:", err.message);
      if (err.message.startsWith("ROLE_ISOLATION") || err.message.startsWith("SUBSCRIPTION")) {
        sendError(res, err.message, 403);
      } else if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 4. Aspirant: Get Personal Enrollments
   */
  static async getMyEnrollments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { status } = req.query;
      const data = await RoadmapService.getUserEnrollments(user.id, status as string);

      sendSuccess(res, data, "User enrollments retrieved.");
    } catch (err: any) {
      logger.error("[RoadmapController.getMyEnrollments] Error:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * 5. Aspirant: Update Task Progress
   */
  static async updateTaskProgress(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { taskId } = req.params;
      const { status, notes, timeSpentMinutes } = req.body;

      const data = await RoadmapService.updateTaskStatus(
        user.id,
        taskId,
        status || "completed",
        notes,
        timeSpentMinutes
      );

      sendSuccess(res, data, "Task progress updated.");
    } catch (err: any) {
      logger.error("[RoadmapController.updateTaskProgress] Error:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else if (err.message.startsWith("FORBIDDEN")) {
        sendError(res, err.message, 403);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 6. Aspirant: Dashboard Active Roadmap Widget
   */
  static async getDashboardWidget(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const data = await RoadmapService.getAspirantDashboardRoadmap(user.id);
      sendSuccess(res, data, "Dashboard roadmap widget data retrieved.");
    } catch (err: any) {
      logger.error("[RoadmapController.getDashboardWidget] Error:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * 7. Admin: Create Roadmap
   */
  static async createRoadmap(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const data = await RoadmapService.createRoadmap(user.id, req.body);
      sendSuccess(res, data, "Roadmap created successfully.", 201);
    } catch (err: any) {
      logger.error("[RoadmapController.createRoadmap] Error:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * 8. Admin: Update Roadmap Metadata
   */
  static async updateRoadmap(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { id } = req.params;
      const data = await RoadmapService.updateRoadmap(user.id, id, req.body);
      sendSuccess(res, data, "Roadmap updated successfully.");
    } catch (err: any) {
      logger.error("[RoadmapController.updateRoadmap] Error:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 9. Admin: Delete Roadmap
   */
  static async deleteRoadmap(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { id } = req.params;
      const data = await RoadmapService.deleteRoadmap(user.id, id);
      sendSuccess(res, data, "Roadmap deleted successfully.");
    } catch (err: any) {
      logger.error("[RoadmapController.deleteRoadmap] Error:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else if (err.message.startsWith("CANNOT_DELETE_ENROLLED_ROADMAP")) {
        sendError(res, err.message, 400);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 10. Admin: Publish / Unpublish Roadmap
   */
  static async publishRoadmap(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { id } = req.params;
      const { publish } = req.body;

      const data = await RoadmapService.setPublishStatus(user.id, id, Boolean(publish));
      sendSuccess(res, data, `Roadmap ${publish ? "published" : "unpublished"} successfully.`);
    } catch (err: any) {
      logger.error("[RoadmapController.publishRoadmap] Error:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 10b. Admin: Archive Roadmap
   */
  static async archiveRoadmap(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { id } = req.params;
      const data = await RoadmapService.archiveRoadmap(user.id, id);
      sendSuccess(res, data, "Roadmap archived successfully. Progress history preserved.");
    } catch (err: any) {
      logger.error("[RoadmapController.archiveRoadmap] Error:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 10c. Admin: Unarchive Roadmap
   */
  static async unarchiveRoadmap(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { id } = req.params;
      const data = await RoadmapService.unarchiveRoadmap(user.id, id);
      sendSuccess(res, data, "Roadmap restored to draft successfully.");
    } catch (err: any) {
      logger.error("[RoadmapController.unarchiveRoadmap] Error:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 11. Admin: Save Structure (Phases, Milestones & Tasks)
   */
  static async saveStructure(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { id } = req.params;
      const { phases } = req.body;

      const data = await RoadmapService.saveRoadmapStructure(user.id, id, phases || []);
      sendSuccess(res, data, "Roadmap structure saved successfully.");
    } catch (err: any) {
      logger.error("[RoadmapController.saveStructure] Error:", err.message);
      if (err.message.startsWith("NOT_FOUND")) {
        sendError(res, err.message, 404);
      } else if (err.message.startsWith("STRUCTURE_PROGRESS_CONFLICT")) {
        sendError(res, err.message, 400);
      } else {
        sendError(res, err.message, 500);
      }
    }
  }

  /**
   * 12. Admin: List All Roadmaps (With Drafts and Archived)
   */
  static async listRoadmapsAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { search, exam_id, difficulty, access_type, status, sort, page, limit } = req.query;

      const data = await RoadmapService.listAllRoadmapsAdmin({
        search: search as string,
        exam_id: exam_id as string,
        difficulty: difficulty as string,
        access_type: access_type as string,
        status: status as string,
        sort: sort as any,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 20,
      });

      sendSuccess(res, data, "Administrative roadmaps retrieved successfully.");
    } catch (err: any) {
      logger.error("[RoadmapController.listRoadmapsAdmin] Error:", err.message);
      sendError(res, err.message, 500);
    }
  }

  /**
   * 12. Admin: Analytics
   */
  static async getAdminAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const data = await RoadmapService.getAdminAnalytics();
      sendSuccess(res, data, "Admin roadmap analytics retrieved.");
    } catch (err: any) {
      logger.error("[RoadmapController.getAdminAnalytics] Error:", err.message);
      sendError(res, err.message, 500);
    }
  }
}
