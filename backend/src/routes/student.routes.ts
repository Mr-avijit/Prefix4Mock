import { Router } from "express";
import { StudentController } from "../controllers/student.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";

export const studentRouter = Router();

// Mandatory Onboarding Access Gate: Incomplete students cannot access dashboard APIs
studentRouter.use(requireAuth, requireOnboardingComplete);

// Student Dashboard & Analytics
studentRouter.get("/dashboard/summary", requireRole(["student", "admin"]), StudentController.getDashboardSummary);
studentRouter.get("/leaderboard", requireRole(["student", "admin"]), StudentController.getLeaderboard);
studentRouter.get("/performance/history", requireRole(["student", "admin"]), StudentController.getPerformanceHistory);

// Student & Aspirant Mock & Quiz Exams
studentRouter.get("/mocks/available", requireRole(["student", "aspirant", "admin"]), StudentController.getAvailableMocks);
studentRouter.get("/mocks/:mockId/details", requireRole(["student", "aspirant", "admin"]), StudentController.getSessionDetailsBeforeStart);
studentRouter.post("/mocks/:mockId/register", requireRole(["student", "aspirant", "admin"]), StudentController.registerForSession);
studentRouter.post("/mocks/start", requireRole(["student", "aspirant", "admin"]), StudentController.startMock);
studentRouter.post("/mocks/save-answer", requireRole(["student", "aspirant", "admin"]), StudentController.saveAnswer);
studentRouter.post("/mocks/heartbeat", requireRole(["student", "aspirant", "admin"]), StudentController.heartbeat);
studentRouter.post("/mocks/submit", requireRole(["student", "aspirant", "admin"]), StudentController.submitMock);
studentRouter.get("/mocks/history", requireRole(["student", "aspirant", "admin"]), StudentController.getMockHistory);
studentRouter.get("/mocks/history/:sessionId", requireRole(["student", "aspirant", "admin"]), StudentController.getMockHistorySession);
studentRouter.get("/mocks/session/:id", requireRole(["student", "aspirant", "admin"]), StudentController.getSessionDetails);

// Open Mock Wizard & Testing
studentRouter.get("/mocks/open/config", requireRole(["student", "aspirant", "admin"]), StudentController.getOpenMockConfig);
studentRouter.get("/mocks/open/taxonomy", requireRole(["student", "aspirant", "admin"]), StudentController.getOpenMockTaxonomy);
studentRouter.post("/mocks/open/session", requireRole(["student", "aspirant", "admin"]), StudentController.createOpenMockSession);
studentRouter.post("/mocks/open/wizard", requireRole(["student", "aspirant", "admin"]), StudentController.saveOpenMockWizard);
studentRouter.post("/mocks/open/start", requireRole(["student", "aspirant", "admin"]), StudentController.startOpenMock);
