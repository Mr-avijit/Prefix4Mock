// backend/src/routes/library.routes.ts
import { Router } from "express";
import { LibraryController } from "../controllers/library.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const libraryRouter = Router();

// All library actions require authenticated session
libraryRouter.use(requireAuth);

// 1. Presigned Upload Request (Admin or Expert)
libraryRouter.post(
  "/request-upload",
  requireRole(["admin", "expert"]),
  LibraryController.requestUpload
);

// 2. Finalize & Create Resource (Expert or Admin)
libraryRouter.post(
  "/",
  requireRole(["admin", "expert"]),
  LibraryController.createResource
);

// 3. Role-Scoped Resource Catalogs & Expert Analytics
libraryRouter.get("/student", requireRole(["student", "admin"]), LibraryController.getStudentCatalog);
libraryRouter.get("/aspirant/summary", requireRole(["aspirant", "admin"]), LibraryController.getAspirantSummary);
libraryRouter.get("/aspirant", requireRole(["aspirant", "admin"]), LibraryController.getAspirantCatalog);
libraryRouter.get("/expert/analytics", requireRole(["expert", "admin"]), LibraryController.getExpertAnalytics);
libraryRouter.get("/expert", requireRole(["expert", "admin"]), LibraryController.getExpertCatalog);

// 4. Expert Resource Management & Moderation Submission
libraryRouter.post("/:id/submit-review", requireRole(["expert", "admin"]), LibraryController.submitForModeration);
libraryRouter.put("/:id", requireRole(["expert", "admin"]), LibraryController.updateResource);
libraryRouter.delete("/:id", requireRole(["expert", "admin"]), LibraryController.deleteResource);

// 5. Resource Details & Secure Access URL Generation
libraryRouter.get("/:id", LibraryController.getResourceDetails);
libraryRouter.get("/:id/access", LibraryController.getResourceAccess);

// 6. Bookmark Toggle
libraryRouter.post("/:id/bookmark", LibraryController.toggleBookmark);
