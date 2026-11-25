import { Router } from "express";
import { WebhookController } from "../controllers/webhook.controller";

export const webhookRouter = Router();

webhookRouter.post("/razorpay", WebhookController.handleRazorpay);
webhookRouter.post("/payment", WebhookController.handlePaymentWebhook);
