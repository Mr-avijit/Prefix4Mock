// backend/src/routes/admin-partner-kyc.routes.ts
import { Router } from "express";
import { AdminPartnerKycController } from "../controllers/admin-partner-kyc.controller";
import { requirePayoutCapability } from "../middleware/payout-auth.middleware";
import { PAYOUT_CAPABILITIES } from "../services/payout-rbac.service";
import { PostgresApiRateLimitStore, createRateLimiter } from "../middleware/rate-limit.middleware";

export const adminPartnerKycRouter = Router();

const pgRateLimitStore = new PostgresApiRateLimitStore();

export const adminPartnerKycReadLimiter = createRateLimiter({
  namespace: "admin_partner_kyc_read",
  maxRequests: 60,
  windowMs: 60 * 1000,
  keyStrategy: "user_and_ip",
  store: pgRateLimitStore,
});

// Read-only Admin Partner KYC Queue & Detail endpoints (P2C.4B.2C / P2C.4B.2D / P2C.4B.2E)
// Enforces fail-closed Admin session + dedicated PAYOUT_KYC_VIEW capability + Postgres rate limit.
// Generic PAYOUT_READ (e.g. settlement_operator) is strictly insufficient for KYC access.
// State-changing KYC actions (verify, approve, reject, reveal, bank verification) remain EXCLUDED.
adminPartnerKycRouter.get(
  "/",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW),
  adminPartnerKycReadLimiter.middleware,
  (req, res) => AdminPartnerKycController.listKycQueue(req as any, res)
);

adminPartnerKycRouter.get(
  "/:profileId",
  ...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW),
  adminPartnerKycReadLimiter.middleware,
  (req, res) => AdminPartnerKycController.getKycDetail(req as any, res)
);
