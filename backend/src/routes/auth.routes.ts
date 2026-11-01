import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { requireAuth } from "../middleware/auth.middleware";

export const authRouter = Router();

// Direct Google OAuth 2.0 endpoints
authRouter.get("/google", AuthController.initiateGoogleAuth);
authRouter.get("/google/callback", AuthController.handleGoogleCallback);

// Session & Lifecycle endpoints
authRouter.get("/session", requireAuth, AuthController.getSession);
authRouter.post("/logout", requireAuth, AuthController.logout);

// Existing Email & OTP verification endpoints
authRouter.post("/otp/send", AuthController.sendEmailOtp);
authRouter.post("/otp/verify", AuthController.verifyEmailOtp);
authRouter.post("/register/complete", requireAuth, AuthController.completeRegistration);
authRouter.get("/onboarding/state", requireAuth, AuthController.getOnboardingState);
authRouter.post("/onboarding/complete", requireAuth, AuthController.completeOnboarding);
