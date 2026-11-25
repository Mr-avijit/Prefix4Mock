// backend/src/routes/roadmap.routes.ts
import { Router } from "express";
import { RoadmapController } from "../controllers/roadmap.controller";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";

export const roadmapRouter = Router();

// Public / Aspirant Discovery (optionalAuth allows personal enrollment indicators)
roadmapRouter.get("/", optionalAuth, RoadmapController.listRoadmaps);
roadmapRouter.get("/my-enrollments", requireAuth, requireOnboardingComplete, requireRole(["aspirant", "admin"]), RoadmapController.getMyEnrollments);
roadmapRouter.get("/dashboard-widget", requireAuth, requireOnboardingComplete, requireRole(["aspirant", "admin"]), RoadmapController.getDashboardWidget);
roadmapRouter.get("/:id", optionalAuth, RoadmapController.getRoadmapDetails);

// Aspirant Enrollment & Task Progress (Enforces completed onboarding)
roadmapRouter.post("/:id/enroll", requireAuth, requireOnboardingComplete, requireRole(["aspirant", "admin"]), RoadmapController.enroll);
roadmapRouter.post("/tasks/:taskId/progress", requireAuth, requireOnboardingComplete, requireRole(["aspirant", "admin"]), RoadmapController.updateTaskProgress);
