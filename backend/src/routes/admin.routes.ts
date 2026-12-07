import { Router } from "express";
import { AdminController } from "../controllers/admin.controller";
import { adminSubscriptionRouter } from "./admin-subscription.routes";
import { requireAdmin } from "../middleware/admin-auth.middleware";

export const adminRouter = Router();

// Subscriptions management subrouter fallback (mounted before route handlers)
adminRouter.use("/subscriptions", adminSubscriptionRouter);

// Enforce verified admin authorization for all routes in this router
adminRouter.use(requireAdmin);

// Dashboard Summary
adminRouter.get("/dashboard/summary", AdminController.getDashboardSummary);

// User Management
adminRouter.get("/users", AdminController.getUsers);
adminRouter.get("/users/stats", AdminController.getUserStats);
adminRouter.get("/users/filter-options", AdminController.getUserFilterOptions);
adminRouter.get("/users/:id", AdminController.getUserById);
adminRouter.get("/users/:id/guardian-status", AdminController.getUserGuardianStatus);
adminRouter.post("/users", AdminController.createUser);
adminRouter.put("/users/:id", AdminController.updateUser);
adminRouter.patch("/users/:id/status", AdminController.updateUserStatus);
adminRouter.delete("/users/:id", AdminController.deleteUser);
adminRouter.post("/users/:id/approval", AdminController.approveUser);
adminRouter.get("/users/:id/sessions", AdminController.getUserSessions);
adminRouter.delete("/users/:id/sessions", AdminController.revokeUserSessions);

// Mocks & Live Sessions
adminRouter.get("/mocks/summary", AdminController.getSessionSummary);
adminRouter.get("/mocks/creators", AdminController.getSessionCreators);
adminRouter.get("/mocks", AdminController.getMocks);
adminRouter.post("/mocks/draft", AdminController.saveDraftSession);
adminRouter.post("/mocks/upload-media", AdminController.uploadMockMedia);
adminRouter.post("/mocks", AdminController.createMock);
adminRouter.get("/mocks/approval", AdminController.getPendingApprovalsCount);
adminRouter.post("/mocks/approval", AdminController.handleMockApproval);
adminRouter.get("/mocks/:id", AdminController.getMockById);
adminRouter.put("/mocks/:id", AdminController.updateMock);
adminRouter.delete("/mocks/:id", AdminController.deleteMock);
adminRouter.post("/mocks/:id/discard", AdminController.discardDraftSession);
adminRouter.post("/mocks/:id/questions/reserve", AdminController.reserveSessionQuestions);
adminRouter.post("/mocks/:id/questions/heartbeat", AdminController.heartbeatSessionQuestions);
adminRouter.put("/mocks/:id/questions/reorder", AdminController.reorderSessionQuestions);
adminRouter.delete("/mocks/:id/questions/:questionId", AdminController.releaseSessionQuestion);
adminRouter.get("/mocks/:id/control-room", AdminController.getControlRoom);
adminRouter.post("/mocks/:id/control-room", AdminController.postControlRoom);
adminRouter.get("/mocks/:id/analytics", AdminController.getMockAnalytics);
adminRouter.get("/mocks/:id/entry-key", AdminController.getEntryKey);
adminRouter.post("/mocks/:id/regenerate-entry-key", AdminController.regenerateEntryKey);

// Questions
adminRouter.get("/questions", AdminController.getQuestions);

// Schools Content
adminRouter.get("/content/schools", AdminController.getSchools);
adminRouter.post("/content/schools", AdminController.createSchool);
adminRouter.get("/content/schools/metadata", AdminController.getSchoolMetadata);
adminRouter.get("/content/schools/blocks", AdminController.getSchoolBlocks);
adminRouter.get("/content/schools/:id", AdminController.getSchoolDetails);
adminRouter.put("/content/schools/:id", AdminController.updateSchool);
adminRouter.patch("/content/schools/:id", AdminController.updateSchool);

// Coupons
adminRouter.post("/coupons/generate-code", AdminController.generateCouponCode);
adminRouter.get("/coupons", AdminController.getCoupons);
adminRouter.post("/coupons", AdminController.createCoupon);
adminRouter.get("/coupons/metadata", AdminController.getCouponMetadata);
adminRouter.get("/coupons/overview", AdminController.getCouponOverview);
adminRouter.get("/coupons/analytics", AdminController.getCouponAnalytics);
adminRouter.get("/coupons/:id", AdminController.getCouponById);
adminRouter.put("/coupons/:id", AdminController.updateCoupon);
adminRouter.delete("/coupons/:id", AdminController.deleteCoupon);

// Subscriptions
adminRouter.get("/subscription/overview", AdminController.getSubscriptionOverview);
adminRouter.get("/subscription/settings", AdminController.getSubscriptionSettings);
adminRouter.put("/subscription/settings", AdminController.updateSubscriptionSettings);
adminRouter.get("/subscription/plans", AdminController.getSubscriptionPlans);
adminRouter.get("/subscription/subscribers", AdminController.getSubscribers);
adminRouter.post("/subscription/subscribers/suspend", AdminController.suspendSubscriber);
adminRouter.post("/subscription/subscribers/cancel", AdminController.cancelSubscriber);
adminRouter.post("/subscription/subscribers/extend", AdminController.extendSubscriber);
adminRouter.post("/subscription/subscribers/reactivate", AdminController.reactivateSubscriber);
adminRouter.get("/subscription/billing", AdminController.getBilling);
adminRouter.post("/subscription/billing", AdminController.refundBillingInvoice);
adminRouter.post("/subscription/billing/refund", AdminController.refundBillingInvoice);
adminRouter.post("/subscription/refunds/process", AdminController.processRefund);
adminRouter.get("/subscription/refunds", AdminController.getRefunds);
adminRouter.get("/subscription/payments", AdminController.getPayments);

// Taxonomy & Uploads & Drivers
adminRouter.get("/taxonomy/options", AdminController.getTaxonomyOptions);
adminRouter.get("/drivers", AdminController.getDrivers);
adminRouter.put("/drivers", AdminController.updateDriver);
adminRouter.post("/upload", AdminController.uploadMedia);
