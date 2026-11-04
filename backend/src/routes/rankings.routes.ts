import { Router } from "express";
import { RankingsController } from "../controllers/rankings.controller";
import { requireRole } from "../middleware/role.middleware";

export const rankingsRouter = Router();

// Admin Rankings Management endpoints
rankingsRouter.get("/summary", requireRole(["admin"]), RankingsController.getSummary);
rankingsRouter.get("/list", requireRole(["admin"]), RankingsController.getList);
rankingsRouter.get("/user/:userId/analytics", requireRole(["admin"]), RankingsController.getAnalytics);
rankingsRouter.post("/user/:userId/notes", requireRole(["admin"]), RankingsController.saveNotes);

