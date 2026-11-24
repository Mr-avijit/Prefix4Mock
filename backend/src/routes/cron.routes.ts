import { Router } from "express";
import { CronController } from "../controllers/cron.controller";

export const cronRouter = Router();

cronRouter.post("/subscription-expiry", CronController.runSubscriptionExpiry);
cronRouter.get("/subscription-expiry", CronController.runSubscriptionExpiry);

cronRouter.post("/reservations/cleanup", CronController.cleanupReservations);
cronRouter.get("/reservations/cleanup", CronController.cleanupReservations);

cronRouter.post("/partner/maturation", CronController.runPartnerMaturation);
cronRouter.get("/partner/maturation", CronController.runPartnerMaturation);

cronRouter.post("/referral-outbox", CronController.runReferralOutbox);
cronRouter.get("/referral-outbox", CronController.runReferralOutbox);

cronRouter.post("/financial-reconciliation", CronController.runFinancialReconciliation);
cronRouter.get("/financial-reconciliation", CronController.runFinancialReconciliation);
