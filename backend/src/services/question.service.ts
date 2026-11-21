// src/services/question.service.ts
import { prisma } from "../config/prisma";
import { Question, QuestionOption, QuestionReview, QuestionFilter, QuestionType, QuestionStatus } from "../types/question";
import { logger } from "../utils/logger";
import { StorageService } from "./storage.service";
import { BucketService } from "./bucket.service";

export class QuestionService {
  /**
   * Fetch paginated list of questions with filtering, search, and taxonomy relations
   */
  static async getQuestionsList(
    user: { userId: string; role: string },
    params: {
      page: number;
      limit: number;
      filters?: QuestionFilter;
    }
  ) {
    try {
      const { userId, role } = user;
      if (!userId || !role) {
        return { success: false, error: "Unauthorized. Please log in." };
      }

      const page = Math.max(1, params.page || 1);
      const limit = Math.max(1, params.limit || 10);
      const skip = (page - 1) * limit;

      const where: any = { is_active: true };

      // Role boundaries:
      // STRICT QUIZ ISOLATION & EXPERT PERMISSIONS:
      // 1. Experts can ONLY access their own Quiz questions (created_by: userId).
      //    Admin Quiz questions and other Experts' Quiz questions must NEVER be accessible to Experts!
      // 2. Experts can access their own Mock questions and approved Mock questions.
      // Admins see all questions.
      if (role === "expert") {
        where.AND = where.AND || [];
        where.AND.push({
          OR: [
            { created_by: userId }, // Own questions (both quiz and mock)
            { session_type: "mock", status: "approved" as any } // Only approved shared MOCK questions
          ]
        });
      }

      // Search term
      if (params.filters?.search && params.filters.search.trim()) {
        const term = params.filters.search.trim();
        where.AND = where.AND || [];
        where.AND.push({
          OR: [
            { statement: { contains: term, mode: "insensitive" } },
            { question_code: { contains: term, mode: "insensitive" } },
          ]
        });
      }

      // Availability / Status filter
      if (params.filters?.availability && params.filters.availability !== "all") {
        const avail = params.filters.availability;
        if (avail === "available" || avail === "approved") {
          where.status = "approved" as any;
        } else if (avail === "in_review" || avail === "pending" || avail === "pending_review") {
          where.status = { in: ["pending_review", "draft"] as any };
        } else if (avail === "rejected") {
          where.status = "rejected" as any;
        } else if (avail === "my_questions" && userId) {
          where.created_by = userId;
        } else if (avail === "suspended" || avail === "archived") {
          where.status = { in: ["suspended", "archived", "rejected"] as any };
        } else if (avail === "draft") {
          where.status = "draft" as any;
        }
      }

      // Dedicated Mine Filter (Admin & Expert ownership scoping)
      if (
        (params.filters as any)?.mine === true ||
        (params.filters as any)?.mine === "true" ||
        (params.filters as any)?.mine === "1"
      ) {
        where.created_by = userId;
      }

      // Taxonomy / lookup filters
      if (params.filters?.difficulty_id) {
        where.difficulty_id = params.filters.difficulty_id;
      }
      if (params.filters?.language_id) {
        where.language_id = params.filters.language_id;
      }
      if (params.filters?.class_id) {
        where.class_id = params.filters.class_id;
      }
      if (params.filters?.subject_id) {
        where.question_subjects = {
          some: { subject_id: params.filters.subject_id }
        };
      }
      if (params.filters?.exam_id) {
        where.question_exams = {
          some: { exam_id: params.filters.exam_id }
        };
      }
      if ((params.filters as any)?.session_type) {
        where.session_type = (params.filters as any).session_type;
      }
      if ((params.filters as any)?.audience) {
        where.question_target = (params.filters as any).audience;
      }
      if ((params.filters as any)?.question_type) {
        where.question_type = (params.filters as any).question_type;
      }
      if ((params.filters as any)?.exam_category_id) {
        where.exam_category_id = (params.filters as any).exam_category_id;
      }
      if ((params.filters as any)?.exclude_reserved === true || (params.filters as any)?.exclude_reserved === "true") {
        const builderId = (params.filters as any)?.session_builder_id;
        where.session_question_reservations = builderId
          ? { none: { status: { in: ["active", "reserved_soft", "reserved_persistent"] }, session_id: { not: builderId } } }
          : { none: { status: { in: ["active", "reserved_soft", "reserved_persistent"] } } };
      }

      const sortBy = String((params.filters as any)?.sort_by || "relevance");
      let orderByClause: any = { created_at: "desc" };
      if (sortBy === "marks_desc") {
        orderByClause = [{ marks: "desc" }, { created_at: "desc" }];
      } else if (sortBy === "code_asc") {
        orderByClause = [{ question_code: "asc" }];
      } else if (sortBy === "difficulty_asc") {
        orderByClause = [{ difficulties: { weight: "asc" } }, { created_at: "desc" }];
      }

      const [rawQuestions, totalCount] = await Promise.all([
        prisma.questions.findMany({
          where,
          include: {
            question_options: {
              orderBy: { sort_order: "asc" }
            },
            languages: { select: { id: true, name: true, code: true } },
            difficulties: { select: { id: true, name: true, code: true } },
            classes: { select: { id: true, name: true, code: true } },
            exam_categories: { select: { id: true, name: true, code: true, exam_id: true } },
            question_subjects: {
              include: {
                subjects: { select: { id: true, name: true, code: true } }
              }
            },
            question_topics: {
              include: {
                topics: { select: { id: true, name: true, parent_id: true } }
              }
            },
            question_exams: {
              include: {
                exams: { select: { id: true, name: true, code: true } }
              }
            },
            question_media: true,
            session_question_reservations: {
              where: { status: { in: ["active", "reserved_soft", "reserved_persistent"] } },
              include: {
                mocks: { select: { id: true, mock_code: true, title: true, status: true } }
              },
              take: 1,
            },
            question_reviews: {
              orderBy: { created_at: "desc" },
              include: {
                users: {
                  select: {
                    id: true,
                    email: true,
                    user_profiles: {
                      select: { display_name: true, first_name: true, last_name: true }
                    }
                  }
                }
              }
            },
            users: {
              select: {
                id: true,
                email: true,
                user_profiles: {
                  select: { display_name: true, first_name: true, last_name: true, avatar_url: true }
                }
              }
            },
            mock_submission_buckets: {
              select: { id: true, bucket_code: true, status: true }
            }
          },
          orderBy: orderByClause,
          skip,
          take: limit
        }),
        prisma.questions.count({ where })
      ]);

      const questions: Question[] = await Promise.all(
        rawQuestions.map(async (q: any) => {
          const subObj = q.question_subjects?.[0]?.subjects;
          const topicObj = q.question_topics?.[0]?.topics;
          const examObj = q.question_exams?.[0]?.exams;
          const profile = q.users?.user_profiles?.[0];
          const authorName =
            profile?.display_name ||
            `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() ||
            q.users?.email ||
            "System";

          const isAuthorizedForPrivate = role === "admin" || q.created_by === userId;
          const isApproved = q.status === "approved";

          const mediaMap = new Map<string, string>();
          if (Array.isArray(q.question_media)) {
            for (const m of q.question_media) {
              if (m.id) {
                if (isApproved && m.public_url) {
                  mediaMap.set(m.id, m.public_url);
                } else if (isAuthorizedForPrivate && m.storage_key) {
                  // Authorized private preview via short-lived presigned GET URL (1800s)
                  try {
                    const signed = await StorageService.generateDownloadUrl({
                      key: m.storage_key,
                      isApproved: false,
                      expiresInSeconds: 1800,
                    });
                    mediaMap.set(m.id, signed.downloadUrl);
                  } catch {
                    // Ignore signing errors
                  }
                }
              }
            }
          }

          const mappedOptions: QuestionOption[] = (q.question_options || []).map((o: any) => ({
            id: o.id,
            question_id: o.question_id,
            option_key: o.option_key,
            option_text: o.option_text,
            option_html: o.option_html,
            media_id: o.media_id,
            is_correct: o.is_correct,
            sort_order: o.sort_order,
            option_image_url: o.media_id ? (mediaMap.get(o.media_id) || null) : null
          }));

        const mappedReviews: QuestionReview[] = (q.question_reviews || []).map((r: any) => {
          const revProf = r.users?.user_profiles?.[0];
          const revName =
            revProf?.display_name ||
            `${revProf?.first_name || ""} ${revProf?.last_name || ""}`.trim() ||
            r.users?.email ||
            "Moderator";
          return {
            id: r.id,
            question_id: r.question_id,
            reviewer_id: r.reviewer_id || "",
            reviewer_name: revName,
            action: r.action,
            comment: r.comment,
            created_at: r.created_at.toISOString()
          };
        });

        const mappedQuestion: Question = {
          id: q.id,
          question_code: q.question_code,
          created_by: q.created_by,
          question_type: q.question_type,
          statement: q.statement,
          statement_html: q.statement_html,
          explanation: q.explanation,
          language_id: q.language_id,
          difficulty_id: q.difficulty_id,
          marks: Number(q.marks),
          negative_marks: Number(q.negative_marks),
          status: q.status,
          created_at: q.created_at.toISOString(),
          updated_at: q.updated_at.toISOString(),

          options: mappedOptions,
          reviews: mappedReviews,

          author_name: authorName,
          author_avatar: profile?.avatar_url,
          author_role: role === "expert" && q.created_by === userId ? "You" : "Expert",

          language_name: q.languages?.name || "English",
          difficulty_name: q.difficulties?.name || "Medium",

          subject_id: subObj?.id,
          subject_name: subObj?.name || "",
          topic_id: topicObj?.id,
          topic_name: topicObj?.name || "",
          exam_id: examObj?.id,
          exam_name: examObj?.name || "",

          // Extended properties
          session_type: (q as any).session_type || "quiz",
          question_target: q.question_target || "student",
          class_id: q.class_id,
          class_name: q.classes?.name,
          exam_category_id: q.exam_category_id,
          exam_category_name: q.exam_categories?.name,
          media: (q.question_media || []).map((m: any) => ({
            ...m,
            public_url: mediaMap.get(m.id) || (isApproved ? m.public_url : null),
          })),
          rejection_reason: q.rejection_reason || null,
          bucket_id: q.bucket_id || null,
          bucket_status: q.mock_submission_buckets?.status || null,
          bucket_code: q.mock_submission_buckets?.bucket_code || null,

          // Reservation / Locking State
          is_reserved: Boolean(q.session_question_reservations?.[0]),
          reserved_by_session_id: q.session_question_reservations?.[0]?.session_id || null,
          reserved_by_session_code: q.session_question_reservations?.[0]?.mocks?.mock_code || null,
          reserved_by_session_title: q.session_question_reservations?.[0]?.mocks?.title || null,
          reserved_lock_reason: q.session_question_reservations?.[0]?.lock_reason || null,

          // Legacy UI compatibility
          unique_id: q.question_code,
          question_text: q.statement || "",
          subject: subObj?.name || "",
          category: q.classes?.name || examObj?.name || "General",
          difficulty: q.difficulties?.name || "Medium",
          availability_status:
            q.status === "approved"
              ? "available"
              : q.status === "pending_review"
              ? "in_review"
              : q.status === "draft"
              ? "draft"
              : "archived",

          times_used: 0,
          times_correct: 0,
          times_wrong: 0
        };

        return mappedQuestion;
      })
    );

      return {
        success: true,
        questions,
        totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit)
      };
    } catch (err: any) {
      logger.error("[QuestionService.getQuestionsList] error:", err.message || err);
      return { success: false, error: err.message || "Failed to fetch question bank." };
    }
  }

  /**
   * Fetch single question by ID with strict Quiz and Mock access isolation
   */
  static async getQuestionById(user: { userId: string; role: string }, questionId: string) {
    try {
      const { userId, role } = user;
      if (!userId || !role) {
        return { success: false, error: "Unauthorized. Please log in." };
      }

      const q = await prisma.questions.findUnique({
        where: { id: questionId },
        include: {
          difficulties: true,
          languages: true,
          classes: true,
          exam_categories: true,
          question_subjects: { include: { subjects: true } },
          question_topics: { include: { topics: true } },
          question_exams: { include: { exams: true } },
          question_options: { orderBy: { sort_order: "asc" } },
          question_media: true,
          question_reviews: {
            orderBy: { created_at: "desc" },
            include: {
              users: {
                select: {
                  email: true,
                  user_profiles: {
                    select: { display_name: true, first_name: true, last_name: true }
                  }
                }
              }
            }
          },
          mock_submission_buckets: {
            select: {
              id: true,
              bucket_code: true,
              status: true,
              session_name: true,
              session_datetime: true
            }
          },
          users: {
            select: {
              email: true,
              user_profiles: {
                select: { display_name: true, first_name: true, last_name: true, avatar_url: true }
              }
            }
          }
        }
      });

      if (!q || !q.is_active) {
        return { success: false, error: "Question not found." };
      }

      // STRICT ACCESS ISOLATION:
      // 1. If role is expert:
      //    a. If session_type is 'quiz':
      //       Expert can ONLY view their own quiz questions! (created_by === userId)
      //       Admin quiz questions and other experts' quiz questions are strictly forbidden.
      //    b. If session_type is 'mock':
      //       Expert can view their own mock questions OR approved mock questions.
      if (role === "expert") {
        if (q.session_type === "quiz") {
          if (q.created_by !== userId) {
            return {
              success: false,
              error: "Forbidden. Quiz questions are strictly isolated to their author."
            };
          }
        } else {
          // Mock session question
          if (q.created_by !== userId && q.status !== "approved") {
            return {
              success: false,
              error: "Forbidden. You can only view your own mock questions or approved mock questions."
            };
          }
        }
      }

      const isAuthorizedForPrivate = role === "admin" || q.created_by === userId;
      const isApproved = q.status === "approved";

      const mediaMap = new Map<string, string>();
      if (Array.isArray(q.question_media)) {
        for (const m of q.question_media) {
          if (m.id) {
            if (isApproved && m.public_url) {
              mediaMap.set(m.id, m.public_url);
            } else if (isAuthorizedForPrivate && m.storage_key) {
              try {
                const signed = await StorageService.generateDownloadUrl({
                  key: m.storage_key,
                  isApproved: false,
                  expiresInSeconds: 1800,
                });
                mediaMap.set(m.id, signed.downloadUrl);
              } catch {
                // Ignore signing errors
              }
            }
          }
        }
      }

      const subObj = q.question_subjects?.[0]?.subjects;
      const topicObj = q.question_topics?.[0]?.topics;
      const examObj = q.question_exams?.[0]?.exams;
      const profile = q.users?.user_profiles?.[0];
      const authorName =
        profile?.display_name ||
        `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() ||
        q.users?.email ||
        "System";

      const question: Question = {
        id: q.id,
        question_code: q.question_code,
        created_by: q.created_by,
        question_type: q.question_type,
        statement: q.statement,
        statement_html: q.statement_html,
        explanation: q.explanation,
        language_id: q.language_id,
        difficulty_id: q.difficulty_id,
        marks: Number(q.marks),
        negative_marks: Number(q.negative_marks),
        status: q.status,
        created_at: q.created_at.toISOString(),
        updated_at: q.updated_at.toISOString(),
        options: (q.question_options || []).map((o: any) => ({
          id: o.id,
          question_id: o.question_id,
          option_key: o.option_key,
          option_text: o.option_text,
          option_html: o.option_html,
          media_id: o.media_id,
          is_correct: o.is_correct,
          sort_order: o.sort_order,
          option_image_url: o.media_id ? (mediaMap.get(o.media_id) || null) : null
        })),
        reviews: (q.question_reviews || []).map((r: any) => {
          const revProf = r.users?.user_profiles?.[0];
          const revName =
            revProf?.display_name ||
            `${revProf?.first_name || ""} ${revProf?.last_name || ""}`.trim() ||
            r.users?.email ||
            "Moderator";
          return {
            id: r.id,
            question_id: r.question_id,
            reviewer_id: r.reviewer_id || "",
            reviewer_name: revName,
            action: r.action,
            comment: r.comment,
            created_at: r.created_at.toISOString()
          };
        }),
        author_name: authorName,
        author_avatar: profile?.avatar_url,
        author_role: role === "expert" && q.created_by === userId ? "You" : "Expert",
        language_name: q.languages?.name || "English",
        difficulty_name: q.difficulties?.name || "Medium",
        subject_id: subObj?.id,
        subject_name: subObj?.name || "",
        topic_id: topicObj?.id,
        topic_name: topicObj?.name || "",
        exam_id: examObj?.id,
        exam_name: examObj?.name || "",
        session_type: (q as any).session_type || "quiz",
        question_target: q.question_target || "student",
        class_id: q.class_id,
        class_name: q.classes?.name,
        exam_category_id: q.exam_category_id,
        exam_category_name: q.exam_categories?.name,
        media: (q.question_media || []).map((m: any) => ({
          ...m,
          public_url: mediaMap.get(m.id) || (isApproved ? m.public_url : null),
        })),
        rejection_reason: q.rejection_reason || null,
        bucket_id: q.bucket_id || null,
        bucket_status: q.mock_submission_buckets?.status || null,
        bucket_code: q.mock_submission_buckets?.bucket_code || null,
        unique_id: q.question_code,
        question_text: q.statement || "",
        subject: subObj?.name || "",
        category: q.classes?.name || examObj?.name || "General",
        difficulty: q.difficulties?.name || "Medium",
        availability_status:
          q.status === "approved"
            ? "available"
            : q.status === "pending_review"
            ? "in_review"
            : q.status === "draft"
            ? "draft"
            : "archived",
        times_used: 0,
        times_correct: 0,
        times_wrong: 0
      };

      return { success: true, question };
    } catch (err: any) {
      logger.error("[QuestionService.getQuestionById] error:", err.message || err);
      return { success: false, error: err.message || "Failed to fetch question." };
    }
  }

  /**
   * Fetch lookup filter options for the Question Bank dropdown selectors
   */
  static async getQuestionMetadata() {
    try {
      const [boards, classes, exams, examCategories, subjects, topics, languages, difficulties, mocks] =
        await Promise.all([
          prisma.boards.findMany({ where: { status: "active" as any }, orderBy: { name: "asc" } }),
          prisma.classes.findMany({ where: { status: "active" as any }, orderBy: { sort_order: "asc" } }),
          prisma.exams.findMany({ where: { status: "active" as any }, orderBy: { name: "asc" } }),
          prisma.exam_categories.findMany({
            where: { status: "active" as any },
            include: { exams: { select: { id: true, name: true, code: true } } },
            orderBy: { name: "asc" }
          }),
          prisma.subjects.findMany({ where: { status: "active" as any }, orderBy: { name: "asc" } }),
          prisma.topics.findMany({ where: { status: "active" as any }, orderBy: { name: "asc" } }),
          prisma.languages.findMany({ where: { status: "active" as any }, orderBy: { name: "asc" } }),
          prisma.difficulties.findMany({ orderBy: { weight: "asc" } }),
          prisma.mocks.findMany({
            select: {
              id: true,
              title: true,
              mock_code: true,
              scheduled_at: true,
              starts_at: true,
              status: true
            },
            orderBy: { created_at: "desc" },
            take: 50
          })
        ]);

      return {
        success: true,
        boards: boards || [],
        classes: classes || [],
        exams: exams || [],
        examCategories: examCategories || [],
        subjects: subjects || [],
        topics: topics || [],
        languages: languages || [],
        difficulties: difficulties || [],
        mocks: mocks || []
      };
    } catch (err: any) {
      logger.error("[QuestionService.getQuestionMetadata] error:", err.message || err);
      return { success: false, error: err.message || "Failed to load metadata." };
    }
  }

  /**
   * Fetch accurate stats counts of questions in the database
   */
  static async getQuestionStats(user: { userId: string; role: string }) {
    try {
      const { userId, role } = user;
      const isExpert = role === "expert";

      const whereBase: any = { is_active: true };
      if (isExpert && userId) {
        whereBase.created_by = userId;
      }

      const [total, approved, pending, suspended] = await Promise.all([
        prisma.questions.count({ where: whereBase }),
        prisma.questions.count({ where: { ...whereBase, status: "approved" as any } }),
        prisma.questions.count({
          where: { ...whereBase, status: { in: ["pending_review", "draft"] as any } }
        }),
        prisma.questions.count({
          where: {
            ...whereBase,
            status: isExpert
              ? ("rejected" as any)
              : ({ in: ["suspended", "archived", "rejected"] as any })
          }
        })
      ]);

      return {
        success: true,
        stats: {
          total: total || 0,
          approved: approved || 0,
          pending: pending || 0,
          suspended: suspended || 0
        }
      };
    } catch (err: any) {
      logger.error("[QuestionService.getQuestionStats] error:", err.message || err);
      return { success: false, error: err.message || "Failed to load question stats." };
    }
  }

  /**
   * Create a new Question, Options and Taxonomy links in database transactionally
   */
  static async createQuestion(
    user: { userId: string; role: string },
    formData: {
      question_type: QuestionType;
      statement: string;
      explanation?: string;
      language_id: string;
      difficulty_id: string;
      marks: number;
      negative_marks: number;
      options: Array<{
        option_key: string;
        option_text: string | null;
        is_correct: boolean;
        sort_order: number;
        option_image_url?: string | null;
        media_id?: string | null;
      }>;
      subject_id?: string;
      topic_id?: string;
      exam_id?: string;
      exam_category_id?: string;
      class_id?: string;
      audience?: "student" | "aspirant";
      session_type?: "quiz" | "mock";
      mock_id?: string;
      session_name?: string;
      session_datetime?: string | Date;
      question_image?: { url: string; storageKey: string; mimeType?: string; fileSize?: number } | string;
      explanation_image?: { url: string; storageKey: string; mimeType?: string; fileSize?: number } | string;
      media_ids?: string[];
    }
  ) {
    try {
      const { userId, role } = user;
      if (!userId || !role) {
        return { success: false, error: "Unauthorized. Please log in." };
      }

      // Validate required difficulty
      if (!formData.difficulty_id) {
        return { success: false, error: "Question difficulty is required." };
      }
      const diffRecord = await prisma.difficulties.findUnique({ where: { id: formData.difficulty_id } });
      if (!diffRecord) {
        return { success: false, error: "Invalid difficulty level provided." };
      }

      // Resolve exam and category relations safely
      let resolvedExamId: string | null = null;
      let resolvedExamCategoryId: string | null = null;

      const categoryCandidateId = formData.exam_category_id || formData.exam_id;
      if (categoryCandidateId) {
        const cat = await prisma.exam_categories.findUnique({ where: { id: categoryCandidateId } });
        if (cat) {
          resolvedExamCategoryId = cat.id;
          resolvedExamId = cat.exam_id;
        } else {
          const ex = await prisma.exams.findUnique({ where: { id: categoryCandidateId } });
          if (ex) {
            resolvedExamId = ex.id;
          }
        }
      }

      // If Expert Mock question: link to open submission bucket for the mock session
      let assignedBucketId: string | null = null;
      let assignedBucketCode: string | null = null;
      let initialStatus: QuestionStatus = role === "admin" ? "approved" : "pending_review";

      if (formData.session_type === "mock" && role === "expert") {
        const openBucket = await BucketService.getOrCreateOpenBucket({
          expertId: userId,
          mockId: formData.mock_id,
          sessionName: formData.session_name,
          sessionDatetime: formData.session_datetime ? new Date(formData.session_datetime) : undefined,
        });
        assignedBucketId = openBucket.id;
        assignedBucketCode = openBucket.bucket_code;
        initialStatus = "draft";
      }

      // 1. Generate unique question code
      const [lang, diff, sub] = await Promise.all([
        prisma.languages.findUnique({ where: { id: formData.language_id }, select: { code: true } }),
        prisma.difficulties.findUnique({ where: { id: formData.difficulty_id }, select: { code: true } }),
        formData.subject_id
          ? prisma.subjects.findUnique({ where: { id: formData.subject_id }, select: { code: true } })
          : null
      ]);

      const langCode = (lang?.code || "EN").toUpperCase();
      const targetCode = formData.audience === "aspirant" ? "ASP" : "STU";
      const catCode = resolvedExamId ? "EXM" : formData.class_id ? "CLS" : "GEN";
      const subCode = (sub?.code || "GEN").toUpperCase().slice(0, 3);
      const rand5 = Math.floor(10000 + Math.random() * 90000);
      const questionCode = `${langCode}-${targetCode}-${catCode}-${subCode}-${rand5}`;

      // 2. Execute transaction via Prisma
      const result = await prisma.$transaction(async (tx) => {
        // Insert question record
        const question = await tx.questions.create({
          data: {
            question_code: questionCode,
            created_by: userId,
            question_type: formData.question_type as any,
            statement: formData.statement,
            explanation: formData.explanation || null,
            language_id: formData.language_id,
            difficulty_id: formData.difficulty_id,
            marks: formData.marks || 1.0,
            negative_marks: formData.negative_marks || 0.0,
            status: initialStatus as any,
            is_active: true,
            question_target: formData.audience || (formData.class_id ? "student" : "aspirant"),
            session_type: formData.session_type || "quiz",
            class_id: formData.class_id || null,
            exam_category_id: resolvedExamCategoryId || null,
            bucket_id: assignedBucketId || null
          }
        });

        // Insert answer options
        if (formData.options && formData.options.length > 0) {
          await tx.question_options.createMany({
            data: formData.options.map((opt, idx) => ({
              question_id: question.id,
              option_key: opt.option_key || String.fromCharCode(65 + idx),
              option_text: opt.option_text || "",
              is_correct: opt.is_correct || false,
              sort_order: opt.sort_order || idx + 1,
              media_id: opt.media_id || null,
            }))
          });
        }

        // Link any uploaded media assets to this newly created question
        const mediaIdsToLink = new Set<string>();
        if (Array.isArray(formData.media_ids)) {
          formData.media_ids.forEach(id => id && mediaIdsToLink.add(id));
        }
        formData.options?.forEach(opt => {
          if (opt.media_id) mediaIdsToLink.add(opt.media_id);
        });

        if (mediaIdsToLink.size > 0) {
          await tx.question_media.updateMany({
            where: {
              id: { in: Array.from(mediaIdsToLink) },
              created_by: userId,
            },
            data: { question_id: question.id },
          });
        }

        // Insert or link statement media if present
        if (formData.question_image) {
          const imgObj =
            typeof formData.question_image === "string"
              ? { url: formData.question_image, storageKey: `questions/statement/${question.id}` }
              : formData.question_image;

          const existingMedia = await tx.question_media.findFirst({
            where: { storage_key: imgObj.storageKey },
          });

          if (existingMedia) {
            await tx.question_media.update({
              where: { id: existingMedia.id },
              data: { question_id: question.id },
            });
          } else {
            await tx.question_media.create({
              data: {
                question_id: question.id,
                media_type: "image",
                storage_key: imgObj.storageKey || `questions/statement/${question.id}`,
                public_url: initialStatus === "approved" ? imgObj.url : null,
                mime_type: imgObj.mimeType || "image/png",
                file_size: BigInt(imgObj.fileSize || 2048),
                alt_text: "statement",
                created_by: userId
              }
            });
          }
        }

        // Insert or link explanation media if present
        if (formData.explanation_image) {
          const expObj =
            typeof formData.explanation_image === "string"
              ? { url: formData.explanation_image, storageKey: `questions/explanation/${question.id}` }
              : formData.explanation_image;

          const existingExp = await tx.question_media.findFirst({
            where: { storage_key: expObj.storageKey },
          });

          if (existingExp) {
            await tx.question_media.update({
              where: { id: existingExp.id },
              data: { question_id: question.id },
            });
          } else {
            await tx.question_media.create({
              data: {
                question_id: question.id,
                media_type: "image",
                storage_key: expObj.storageKey || `questions/explanation/${question.id}`,
                public_url: initialStatus === "approved" ? expObj.url : null,
                mime_type: expObj.mimeType || "image/png",
                file_size: BigInt(expObj.fileSize || 2048),
                alt_text: "explanation",
                created_by: userId
              }
            });
          }
        }

        // Map taxonomy subjects, topics, exams
        if (formData.subject_id) {
          await tx.question_subjects.create({
            data: { question_id: question.id, subject_id: formData.subject_id }
          });
        }
        if (formData.topic_id) {
          await tx.question_topics.create({
            data: { question_id: question.id, topic_id: formData.topic_id }
          });
        }
        if (resolvedExamId) {
          await tx.question_exams.create({
            data: { question_id: question.id, exam_id: resolvedExamId }
          });
        }

        // Create audit review entry
        await tx.question_reviews.create({
          data: {
            question_id: question.id,
            reviewer_id: userId,
            action: "submitted" as any,
            comment: `Initial question publication by ${role}.`
          }
        });

        return question;
      }, { maxWait: 15000, timeout: 25000 });

      const hydrated = await QuestionService.getQuestionById(user, result.id);

      return {
        success: true,
        questionId: result.id,
        questionCode: result.question_code,
        question: hydrated?.success ? hydrated.question : result,
        bucketId: assignedBucketId,
        bucketCode: assignedBucketCode,
      };
    } catch (err: any) {
      logger.error("[QuestionService.createQuestion] error:", err.message || err);
      return { success: false, error: err.message || "Failed to create question." };
    }
  }

  /**
   * Update an existing Question and its options transactionally
   */
  static async updateQuestion(
    user: { userId: string; role: string },
    questionId: string,
    formData: {
      question_type?: QuestionType;
      statement?: string;
      explanation?: string;
      language_id?: string;
      difficulty_id?: string;
      marks?: number;
      negative_marks?: number;
      options?: Array<{
        option_key: string;
        option_text: string | null;
        is_correct: boolean;
        sort_order: number;
        option_image_url?: string | null;
        media_id?: string | null;
      }>;
      subject_id?: string;
      topic_id?: string;
      exam_id?: string;
      exam_category_id?: string;
      class_id?: string;
      audience?: "student" | "aspirant";
      session_type?: "quiz" | "mock";
      mock_id?: string;
      session_name?: string;
      session_datetime?: string | Date;
      question_image?: { url: string; storageKey: string; mimeType?: string; fileSize?: number } | string;
      explanation_image?: { url: string; storageKey: string; mimeType?: string; fileSize?: number } | string;
      media_ids?: string[];
    }
  ) {
    try {
      const { userId, role } = user;
      if (!userId || !role) {
        return { success: false, error: "Unauthorized. Please log in." };
      }

      const existingQ = await prisma.questions.findUnique({
        where: { id: questionId },
        select: {
          id: true,
          created_by: true,
          status: true,
          rejection_reason: true,
          bucket_id: true,
          mock_submission_buckets: { select: { status: true, bucket_code: true } }
        }
      });

      if (!existingQ) {
        return { success: false, error: "Question not found." };
      }

      if (role !== "admin") {
        if (existingQ.created_by !== userId) {
          return { success: false, error: "Unauthorized. You can only edit your own questions." };
        }
        if (existingQ.status === "approved") {
          return { success: false, error: "Approved questions are read-only for experts and cannot be modified." };
        }
        if (existingQ.mock_submission_buckets?.status === "pending_review") {
          return {
            success: false,
            error: "This question belongs to a bucket currently under Admin review and is locked from editing."
          };
        }
      }

      if (formData.difficulty_id) {
        const diffRecord = await prisma.difficulties.findUnique({ where: { id: formData.difficulty_id } });
        if (!diffRecord) {
          return { success: false, error: "Invalid difficulty level provided." };
        }
      }

      // Next status logic:
      // Admins: approved
      // Expert Mock Bucket question: draft (ready for submission)
      // Expert Quiz question: pending_review
      let nextStatus: QuestionStatus;
      if (role === "admin") {
        nextStatus = "approved";
      } else if (existingQ.bucket_id) {
        nextStatus = "draft";
      } else {
        nextStatus = "pending_review";
      }

      // Track potential old media keys for safe post-commit cleanup
      let oldMediaKeys: string[] = [];
      if (formData.question_image) {
        const oldMedia = await prisma.question_media.findMany({
          where: { question_id: questionId },
          select: { storage_key: true }
        });
        oldMediaKeys = oldMedia.map(m => m.storage_key).filter(Boolean);
      }

      await prisma.$transaction(async (tx) => {
        // 1. Update questions table
        await tx.questions.update({
          where: { id: questionId },
          data: {
            question_type: formData.question_type ? (formData.question_type as any) : undefined,
            statement: formData.statement !== undefined ? formData.statement : undefined,
            explanation: formData.explanation !== undefined ? formData.explanation : undefined,
            language_id: formData.language_id || undefined,
            difficulty_id: formData.difficulty_id || undefined,
            marks: formData.marks !== undefined ? formData.marks : undefined,
            negative_marks: formData.negative_marks !== undefined ? formData.negative_marks : undefined,
            status: nextStatus as any,
            rejection_reason: role === "admin" ? undefined : null, // clear rejection reason on resubmission
            question_target: formData.audience || undefined,
            session_type: formData.session_type || undefined,
            class_id: formData.class_id !== undefined ? formData.class_id : undefined,
            exam_category_id: formData.exam_category_id !== undefined ? formData.exam_category_id : undefined,
            updated_at: new Date()
          }
        });

        // 2. Re-create options if provided
        if (formData.options && formData.options.length > 0) {
          await tx.question_options.deleteMany({ where: { question_id: questionId } });
          await tx.question_options.createMany({
            data: formData.options.map((opt, idx) => ({
              question_id: questionId,
              option_key: opt.option_key || String.fromCharCode(65 + idx),
              option_text: opt.option_text || "",
              is_correct: opt.is_correct || false,
              sort_order: opt.sort_order || idx + 1,
              media_id: opt.media_id || null,
            }))
          });
        }

        // Link any newly uploaded media assets
        const mediaIdsToLink = new Set<string>();
        if (Array.isArray(formData.media_ids)) {
          formData.media_ids.forEach(id => id && mediaIdsToLink.add(id));
        }
        formData.options?.forEach(opt => {
          if (opt.media_id) mediaIdsToLink.add(opt.media_id);
        });

        if (mediaIdsToLink.size > 0) {
          await tx.question_media.updateMany({
            where: {
              id: { in: Array.from(mediaIdsToLink) },
              created_by: userId,
            },
            data: { question_id: questionId },
          });
        }

        // 3. Update taxonomy associations
        if (formData.subject_id !== undefined) {
          await tx.question_subjects.deleteMany({ where: { question_id: questionId } });
          if (formData.subject_id) {
            await tx.question_subjects.create({
              data: { question_id: questionId, subject_id: formData.subject_id }
            });
          }
        }

        if (formData.topic_id !== undefined) {
          await tx.question_topics.deleteMany({ where: { question_id: questionId } });
          if (formData.topic_id) {
            await tx.question_topics.create({
              data: { question_id: questionId, topic_id: formData.topic_id }
            });
          }
        }

        if (formData.exam_id !== undefined || formData.exam_category_id !== undefined) {
          await tx.question_exams.deleteMany({ where: { question_id: questionId } });
          const candidate = formData.exam_category_id || formData.exam_id;
          if (candidate) {
            const cat = await prisma.exam_categories.findUnique({ where: { id: candidate } });
            const targetExamId = cat ? cat.exam_id : candidate;
            await tx.question_exams.create({
              data: { question_id: questionId, exam_id: targetExamId }
            });
            if (cat) {
              await tx.questions.update({
                where: { id: questionId },
                data: { exam_category_id: cat.id }
              });
            }
          }
        }

        // 4. Update media if provided
        if (formData.question_image) {
          await tx.question_media.deleteMany({ where: { question_id: questionId } });
          const imgObj =
            typeof formData.question_image === "string"
              ? { url: formData.question_image, storageKey: `questions/${questionId}` }
              : formData.question_image;

          await tx.question_media.create({
            data: {
              question_id: questionId,
              media_type: "image",
              storage_key: imgObj.storageKey || `questions/${questionId}`,
              public_url: nextStatus === "approved" ? imgObj.url : null,
              mime_type: imgObj.mimeType || "image/png",
              file_size: BigInt(imgObj.fileSize || 2048),
              created_by: userId
            }
          });
        }

        // 5. Add Audit Review Log
        const isResubmission = role !== "admin" && existingQ.status === "rejected";
        await tx.question_reviews.create({
          data: {
            question_id: questionId,
            reviewer_id: userId,
            action: role === "admin" ? ("approved" as any) : ("submitted" as any),
            comment: isResubmission
              ? "Question corrected and resubmitted by author after rejection."
              : `Question updated by ${role}. Status set to ${nextStatus}.`
          }
        });
      });

      // Post-commit: safely clean up any replaced media keys if they are no longer referenced
      if (oldMediaKeys.length > 0) {
        for (const key of oldMediaKeys) {
          try {
            const refCount = await prisma.question_media.count({ where: { storage_key: key } });
            if (refCount === 0) {
              await StorageService.deleteObjectSafely(key);
            }
          } catch (cleanErr) {
            logger.warn(`[QuestionService.updateQuestion] Failed post-commit R2 cleanup for ${key}:`, cleanErr);
          }
        }
      }

      return { success: true };
    } catch (err: any) {
      logger.error("[QuestionService.updateQuestion] error:", err.message || err);
      return { success: false, error: err.message || "Failed to update question." };
    }
  }

  /**
   * Delete a Question safely with foreign key cascade protection
   */
  static async deleteQuestion(user: { userId: string; role: string }, questionId: string) {
    try {
      const { userId, role } = user;
      if (!userId || !role) {
        return { success: false, error: "Unauthorized. Please log in." };
      }

      const existingQ = await prisma.questions.findUnique({
        where: { id: questionId },
        select: {
          id: true,
          created_by: true,
          status: true,
          bucket_id: true,
          mock_submission_buckets: { select: { status: true } }
        }
      });

      if (!existingQ) {
        return { success: false, error: "Question not found." };
      }

      if (role !== "admin") {
        if (existingQ.created_by !== userId) {
          return { success: false, error: "Unauthorized. You can only delete your own questions." };
        }
        if (existingQ.status === "approved") {
          return { success: false, error: "Approved questions cannot be deleted by experts." };
        }
        if (existingQ.mock_submission_buckets?.status === "pending_review") {
          return {
            success: false,
            error: "This question belongs to a bucket currently under Admin review and is locked from deletion."
          };
        }
      }

      // Restrict if question is locked in an active mock test
      const isUsedInMock = await prisma.mock_questions.count({
        where: { question_id: questionId }
      });

      if (isUsedInMock > 0) {
        return {
          success: false,
          error: "Cannot delete question. It is currently locked in an active mock test."
        };
      }

      // 1. Gather all associated media storage keys BEFORE deletion
      const existingMedia = await prisma.question_media.findMany({
        where: { question_id: questionId },
        select: { storage_key: true }
      });
      const mediaKeys = existingMedia.map(m => m.storage_key).filter(Boolean);

      // 2. Commit database transaction FIRST
      await prisma.$transaction(async (tx) => {
        await tx.question_options.deleteMany({ where: { question_id: questionId } });
        await tx.question_subjects.deleteMany({ where: { question_id: questionId } });
        await tx.question_topics.deleteMany({ where: { question_id: questionId } });
        await tx.question_exams.deleteMany({ where: { question_id: questionId } });
        await tx.question_media.deleteMany({ where: { question_id: questionId } });
        await tx.question_reviews.deleteMany({ where: { question_id: questionId } });
        await tx.questions.delete({ where: { id: questionId } });
      });

      // 3. Post-commit: safely clean up R2 objects only if they are no longer referenced by any other record
      for (const key of mediaKeys) {
        try {
          const remainingRefs = await prisma.question_media.count({
            where: { storage_key: key }
          });
          if (remainingRefs === 0) {
            await StorageService.deleteObjectSafely(key);
          } else {
            logger.info(`[QuestionService.deleteQuestion] Storage key ${key} is referenced by ${remainingRefs} other records; skipping R2 deletion.`);
          }
        } catch (r2Err) {
          logger.warn(`[QuestionService.deleteQuestion] Failed post-commit R2 cleanup for ${key}:`, r2Err);
        }
      }

      return { success: true };
    } catch (err: any) {
      logger.error("[QuestionService.deleteQuestion] error:", err.message || err);
      return { success: false, error: err.message || "Failed to delete question." };
    }
  }

  /**
   * Update Question Moderation Status (Approve / Reject / Suspend)
   */
  static async updateQuestionStatus(
    user: { userId: string; role: string },
    questionId: string,
    status: QuestionStatus,
    comment: string = ""
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Only administrators can approve or reject questions." };
      }

      const q = await prisma.questions.update({
        where: { id: questionId },
        data: {
          status: status as any,
          rejection_reason:
            status === "rejected"
              ? comment || "Needs revision."
              : status === "approved"
              ? null
              : undefined,
          updated_at: new Date()
        },
        select: { id: true, created_by: true, question_code: true }
      });

      const action =
        status === "approved"
          ? ("approved" as any)
          : status === "rejected"
          ? ("rejected" as any)
          : ("revision_requested" as any);

      await prisma.question_reviews.create({
        data: {
          question_id: questionId,
          reviewer_id: userId,
          action,
          comment: comment || `Status updated to ${status}`
        }
      });

      if (q.created_by) {
        const message =
          status === "approved"
            ? `Your question ${q.question_code} has been approved.`
            : `Your question ${q.question_code} was set to ${status}. ${comment ? `Reason: ${comment}` : ""}`;

        await prisma.notifications.create({
          data: {
            user_id: q.created_by,
            title: `Question Review: ${status.toUpperCase()}`,
            message,
            type: "system"
          }
        });
      }

      return { success: true };
    } catch (err: any) {
      logger.error("[QuestionService.updateQuestionStatus] error:", err.message || err);
      return { success: false, error: err.message || "Failed to update question status." };
    }
  }

  /**
   * Bulk Question Status Moderation
   */
  static async updateMultipleQuestionsStatus(
    user: { userId: string; role: string },
    questionIds: string[],
    status: QuestionStatus,
    comment: string = ""
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Only administrators can approve or reject questions." };
      }

      if (!questionIds || !Array.isArray(questionIds) || questionIds.length === 0) {
        return { success: false, error: "No question IDs provided for bulk moderation." };
      }

      await prisma.questions.updateMany({
        where: { id: { in: questionIds } },
        data: {
          status: status as any,
          rejection_reason:
            status === "rejected"
              ? comment || "Needs revision."
              : status === "approved"
              ? null
              : undefined,
          updated_at: new Date()
        }
      });

      const action =
        status === "approved"
          ? ("approved" as any)
          : status === "rejected"
          ? ("rejected" as any)
          : ("revision_requested" as any);

      await prisma.question_reviews.createMany({
        data: questionIds.map((qId) => ({
          question_id: qId,
          reviewer_id: userId,
          action,
          comment: comment || `Bulk status updated to ${status}`
        }))
      });

      return { success: true, updatedCount: questionIds.length };
    } catch (err: any) {
      logger.error("[QuestionService.updateMultipleQuestionsStatus] error:", err.message || err);
      return { success: false, error: err.message || "Failed to update questions status." };
    }
  }

  // ── TAXONOMY CRUD ACTIONS ──

  static async createSubject(
    user: { userId: string; role: string },
    name: string,
    code: string,
    description: string = ""
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const existing = await prisma.subjects.findUnique({
        where: { code: code.toLowerCase() }
      });
      if (existing) {
        return { success: false, error: `Subject code '${code}' already exists.` };
      }

      const subject = await prisma.subjects.create({
        data: {
          name,
          code: code.toLowerCase(),
          description,
          status: "active" as any
        }
      });

      return { success: true, subject };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to create subject." };
    }
  }

  static async createTopic(
    user: { userId: string; role: string },
    name: string,
    subjectId: string,
    description: string = ""
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const topic = await prisma.topics.create({
        data: {
          name,
          subject_id: subjectId,
          description,
          status: "active" as any
        }
      });

      return { success: true, topic };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to create topic." };
    }
  }

  static async createClass(user: { userId: string; role: string }, name: string, code: string) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const cleanCode = code.toLowerCase().trim();
      const existing = await prisma.classes.findUnique({
        where: { code: cleanCode }
      });
      if (existing) {
        return { success: false, error: `Class code '${cleanCode}' already exists.` };
      }

      const newClass = await prisma.classes.create({
        data: {
          name: name.trim(),
          code: cleanCode,
          status: "active" as any
        }
      });

      return { success: true, class: newClass };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to create class." };
    }
  }

  static async updateClass(user: { userId: string; role: string }, id: string, name: string, code: string) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const cleanCode = code.toLowerCase().trim();
      const existing = await prisma.classes.findFirst({
        where: { code: cleanCode, NOT: { id } }
      });
      if (existing) {
        return { success: false, error: `Class code '${cleanCode}' is already in use by another class.` };
      }

      await prisma.classes.update({
        where: { id },
        data: {
          name: name.trim(),
          code: cleanCode,
          updated_at: new Date()
        }
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to update class." };
    }
  }

  static async deleteClass(user: { userId: string; role: string }, id: string) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      // Check if questions are linked to this class
      const qCount = await prisma.questions.count({ where: { class_id: id } });
      const pCount = await prisma.student_profiles.count({ where: { class_id: id } });

      if (qCount > 0 || pCount > 0) {
        // Safe deactivation / archive to prevent destructive deletion of academic history
        await prisma.classes.update({
          where: { id },
          data: { status: "inactive" as any, updated_at: new Date() }
        });
        return {
          success: true,
          message: `Class deactivated successfully. (${qCount} questions and ${pCount} profiles preserved).`
        };
      }

      await prisma.classes.delete({ where: { id } });
      return { success: true, message: "Class deleted successfully." };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to delete class." };
    }
  }

  static async createExamCategory(
    user: { userId: string; role: string },
    name: string,
    code: string,
    examId: string = ""
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      // If examId not provided, select first active exam
      let targetExamId = examId;
      if (!targetExamId) {
        const firstExam = await prisma.exams.findFirst({
          where: { status: "active" as any },
          orderBy: { name: "asc" }
        });
        if (!firstExam) {
          return { success: false, error: "No active exam found to attach category to." };
        }
        targetExamId = firstExam.id;
      }

      const cleanCode = code.toLowerCase().trim();
      const existing = await prisma.exam_categories.findFirst({
        where: { exam_id: targetExamId, code: cleanCode }
      });
      if (existing) {
        return { success: false, error: `Category code '${cleanCode}' already exists for this exam.` };
      }

      const examCategory = await prisma.exam_categories.create({
        data: {
          name: name.trim(),
          code: cleanCode,
          exam_id: targetExamId,
          status: "active" as any
        }
      });

      return { success: true, examCategory };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to create exam category." };
    }
  }

  static async updateExamCategory(
    user: { userId: string; role: string },
    id: string,
    name: string,
    code: string,
    examId: string = ""
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const cleanCode = code.toLowerCase().trim();
      const updateData: any = {
        name: name.trim(),
        code: cleanCode,
        updated_at: new Date()
      };
      if (examId) {
        updateData.exam_id = examId;
      }

      await prisma.exam_categories.update({
        where: { id },
        data: updateData
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to update exam category." };
    }
  }

  static async deleteExamCategory(user: { userId: string; role: string }, id: string) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const qCount = await prisma.questions.count({ where: { exam_category_id: id } });
      if (qCount > 0) {
        // Safe deactivation
        await prisma.exam_categories.update({
          where: { id },
          data: { status: "inactive" as any, updated_at: new Date() }
        });
        return {
          success: true,
          message: `Category deactivated successfully. (${qCount} questions preserved).`
        };
      }

      await prisma.exam_categories.delete({ where: { id } });
      return { success: true, message: "Category deleted successfully." };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to delete exam category." };
    }
  }
}
