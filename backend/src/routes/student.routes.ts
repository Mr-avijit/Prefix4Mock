import { Router } from "express";
import { StudentController } from "../controllers/student.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const studentRouter = Router();

// Student Dashboard & Analytics
studentRouter.get("/dashboard/summary", requireAuth, requireRole(["student", "admin"]), StudentController.getDashboardSummary);
studentRouter.get("/leaderboard", requireAuth, requireRole(["student", "admin"]), StudentController.getLeaderboard);
studentRouter.get("/performance/history", requireAuth, requireRole(["student", "admin"]), StudentController.getPerformanceHistory);

// Student Mock Exams
studentRouter.get("/mocks/available", requireAuth, requireRole(["student", "admin"]), StudentController.getAvailableMocks);
studentRouter.post("/mocks/start", requireAuth, requireRole(["student", "admin"]), StudentController.startMock);
studentRouter.post("/mocks/save-answer", requireAuth, requireRole(["student", "admin"]), StudentController.saveAnswer);
studentRouter.post("/mocks/heartbeat", requireAuth, requireRole(["student", "admin"]), StudentController.heartbeat);
studentRouter.post("/mocks/submit", requireAuth, requireRole(["student", "admin"]), StudentController.submitMock);
studentRouter.get("/mocks/history", requireAuth, requireRole(["student", "admin"]), StudentController.getMockHistory);
studentRouter.get("/mocks/history/:sessionId", requireAuth, requireRole(["student", "admin"]), StudentController.getMockHistorySession);
studentRouter.get("/mocks/session/:id", requireAuth, requireRole(["student", "admin"]), StudentController.getSessionDetails);

// Open Mock Wizard & Testing
studentRouter.get("/mocks/open/config", requireAuth, StudentController.getOpenMockConfig);
studentRouter.get("/mocks/open/taxonomy", requireAuth, StudentController.getOpenMockTaxonomy);
studentRouter.post("/mocks/open/session", requireAuth, requireRole(["student", "aspirant", "admin"]), StudentController.createOpenMockSession);
studentRouter.post("/mocks/open/wizard", requireAuth, requireRole(["student", "aspirant", "admin"]), StudentController.saveOpenMockWizard);
studentRouter.post("/mocks/open/start", requireAuth, requireRole(["student", "aspirant", "admin"]), StudentController.startOpenMock);
