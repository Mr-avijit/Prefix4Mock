// backend/src/routes/partner.routes.ts
import { Router } from "express";
import { PartnerController } from "../controllers/partner.controller";
import { PartnerPayoutProfileController } from "../controllers/partner-payout-profile.controller";
import { requirePartner } from "../middleware/partner-auth.middleware";
import { requireFinancialCsrf } from "../middleware/financial-csrf.middleware";
import { PostgresApiRateLimitStore, createRateLimiter } from "../middleware/rate-limit.middleware";

export const partnerRouter = Router();

const pgRateLimitStore = new PostgresApiRateLimitStore();

export const partnerPayoutProfileCreateLimiter = createRateLimiter({
  namespace: "partner_payout_profile_create",
  maxRequests: 5,
  windowMs: 15 * 60 * 1000,
  keyStrategy: "user_and_ip",
  store: pgRateLimitStore,
});

export const partnerPayoutProfileUpdateLimiter = createRateLimiter({
  namespace: "partner_payout_profile_update",
  maxRequests: 10,
  windowMs: 60 * 60 * 1000,
  keyStrategy: "user_and_ip",
  store: pgRateLimitStore,
});

export const partnerPayoutProfileReadLimiter = createRateLimiter({
  namespace: "partner_payout_profile_read",
  maxRequests: 60,
  windowMs: 60 * 1000,
  keyStrategy: "user_and_ip",
  store: pgRateLimitStore,
});

export const partnerAnalyticsReadLimiter = createRateLimiter({
  namespace: "partner_analytics_read",
  maxRequests: 60,
  windowMs: 60 * 1000,
  keyStrategy: "user_and_ip",
  store: pgRateLimitStore,
});

export const partnerEarningsReadLimiter = createRateLimiter({
  namespace: "partner_earnings_read",
  maxRequests: 60,
  windowMs: 60 * 1000,
  keyStrategy: "user_and_ip",
  store: pgRateLimitStore,
});

// Enforce fail-closed Partner authorization guard on all partner self-service endpoints
partnerRouter.use(requirePartner);

// Partner Self-Service Endpoints
partnerRouter.get("/profile", PartnerController.getProfile);
partnerRouter.get("/coupons", PartnerController.getCoupons);
partnerRouter.get("/dashboard-context", PartnerController.getDashboardContext);
partnerRouter.get(
  "/performance-summary",
  partnerAnalyticsReadLimiter.middleware,
  PartnerController.getPerformanceSummary
);
partnerRouter.get(
  "/earnings",
  partnerEarningsReadLimiter.middleware,
  PartnerController.getEarnings
);
partnerRouter.get(
  "/payouts/eligibility",
  partnerEarningsReadLimiter.middleware,
  PartnerController.getPayoutEligibility
);
partnerRouter.get(
  "/payouts",
  partnerEarningsReadLimiter.middleware,
  PartnerController.getPayoutHistory
);
partnerRouter.post(
  "/payouts",
  requireFinancialCsrf,
  partnerPayoutProfileCreateLimiter.middleware,
  PartnerController.requestPayout
);

// Partner Encrypted Payout Profile Endpoints (P2C.4B.1)
partnerRouter.post(
  "/payout-profile",
  requireFinancialCsrf,
  partnerPayoutProfileCreateLimiter.middleware,
  (req, res) => PartnerPayoutProfileController.createProfile(req as any, res)
);
partnerRouter.get(
  "/payout-profile",
  partnerPayoutProfileReadLimiter.middleware,
  (req, res) => PartnerPayoutProfileController.getProfile(req as any, res)
);
partnerRouter.put(
  "/payout-profile",
  requireFinancialCsrf,
  partnerPayoutProfileUpdateLimiter.middleware,
  (req, res) => PartnerPayoutProfileController.updateProfile(req as any, res)
);
partnerRouter.get(
  "/payout-profile/verification-status",
  partnerPayoutProfileReadLimiter.middleware,
  (req, res) => PartnerPayoutProfileController.getVerificationStatus(req as any, res)
);
