import { Router } from "express";
import { QuestionController } from "../controllers/question.controller";
import { bucketRouter } from "./bucket.routes";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";
import { requireExpertApproved } from "../middleware/expert-approval.middleware";

export const questionRouter = Router();

// Enforce authentication and completed onboarding for all question and taxonomy operations
questionRouter.use(requireAuth, requireOnboardingComplete);

// Mock submission buckets sub-router (Expert buckets and Admin queue approval)
questionRouter.use("/buckets", bucketRouter);

// Question queries (Experts and Admins)
questionRouter.get("/", requireRole(["expert", "admin"]), QuestionController.getQuestions);
questionRouter.get("/metadata", requireRole(["expert", "admin"]), QuestionController.getQuestionMetadata);
questionRouter.get("/stats", requireRole(["expert", "admin"]), QuestionController.getQuestionStats);

// Single question detail with strict Quiz and Mock access isolation
questionRouter.get("/:id", requireRole(["expert", "admin"]), QuestionController.getQuestionById);

// Bulk question creation (Admins exempt, Experts require active approval)
questionRouter.post("/bulk", requireRole(["expert", "admin"]), requireExpertApproved, QuestionController.bulkCreateQuestions);

// Question modifications (Admins exempt, Experts require active approval)
questionRouter.post("/", requireRole(["expert", "admin"]), requireExpertApproved, QuestionController.createQuestion);
questionRouter.put("/:id", requireRole(["expert", "admin"]), requireExpertApproved, QuestionController.updateQuestion);
questionRouter.delete("/:id", requireRole(["expert", "admin"]), requireExpertApproved, QuestionController.deleteQuestion);
questionRouter.patch("/:id/status", requireRole(["admin"]), QuestionController.updateQuestionStatus);
questionRouter.patch("/batch/status", requireRole(["admin"]), QuestionController.updateMultipleQuestionsStatus);

// Taxonomy helpers managed by question screen
questionRouter.post("/taxonomy/subject", requireRole(["admin"]), QuestionController.createSubject);
questionRouter.put("/taxonomy/subject/:id", requireRole(["admin"]), QuestionController.updateSubject);
questionRouter.delete("/taxonomy/subject/:id", requireRole(["admin"]), QuestionController.deleteSubject);
questionRouter.post("/taxonomy/topic", requireRole(["admin"]), QuestionController.createTopic);
questionRouter.put("/taxonomy/topic/:id", requireRole(["admin"]), QuestionController.updateTopic);
questionRouter.delete("/taxonomy/topic/:id", requireRole(["admin"]), QuestionController.deleteTopic);
questionRouter.post("/taxonomy/class", requireRole(["admin"]), QuestionController.createClass);
questionRouter.put("/taxonomy/class/:id", requireRole(["admin"]), QuestionController.updateClass);
questionRouter.delete("/taxonomy/class/:id", requireRole(["admin"]), QuestionController.deleteClass);
questionRouter.post("/taxonomy/exam-category", requireRole(["admin"]), QuestionController.createExamCategory);
questionRouter.put("/taxonomy/exam-category/:id", requireRole(["admin"]), QuestionController.updateExamCategory);
questionRouter.delete("/taxonomy/exam-category/:id", requireRole(["admin"]), QuestionController.deleteExamCategory);

