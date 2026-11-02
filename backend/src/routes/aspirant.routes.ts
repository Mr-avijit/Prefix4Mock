import { Router } from "express";
import { AspirantController } from "../controllers/aspirant.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";

export const aspirantRouter = Router();

// Mandatory Onboarding Access Gate: Incomplete aspirants cannot access dashboard APIs
aspirantRouter.use(requireAuth, requireOnboardingComplete);

aspirantRouter.get("/dashboard/summary", requireRole(["aspirant", "admin"]), AspirantController.getDashboardSummary);
aspirantRouter.get("/leaderboard", requireRole(["aspirant", "admin"]), AspirantController.getLeaderboard);
aspirantRouter.get("/performance/history", requireRole(["aspirant", "admin"]), AspirantController.getPerformanceHistory);
