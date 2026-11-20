// backend/src/routes/admin-roadmap.routes.ts
import { Router } from "express";
import { RoadmapController } from "../controllers/roadmap.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const adminRoadmapRouter = Router();

// All administrative roadmap routes require Admin authorization
adminRoadmapRouter.use(requireAuth);
adminRoadmapRouter.use(requireRole(["admin"]));

adminRoadmapRouter.get("/analytics", RoadmapController.getAdminAnalytics);
adminRoadmapRouter.get("/", RoadmapController.listRoadmapsAdmin);
adminRoadmapRouter.post("/", RoadmapController.createRoadmap);
adminRoadmapRouter.put("/:id", RoadmapController.updateRoadmap);
adminRoadmapRouter.delete("/:id", RoadmapController.deleteRoadmap);
adminRoadmapRouter.post("/:id/publish", RoadmapController.publishRoadmap);
adminRoadmapRouter.post("/:id/archive", RoadmapController.archiveRoadmap);
adminRoadmapRouter.post("/:id/unarchive", RoadmapController.unarchiveRoadmap);
adminRoadmapRouter.post("/:id/structure", RoadmapController.saveStructure);
