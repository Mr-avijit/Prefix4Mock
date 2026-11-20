// backend/src/routes/admin-library.routes.ts
import { Router } from "express";
import { AdminLibraryController } from "../controllers/admin-library.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const adminLibraryRouter = Router();

// Strict Admin authorization guard
adminLibraryRouter.use(requireAuth, requireRole(["admin"]));

// Master Catalog List
adminLibraryRouter.get("/resources", AdminLibraryController.getResources);

// Analytics Overview
adminLibraryRouter.get("/analytics", AdminLibraryController.getAnalytics);

// Resource CRUD
adminLibraryRouter.post("/resources", AdminLibraryController.createResource);
adminLibraryRouter.put("/resources/:id", AdminLibraryController.updateResource);
adminLibraryRouter.delete("/resources/:id", AdminLibraryController.deleteResource);

// Expert Policy Controls
adminLibraryRouter.get("/expert-policy", AdminLibraryController.getExpertPolicy);
adminLibraryRouter.put("/expert-policy", AdminLibraryController.updateExpertPolicy);

// Moderation Queue & Actions
adminLibraryRouter.get("/moderation-queue", AdminLibraryController.getModerationQueue);
adminLibraryRouter.post("/moderation/:id/approve", AdminLibraryController.approveModeration);
adminLibraryRouter.post("/moderation/:id/reject", AdminLibraryController.rejectModeration);
