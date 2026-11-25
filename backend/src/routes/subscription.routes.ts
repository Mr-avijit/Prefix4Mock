import { Router } from "express";
import { SubscriptionController } from "../controllers/subscription.controller";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware";

export const subscriptionRouter = Router();

subscriptionRouter.get("/details", requireAuth, SubscriptionController.getSubscriptionDetails);
subscriptionRouter.get("/catalog", optionalAuth, SubscriptionController.getPlanCatalog);
subscriptionRouter.get("/coupons/public", optionalAuth, SubscriptionController.getPublicCoupons);
subscriptionRouter.get("/usage-history", requireAuth, SubscriptionController.getUsageHistory);
subscriptionRouter.get("/entitlement", requireAuth, SubscriptionController.getEntitlementStatus);
subscriptionRouter.get("/eligibility", requireAuth, SubscriptionController.checkEligibility);
subscriptionRouter.get("/minor-eligibility", requireAuth, SubscriptionController.getMinorEligibility);
subscriptionRouter.post("/create-order", requireAuth, SubscriptionController.createOrder);
subscriptionRouter.post("/create-checkout", requireAuth, SubscriptionController.createCheckout);
subscriptionRouter.post("/verify-payment", requireAuth, SubscriptionController.verifyPayment);
subscriptionRouter.post("/validate-coupon", requireAuth, SubscriptionController.validateCoupon);
subscriptionRouter.post("/calculate-proration", requireAuth, SubscriptionController.calculateProration);
subscriptionRouter.post("/cancel-autorenew", requireAuth, SubscriptionController.cancelAutoRenew);
subscriptionRouter.post("/request-refund", requireAuth, SubscriptionController.requestRefund);
subscriptionRouter.get("/refunds", requireAuth, SubscriptionController.getUserRefunds);
subscriptionRouter.get("/billing-address", requireAuth, SubscriptionController.getBillingAddress);
subscriptionRouter.post("/billing-address", requireAuth, SubscriptionController.saveBillingAddress);
subscriptionRouter.get("/invoices/:id/pdf", requireAuth, SubscriptionController.generateInvoicePdf);
subscriptionRouter.put("/auto-renew", requireAuth, SubscriptionController.toggleAutoRenew);
