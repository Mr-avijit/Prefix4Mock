import { Router } from "express";
import { AspirantController } from "../controllers/aspirant.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const aspirantRouter = Router();

aspirantRouter.get("/dashboard/summary", requireAuth, requireRole(["aspirant", "admin"]), AspirantController.getDashboardSummary);
aspirantRouter.get("/leaderboard", requireAuth, requireRole(["aspirant", "admin"]), AspirantController.getLeaderboard);
aspirantRouter.get("/performance/history", requireAuth, requireRole(["aspirant", "admin"]), AspirantController.getPerformanceHistory);
