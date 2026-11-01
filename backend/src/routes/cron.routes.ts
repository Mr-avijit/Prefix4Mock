import { Router } from "express";
import { CronController } from "../controllers/cron.controller";

export const cronRouter = Router();

cronRouter.post("/subscription-expiry", CronController.runSubscriptionExpiry);
cronRouter.get("/subscription-expiry", CronController.runSubscriptionExpiry);
