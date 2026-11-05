import { Router } from "express";
import { MediaController } from "../controllers/media.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const mediaRouter = Router();

// All media endpoints require authenticated session
mediaRouter.use(requireAuth);

// Generate presigned PUT URL for client-side upload to Cloudflare R2
mediaRouter.post("/request-upload", requireRole(["admin", "expert"]), MediaController.requestUploadUrl);

// Finalize upload, verify binary with Sharp, and persist to database
mediaRouter.post("/finalize", requireRole(["admin", "expert"]), MediaController.finalizeUpload);

// Retrieve presigned download URL for a storage key or media asset
mediaRouter.get("/url", MediaController.getMediaUrl);
mediaRouter.get("/:id/url", MediaController.getMediaUrl);

// Delete media asset from R2 and database (with RBAC enforcement)
mediaRouter.delete("/:id", requireRole(["admin", "expert"]), MediaController.deleteMedia);

