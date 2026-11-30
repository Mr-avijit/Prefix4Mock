import { Router } from "express";
import { RankingsController } from "../controllers/rankings.controller";
import { requireAdmin } from "../middleware/admin-auth.middleware";

export const rankingsRouter = Router();

// Admin Rankings Management endpoints - Protected with requireAdmin ([requireAuth, verifyAdminAuthorization])
rankingsRouter.get("/taxonomy", requireAdmin, RankingsController.getTaxonomy);
rankingsRouter.get("/summary", requireAdmin, RankingsController.getSummary);
rankingsRouter.get("/list", requireAdmin, RankingsController.getList);
rankingsRouter.get("/user/:userId/analytics", requireAdmin, RankingsController.getAnalytics);
rankingsRouter.get("/user/:userId/notes", requireAdmin, RankingsController.getNotes);
rankingsRouter.post("/user/:userId/notes", requireAdmin, RankingsController.saveNotes);
rankingsRouter.patch("/notes/:noteId", requireAdmin, RankingsController.updateNote);
rankingsRouter.delete("/notes/:noteId", requireAdmin, RankingsController.deleteNote);
rankingsRouter.post("/bulk-action", requireAdmin, RankingsController.executeBulkAction);
rankingsRouter.post("/user/:userId/status", requireAdmin, RankingsController.updateStatus);
rankingsRouter.get("/export", requireAdmin, RankingsController.exportCSV);
rankingsRouter.post("/export", requireAdmin, RankingsController.exportCSV);

