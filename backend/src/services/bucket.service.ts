import { prisma } from "../config/prisma";
import { logger } from "../utils/logger";
import { hydrateQuestionMediaPayload } from "./question-media-resolver";
import {
  buildQuestionAuthorContract,
  cleanNonEmptyString,
  extractUserProfileObject,
  resolveProfileDisplayName,
} from "../utils/questionAuthor";

export interface BucketStats {
  totalCount: number;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
  draftCount: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
}

export class BucketService {
  /**
   * Find or create an open draft bucket for an Expert's Mock session questions
   */
  static async getOrCreateOpenBucket(params: {
    expertId: string;
    mockId?: string;
    sessionDatetime?: Date;
    sessionName?: string;
  }) {
    const { expertId, mockId } = params;

    // 1. Resolve Mock session title and canonical scheduled date/time before searching
    let sessionName = params.sessionName || "General Mock Session";
    let sessionDatetime: Date | null = null;
    const targetMockId: string | null = mockId || null;

    if (targetMockId) {
      const mockRecord = await prisma.mocks.findUnique({
        where: { id: targetMockId },
        select: { id: true, title: true, scheduled_at: true, starts_at: true, mock_code: true },
      });
      if (mockRecord) {
        sessionName = mockRecord.title || sessionName;
        if (mockRecord.scheduled_at) {
          sessionDatetime = new Date(mockRecord.scheduled_at);
        } else if (mockRecord.starts_at) {
          sessionDatetime = new Date(mockRecord.starts_at);
        }
      }
    }

    // Fallback if not resolved from mockRecord
    if (!sessionDatetime && params.sessionDatetime) {
      const parsedDate = new Date(params.sessionDatetime);
      if (!isNaN(parsedDate.getTime())) {
        sessionDatetime = parsedDate;
      }
    }

    // 2. Build unambiguous grouping condition:
    // Distinguishes different mock sessions, different session date/time windows,
    // and explicitly isolates null mock_id (never matches unrelated mock buckets).
    const whereClause: any = {
      expert_id: expertId,
      status: "draft",
      mock_id: targetMockId, // Explicitly targetMockId (UUID string or null)
    };

    if (sessionDatetime) {
      whereClause.session_datetime = sessionDatetime;
    } else {
      whereClause.session_datetime = null;
    }

    // 3. Search for an existing open draft bucket
    const existing = await prisma.mock_submission_buckets.findFirst({
      where: whereClause,
      orderBy: { created_at: "desc" },
    });

    if (existing) {
      return existing;
    }

    // 4. Concurrency safety: Create new draft bucket inside a transaction with double-check
    const newBucket = await prisma.$transaction(async (tx) => {
      const doubleCheck = await tx.mock_submission_buckets.findFirst({
        where: whereClause,
        orderBy: { created_at: "desc" },
      });
      if (doubleCheck) {
        return doubleCheck;
      }

      // Generate human-readable reference code: BCK-MCK<rand>-<yyyyMMdd>-<rand>
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const randSuffix = Math.floor(1000 + Math.random() * 9000);
      const bucketCode = `BCK-MCK${randSuffix}-${dateStr}`;

      return await tx.mock_submission_buckets.create({
        data: {
          bucket_code: bucketCode,
          expert_id: expertId,
          mock_id: targetMockId,
          session_name: sessionName,
          session_datetime: sessionDatetime,
          status: "draft",
        },
      });
    });

    logger.info(`[BucketService] Created new draft submission bucket: ${newBucket.bucket_code} for expert: ${expertId}`);
    return newBucket;
  }

  /**
   * Retrieve list of submission buckets with dynamic aggregate counts
   */
  static async getBuckets(
    user: { userId: string; role: string },
    params: {
      mock_id?: string;
      status?: string;
      expert_id?: string;
      search?: string;
      difficulty?: string;
      page?: number;
      limit?: number;
    }
  ) {
    const { userId, role } = user;
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, params.limit || 10);
    const skip = (page - 1) * limit;

    const where: any = {};

    // Role boundaries:
    // Experts only see their own buckets
    // Admins see all submitted buckets
    if (role === "expert") {
      where.expert_id = userId;
    } else if (params.expert_id) {
      where.expert_id = params.expert_id;
    }

    if (params.mock_id) {
      where.mock_id = params.mock_id;
    }

    if (params.status && params.status !== "all") {
      where.status = params.status;
    }

    if (params.search && params.search.trim()) {
      const term = params.search.trim();
      where.OR = [
        { bucket_code: { contains: term, mode: "insensitive" } },
        { session_name: { contains: term, mode: "insensitive" } },
      ];
    }

    const [rawBuckets, totalCount] = await Promise.all([
      prisma.mock_submission_buckets.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: "desc" },
        include: {
          expert: {
            select: {
              id: true,
              user_profiles: {
                select: { display_name: true, first_name: true, last_name: true, avatar_url: true },
              },
            },
          },
          mocks: {
            select: { id: true, title: true, mock_code: true, difficulty_level: true },
          },
          questions: {
            where: { is_active: true },
            select: {
              id: true,
              status: true,
              difficulty_id: true,
              difficulties: {
                select: { id: true, code: true, name: true },
              },
            },
          },
        },
      }),
      prisma.mock_submission_buckets.count({ where }),
    ]);

    const buckets = rawBuckets.map((b) => {
      const qList = b.questions || [];
      const stats: BucketStats = {
        totalCount: qList.length,
        easyCount: qList.filter((q) => q.difficulties?.code?.toLowerCase() === "easy").length,
        mediumCount: qList.filter((q) => q.difficulties?.code?.toLowerCase() === "medium").length,
        hardCount: qList.filter((q) => q.difficulties?.code?.toLowerCase() === "hard").length,
        draftCount: qList.filter((q) => q.status === "draft").length,
        pendingCount: qList.filter((q) => q.status === "pending_review").length,
        approvedCount: qList.filter((q) => q.status === "approved").length,
        rejectedCount: qList.filter((q) => q.status === "rejected").length,
      };

      const profile = extractUserProfileObject(b.expert?.user_profiles);
      const expertName = resolveProfileDisplayName(profile, "Unknown Author");
      const expertAvatar = cleanNonEmptyString(profile?.avatar_url);

      return {
        id: b.id,
        bucket_code: b.bucket_code,
        expert_id: b.expert_id,
        expert_name: expertName,
        expert_avatar: expertAvatar,
        mock_id: b.mock_id,
        mock_code: b.mocks?.mock_code,
        session_name: b.session_name,
        session_datetime: b.session_datetime ? b.session_datetime.toISOString() : null,
        status: b.status,
        submitted_at: b.submitted_at ? b.submitted_at.toISOString() : null,
        reviewer_id: b.reviewer_id,
        reviewed_at: b.reviewed_at ? b.reviewed_at.toISOString() : null,
        admin_notes: b.admin_notes,
        created_at: b.created_at.toISOString(),
        updated_at: b.updated_at.toISOString(),
        stats,
      };
    });

    return {
      success: true,
      buckets,
      totalCount,
      page,
      limit,
    };
  }

  /**
   * Get detailed bucket data with all questions in sequential order
   */
  static async getBucketDetails(user: { userId: string; role: string }, bucketId: string) {
    const { userId, role } = user;

    const bucket = await prisma.mock_submission_buckets.findUnique({
      where: { id: bucketId },
      include: {
        expert: {
          select: {
            id: true,
            user_profiles: {
              select: { display_name: true, first_name: true, last_name: true, avatar_url: true },
            },
          },
        },
        mocks: {
          select: { id: true, title: true, mock_code: true, difficulty_level: true },
        },
        questions: {
          where: { is_active: true },
          orderBy: { created_at: "asc" },
          include: {
            difficulties: true,
            languages: true,
            classes: true,
            exam_categories: true,
            question_subjects: { include: { subjects: true } },
            question_options: { orderBy: { sort_order: "asc" } },
            question_media: true,
            question_reviews: { orderBy: { created_at: "desc" }, take: 5 },
            users: {
              select: {
                id: true,
                user_profiles: {
                  select: { display_name: true, first_name: true, last_name: true, avatar_url: true },
                },
                user_roles: {
                  orderBy: { is_primary: "desc" },
                  include: { roles: { select: { code: true } } },
                },
              },
            },
          },
        },
      },
    });

    if (!bucket) {
      return { success: false, error: "Mock submission bucket not found." };
    }

    // Role boundaries:
    // Experts can only view their own buckets
    if (role === "expert" && bucket.expert_id !== userId) {
      return { success: false, error: "Forbidden. You can only view your own submission buckets." };
    }

    const qList = bucket.questions || [];
    const stats: BucketStats = {
      totalCount: qList.length,
      easyCount: qList.filter((q) => q.difficulties?.code?.toLowerCase() === "easy").length,
      mediumCount: qList.filter((q) => q.difficulties?.code?.toLowerCase() === "medium").length,
      hardCount: qList.filter((q) => q.difficulties?.code?.toLowerCase() === "hard").length,
      draftCount: qList.filter((q) => q.status === "draft").length,
      pendingCount: qList.filter((q) => q.status === "pending_review").length,
      approvedCount: qList.filter((q) => q.status === "approved").length,
      rejectedCount: qList.filter((q) => q.status === "rejected").length,
    };

    const profile = extractUserProfileObject(bucket.expert?.user_profiles);
    const expertName = resolveProfileDisplayName(profile, "Unknown Author");
    const expertAvatar = cleanNonEmptyString(profile?.avatar_url);

    return {
      success: true,
      bucket: {
        id: bucket.id,
        bucket_code: bucket.bucket_code,
        expert_id: bucket.expert_id,
        expert_name: expertName,
        expert_avatar: expertAvatar,
        mock_id: bucket.mock_id,
        mock_code: bucket.mocks?.mock_code,
        session_name: bucket.session_name,
        session_datetime: bucket.session_datetime ? bucket.session_datetime.toISOString() : null,
        status: bucket.status,
        submitted_at: bucket.submitted_at ? bucket.submitted_at.toISOString() : null,
        reviewer_id: bucket.reviewer_id,
        reviewed_at: bucket.reviewed_at ? bucket.reviewed_at.toISOString() : null,
        admin_notes: bucket.admin_notes,
        created_at: bucket.created_at.toISOString(),
        updated_at: bucket.updated_at.toISOString(),
        stats,
        questions: await Promise.all(
          qList.map(async (q, idx) => {
            const hydrated = await hydrateQuestionMediaPayload({
              statement: q.statement,
              explanation: q.explanation,
              options: q.question_options.map((o) => ({
                id: o.id,
                question_id: o.question_id,
                option_key: o.option_key,
                option_text: o.option_text,
                media_id: o.media_id,
                is_correct: o.is_correct,
                sort_order: o.sort_order,
              })),
              mediaRows: q.question_media,
              isApproved: q.status === "approved",
              isAuthorizedForPrivate: role === "admin" || q.created_by === userId,
            });
            const authorFields = buildQuestionAuthorContract({
              createdBy: q.created_by,
              profile: (q as any).users?.user_profiles,
              userRoles: (q as any).users?.user_roles,
              viewerUserId: userId,
              viewerRole: role,
            });
            return {
              questionNumber: idx + 1,
              id: q.id,
              question_code: q.question_code,
              created_by: q.created_by,
              ...authorFields,
              statement: hydrated.statement,
              explanation: hydrated.explanation,
              statement_image_url: hydrated.statementImageUrl,
              statement_image_media_id: hydrated.statementImageMediaId,
              explanation_image_url: hydrated.explanationImageUrl,
              explanation_image_media_id: hydrated.explanationImageMediaId,
              question_type: q.question_type,
              difficulty_id: q.difficulty_id,
              difficulty_name: q.difficulties?.name || "Medium",
              difficulty_code: q.difficulties?.code || "medium",
              language_name: q.languages?.name || "English",
              marks: Number(q.marks),
              negative_marks: Number(q.negative_marks),
              status: q.status,
              rejection_reason: q.rejection_reason,
              created_at: q.created_at.toISOString(),
              options: hydrated.options,
              media: hydrated.media,
              latest_review: q.question_reviews[0]
                ? {
                    action: q.question_reviews[0].action,
                    comment: q.question_reviews[0].comment,
                    created_at: q.question_reviews[0].created_at.toISOString(),
                  }
                : null,
            };
          })
        ),
      },
    };
  }

  /**
   * Submit completed bucket to Admin for review.
   * Atomically locks questions and transitions statuses.
   */
  static async submitBucket(user: { userId: string; role: string }, bucketId: string) {
    const { userId, role } = user;

    const bucket = await prisma.mock_submission_buckets.findUnique({
      where: { id: bucketId },
      include: {
        questions: {
          where: { is_active: true },
        },
      },
    });

    if (!bucket) {
      return { success: false, error: "Mock submission bucket not found." };
    }

    if (role === "expert" && bucket.expert_id !== userId) {
      return { success: false, error: "Forbidden. You can only submit your own buckets." };
    }

    if (bucket.status === "pending_review") {
      return { success: false, error: "Bucket is already submitted and pending Admin review." };
    }

    if (bucket.status === "approved") {
      return { success: false, error: "This bucket has already been approved." };
    }

    const questions = bucket.questions || [];
    if (questions.length === 0) {
      return {
        success: false,
        error: "Cannot submit an empty bucket. Please add at least one question before submitting.",
      };
    }

    // Validate that all questions have statements and difficulty
    for (const q of questions) {
      if (!q.statement || !q.statement.trim()) {
        return {
          success: false,
          error: `Question ${q.question_code} has an empty statement. Please complete all questions before submitting.`,
        };
      }
      if (!q.difficulty_id) {
        return {
          success: false,
          error: `Question ${q.question_code} does not have a difficulty assigned.`,
        };
      }
    }

    // Execute atomic transaction
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      // 1. Update bucket status
      await tx.mock_submission_buckets.update({
        where: { id: bucketId },
        data: {
          status: "pending_review",
          submitted_at: now,
          updated_at: now,
        },
      });

      // 2. Update questions: draft and rejected questions transition to pending_review
      await tx.questions.updateMany({
        where: {
          bucket_id: bucketId,
          status: { in: ["draft", "rejected"] as any },
          is_active: true,
        },
        data: {
          status: "pending_review" as any,
          rejection_reason: null,
          updated_at: now,
        },
      });

      // 3. Add review audit log
      for (const q of questions) {
        await tx.question_reviews.create({
          data: {
            question_id: q.id,
            reviewer_id: userId,
            action: "submitted" as any,
            comment: `Question submitted as part of bucket ${bucket.bucket_code} for Admin review.`,
          },
        });
      }
    });

    logger.info(`[BucketService] Expert ${userId} successfully submitted bucket ${bucket.bucket_code} for Admin review.`);
    return {
      success: true,
      message: "Your question bucket has been submitted to Admin for review. You can track the approval status from Mock Submission Buckets.",
      bucketCode: bucket.bucket_code,
    };
  }

  /**
   * Admin approves or rejects an individual question in a bucket.
   * Rejection requires mandatory feedback.
   * Automatically recalculates aggregate bucket status.
   */
  static async reviewQuestion(
    adminUser: { userId: string; role: string },
    params: {
      bucketId: string;
      questionId: string;
      action: "approved" | "rejected";
      comment?: string;
    }
  ) {
    const { userId, role } = adminUser;
    if (role !== "admin") {
      return { success: false, error: "Forbidden. Only platform administrators can review bucket questions." };
    }

    const { bucketId, questionId, action, comment } = params;

    if (action === "rejected" && (!comment || !comment.trim())) {
      return { success: false, error: "Rejection reason and feedback are mandatory when rejecting a question." };
    }

    const question = await prisma.questions.findFirst({
      where: { id: questionId, bucket_id: bucketId, is_active: true },
    });

    if (!question) {
      return { success: false, error: "Question not found in the specified bucket." };
    }

    const now = new Date();

    await prisma.$transaction(async (tx) => {
      // 1. Update question
      await tx.questions.update({
        where: { id: questionId },
        data: {
          status: action as any,
          rejection_reason: action === "rejected" ? comment!.trim() : null,
          updated_at: now,
        },
      });

      // 2. Insert audit log
      await tx.question_reviews.create({
        data: {
          question_id: questionId,
          reviewer_id: userId,
          action: action as any,
          comment: comment?.trim() || `Question ${action} by Admin.`,
        },
      });

      // 3. Recalculate bucket aggregate status
      const allBucketQuestions = await tx.questions.findMany({
        where: { bucket_id: bucketId, is_active: true },
        select: { id: true, status: true },
      });

      const total = allBucketQuestions.length;
      const approved = allBucketQuestions.filter((q) => q.status === "approved").length;
      const rejected = allBucketQuestions.filter((q) => q.status === "rejected").length;
      const pending = allBucketQuestions.filter((q) => q.status === "pending_review").length;
      const draft = allBucketQuestions.filter((q) => q.status === "draft").length;

      let nextBucketStatus = "pending_review";
      if (approved === total) {
        nextBucketStatus = "approved";
      } else if (rejected === total) {
        nextBucketStatus = "rejected";
      } else if (approved > 0 && rejected > 0 && pending === 0 && draft === 0) {
        nextBucketStatus = "partially_rejected";
      } else if ((approved > 0 || rejected > 0) && (pending > 0 || draft > 0)) {
        nextBucketStatus = "partially_reviewed";
      }

      await tx.mock_submission_buckets.update({
        where: { id: bucketId },
        data: {
          status: nextBucketStatus,
          reviewer_id: userId,
          reviewed_at: now,
          updated_at: now,
        },
      });
    });

    logger.info(`[BucketService] Admin ${userId} reviewed question ${questionId} in bucket ${bucketId} with action: ${action}`);
    return {
      success: true,
      message: `Question successfully ${action}.`,
      action,
    };
  }

  /**
   * Admin approves all pending questions in an entire bucket atomically
   */
  static async approveEntireBucket(adminUser: { userId: string; role: string }, bucketId: string) {
    const { userId, role } = adminUser;
    if (role !== "admin") {
      return { success: false, error: "Forbidden. Only platform administrators can approve buckets." };
    }

    const bucket = await prisma.mock_submission_buckets.findUnique({
      where: { id: bucketId },
      include: {
        questions: {
          where: { is_active: true },
        },
      },
    });

    if (!bucket) {
      return { success: false, error: "Mock submission bucket not found." };
    }

    const pendingQuestions = (bucket.questions || []).filter(
      (q) => q.status === "pending_review" || q.status === "draft"
    );

    if (pendingQuestions.length === 0 && bucket.status === "approved") {
      return { success: false, error: "Bucket is already fully approved." };
    }

    const now = new Date();

    await prisma.$transaction(async (tx) => {
      // 1. Approve all pending questions
      if (pendingQuestions.length > 0) {
        await tx.questions.updateMany({
          where: {
            id: { in: pendingQuestions.map((q) => q.id) },
          },
          data: {
            status: "approved" as any,
            rejection_reason: null,
            updated_at: now,
          },
        });

        // 2. Record review audit logs for each question approved
        for (const q of pendingQuestions) {
          await tx.question_reviews.create({
            data: {
              question_id: q.id,
              reviewer_id: userId,
              action: "approved" as any,
              comment: `Entire bucket ${bucket.bucket_code} bulk-approved by Admin.`,
            },
          });
        }
      }

      // 3. Update bucket status to approved
      await tx.mock_submission_buckets.update({
        where: { id: bucketId },
        data: {
          status: "approved",
          reviewer_id: userId,
          reviewed_at: now,
          updated_at: now,
        },
      });
    });

    logger.info(`[BucketService] Admin ${userId} approved entire bucket ${bucket.bucket_code} (${pendingQuestions.length} questions).`);
    return {
      success: true,
      message: `Entire bucket ${bucket.bucket_code} approved successfully.`,
      approvedCount: pendingQuestions.length,
    };
  }
}

