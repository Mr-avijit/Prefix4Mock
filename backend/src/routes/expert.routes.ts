import { Router } from "express";
import { ExpertController } from "../controllers/expert.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";
import { requireExpertApproved } from "../middleware/expert-approval.middleware";

export const expertRouter = Router();

// Mandatory Onboarding Access Gate: Incomplete experts cannot access dashboard APIs
expertRouter.use(requireAuth, requireOnboardingComplete);

expertRouter.get("/dashboard/summary", requireRole(["expert", "admin"]), ExpertController.getDashboardSummary);
expertRouter.get("/mocks/summary", requireRole(["expert", "admin"]), ExpertController.getSessionSummary);
expertRouter.get("/mocks", requireRole(["expert", "admin"]), ExpertController.getMocks);
expertRouter.post("/mocks/draft", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.saveDraftSession);
expertRouter.post("/mocks/upload-media", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.uploadMockMedia);
expertRouter.post("/mocks", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.createMock);
expertRouter.get("/mocks/:id", requireRole(["expert", "admin"]), ExpertController.getMockById);
expertRouter.put("/mocks/:id", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.updateMock);
expertRouter.delete("/mocks/:id", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.deleteMock);
expertRouter.post("/mocks/:id/discard", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.discardDraftSession);
expertRouter.post("/mocks/:id/questions/reserve", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.reserveSessionQuestions);
expertRouter.post("/mocks/:id/questions/heartbeat", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.heartbeatSessionQuestions);
expertRouter.put("/mocks/:id/questions/reorder", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.reorderSessionQuestions);
expertRouter.delete("/mocks/:id/questions/:questionId", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.releaseSessionQuestion);
expertRouter.post("/mocks/:id/submit", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.submitMockForReview);
expertRouter.get("/mocks/:id/analytics", requireRole(["expert", "admin"]), ExpertController.getMockAnalytics);
expertRouter.get("/mocks/:id/participants", requireRole(["expert", "admin"]), ExpertController.getMockParticipants);
expertRouter.get("/mocks/:id/entry-key", requireRole(["expert", "admin"]), ExpertController.getEntryKey);
expertRouter.post("/mocks/:id/regenerate-entry-key", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.regenerateEntryKey);
expertRouter.get("/mocks/:id/control-room", requireRole(["expert", "admin"]), ExpertController.getControlRoom);
expertRouter.post("/mocks/:id/control-room", requireRole(["expert", "admin"]), requireExpertApproved, ExpertController.postControlRoom);
