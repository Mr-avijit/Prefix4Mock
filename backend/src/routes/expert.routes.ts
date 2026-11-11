import { Router } from "express";
import { ExpertController } from "../controllers/expert.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";

export const expertRouter = Router();

// Mandatory Onboarding Access Gate: Incomplete experts cannot access dashboard APIs
expertRouter.use(requireAuth, requireOnboardingComplete);

expertRouter.get("/dashboard/summary", requireRole(["expert", "admin"]), ExpertController.getDashboardSummary);
expertRouter.get("/mocks/summary", requireRole(["expert", "admin"]), ExpertController.getSessionSummary);
expertRouter.get("/mocks", requireRole(["expert", "admin"]), ExpertController.getMocks);
expertRouter.post("/mocks", requireRole(["expert", "admin"]), ExpertController.createMock);
expertRouter.get("/mocks/:id", requireRole(["expert", "admin"]), ExpertController.getMockById);
expertRouter.put("/mocks/:id", requireRole(["expert", "admin"]), ExpertController.updateMock);
expertRouter.delete("/mocks/:id", requireRole(["expert", "admin"]), ExpertController.deleteMock);
expertRouter.post("/mocks/:id/submit", requireRole(["expert", "admin"]), ExpertController.submitMockForReview);
expertRouter.get("/mocks/:id/analytics", requireRole(["expert", "admin"]), ExpertController.getMockAnalytics);
expertRouter.get("/mocks/:id/participants", requireRole(["expert", "admin"]), ExpertController.getMockParticipants);
expertRouter.get("/mocks/:id/entry-key", requireRole(["expert", "admin"]), ExpertController.getEntryKey);
expertRouter.post("/mocks/:id/regenerate-entry-key", requireRole(["expert", "admin"]), ExpertController.regenerateEntryKey);
expertRouter.get("/mocks/:id/control-room", requireRole(["expert", "admin"]), ExpertController.getControlRoom);
expertRouter.post("/mocks/:id/control-room", requireRole(["expert", "admin"]), ExpertController.postControlRoom);
