// backend/src/routes/referral.routes.ts
import { Router } from "express";
import { ReferralController } from "../controllers/referral.controller";
import { authenticateToken } from "../middleware/auth.middleware";
import { requirePartner } from "../middleware/partner-auth.middleware";

export const referralRouter = Router();

// Public referral discovery & capture
referralRouter.get("/validate/:code", ReferralController.validateReferralCode);
referralRouter.post("/capture", ReferralController.captureReferral);

// Authenticated user endpoints
referralRouter.get("/me", authenticateToken, ReferralController.getMyReferralIdentity);
referralRouter.get("/attribution/status", authenticateToken, ReferralController.getUserAttributionStatus);

// Authenticated partner self-service endpoints
referralRouter.get("/partner", requirePartner, ReferralController.getPartnerReferrals);
