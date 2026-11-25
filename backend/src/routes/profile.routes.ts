import { Router } from "express";
import { ProfileController } from "../controllers/profile.controller";
import { AuthController } from "../controllers/auth.controller";
import { requireAuth } from "../middleware/auth.middleware";

export const profileRouter = Router();

profileRouter.get("/", requireAuth, ProfileController.getProfile);
profileRouter.put("/", requireAuth, ProfileController.updateProfile);
profileRouter.get("/schools/search", requireAuth, ProfileController.searchSchools);
profileRouter.post("/upload", requireAuth, ProfileController.uploadAvatar);

// Session & Device Management Endpoints
profileRouter.get("/sessions", requireAuth, AuthController.listSessions);
profileRouter.delete("/sessions/other", requireAuth, AuthController.revokeOtherSessions);
profileRouter.delete("/sessions/:id", requireAuth, AuthController.revokeSpecificSession);
