import { Router } from "express";
import { AspirantController } from "../controllers/aspirant.controller";
import { StudentController } from "../controllers/student.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";

export const aspirantRouter = Router();

// Mandatory Onboarding Access Gate: Incomplete aspirants cannot access dashboard APIs
aspirantRouter.use(requireAuth, requireOnboardingComplete);

aspirantRouter.get("/dashboard/summary", requireRole(["aspirant", "admin"]), AspirantController.getDashboardSummary);
aspirantRouter.get("/leaderboard", requireRole(["aspirant", "admin"]), AspirantController.getLeaderboard);
aspirantRouter.get("/performance/history", requireRole(["aspirant", "admin"]), AspirantController.getPerformanceHistory);

// Aspirant Mock & Quiz Exams
aspirantRouter.get("/mocks/available", requireRole(["aspirant", "student", "admin"]), StudentController.getAvailableMocks);
aspirantRouter.get("/mocks/:mockId/details", requireRole(["aspirant", "student", "admin"]), StudentController.getSessionDetailsBeforeStart);
aspirantRouter.post("/mocks/:mockId/register", requireRole(["aspirant", "student", "admin"]), StudentController.registerForSession);
aspirantRouter.post("/mocks/start", requireRole(["aspirant", "student", "admin"]), StudentController.startMock);
aspirantRouter.post("/mocks/save-answer", requireRole(["aspirant", "student", "admin"]), StudentController.saveAnswer);
aspirantRouter.post("/mocks/heartbeat", requireRole(["aspirant", "student", "admin"]), StudentController.heartbeat);
aspirantRouter.post("/mocks/submit", requireRole(["aspirant", "student", "admin"]), StudentController.submitMock);
aspirantRouter.get("/mocks/history", requireRole(["aspirant", "student", "admin"]), StudentController.getMockHistory);
aspirantRouter.get("/mocks/history/:sessionId", requireRole(["aspirant", "student", "admin"]), StudentController.getMockHistorySession);
aspirantRouter.get("/mocks/session/:id", requireRole(["aspirant", "student", "admin"]), StudentController.getSessionDetails);
aspirantRouter.get("/mocks/open/config", requireRole(["aspirant", "student", "admin"]), StudentController.getOpenMockConfig);
aspirantRouter.get("/mocks/open/taxonomy", requireRole(["aspirant", "student", "admin"]), StudentController.getOpenMockTaxonomy);
aspirantRouter.post("/mocks/open/session", requireRole(["aspirant", "student", "admin"]), StudentController.createOpenMockSession);
aspirantRouter.post("/mocks/open/wizard", requireRole(["aspirant", "student", "admin"]), StudentController.saveOpenMockWizard);
aspirantRouter.post("/mocks/open/start", requireRole(["aspirant", "student", "admin"]), StudentController.startOpenMock);
