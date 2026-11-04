// src/services/question.service.ts
import { prisma } from "../config/prisma";
import { Question, QuestionOption, QuestionReview, QuestionFilter, QuestionType, QuestionStatus } from "../types/question";
import { logger } from "../utils/logger";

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
      // Experts only see approved questions or their own questions
      // Admins see all questions
      if (role === "expert") {
        where.OR = [
          { status: "approved" as any },
          { created_by: userId }
        ];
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
            }
          },
          orderBy: { created_at: "desc" },
          skip,
          take: limit
        }),
        prisma.questions.count({ where })
      ]);

      const questions: Question[] = rawQuestions.map((q: any) => {
        const subObj = q.question_subjects?.[0]?.subjects;
        const topicObj = q.question_topics?.[0]?.topics;
        const examObj = q.question_exams?.[0]?.exams;
        const profile = q.users?.user_profiles?.[0];
        const authorName =
          profile?.display_name ||
          `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() ||
          q.users?.email ||
          "System";

        const mappedOptions: QuestionOption[] = (q.question_options || []).map((o: any) => ({
          id: o.id,
          question_id: o.question_id,
          option_key: o.option_key,
          option_text: o.option_text,
          option_html: o.option_html,
          media_id: o.media_id,
          is_correct: o.is_correct,
          sort_order: o.sort_order,
          option_image_url: null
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
          media: q.question_media || [],
          rejection_reason: q.rejection_reason || null,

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
      });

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
   * Fetch lookup filter options for the Question Bank dropdown selectors
   */
  static async getQuestionMetadata() {
    try {
      const [boards, classes, exams, examCategories, subjects, topics, languages, difficulties] =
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
          prisma.difficulties.findMany({ orderBy: { weight: "asc" } })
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
        difficulties: difficulties || []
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
      }>;
      subject_id?: string;
      topic_id?: string;
      exam_id?: string;
      exam_category_id?: string;
      class_id?: string;
      audience?: "student" | "aspirant";
      session_type?: "quiz" | "mock";
      question_image?: { url: string; storageKey: string; mimeType?: string; fileSize?: number } | string;
    }
  ) {
    try {
      const { userId, role } = user;
      if (!userId || !role) {
        return { success: false, error: "Unauthorized. Please log in." };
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

      const initialStatus: QuestionStatus = role === "admin" ? "approved" : "pending_review";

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
            exam_category_id: resolvedExamCategoryId || null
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
              sort_order: opt.sort_order || idx + 1
            }))
          });
        }

        // Insert media if present
        if (formData.question_image) {
          const imgObj =
            typeof formData.question_image === "string"
              ? { url: formData.question_image, storageKey: `questions/${question.id}` }
              : formData.question_image;

          await tx.question_media.create({
            data: {
              question_id: question.id,
              media_type: "image",
              storage_key: imgObj.storageKey || `questions/${question.id}`,
              public_url: imgObj.url,
              mime_type: imgObj.mimeType || "image/png",
              file_size: BigInt(imgObj.fileSize || 2048),
              created_by: userId
            }
          });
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
      });

      return { success: true, questionId: result.id, questionCode: result.question_code, question: result };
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
      }>;
      subject_id?: string;
      topic_id?: string;
      exam_id?: string;
      exam_category_id?: string;
      class_id?: string;
      audience?: "student" | "aspirant";
      session_type?: "quiz" | "mock";
      question_image?: { url: string; storageKey: string; mimeType?: string; fileSize?: number } | string;
    }
  ) {
    try {
      const { userId, role } = user;
      if (!userId || !role) {
        return { success: false, error: "Unauthorized. Please log in." };
      }

      const existingQ = await prisma.questions.findUnique({
        where: { id: questionId },
        select: { id: true, created_by: true, status: true, rejection_reason: true }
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
      }

      // If expert updates a draft/rejected/pending question, status transitions to pending_review and rejection_reason is cleared
      const nextStatus: QuestionStatus = role === "admin" ? "approved" : "pending_review";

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
              sort_order: opt.sort_order || idx + 1
            }))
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
              public_url: imgObj.url,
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
        select: { id: true, created_by: true, status: true }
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

      await prisma.$transaction(async (tx) => {
        await tx.question_options.deleteMany({ where: { question_id: questionId } });
        await tx.question_subjects.deleteMany({ where: { question_id: questionId } });
        await tx.question_topics.deleteMany({ where: { question_id: questionId } });
        await tx.question_exams.deleteMany({ where: { question_id: questionId } });
        await tx.question_media.deleteMany({ where: { question_id: questionId } });
        await tx.question_reviews.deleteMany({ where: { question_id: questionId } });
        await tx.questions.delete({ where: { id: questionId } });
      });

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
