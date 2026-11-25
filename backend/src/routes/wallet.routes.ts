// backend/src/routes/wallet.routes.ts
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";
import { WalletController } from "../controllers/wallet.controller";

export const walletRouter = Router();

// All wallet routes require authentication and completed onboarding
walletRouter.use(requireAuth, requireOnboardingComplete);

// Learner, Expert, and Admin Wallet Endpoints
walletRouter.get("/my", WalletController.getMyWallet);
walletRouter.get("/my-wallet", WalletController.getMyWallet);
walletRouter.get("/statement", WalletController.getMyStatement);
walletRouter.get("/quota", WalletController.getMyQuotaProgress);

export default walletRouter;
