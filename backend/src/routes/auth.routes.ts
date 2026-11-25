import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware";

export const authRouter = Router();

// 1. Direct Google OAuth 2.0 endpoints
authRouter.get("/google", AuthController.initiateGoogleAuth);
authRouter.post("/google", AuthController.initiateGoogleAuth);
authRouter.get("/google/callback", AuthController.handleGoogleCallback);

// 2. Native Email + OTP endpoints
authRouter.post("/email/send-otp", AuthController.sendEmailOtp);
authRouter.post("/email/verify-otp", AuthController.verifyEmailOtp);

// Aliases for backward compatibility
authRouter.post("/otp/send", AuthController.sendEmailOtp);
authRouter.post("/otp/verify", AuthController.verifyEmailOtp);

// 3. User & Session Lifecycle endpoints
authRouter.get("/me", requireAuth, AuthController.getMe);
authRouter.get("/session", requireAuth, AuthController.getSession);
authRouter.post("/refresh", AuthController.handleTokenRefresh);
authRouter.post("/session/refresh", AuthController.refreshSession);
authRouter.get("/sessions", requireAuth, AuthController.listSessions);
authRouter.delete("/sessions/other", requireAuth, AuthController.revokeOtherSessions);
authRouter.delete("/sessions/:id", requireAuth, AuthController.revokeSpecificSession);
authRouter.post("/logout", optionalAuth, AuthController.logout);
authRouter.post("/logout-all", requireAuth, AuthController.logoutAll);
authRouter.post("/switch-role", requireAuth, AuthController.switchRole);

// 4. Registration & Draft Lifecycle endpoints
authRouter.post("/register/complete", requireAuth, AuthController.completeRegistration);
authRouter.get("/registration-draft", requireAuth, AuthController.getRegistrationDraft);
authRouter.put("/registration-draft", requireAuth, AuthController.saveRegistrationDraft);
authRouter.post("/registration-draft", requireAuth, AuthController.saveRegistrationDraft);
authRouter.delete("/registration-draft", requireAuth, AuthController.deleteRegistrationDraft);
authRouter.get("/registration-status", requireAuth, AuthController.getRegistrationStatus);

// 5. Onboarding endpoints
authRouter.get("/onboarding/state", requireAuth, AuthController.getOnboardingState);
authRouter.put("/onboarding/student", requireAuth, AuthController.saveStudentOnboarding);
authRouter.put("/onboarding/aspirant", requireAuth, AuthController.saveAspirantOnboarding);
authRouter.put("/onboarding/expert", requireAuth, AuthController.saveExpertOnboarding);
authRouter.post("/onboarding/complete", requireAuth, AuthController.completeOnboarding);
