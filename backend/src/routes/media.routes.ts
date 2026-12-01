import { Router } from "express";
import { MediaController } from "../controllers/media.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";
import { requireExpertApproved } from "../middleware/expert-approval.middleware";

export const mediaRouter = Router();

// All media endpoints require authenticated session and completed onboarding
mediaRouter.use(requireAuth, requireOnboardingComplete);

// Generate presigned PUT URL for client-side upload to Cloudflare R2 (Requires verified expert or admin)
mediaRouter.post("/request-upload", requireRole(["admin", "expert"]), requireExpertApproved, MediaController.requestUploadUrl);

// Authenticated same-origin binary upload proxy -> Cloudflare R2 (avoids browser R2 CORS preflight failures)
mediaRouter.post("/upload", requireRole(["admin", "expert"]), requireExpertApproved, MediaController.uploadDirect);

// Finalize upload, verify binary with Sharp, and persist to database (Requires verified expert or admin)
mediaRouter.post("/finalize", requireRole(["admin", "expert"]), requireExpertApproved, MediaController.finalizeUpload);

// Retrieve presigned download URL for a storage key or media asset
mediaRouter.get("/url", MediaController.getMediaUrl);
mediaRouter.get("/:id/url", MediaController.getMediaUrl);

// Delete media asset from R2 and database (with RBAC enforcement and verified expert status)
mediaRouter.delete("/:id", requireRole(["admin", "expert"]), requireExpertApproved, MediaController.deleteMedia);

