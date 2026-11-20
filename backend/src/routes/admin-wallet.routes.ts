// backend/src/routes/admin-wallet.routes.ts
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { AdminWalletController } from "../controllers/admin-wallet.controller";

export const adminWalletRouter = Router();

// Strict Admin authorization guard
adminWalletRouter.use(requireAuth, requireRole(["admin"]));

// Admin Financial & Contributor Policy
adminWalletRouter.get("/policy", AdminWalletController.getFinancialPolicy);
adminWalletRouter.put("/policy", AdminWalletController.updateFinancialPolicy);

// Admin Wallet Management & Ledger Operations
adminWalletRouter.get("/list", AdminWalletController.listWallets);
adminWalletRouter.get("/users", AdminWalletController.listWallets);
adminWalletRouter.post("/adjust", AdminWalletController.adjustWallet);
adminWalletRouter.post("/freeze", AdminWalletController.toggleFreeze);
adminWalletRouter.post("/release-rewards", AdminWalletController.releaseMaturedRewards);

export default adminWalletRouter;
