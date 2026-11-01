import { Router } from "express";
import { ExpertController } from "../controllers/expert.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const expertRouter = Router();

expertRouter.get("/mocks", requireAuth, requireRole(["expert", "admin"]), ExpertController.getMocks);
expertRouter.post("/mocks", requireAuth, requireRole(["expert", "admin"]), ExpertController.createMock);
expertRouter.get("/mocks/:id", requireAuth, requireRole(["expert", "admin"]), ExpertController.getMockById);
expertRouter.put("/mocks/:id", requireAuth, requireRole(["expert", "admin"]), ExpertController.updateMock);
expertRouter.post("/mocks/:id/submit", requireAuth, requireRole(["expert", "admin"]), ExpertController.submitMockForReview);
