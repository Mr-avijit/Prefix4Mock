// backend/src/routes/admin-partner.routes.ts
import { Router } from "express";
import { AdminPartnerController } from "../controllers/admin-partner.controller";
import { requireAdmin } from "../middleware/admin-auth.middleware";

export const adminPartnerRouter = Router();

// Enforce centralized admin authorization guard on all partner admin endpoints
adminPartnerRouter.use(requireAdmin);

// Schema status inspection (Migration 0063 readiness)
adminPartnerRouter.get("/schema-status", AdminPartnerController.getSchemaStatus);

// Helpers for creation and assignment
adminPartnerRouter.get("/eligible-users", AdminPartnerController.searchEligibleUsers);
adminPartnerRouter.get("/available-coupons", AdminPartnerController.getAvailableCoupons);

// Partner CRUD & Lifecycle
adminPartnerRouter.get("/", AdminPartnerController.listPartners);
adminPartnerRouter.post("/", AdminPartnerController.createPartner);
adminPartnerRouter.get("/:id", AdminPartnerController.getPartner);
adminPartnerRouter.put("/:id", AdminPartnerController.updatePartnerProfile);
adminPartnerRouter.patch("/:id/status", AdminPartnerController.updatePartnerStatus);
adminPartnerRouter.patch("/:id/share-percentage", AdminPartnerController.updatePartnerSharePercentage);

// Partner Coupon Management
adminPartnerRouter.get("/:id/coupons", AdminPartnerController.getPartnerCoupons);
adminPartnerRouter.post("/:id/coupons", AdminPartnerController.assignCoupon);
adminPartnerRouter.delete("/:id/coupons/:couponId", AdminPartnerController.unassignCoupon);
