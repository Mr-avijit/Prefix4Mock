import { Router } from "express";
import { BucketController } from "../controllers/bucket.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";
import { requireExpertApproved } from "../middleware/expert-approval.middleware";

export const bucketRouter = Router();

bucketRouter.use(requireAuth, requireOnboardingComplete);

// List submission buckets (Experts see own, Admins see all)
bucketRouter.get("/", requireRole(["expert", "admin"]), BucketController.getBuckets);

// Bucket details with question queue
bucketRouter.get("/:id", requireRole(["expert", "admin"]), BucketController.getBucketDetails);

// Submit bucket for Admin approval (Expert action requires active approval)
bucketRouter.post("/:id/submit", requireRole(["expert", "admin"]), requireExpertApproved, BucketController.submitBucket);

// Admin individual question approval/rejection
bucketRouter.patch(
  "/:id/questions/:questionId/review",
  requireRole(["admin"]),
  BucketController.reviewQuestion
);

// Admin bulk approve entire bucket
bucketRouter.patch("/:id/approve-all", requireRole(["admin"]), BucketController.approveEntireBucket);

