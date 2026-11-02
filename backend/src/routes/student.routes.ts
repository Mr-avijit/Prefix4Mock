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

// Student Mock Exams
studentRouter.get("/mocks/available", requireRole(["student", "admin"]), StudentController.getAvailableMocks);
studentRouter.post("/mocks/start", requireRole(["student", "admin"]), StudentController.startMock);
studentRouter.post("/mocks/save-answer", requireRole(["student", "admin"]), StudentController.saveAnswer);
studentRouter.post("/mocks/heartbeat", requireRole(["student", "admin"]), StudentController.heartbeat);
studentRouter.post("/mocks/submit", requireRole(["student", "admin"]), StudentController.submitMock);
studentRouter.get("/mocks/history", requireRole(["student", "admin"]), StudentController.getMockHistory);
studentRouter.get("/mocks/history/:sessionId", requireRole(["student", "admin"]), StudentController.getMockHistorySession);
studentRouter.get("/mocks/session/:id", requireRole(["student", "admin"]), StudentController.getSessionDetails);

// Open Mock Wizard & Testing
studentRouter.get("/mocks/open/config", StudentController.getOpenMockConfig);
studentRouter.get("/mocks/open/taxonomy", StudentController.getOpenMockTaxonomy);
studentRouter.post("/mocks/open/session", requireRole(["student", "aspirant", "admin"]), StudentController.createOpenMockSession);
studentRouter.post("/mocks/open/wizard", requireRole(["student", "aspirant", "admin"]), StudentController.saveOpenMockWizard);
studentRouter.post("/mocks/open/start", requireRole(["student", "aspirant", "admin"]), StudentController.startOpenMock);
