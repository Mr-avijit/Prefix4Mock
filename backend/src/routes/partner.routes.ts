// backend/src/routes/partner.routes.ts
import { Router } from "express";
import { PartnerController } from "../controllers/partner.controller";
import { requirePartner } from "../middleware/partner-auth.middleware";

export const partnerRouter = Router();

// Enforce fail-closed Partner authorization guard on all partner self-service endpoints
partnerRouter.use(requirePartner);

// Partner Self-Service Endpoints
partnerRouter.get("/profile", PartnerController.getProfile);
partnerRouter.get("/coupons", PartnerController.getCoupons);
partnerRouter.get("/dashboard-context", PartnerController.getDashboardContext);
partnerRouter.get("/performance-summary", PartnerController.getPerformanceSummary);
