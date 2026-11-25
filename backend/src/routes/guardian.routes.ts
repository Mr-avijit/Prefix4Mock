import { Router } from "express";
import { GuardianController } from "../controllers/guardian.controller";
import { authenticateToken } from "../middleware/auth.middleware";

export const guardianRouter = Router();

// =============================================================================
// PUBLIC GUARDIAN AUTHORIZATION ENDPOINTS (Guarded by cryptographic token)
// =============================================================================
guardianRouter.get("/consent-session", GuardianController.getConsentSession);
guardianRouter.post("/consent-session", GuardianController.getConsentSession);
guardianRouter.post("/consent-action", GuardianController.processConsentAction);

// =============================================================================
// AUTHENTICATED MINOR / ACCOUNT ENDPOINTS
// =============================================================================
guardianRouter.post("/initiate", authenticateToken, GuardianController.initiateVerification);
guardianRouter.post("/resend", authenticateToken, GuardianController.resendVerification);
guardianRouter.post("/verify", authenticateToken, GuardianController.verifyContact);
guardianRouter.get("/status", authenticateToken, GuardianController.getWorkflowStatus);
guardianRouter.post("/consent", authenticateToken, GuardianController.submitConsent); // Rejection endpoint
guardianRouter.post("/revoke", authenticateToken, GuardianController.revokeConsent);
