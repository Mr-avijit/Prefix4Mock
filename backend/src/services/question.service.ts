// src/services/question.service.ts
import { prisma } from "../config/prisma";
import { query } from "../config/db";
import { Question, QuestionOption, QuestionReview, QuestionFilter, QuestionType, QuestionStatus } from "../types/question";
import { logger } from "../utils/logger";
import { StorageService } from "./storage.service";
import { BucketService } from "./bucket.service";
import { hydrateQuestionMediaPayload } from "./question-media-resolver";
import {
  extractMediaIdsFromSerializedQuestion,
  sanitizeOptionTextForStorage,
  sanitizeSerializedContentForStorage,
} from "../utils/questionMedia";
import {
  buildQuestionAuthorContract,
  resolveProfileDisplayName,
} from "../utils/questionAuthor";
import { invalidateTaxonomyCache } from "../routes/taxonomy.routes";
import {
  buildScopedSubjectLookup,
  normalizeTaxonomyCode,
  sanitizeIdList,
  validateQuestionTaxonomyHierarchy,
  type ClassSubjectMapping,
  type ExamCategorySubjectMapping,
} from "../utils/questionTaxonomy";

function isMissingRelationError(err: any): boolean {
  const code = err?.code || err?.meta?.code;
  const msg = String(err?.message || "");
  return code === "42P01" || code === "P2021" || msg.includes("does not exist");
}

export class QuestionService {
  private static metadataCache: { data: any; expiresAt: number } | null = null;

  static invalidateMetadataCache() {
    QuestionService.metadataCache = null;
    invalidateTaxonomyCache();
  }

  private static async loadTaxonomyHierarchyMappingsSafe(): Promise<{
    classSubjects: ClassSubjectMapping[];
    examCategorySubjects: ExamCategorySubjectMapping[];
    mappingsAvailable: boolean;
  }> {
    try {
      const [classSubjects, examCategorySubjects] = await Promise.all([
        prisma.class_subjects.findMany({
          select: { id: true, class_id: true, subject_id: true, sort_order: true },
          orderBy: [{ sort_order: "asc" }, { created_at: "asc" }],
        }),
        prisma.exam_category_subjects.findMany({
          select: { id: true, exam_category_id: true, subject_id: true, sort_order: true },
          orderBy: [{ sort_order: "asc" }, { created_at: "asc" }],
        }),
      ]);
      return {
        classSubjects: classSubjects || [],
        examCategorySubjects: examCategorySubjects || [],
        mappingsAvailable: true,
      };
    } catch (err: any) {
      if (isMissingRelationError(err)) {
        logger.warn(
          "[QuestionService] class_subjects / exam_category_subjects tables not found; degrading to flat legacy metadata until migration 0076 is applied."
        );
        return { classSubjects: [], examCategorySubjects: [], mappingsAvailable: false };
      }
      throw err;
    }
  }

  private static async validateTaxonomySelection(input: {
    audience?: string | null;
    classId?: string | null;
    examCategoryId?: string | null;
    examId?: string | null;
    subjectId?: string | null;
    topicId?: string | null;
    isUpdate?: boolean;
    unchangedLegacySubjectPair?: boolean;
  }) {
    const classId = input.classId ? String(input.classId).trim() : "";
    const categoryCandidateId = input.examCategoryId
      ? String(input.examCategoryId).trim()
      : input.examId
        ? String(input.examId).trim()
        : "";
    const subjectId = input.subjectId ? String(input.subjectId).trim() : "";
    const topicId = input.topicId ? String(input.topicId).trim() : "";

    const [
      classRow,
      catRow,
      examRow,
      subjectRow,
      topicRow,
      mappings,
    ] = await Promise.all([
      classId
        ? prisma.classes.findFirst({ where: { id: classId, status: "active" as any }, select: { id: true } })
        : null,
      categoryCandidateId
        ? prisma.exam_categories.findFirst({
            where: { id: categoryCandidateId, status: "active" as any },
            select: { id: true, exam_id: true },
          })
        : null,
      categoryCandidateId
        ? prisma.exams.findFirst({ where: { id: categoryCandidateId, status: "active" as any }, select: { id: true } })
        : null,
      subjectId
        ? prisma.subjects.findFirst({ where: { id: subjectId, status: "active" as any }, select: { id: true, code: true } })
        : null,
      topicId
        ? prisma.topics.findFirst({
            where: { id: topicId, status: "active" as any },
            select: { id: true, subject_id: true },
          })
        : null,
      QuestionService.loadTaxonomyHierarchyMappingsSafe(),
    ]);

    const resolvedExamCategoryId = catRow ? catRow.id : null;
    const resolvedExamId = catRow ? catRow.exam_id : examRow ? examRow.id : null;

    const lookup = buildScopedSubjectLookup(mappings.classSubjects, mappings.examCategorySubjects);
    const activeAudience = input.audience
      ? String(input.audience).trim().toLowerCase()
      : categoryCandidateId
        ? "aspirant"
        : "student";

    const mappedSubjectIdsForParent =
      activeAudience === "student"
        ? classId
          ? Array.from(lookup.subjectIdsByClass.get(classId) || [])
          : []
        : resolvedExamCategoryId
          ? Array.from(lookup.subjectIdsByCategory.get(resolvedExamCategoryId) || [])
          : [];

    const subjectHasAnyMappings = Boolean(
      subjectId &&
        mappings.mappingsAvailable &&
        ((lookup.classIdsBySubject.get(subjectId)?.length || 0) > 0 ||
          (lookup.categoryIdsBySubject.get(subjectId)?.length || 0) > 0)
    );

    const validation = validateQuestionTaxonomyHierarchy(
      {
        audience: input.audience,
        classId,
        examCategoryId: resolvedExamCategoryId,
        examId: resolvedExamId,
        subjectId,
        topicId,
        isUpdate: input.isUpdate,
        unchangedLegacySubjectPair: input.unchangedLegacySubjectPair,
      },
      {
        classExists: Boolean(classRow),
        examCategoryExists: Boolean(catRow),
        examExists: Boolean(examRow),
        subjectExists: Boolean(subjectRow),
        topicRecord: topicRow,
        mappedSubjectIdsForParent,
        subjectHasAnyMappings,
      }
    );

    return {
      ...validation,
      resolvedExamId,
      resolvedExamCategoryId,
      subjectCode: subjectRow?.code || null,
    };
  }
  /**
   * Fetch paginated list of questions with filtering, search, and taxonomy relations
   * High-performance single-roundtrip query with resilient Prisma fallback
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

      // 1. FAST SINGLE-ROUNDTRIP RAW SQL QUERY PATH
      try {
        const whereClauses: string[] = ["q.is_active = TRUE"];
        const sqlParams: any[] = [];

        // Role boundary: Experts see only own quiz questions or approved mock questions
        if (role === "expert") {
          sqlParams.push(userId);
          whereClauses.push(`(q.created_by = $${sqlParams.length} OR (q.session_type = 'mock' AND q.status = 'approved'))`);
        }

        // Search term (matches statement text, question_code, ID, or author name/email)
        if (params.filters?.search && params.filters.search.trim()) {
          const term = `%${params.filters.search.trim()}%`;
          sqlParams.push(term);
          whereClauses.push(`(
            q.statement ILIKE $${sqlParams.length}
            OR q.question_code ILIKE $${sqlParams.length}
            OR q.id::text ILIKE $${sqlParams.length}
            OR EXISTS (
              SELECT 1 FROM public.users su
              LEFT JOIN public.user_profiles sup ON sup.user_id = su.id
              WHERE su.id = q.created_by
                AND (
                  su.email ILIKE $${sqlParams.length}
                  OR sup.display_name ILIKE $${sqlParams.length}
                  OR TRIM(CONCAT(sup.first_name, ' ', sup.last_name)) ILIKE $${sqlParams.length}
                )
            )
          )`);
        }

        // Content format filter (text | image | mixed)
        const formatFilter = (params.filters as any)?.format;
        if (formatFilter && formatFilter !== "all") {
          const hasImageExpr = `(COALESCE(q.statement, '') ~* '"image"\\s*:\\s*"[^"]+"' OR COALESCE(q.statement, '') ~* '!\\[[^\\]]*\\]\\([^)]+\\)')`;
          const hasTextExpr = `((LEFT(TRIM(COALESCE(q.statement, '')), 1) <> '{' AND TRIM(COALESCE(q.statement, '')) <> '') OR COALESCE(q.statement, '') ~* '"text"\\s*:\\s*"[^"]+"')`;
          if (formatFilter === "text") {
            whereClauses.push(`NOT ${hasImageExpr}`);
          } else if (formatFilter === "image") {
            whereClauses.push(`${hasImageExpr} AND NOT ${hasTextExpr}`);
          } else if (formatFilter === "mixed") {
            whereClauses.push(`${hasImageExpr} AND ${hasTextExpr}`);
          }
        }

        // Availability / Status filter
        if (params.filters?.availability && params.filters.availability !== "all") {
          const avail = params.filters.availability;
          if (avail === "available" || avail === "approved") {
            whereClauses.push("q.status = 'approved'");
          } else if (avail === "pending_review" || avail === "in_review") {
            whereClauses.push("q.status = 'pending_review'");
          } else if (avail === "pending") {
            whereClauses.push("q.status IN ('pending_review', 'draft')");
          } else if (avail === "rejected") {
            whereClauses.push("q.status = 'rejected'");
          } else if (avail === "revision_requested") {
            whereClauses.push("q.status = 'revision_requested'");
          } else if (avail === "my_questions" && userId) {
            sqlParams.push(userId);
            whereClauses.push(`q.created_by = $${sqlParams.length}`);
          } else if (avail === "suspended" || avail === "archived") {
            whereClauses.push("q.status IN ('suspended', 'archived')");
          } else if (avail === "draft") {
            whereClauses.push("q.status = 'draft'");
          }
        }

        if ((params.filters as any)?.status && (params.filters as any).status !== "all") {
          sqlParams.push((params.filters as any).status);
          whereClauses.push(`q.status = $${sqlParams.length}`);
        }

        if ((params.filters as any)?.expert_only === true || (params.filters as any)?.expert_only === "true") {
          whereClauses.push(`EXISTS (
            SELECT 1 FROM public.user_roles ur 
            JOIN public.roles r ON r.id = ur.role_id 
            WHERE ur.user_id = q.created_by AND r.code = 'expert'
          )`);
        }

        // Dedicated Mine Filter
        if (
          (params.filters as any)?.mine === true ||
          (params.filters as any)?.mine === "true" ||
          (params.filters as any)?.mine === "1"
        ) {
          sqlParams.push(userId);
          whereClauses.push(`q.created_by = $${sqlParams.length}`);
        }

        // Taxonomy / lookup filters
        if (params.filters?.difficulty_id) {
          sqlParams.push(params.filters.difficulty_id);
          whereClauses.push(`q.difficulty_id = $${sqlParams.length}`);
        }
        if (params.filters?.language_id) {
          sqlParams.push(params.filters.language_id);
          whereClauses.push(`q.language_id = $${sqlParams.length}`);
        }
        if (params.filters?.class_id) {
          sqlParams.push(params.filters.class_id);
          whereClauses.push(`q.class_id = $${sqlParams.length}`);
        }
        if (params.filters?.subject_id) {
          sqlParams.push(params.filters.subject_id);
          whereClauses.push(`EXISTS (SELECT 1 FROM public.question_subjects qs WHERE qs.question_id = q.id AND qs.subject_id = $${sqlParams.length})`);
        }
        if ((params.filters as any)?.topic_id) {
          sqlParams.push((params.filters as any).topic_id);
          whereClauses.push(`EXISTS (SELECT 1 FROM public.question_topics qt WHERE qt.question_id = q.id AND qt.topic_id = $${sqlParams.length})`);
        }
        if (params.filters?.exam_id) {
          sqlParams.push(params.filters.exam_id);
          whereClauses.push(`EXISTS (SELECT 1 FROM public.question_exams qe WHERE qe.question_id = q.id AND qe.exam_id = $${sqlParams.length})`);
        }
        if ((params.filters as any)?.session_type) {
          sqlParams.push((params.filters as any).session_type);
          whereClauses.push(`q.session_type = $${sqlParams.length}`);
        }
        if ((params.filters as any)?.audience) {
          sqlParams.push((params.filters as any).audience);
          whereClauses.push(`q.question_target = $${sqlParams.length}`);
        }
        if ((params.filters as any)?.question_type) {
          sqlParams.push((params.filters as any).question_type);
          whereClauses.push(`q.question_type = $${sqlParams.length}`);
        }
        if ((params.filters as any)?.exam_category_id) {
          sqlParams.push((params.filters as any).exam_category_id);
          whereClauses.push(`q.exam_category_id = $${sqlParams.length}`);
        }
        if ((params.filters as any)?.exclude_reserved === true || (params.filters as any)?.exclude_reserved === "true") {
          const builderId = (params.filters as any)?.session_builder_id;
          if (builderId) {
            sqlParams.push(builderId);
            whereClauses.push(`NOT EXISTS (SELECT 1 FROM public.session_question_reservations sqr WHERE sqr.question_id = q.id AND sqr.status IN ('active', 'reserved_soft', 'reserved_persistent') AND sqr.session_id <> $${sqlParams.length})`);
          } else {
            whereClauses.push(`NOT EXISTS (SELECT 1 FROM public.session_question_reservations sqr WHERE sqr.question_id = q.id AND sqr.status IN ('active', 'reserved_soft', 'reserved_persistent'))`);
          }
        }

        const sortBy = String((params.filters as any)?.sort_by || "relevance");
        let orderSql = "ORDER BY q.created_at DESC";
        if (sortBy === "marks_desc") {
          orderSql = "ORDER BY q.marks DESC, q.created_at DESC";
        } else if (sortBy === "code_asc") {
          orderSql = "ORDER BY q.question_code ASC";
        } else if (sortBy === "difficulty_asc") {
          orderSql = "ORDER BY d.weight ASC, q.created_at DESC";
        }

        const whereSql = "WHERE " + whereClauses.join(" AND ");

        const dataSql = `
          SELECT 
            q.id,
            q.question_code,
            q.created_by,
            q.question_type,
            q.statement,
            q.statement_html,
            q.explanation,
            q.language_id,
            q.difficulty_id,
            q.marks::float AS marks,
            q.negative_marks::float AS negative_marks,
            q.status,
            q.created_at,
            q.updated_at,
            q.session_type,
            q.question_target,
            q.class_id,
            q.exam_category_id,
            q.rejection_reason,
            q.bucket_id,
            l.name AS language_name,
            d.name AS difficulty_name,
            c.name AS class_name,
            ec.name AS exam_category_name,
            COALESCE(
              NULLIF(BTRIM(up.display_name), ''),
              NULLIF(BTRIM(CONCAT_WS(' ', NULLIF(BTRIM(up.first_name), ''), NULLIF(BTRIM(up.last_name), ''))), ''),
              'Unknown Author'
            ) AS author_name,
            NULLIF(BTRIM(up.avatar_url), '') AS author_avatar,
            ur_role.code AS author_role,
            b.bucket_code,
            b.status AS bucket_status,
            COALESCE(sub.name, '') AS subject_name,
            sub.id AS subject_id,
            COALESCE(ex.name, '') AS exam_name,
            ex.id AS exam_id,
            COALESCE(top.name, '') AS topic_name,
            top.id AS topic_id,
            (
              SELECT COALESCE(json_agg(json_build_object(
                'id', qo.id,
                'question_id', qo.question_id,
                'option_key', qo.option_key,
                'option_text', qo.option_text,
                'option_html', qo.option_html,
                'media_id', qo.media_id,
                'is_correct', qo.is_correct,
                'sort_order', qo.sort_order
              ) ORDER BY qo.sort_order ASC), '[]'::json)
              FROM public.question_options qo
              WHERE qo.question_id = q.id
            ) AS options,
            (
              SELECT COALESCE(json_agg(json_build_object(
                'id', qm.id,
                'question_id', qm.question_id,
                'media_type', qm.media_type,
                'storage_key', qm.storage_key,
                'public_url', qm.public_url,
                'mime_type', qm.mime_type,
                'file_size', qm.file_size::text,
                'width', qm.width,
                'height', qm.height,
                'alt_text', qm.alt_text,
                'created_by', qm.created_by,
                'created_at', qm.created_at
              )), '[]'::json)
              FROM public.question_media qm
              WHERE qm.question_id = q.id
            ) AS media,
            (
              SELECT COALESCE(json_agg(json_build_object(
                'id', qr.id,
                'question_id', qr.question_id,
                'reviewer_id', qr.reviewer_id,
                'action', qr.action,
                'comment', qr.comment,
                'created_at', qr.created_at,
                'reviewer_name', COALESCE(
                  NULLIF(BTRIM(rup.display_name), ''),
                  NULLIF(BTRIM(CONCAT_WS(' ', NULLIF(BTRIM(rup.first_name), ''), NULLIF(BTRIM(rup.last_name), ''))), ''),
                  'Moderator'
                )
              ) ORDER BY qr.created_at DESC), '[]'::json)
              FROM public.question_reviews qr
              LEFT JOIN public.users ru ON ru.id = qr.reviewer_id
              LEFT JOIN public.user_profiles rup ON rup.user_id = ru.id
              WHERE qr.question_id = q.id
            ) AS reviews,
            (
              SELECT json_build_object(
                'is_reserved', TRUE,
                'session_id', sqr.session_id,
                'mock_code', m.mock_code,
                'title', m.title,
                'lock_reason', sqr.lock_reason
              )
              FROM public.session_question_reservations sqr
              LEFT JOIN public.mocks m ON m.id = sqr.session_id
              WHERE sqr.question_id = q.id AND sqr.status IN ('active', 'reserved_soft', 'reserved_persistent')
              LIMIT 1
            ) AS reservation
          FROM public.questions q
          LEFT JOIN public.languages l ON l.id = q.language_id
          LEFT JOIN public.difficulties d ON d.id = q.difficulty_id
          LEFT JOIN public.classes c ON c.id = q.class_id
          LEFT JOIN public.exam_categories ec ON ec.id = q.exam_category_id
          LEFT JOIN public.users u ON u.id = q.created_by
          LEFT JOIN public.user_profiles up ON up.user_id = u.id
          LEFT JOIN LATERAL (
            SELECT r.code
            FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE ur.user_id = q.created_by
            ORDER BY ur.is_primary DESC, CASE WHEN r.code = 'admin' THEN 0 WHEN r.code = 'expert' THEN 1 ELSE 2 END
            LIMIT 1
          ) ur_role ON TRUE
          LEFT JOIN public.mock_submission_buckets b ON b.id = q.bucket_id
          LEFT JOIN LATERAL (
            SELECT s.id, s.name FROM public.question_subjects qs JOIN public.subjects s ON s.id = qs.subject_id WHERE qs.question_id = q.id LIMIT 1
          ) sub ON TRUE
          LEFT JOIN LATERAL (
            SELECT e.id, e.name FROM public.question_exams qe JOIN public.exams e ON e.id = qe.exam_id WHERE qe.question_id = q.id LIMIT 1
          ) ex ON TRUE
          LEFT JOIN LATERAL (
            SELECT t.id, t.name FROM public.question_topics qt JOIN public.topics t ON t.id = qt.topic_id WHERE qt.question_id = q.id LIMIT 1
          ) top ON TRUE
          ${whereSql}
          ${orderSql}
          LIMIT ${limit} OFFSET ${skip}
        `;

        const countSql = `
          SELECT count(*)::int AS total 
          FROM public.questions q 
          LEFT JOIN public.difficulties d ON d.id = q.difficulty_id
          ${whereSql}
        `;

        const [dataRes, countRes] = await Promise.all([
          query(dataSql, sqlParams),
          query(countSql, sqlParams)
        ]);

        const rawRows = dataRes.rows;
        const totalCount = countRes.rows[0]?.total || 0;

        // Map media presigned URLs concurrently if authorized
        const questions: Question[] = await Promise.all(
          rawRows.map(async (row: any) => {
            const isAuthorizedForPrivate = role === "admin" || row.created_by === userId;
            const isApproved = row.status === "approved";
            const mediaList = Array.isArray(row.media) ? row.media : [];

            const hydrated = await hydrateQuestionMediaPayload({
              statement: row.statement,
              explanation: row.explanation,
              options: (row.options || []).map((o: any) => ({
                id: o.id,
                question_id: o.question_id,
                option_key: o.option_key,
                option_text: o.option_text,
                option_html: o.option_html,
                media_id: o.media_id,
                is_correct: Boolean(o.is_correct),
                sort_order: o.sort_order || 1,
              })),
              mediaRows: mediaList,
              isApproved,
              isAuthorizedForPrivate,
            });

            const mappedOptions: QuestionOption[] = hydrated.options;

            const mappedReviews: QuestionReview[] = (row.reviews || []).map((r: any) => ({
              id: r.id,
              question_id: r.question_id,
              reviewer_id: r.reviewer_id || "",
              reviewer_name: r.reviewer_name || "Moderator",
              action: r.action,
              comment: r.comment,
              created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString()
            }));

            const authorFields = buildQuestionAuthorContract({
              createdBy: row.created_by,
              rawName: row.author_name,
              rawAvatar: row.author_avatar,
              rawRole: row.author_role,
              viewerUserId: userId,
              viewerRole: role,
            });

            const mappedQuestion: Question = {
              id: row.id,
              question_code: row.question_code,
              created_by: row.created_by,
              question_type: row.question_type,
              statement: hydrated.statement,
              statement_html: row.statement_html,
              explanation: hydrated.explanation,
              language_id: row.language_id,
              difficulty_id: row.difficulty_id,
              marks: Number(row.marks) || 1,
              negative_marks: Number(row.negative_marks) || 0,
              status: row.status,
              created_at: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
              updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),

              options: mappedOptions,
              reviews: mappedReviews,

              ...authorFields,

              language_name: row.language_name || "English",
              difficulty_name: row.difficulty_name || "Medium",

              subject_id: row.subject_id || undefined,
              subject_name: row.subject_name || "",
              topic_id: row.topic_id || undefined,
              topic_name: row.topic_name || "",
              exam_id: row.exam_id || undefined,
              exam_name: row.exam_name || "",

              session_type: row.session_type || "quiz",
              question_target: row.question_target || "student",
              class_id: row.class_id,
              class_name: row.class_name,
              exam_category_id: row.exam_category_id,
              exam_category_name: row.exam_category_name,
              media: hydrated.media,
              statement_image_url: hydrated.statementImageUrl,
              statement_image_media_id: hydrated.statementImageMediaId,
              explanation_image_url: hydrated.explanationImageUrl,
              explanation_image_media_id: hydrated.explanationImageMediaId,
              rejection_reason: row.rejection_reason || null,
              bucket_id: row.bucket_id || null,
              bucket_status: row.bucket_status || null,
              bucket_code: row.bucket_code || null,

              is_reserved: Boolean(row.reservation),
              reserved_by_session_id: row.reservation?.session_id || null,
              reserved_by_session_code: row.reservation?.mock_code || null,
              reserved_by_session_title: row.reservation?.title || null,
              reserved_lock_reason: row.reservation?.lock_reason || null,

              unique_id: row.question_code,
              question_text: row.statement || "",
              subject: row.subject_name || "",
              category: row.class_name || row.exam_name || "General",
              difficulty: row.difficulty_name || "Medium",
              availability_status:
                row.status === "approved"
                  ? "available"
                  : row.status === "pending_review"
                    ? "in_review"
                    : row.status === "draft"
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
      } catch (fastSqlErr: any) {
        logger.warn("[QuestionService.getQuestionsList] Fast SQL query fallback to Prisma:", fastSqlErr.message || fastSqlErr);
      }

      // 2. HARDENED PRISMA FALLBACK PATH (Zero BigInt crashes, safe dates, safe profiles)
      const where: any = { is_active: true };

      if (role === "expert") {
        where.AND = where.AND || [];
        where.AND.push({
          OR: [
            { created_by: userId },
            { session_type: "mock", status: "approved" as any }
          ]
        });
      }

      if (params.filters?.search && params.filters.search.trim()) {
        const term = params.filters.search.trim();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(term);
        where.AND = where.AND || [];
        where.AND.push({
          OR: [
            { statement: { contains: term, mode: "insensitive" } },
            { question_code: { contains: term, mode: "insensitive" } },
            ...(isUuid ? [{ id: term }] : []),
          ]
        });
      }

      if (params.filters?.availability && params.filters.availability !== "all") {
        const avail = params.filters.availability;
        if (avail === "available" || avail === "approved") {
          where.status = "approved" as any;
        } else if (avail === "in_review" || avail === "pending_review") {
          where.status = "pending_review" as any;
        } else if (avail === "pending") {
          where.status = { in: ["pending_review", "draft"] as any };
        } else if (avail === "rejected") {
          where.status = "rejected" as any;
        } else if (avail === "revision_requested") {
          where.status = "revision_requested" as any;
        } else if (avail === "my_questions" && userId) {
          where.created_by = userId;
        } else if (avail === "suspended" || avail === "archived") {
          where.status = { in: ["suspended", "archived"] as any };
        } else if (avail === "draft") {
          where.status = "draft" as any;
        }
      }

      if (
        (params.filters as any)?.mine === true ||
        (params.filters as any)?.mine === "true" ||
        (params.filters as any)?.mine === "1"
      ) {
        where.created_by = userId;
      }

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
      if ((params.filters as any)?.topic_id) {
        where.question_topics = {
          some: { topic_id: (params.filters as any).topic_id }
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
      if ((params.filters as any)?.expert_only === true || (params.filters as any)?.expert_only === "true") {
        const expertRole = await prisma.roles.findFirst({ where: { code: "expert" }, select: { id: true } });
        const expertUserRoles = expertRole
          ? await prisma.user_roles.findMany({ where: { role_id: expertRole.id }, select: { user_id: true } })
          : [];
        where.created_by = { in: expertUserRoles.map(u => u.user_id) };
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
                user_profiles: {
                  select: { display_name: true, first_name: true, last_name: true, avatar_url: true }
                },
                user_roles: {
                  orderBy: { is_primary: "desc" },
                  include: { roles: { select: { code: true } } }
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
          const authorFields = buildQuestionAuthorContract({
            createdBy: q.created_by,
            profile: q.users?.user_profiles,
            userRoles: q.users?.user_roles,
            viewerUserId: userId,
            viewerRole: role,
          });

          const isAuthorizedForPrivate = role === "admin" || q.created_by === userId;
          const isApproved = q.status === "approved";
          const hydrated = await hydrateQuestionMediaPayload({
            statement: q.statement,
            explanation: q.explanation,
            options: q.question_options || [],
            mediaRows: q.question_media || [],
            isApproved,
            isAuthorizedForPrivate,
          });
          const mappedOptions: QuestionOption[] = hydrated.options;

          const mappedReviews: QuestionReview[] = (q.question_reviews || []).map((r: any) => {
            const revName = resolveProfileDisplayName(r.users?.user_profiles, "Moderator");
            return {
              id: r.id,
              question_id: r.question_id,
              reviewer_id: r.reviewer_id || "",
              reviewer_name: revName,
              action: r.action,
              comment: r.comment,
              created_at: r.created_at ? (typeof r.created_at.toISOString === "function" ? r.created_at.toISOString() : String(r.created_at)) : new Date().toISOString()
            };
          });

          const mappedQuestion: Question = {
            id: q.id,
            question_code: q.question_code,
            created_by: q.created_by,
            question_type: q.question_type,
            statement: hydrated.statement,
            statement_html: q.statement_html,
            explanation: hydrated.explanation,
            language_id: q.language_id,
            difficulty_id: q.difficulty_id,
            marks: Number(q.marks) || 1,
            negative_marks: Number(q.negative_marks) || 0,
            status: q.status,
            created_at: q.created_at ? (typeof q.created_at.toISOString === "function" ? q.created_at.toISOString() : String(q.created_at)) : new Date().toISOString(),
            updated_at: q.updated_at ? (typeof q.updated_at.toISOString === "function" ? q.updated_at.toISOString() : String(q.updated_at)) : new Date().toISOString(),

            options: mappedOptions,
            reviews: mappedReviews,

            ...authorFields,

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
            media: hydrated.media,
            statement_image_url: hydrated.statementImageUrl,
            statement_image_media_id: hydrated.statementImageMediaId,
            explanation_image_url: hydrated.explanationImageUrl,
            explanation_image_media_id: hydrated.explanationImageMediaId,
            rejection_reason: q.rejection_reason || null,
            bucket_id: q.bucket_id || null,
            bucket_status: q.mock_submission_buckets?.status || null,
            bucket_code: q.mock_submission_buckets?.bucket_code || null,

            is_reserved: Boolean(q.session_question_reservations?.[0]),
            reserved_by_session_id: q.session_question_reservations?.[0]?.session_id || null,
            reserved_by_session_code: q.session_question_reservations?.[0]?.mocks?.mock_code || null,
            reserved_by_session_title: q.session_question_reservations?.[0]?.mocks?.title || null,
            reserved_lock_reason: q.session_question_reservations?.[0]?.lock_reason || null,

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
                  id: true,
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
              id: true,
              user_profiles: {
                select: { display_name: true, first_name: true, last_name: true, avatar_url: true }
              },
              user_roles: {
                orderBy: { is_primary: "desc" },
                include: { roles: { select: { code: true } } }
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

      const hydrated = await hydrateQuestionMediaPayload({
        statement: q.statement,
        explanation: q.explanation,
        options: q.question_options || [],
        mediaRows: q.question_media || [],
        isApproved,
        isAuthorizedForPrivate,
      });

      const subObj = q.question_subjects?.[0]?.subjects;
      const topicObj = q.question_topics?.[0]?.topics;
      const examObj = q.question_exams?.[0]?.exams;
      const authorFields = buildQuestionAuthorContract({
        createdBy: q.created_by,
        profile: q.users?.user_profiles,
        userRoles: q.users?.user_roles,
        viewerUserId: userId,
        viewerRole: role,
      });

      const question: Question = {
        id: q.id,
        question_code: q.question_code,
        created_by: q.created_by,
        question_type: q.question_type,
        statement: hydrated.statement,
        statement_html: q.statement_html,
        explanation: hydrated.explanation,
        language_id: q.language_id,
        difficulty_id: q.difficulty_id,
        marks: Number(q.marks) || 1,
        negative_marks: Number(q.negative_marks) || 0,
        status: q.status,
        created_at: q.created_at ? (typeof q.created_at.toISOString === "function" ? q.created_at.toISOString() : String(q.created_at)) : new Date().toISOString(),
        updated_at: q.updated_at ? (typeof q.updated_at.toISOString === "function" ? q.updated_at.toISOString() : String(q.updated_at)) : new Date().toISOString(),
        options: hydrated.options,
        reviews: (q.question_reviews || []).map((r: any) => {
          const revName = resolveProfileDisplayName(r.users?.user_profiles, "Moderator");
          return {
            id: r.id,
            question_id: r.question_id,
            reviewer_id: r.reviewer_id || "",
            reviewer_name: revName,
            action: r.action,
            comment: r.comment,
            created_at: r.created_at ? (typeof r.created_at.toISOString === "function" ? r.created_at.toISOString() : String(r.created_at)) : new Date().toISOString()
          };
        }),
        ...authorFields,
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
        media: hydrated.media,
        statement_image_url: hydrated.statementImageUrl,
        statement_image_media_id: hydrated.statementImageMediaId,
        explanation_image_url: hydrated.explanationImageUrl,
        explanation_image_media_id: hydrated.explanationImageMediaId,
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
   * Fetch lookup filter options for the Question Bank dropdown selectors (Cached with 5-min TTL)
   */
  static async getQuestionMetadata() {
    try {
      if (QuestionService.metadataCache && QuestionService.metadataCache.expiresAt > Date.now()) {
        return QuestionService.metadataCache.data;
      }

      const [boards, classes, exams, examCategories, subjects, topics, languages, difficulties, mocks, mappings] =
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
          }),
          QuestionService.loadTaxonomyHierarchyMappingsSafe(),
        ]);

      const scopedLookup = buildScopedSubjectLookup(
        mappings.classSubjects,
        mappings.examCategorySubjects
      );
      const subjectNameById = new Map<string, string>(
        (subjects || []).map((s: any) => [s.id, s.name])
      );

      const enrichedSubjects = (subjects || []).map((s: any) => ({
        ...s,
        class_ids: scopedLookup.classIdsBySubject.get(s.id) || [],
        exam_category_ids: scopedLookup.categoryIdsBySubject.get(s.id) || [],
      }));

      const enrichedTopics = (topics || []).map((t: any) => ({
        ...t,
        subject_name: subjectNameById.get(t.subject_id) || undefined,
      }));

      const result = {
        success: true,
        boards: boards || [],
        classes: classes || [],
        exams: exams || [],
        examCategories: examCategories || [],
        subjects: enrichedSubjects,
        topics: enrichedTopics,
        classSubjects: mappings.classSubjects,
        examCategorySubjects: mappings.examCategorySubjects,
        languages: languages || [],
        difficulties: difficulties || [],
        mocks: mocks || []
      };

      // Cache metadata for 5 minutes
      QuestionService.metadataCache = {
        data: result,
        expiresAt: Date.now() + 5 * 60 * 1000
      };

      return result;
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

      const expertRole = await prisma.roles.findFirst({ where: { code: "expert" }, select: { id: true } });
      const expertUserRoles = expertRole
        ? await prisma.user_roles.findMany({ where: { role_id: expertRole.id }, select: { user_id: true } })
        : [];
      const expertUserIds = expertUserRoles.map(u => u.user_id);

      const expertScopeWhere: any = isExpert
        ? { is_active: true, created_by: userId }
        : expertUserIds.length > 0
          ? { is_active: true, created_by: { in: expertUserIds } }
          : null;

      const [
        total,
        approved,
        pending,
        draft,
        rejected,
        revisionRequested,
        suspended,
        expertPending,
        expertTotal,
        expertApproved,
        expertRevisionRequested,
        expertRejected,
      ] = await Promise.all([
        prisma.questions.count({ where: whereBase }),
        prisma.questions.count({ where: { ...whereBase, status: "approved" as any } }),
        prisma.questions.count({ where: { ...whereBase, status: "pending_review" as any } }),
        prisma.questions.count({ where: { ...whereBase, status: "draft" as any } }),
        prisma.questions.count({ where: { ...whereBase, status: "rejected" as any } }),
        prisma.questions.count({ where: { ...whereBase, status: "revision_requested" as any } }),
        prisma.questions.count({
          where: {
            ...whereBase,
            status: { in: ["suspended", "archived"] as any }
          }
        }),
        expertScopeWhere
          ? prisma.questions.count({ where: { ...expertScopeWhere, status: "pending_review" as any } })
          : Promise.resolve(0),
        expertScopeWhere
          ? prisma.questions.count({ where: expertScopeWhere })
          : Promise.resolve(0),
        expertScopeWhere
          ? prisma.questions.count({ where: { ...expertScopeWhere, status: "approved" as any } })
          : Promise.resolve(0),
        expertScopeWhere
          ? prisma.questions.count({ where: { ...expertScopeWhere, status: "revision_requested" as any } })
          : Promise.resolve(0),
        expertScopeWhere
          ? prisma.questions.count({ where: { ...expertScopeWhere, status: "rejected" as any } })
          : Promise.resolve(0),
      ]);

      return {
        success: true,
        stats: {
          total: total || 0,
          approved: approved || 0,
          pending: pending || 0,
          draft: draft || 0,
          rejected: rejected || 0,
          revision_requested: revisionRequested || 0,
          suspended: suspended || 0,
          expert_pending: expertPending || 0
        },
        expert_stats: {
          total: expertTotal || 0,
          pending_review: expertPending || 0,
          approved: expertApproved || 0,
          revision_requested: expertRevisionRequested || 0,
          rejected: expertRejected || 0,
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
      statement_image_media_id?: string | null;
      explanation_image_media_id?: string | null;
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

      // Enforce Student (Class -> Subject -> Topic) & Aspirant (Exam Category -> Subject -> Topic) hierarchy
      const taxonomyCheck = await QuestionService.validateTaxonomySelection({
        audience: formData.audience,
        classId: formData.class_id,
        examCategoryId: formData.exam_category_id,
        examId: formData.exam_id,
        subjectId: formData.subject_id,
        topicId: formData.topic_id,
        isUpdate: false,
      });
      if (!taxonomyCheck.valid) {
        return { success: false, error: taxonomyCheck.error || "Invalid taxonomy selection." };
      }

      const validatedAudience = taxonomyCheck.audience;
      const resolvedExamId: string | null =
        validatedAudience === "aspirant" ? taxonomyCheck.resolvedExamId : null;
      const resolvedExamCategoryId: string | null =
        validatedAudience === "aspirant" ? taxonomyCheck.resolvedExamCategoryId : null;
      const resolvedClassId: string | null =
        validatedAudience === "student" ? (formData.class_id || null) : null;

      // Unified Expert Question Submission Workflow:
      // All Expert-authored questions (Quiz or Mock) strictly enter 'pending_review' in the centralized Expert Queue.
      let assignedBucketId: string | null = (formData as any).bucket_id || null;
      let assignedBucketCode: string | null = null;
      const initialStatus: QuestionStatus = role === "admin" ? "approved" : "pending_review";

      // 1. Generate unique question code
      const [lang, diff, sub] = await Promise.all([
        prisma.languages.findUnique({ where: { id: formData.language_id }, select: { code: true } }),
        prisma.difficulties.findUnique({ where: { id: formData.difficulty_id }, select: { code: true } }),
        formData.subject_id
          ? prisma.subjects.findUnique({ where: { id: formData.subject_id }, select: { code: true } })
          : null
      ]);

      const langCode = (lang?.code || "EN").toUpperCase();
      const targetCode = validatedAudience === "aspirant" ? "ASP" : "STU";
      const catCode = resolvedExamId ? "EXM" : resolvedClassId ? "CLS" : "GEN";
      const subCode = (sub?.code || "GEN").toUpperCase().slice(0, 3);
      const rand5 = Math.floor(10000 + Math.random() * 90000);
      const questionCode = `${langCode}-${targetCode}-${catCode}-${subCode}-${rand5}`;

      // 2. Execute transaction via Prisma
      const sanitizedStatement =
        sanitizeSerializedContentForStorage(
          formData.statement,
          formData.statement_image_media_id
        ) ?? formData.statement;
      const sanitizedExplanation =
        sanitizeSerializedContentForStorage(
          formData.explanation || null,
          formData.explanation_image_media_id
        ) || null;
      const mediaIdsToLink = extractMediaIdsFromSerializedQuestion(formData);

      const result = await prisma.$transaction(async (tx) => {
        // Insert question record
        const question = await tx.questions.create({
          data: {
            question_code: questionCode,
            created_by: userId,
            question_type: formData.question_type as any,
            statement: sanitizedStatement,
            explanation: sanitizedExplanation,
            language_id: formData.language_id,
            difficulty_id: formData.difficulty_id,
            marks: formData.marks || 1.0,
            negative_marks: formData.negative_marks || 0.0,
            status: initialStatus as any,
            is_active: true,
            question_target: validatedAudience,
            session_type: formData.session_type || "quiz",
            class_id: resolvedClassId,
            exam_category_id: resolvedExamCategoryId,
            bucket_id: assignedBucketId || null
          }
        });

        // Insert answer options
        if (formData.options && formData.options.length > 0) {
          await tx.question_options.createMany({
            data: formData.options.map((opt, idx) => ({
              question_id: question.id,
              option_key: opt.option_key || String.fromCharCode(65 + idx),
              option_text: sanitizeOptionTextForStorage(
                opt.option_text,
                opt.option_image_url,
                opt.media_id
              ),
              is_correct: opt.is_correct || false,
              sort_order: opt.sort_order || idx + 1,
              media_id: opt.media_id || null,
            }))
          });
        }

        // Link any uploaded media assets to this newly created question
        if (mediaIdsToLink.length > 0) {
          await tx.question_media.updateMany({
            where:
              role === "admin"
                ? { id: { in: mediaIdsToLink } }
                : { id: { in: mediaIdsToLink }, created_by: userId },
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
            action: initialStatus === "approved" ? ("approved" as any) : ("submitted" as any),
            comment: initialStatus === "approved"
              ? "Created and auto-approved by administrator."
              : "Submitted via Single Question Entry"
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
      statement_image_media_id?: string | null;
      explanation_image_media_id?: string | null;
      media_ids?: string[];
      sync_media?: boolean;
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
          question_target: true,
          class_id: true,
          exam_category_id: true,
          question_subjects: { select: { subject_id: true }, take: 1 },
          question_topics: { select: { topic_id: true }, take: 1 },
          question_exams: { select: { exam_id: true }, take: 1 },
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

      // Enforce taxonomy hierarchy integrity whenever taxonomy fields are supplied or merged
      const existingSubjectId = existingQ.question_subjects?.[0]?.subject_id || null;
      const existingTopicId = existingQ.question_topics?.[0]?.topic_id || null;
      const existingExamId = existingQ.question_exams?.[0]?.exam_id || null;

      const targetAudience: "student" | "aspirant" =
        formData.audience === "aspirant" || formData.audience === "student"
          ? formData.audience
          : (existingQ.question_target as any) === "aspirant"
            ? "aspirant"
            : "student";

      const effectiveClassId =
        targetAudience === "student"
          ? formData.class_id !== undefined
            ? formData.class_id || null
            : existingQ.class_id || null
          : null;

      const rawExamCatCandidate =
        formData.exam_category_id !== undefined
          ? formData.exam_category_id || null
          : formData.exam_id !== undefined
            ? formData.exam_id || null
            : existingQ.exam_category_id || null;

      const effectiveExamIdCandidate =
        targetAudience === "aspirant"
          ? formData.exam_id !== undefined
            ? formData.exam_id || null
            : existingExamId
          : null;

      const effectiveSubjectId =
        formData.subject_id !== undefined ? formData.subject_id || null : existingSubjectId;
      const effectiveTopicId =
        formData.topic_id !== undefined ? formData.topic_id || null : existingTopicId;

      const hasTaxonomyTouch =
        formData.audience !== undefined ||
        formData.class_id !== undefined ||
        formData.exam_category_id !== undefined ||
        formData.exam_id !== undefined ||
        formData.subject_id !== undefined ||
        formData.topic_id !== undefined;

      let validatedExamId = effectiveExamIdCandidate;
      let validatedExamCategoryId = targetAudience === "aspirant" ? rawExamCatCandidate : null;

      if (hasTaxonomyTouch) {
        const unchangedLegacySubjectPair =
          targetAudience === (existingQ.question_target || "student") &&
          (effectiveClassId || "") === (existingQ.class_id || "") &&
          (rawExamCatCandidate || "") === (existingQ.exam_category_id || "") &&
          (effectiveSubjectId || "") === (existingSubjectId || "");

        const taxValidation = await QuestionService.validateTaxonomySelection({
          audience: targetAudience,
          classId: targetAudience === "student" ? effectiveClassId : null,
          examCategoryId: targetAudience === "aspirant" ? rawExamCatCandidate : null,
          examId: targetAudience === "aspirant" ? effectiveExamIdCandidate : null,
          subjectId: effectiveSubjectId,
          topicId: effectiveTopicId,
          isUpdate: true,
          unchangedLegacySubjectPair,
        });

        if (!taxValidation.valid) {
          return { success: false, error: taxValidation.error || "Invalid taxonomy hierarchy." };
        }
        validatedExamCategoryId =
          targetAudience === "aspirant" ? taxValidation.resolvedExamCategoryId : null;
        validatedExamId =
          targetAudience === "aspirant" ? taxValidation.resolvedExamId : null;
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

      // Gather current attached media before transaction so replaced/removed items are only
      // removed inside the commit transaction and R2 cleanup runs strictly post-commit.
      const existingMedia = await prisma.question_media.findMany({
        where: { question_id: questionId },
        select: { id: true, storage_key: true },
      });

      const shouldSyncMedia =
        formData.sync_media === true ||
        Array.isArray(formData.media_ids) ||
        Boolean(formData.question_image);
      const mediaIdsToLink = extractMediaIdsFromSerializedQuestion(formData);
      const keepMediaIdSet = new Set(mediaIdsToLink);
      const removedMedia = shouldSyncMedia
        ? existingMedia.filter((m) => !keepMediaIdSet.has(m.id))
        : [];
      const oldMediaKeys = removedMedia.map((m) => m.storage_key).filter(Boolean);

      const sanitizedStatement =
        formData.statement !== undefined
          ? sanitizeSerializedContentForStorage(
              formData.statement,
              formData.statement_image_media_id
            )
          : undefined;
      const sanitizedExplanation =
        formData.explanation !== undefined
          ? sanitizeSerializedContentForStorage(
              formData.explanation,
              formData.explanation_image_media_id
            )
          : undefined;

      await prisma.$transaction(async (tx) => {
        // 1. Update questions table
        await tx.questions.update({
          where: { id: questionId },
          data: {
            question_type: formData.question_type ? (formData.question_type as any) : undefined,
            statement: sanitizedStatement,
            explanation: sanitizedExplanation,
            language_id: formData.language_id || undefined,
            difficulty_id: formData.difficulty_id || undefined,
            marks: formData.marks !== undefined ? formData.marks : undefined,
            negative_marks: formData.negative_marks !== undefined ? formData.negative_marks : undefined,
            status: nextStatus as any,
            rejection_reason: role === "admin" ? undefined : null, // clear rejection reason on resubmission
            question_target: hasTaxonomyTouch ? targetAudience : undefined,
            session_type: formData.session_type || undefined,
            class_id: hasTaxonomyTouch ? (targetAudience === "student" ? effectiveClassId : null) : undefined,
            exam_category_id: hasTaxonomyTouch ? (targetAudience === "aspirant" ? validatedExamCategoryId : null) : undefined,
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
              option_text: sanitizeOptionTextForStorage(
                opt.option_text,
                opt.option_image_url,
                opt.media_id
              ),
              is_correct: opt.is_correct || false,
              sort_order: opt.sort_order || idx + 1,
              media_id: opt.media_id || null,
            }))
          });
        }

        // Link any newly uploaded/kept media assets
        if (mediaIdsToLink.length > 0) {
          await tx.question_media.updateMany({
            where:
              role === "admin"
                ? { id: { in: mediaIdsToLink } }
                : {
                    id: { in: mediaIdsToLink },
                    OR: [{ created_by: userId }, { question_id: questionId }],
                  },
            data: { question_id: questionId },
          });
        }

        // Remove detached/replaced question_media rows inside transaction after new links succeed
        if (shouldSyncMedia && removedMedia.length > 0) {
          await tx.question_media.deleteMany({
            where: {
              id: { in: removedMedia.map((m) => m.id) },
              question_id: questionId,
            },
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

        if (hasTaxonomyTouch && (targetAudience === "student" || formData.exam_id !== undefined || formData.exam_category_id !== undefined)) {
          await tx.question_exams.deleteMany({ where: { question_id: questionId } });
          if (targetAudience === "aspirant" && validatedExamId) {
            await tx.question_exams.create({
              data: { question_id: questionId, exam_id: validatedExamId }
            });
          }
        }

        // 4. Legacy fallback: attach direct question_image object if provided without media_ids
        if (formData.question_image && mediaIdsToLink.length === 0) {
          const imgObj =
            typeof formData.question_image === "string"
              ? { url: formData.question_image, storageKey: `questions/statement/${questionId}` }
              : formData.question_image;

          await tx.question_media.create({
            data: {
              question_id: questionId,
              media_type: "image",
              storage_key: imgObj.storageKey || `questions/statement/${questionId}`,
              public_url:
                nextStatus === "approved" && StorageService.isDurablePublicUrl(imgObj.url)
                  ? imgObj.url
                  : null,
              mime_type: imgObj.mimeType || "image/png",
              file_size: BigInt(imgObj.fileSize || 2048),
              created_by: userId
            }
          });
        }

        // 5. Add Audit Review Log
        const isResubmission = role !== "admin" && (existingQ.status === "rejected" || existingQ.status === "revision_requested");
        await tx.question_reviews.create({
          data: {
            question_id: questionId,
            reviewer_id: userId,
            action: role === "admin" ? ("approved" as any) : ("submitted" as any),
            comment: isResubmission
              ? `Question corrected and resubmitted by author after ${existingQ.status === "revision_requested" ? "revision request" : "rejection"}.`
              : `Question updated by ${role}. Status set to ${nextStatus}.`
          }
        });
      }, { timeout: 15000, maxWait: 10000 });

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

      // Restrict if question is locked in an active mock test or active reservation
      const isUsedInMock = await prisma.mock_questions.count({
        where: { question_id: questionId }
      });

      if (isUsedInMock > 0) {
        return {
          success: false,
          error: "Cannot delete question. It is currently locked in an active mock test."
        };
      }

      const activeReservation = await prisma.session_question_reservations.count({
        where: {
          question_id: questionId,
          status: { in: ["active", "reserved_soft", "reserved_persistent"] }
        }
      });

      if (activeReservation > 0) {
        return {
          success: false,
          error: "Cannot delete question. It is currently locked in an active assessment reservation."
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
        await tx.session_question_reservations.deleteMany({ where: { question_id: questionId } });
        await tx.question_options.deleteMany({ where: { question_id: questionId } });
        await tx.question_subjects.deleteMany({ where: { question_id: questionId } });
        await tx.question_topics.deleteMany({ where: { question_id: questionId } });
        await tx.question_exams.deleteMany({ where: { question_id: questionId } });
        await tx.question_media.deleteMany({ where: { question_id: questionId } });
        await tx.question_reviews.deleteMany({ where: { question_id: questionId } });
        await tx.questions.delete({ where: { id: questionId } });
      }, { timeout: 15000 });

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
            status === "rejected" || status === "revision_requested"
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
            status === "rejected" || status === "revision_requested"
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
    description: string = "",
    options?: { classIds?: string[]; examCategoryIds?: string[] }
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const cleanName = String(name || "").trim();
      const cleanCode = normalizeTaxonomyCode(code || "");
      if (!cleanName || !cleanCode) {
        return { success: false, error: "Subject name and code are required." };
      }

      const classIds = sanitizeIdList(options?.classIds);
      const examCategoryIds = sanitizeIdList(options?.examCategoryIds);

      const existing = await prisma.subjects.findUnique({
        where: { code: cleanCode }
      });
      if (existing) {
        return { success: false, error: `Subject code '${cleanCode}' already exists.` };
      }

      if (classIds.length > 0) {
        const foundClasses = await prisma.classes.count({
          where: { id: { in: classIds }, status: "active" as any }
        });
        if (foundClasses !== classIds.length) {
          return { success: false, error: "One or more selected Classes are invalid or inactive." };
        }
      }

      if (examCategoryIds.length > 0) {
        const foundCategories = await prisma.exam_categories.count({
          where: { id: { in: examCategoryIds }, status: "active" as any }
        });
        if (foundCategories !== examCategoryIds.length) {
          return { success: false, error: "One or more selected Exam Categories are invalid or inactive." };
        }
      }

      const subject = await prisma.$transaction(async (tx) => {
        const created = await tx.subjects.create({
          data: {
            name: cleanName,
            code: cleanCode,
            description: description?.trim() || "",
            status: "active" as any
          }
        });

        if (classIds.length > 0) {
          await tx.class_subjects.createMany({
            data: classIds.map((classId, idx) => ({
              class_id: classId,
              subject_id: created.id,
              sort_order: idx,
            })),
            skipDuplicates: true,
          });
        }

        if (examCategoryIds.length > 0) {
          await tx.exam_category_subjects.createMany({
            data: examCategoryIds.map((examCategoryId, idx) => ({
              exam_category_id: examCategoryId,
              subject_id: created.id,
              sort_order: idx,
            })),
            skipDuplicates: true,
          });
        }

        return created;
      });

      QuestionService.invalidateMetadataCache();
      return {
        success: true,
        subject: {
          ...subject,
          class_ids: classIds,
          exam_category_ids: examCategoryIds,
        }
      };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to create subject." };
    }
  }

  static async updateSubject(
    user: { userId: string; role: string },
    id: string,
    name: string,
    code: string,
    description?: string,
    options?: { classIds?: string[]; examCategoryIds?: string[] }
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const existingSubject = await prisma.subjects.findUnique({ where: { id } });
      if (!existingSubject) {
        return { success: false, error: "Subject not found." };
      }

      const cleanName = String(name || "").trim();
      const cleanCode = normalizeTaxonomyCode(code || "");
      if (!cleanName || !cleanCode) {
        return { success: false, error: "Subject name and code are required." };
      }

      const duplicate = await prisma.subjects.findFirst({
        where: { code: cleanCode, NOT: { id } }
      });
      if (duplicate) {
        return { success: false, error: `Subject code '${cleanCode}' is already in use by another subject.` };
      }

      const shouldSyncClasses = options?.classIds !== undefined;
      const shouldSyncCategories = options?.examCategoryIds !== undefined;
      const classIds = shouldSyncClasses ? sanitizeIdList(options?.classIds) : undefined;
      const examCategoryIds = shouldSyncCategories ? sanitizeIdList(options?.examCategoryIds) : undefined;

      if (classIds && classIds.length > 0) {
        const foundClasses = await prisma.classes.count({
          where: { id: { in: classIds }, status: "active" as any }
        });
        if (foundClasses !== classIds.length) {
          return { success: false, error: "One or more selected Classes are invalid or inactive." };
        }
      }

      if (examCategoryIds && examCategoryIds.length > 0) {
        const foundCategories = await prisma.exam_categories.count({
          where: { id: { in: examCategoryIds }, status: "active" as any }
        });
        if (foundCategories !== examCategoryIds.length) {
          return { success: false, error: "One or more selected Exam Categories are invalid or inactive." };
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const sub = await tx.subjects.update({
          where: { id },
          data: {
            name: cleanName,
            code: cleanCode,
            description: description !== undefined ? description.trim() : existingSubject.description,
            updated_at: new Date(),
          }
        });

        if (shouldSyncClasses && classIds) {
          await tx.class_subjects.deleteMany({ where: { subject_id: id } });
          if (classIds.length > 0) {
            await tx.class_subjects.createMany({
              data: classIds.map((classId, idx) => ({
                class_id: classId,
                subject_id: id,
                sort_order: idx,
              })),
              skipDuplicates: true,
            });
          }
        }

        if (shouldSyncCategories && examCategoryIds) {
          await tx.exam_category_subjects.deleteMany({ where: { subject_id: id } });
          if (examCategoryIds.length > 0) {
            await tx.exam_category_subjects.createMany({
              data: examCategoryIds.map((examCategoryId, idx) => ({
                exam_category_id: examCategoryId,
                subject_id: id,
                sort_order: idx,
              })),
              skipDuplicates: true,
            });
          }
        }

        return sub;
      });

      QuestionService.invalidateMetadataCache();
      return { success: true, subject: updated };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to update subject." };
    }
  }

  static async deleteSubject(user: { userId: string; role: string }, id: string) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const [qCount, tCount, mCount, libCount, expCount] = await Promise.all([
        prisma.question_subjects.count({ where: { subject_id: id } }),
        prisma.topics.count({ where: { subject_id: id, status: "active" as any } }),
        prisma.mocks.count({ where: { subject_id: id } }),
        prisma.library_resources.count({ where: { subject_id: id } }),
        prisma.expert_profiles.count({ where: { specialization_subject_id: id } }),
      ]);

      if (qCount > 0 || tCount > 0 || mCount > 0 || libCount > 0 || expCount > 0) {
        await prisma.subjects.update({
          where: { id },
          data: { status: "inactive" as any, updated_at: new Date() }
        });
        QuestionService.invalidateMetadataCache();
        return {
          success: true,
          message: `Subject deactivated safely. (${qCount} questions, ${tCount} topics, ${mCount} mocks preserved).`
        };
      }

      await prisma.subjects.delete({ where: { id } });
      QuestionService.invalidateMetadataCache();
      return { success: true, message: "Subject deleted successfully." };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to delete subject." };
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

      const cleanName = String(name || "").trim();
      const cleanSubjectId = String(subjectId || "").trim();
      if (!cleanName || !cleanSubjectId) {
        return { success: false, error: "Topic name and parent Subject are required." };
      }

      const subjectExists = await prisma.subjects.findFirst({
        where: { id: cleanSubjectId, status: "active" as any },
        select: { id: true, name: true }
      });
      if (!subjectExists) {
        return { success: false, error: "Selected parent Subject does not exist or is inactive." };
      }

      const duplicate = await prisma.topics.findFirst({
        where: {
          subject_id: cleanSubjectId,
          status: "active" as any,
          name: { equals: cleanName, mode: "insensitive" }
        }
      });
      if (duplicate) {
        return {
          success: false,
          error: `Topic '${cleanName}' already exists under ${subjectExists.name}.`
        };
      }

      const topic = await prisma.topics.create({
        data: {
          name: cleanName,
          subject_id: cleanSubjectId,
          description: description?.trim() || "",
          status: "active" as any
        }
      });

      QuestionService.invalidateMetadataCache();
      return {
        success: true,
        topic: { ...topic, subject_name: subjectExists.name }
      };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to create topic." };
    }
  }

  static async updateTopic(
    user: { userId: string; role: string },
    id: string,
    name: string,
    subjectId: string,
    description?: string
  ) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const existingTopic = await prisma.topics.findUnique({ where: { id } });
      if (!existingTopic) {
        return { success: false, error: "Topic not found." };
      }

      const cleanName = String(name || "").trim();
      const cleanSubjectId = String(subjectId || existingTopic.subject_id || "").trim();
      if (!cleanName || !cleanSubjectId) {
        return { success: false, error: "Topic name and parent Subject are required." };
      }

      const subjectExists = await prisma.subjects.findFirst({
        where: { id: cleanSubjectId, status: "active" as any },
        select: { id: true, name: true }
      });
      if (!subjectExists) {
        return { success: false, error: "Selected parent Subject does not exist or is inactive." };
      }

      const duplicate = await prisma.topics.findFirst({
        where: {
          subject_id: cleanSubjectId,
          status: "active" as any,
          name: { equals: cleanName, mode: "insensitive" },
          NOT: { id }
        }
      });
      if (duplicate) {
        return {
          success: false,
          error: `Topic '${cleanName}' already exists under ${subjectExists.name}.`
        };
      }

      const updated = await prisma.topics.update({
        where: { id },
        data: {
          name: cleanName,
          subject_id: cleanSubjectId,
          description: description !== undefined ? description.trim() : existingTopic.description,
          updated_at: new Date(),
        }
      });

      QuestionService.invalidateMetadataCache();
      return { success: true, topic: { ...updated, subject_name: subjectExists.name } };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to update topic." };
    }
  }

  static async deleteTopic(user: { userId: string; role: string }, id: string) {
    try {
      const { userId, role } = user;
      if (!userId || role !== "admin") {
        return { success: false, error: "Unauthorized. Admin privileges required." };
      }

      const [qCount, childCount, libCount] = await Promise.all([
        prisma.question_topics.count({ where: { topic_id: id } }),
        prisma.topics.count({ where: { parent_id: id, status: "active" as any } }),
        prisma.library_resources.count({ where: { topic_id: id } }),
      ]);

      if (qCount > 0 || childCount > 0 || libCount > 0) {
        await prisma.topics.update({
          where: { id },
          data: { status: "inactive" as any, updated_at: new Date() }
        });
        QuestionService.invalidateMetadataCache();
        return {
          success: true,
          message: `Topic deactivated safely. (${qCount} questions, ${childCount} sub-topics preserved).`
        };
      }

      await prisma.topics.delete({ where: { id } });
      QuestionService.invalidateMetadataCache();
      return { success: true, message: "Topic deleted successfully." };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to delete topic." };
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

      QuestionService.invalidateMetadataCache();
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

      QuestionService.invalidateMetadataCache();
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

      // Check if questions, student profiles, or mocks are linked to this class
      const [qCount, pCount, mCount] = await Promise.all([
        prisma.questions.count({ where: { class_id: id } }),
        prisma.student_profiles.count({ where: { class_id: id } }),
        prisma.mocks.count({ where: { class_id: id } }),
      ]);

      if (qCount > 0 || pCount > 0 || mCount > 0) {
        // Safe deactivation / archive to prevent destructive deletion of academic history
        await prisma.classes.update({
          where: { id },
          data: { status: "inactive" as any, updated_at: new Date() }
        });
        QuestionService.invalidateMetadataCache();
        return {
          success: true,
          message: `Class deactivated successfully. (${qCount} questions, ${pCount} profiles, ${mCount} mocks preserved).`
        };
      }

      await prisma.classes.delete({ where: { id } });
      QuestionService.invalidateMetadataCache();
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

      QuestionService.invalidateMetadataCache();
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

      QuestionService.invalidateMetadataCache();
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

      const [qCount, mCount] = await Promise.all([
        prisma.questions.count({ where: { exam_category_id: id } }),
        prisma.mocks.count({ where: { exam_category_id: id } }),
      ]);
      if (qCount > 0 || mCount > 0) {
        // Safe deactivation
        await prisma.exam_categories.update({
          where: { id },
          data: { status: "inactive" as any, updated_at: new Date() }
        });
        QuestionService.invalidateMetadataCache();
        return {
          success: true,
          message: `Category deactivated successfully. (${qCount} questions and ${mCount} mocks preserved).`
        };
      }

      await prisma.exam_categories.delete({ where: { id } });
      QuestionService.invalidateMetadataCache();
      return { success: true, message: "Category deleted successfully." };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to delete exam category." };
    }
  }

  /**
   * Bulk insert questions with taxonomy resolution, option parsing, and approval workflow
   */
  static async bulkCreateQuestions(
    user: { userId: string; role: string },
    payload: {
      questions: Array<any>;
      autoApprove?: boolean;
      source?: "bulk_entry" | "bulk_upload" | string;
      isUpload?: boolean;
    }
  ) {
    try {
      const { userId, role } = user;
      if (!userId || !role) {
        return { success: false, error: "Unauthorized. Please log in." };
      }

      const inputList = Array.isArray(payload?.questions) ? payload.questions : [];
      if (inputList.length === 0) {
        return { success: false, error: "No questions provided for bulk import." };
      }

      if (inputList.length > 500) {
        return { success: false, error: "Bulk import exceeds maximum allowed limit of 500 questions per batch." };
      }

      // 1. Fetch lookups for fast in-memory taxonomy resolution
      const [languages, difficulties, classes, exams, examCategories, subjects, topics, mappings] = await Promise.all([
        prisma.languages.findMany({ select: { id: true, name: true, code: true } }),
        prisma.difficulties.findMany({ select: { id: true, name: true, code: true } }),
        prisma.classes.findMany({ where: { status: "active" as any }, select: { id: true, name: true, code: true } }),
        prisma.exams.findMany({ where: { status: "active" as any }, select: { id: true, name: true, code: true } }),
        prisma.exam_categories.findMany({ where: { status: "active" as any }, select: { id: true, name: true, code: true, exam_id: true } }),
        prisma.subjects.findMany({ where: { status: "active" as any }, select: { id: true, name: true, code: true } }),
        prisma.topics.findMany({ where: { status: "active" as any }, select: { id: true, name: true, subject_id: true } }),
        QuestionService.loadTaxonomyHierarchyMappingsSafe(),
      ]);

      const scopedLookup = buildScopedSubjectLookup(mappings.classSubjects, mappings.examCategorySubjects);

      const defaultLang = languages.find(l => l.code?.toLowerCase() === "en") || languages[0];
      const defaultDiff = difficulties.find(d => d.code?.toLowerCase() === "medium") || difficulties[0];

      const isAuthorizedAdmin = role === "admin";
      const initialStatus = isAuthorizedAdmin && payload.autoApprove === true ? "approved" : "pending_review";

      // 2. Pre-fetch existing questions by statement for duplicate detection & idempotency
      const cleanStatements = inputList
        .map(item => String(item.statement || item.question_text || "").trim())
        .filter(Boolean);

      const existingDbStatements = new Map<string, string>(); // normalized -> question_code
      if (cleanStatements.length > 0) {
        try {
          const uniqueNormalized = Array.from(new Set(cleanStatements.map(s => s.toLowerCase().replace(/\s+/g, " "))));
          const existingResult = await query<{ question_code: string; statement: string }>(
            `SELECT question_code, statement 
             FROM public.questions 
             WHERE is_active = TRUE 
               AND LOWER(REGEXP_REPLACE(TRIM(statement), '\\s+', ' ', 'g')) = ANY($1::text[])`,
            [uniqueNormalized]
          );
          const rows = Array.isArray(existingResult) ? existingResult : (existingResult?.rows || []);
          for (const row of rows) {
            const norm = String(row.statement || "").toLowerCase().replace(/\s+/g, " ");
            existingDbStatements.set(norm, row.question_code);
          }
        } catch (dbErr: any) {
          logger.warn("[QuestionService.bulkCreateQuestions] DB duplicate pre-check fallback to Prisma:", dbErr.message || dbErr);
          try {
            const existingPrisma = await prisma.questions.findMany({
              where: {
                is_active: true,
                statement: { in: cleanStatements }
              },
              select: { question_code: true, statement: true }
            });
            for (const row of existingPrisma) {
              const norm = String(row.statement || "").toLowerCase().replace(/\s+/g, " ");
              existingDbStatements.set(norm, row.question_code);
            }
          } catch (prismaErr: any) {
            logger.warn("[QuestionService.bulkCreateQuestions] DB duplicate fallback failed, proceeding:", prismaErr.message || prismaErr);
          }
        }
      }

      const createdQuestions: any[] = [];
      const errors: Array<{ index: number; statement: string; error: string }> = [];
      const batchSeenStatements = new Set<string>();
      let duplicateCount = 0;

      // 3. Process and validate questions in chunks
      const CHUNK_SIZE = 50;
      for (let i = 0; i < inputList.length; i += CHUNK_SIZE) {
        const chunk = inputList.slice(i, i + CHUNK_SIZE);

        await prisma.$transaction(async (tx) => {
          for (let cIdx = 0; cIdx < chunk.length; cIdx++) {
            const item = chunk[cIdx];
            const originalIndex = i + cIdx;

            let statement = String(item.statement || item.question_text || "").trim();
            const itemImageUrl = String(item.image_url || item.image || item.question_image || "").trim();
            if (!statement && itemImageUrl) {
              statement = JSON.stringify({ text: "", image: itemImageUrl });
            }
            if (!statement) {
              errors.push({ index: originalIndex, statement: "Empty", error: "Question statement is required" });
              continue;
            }

            const norm = statement.toLowerCase().replace(/\s+/g, " ");
            // In-batch duplicate check
            if (batchSeenStatements.has(norm)) {
              duplicateCount++;
              errors.push({
                index: originalIndex,
                statement,
                error: "Duplicate question statement detected within the uploaded batch."
              });
              continue;
            }
            batchSeenStatements.add(norm);

            // Database duplicate check (prevents re-insertion on retry)
            if (existingDbStatements.has(norm)) {
              duplicateCount++;
              const existingCode = existingDbStatements.get(norm);
              errors.push({
                index: originalIndex,
                statement,
                error: `Duplicate: Question statement already exists in Question Bank with code ${existingCode}. Skipped for idempotency.`
              });
              continue;
            }

            // Determine question type
            const rawQType = String(item.question_type || "").toLowerCase().trim();
            const isTrueFalse = rawQType === "true_false";
            const isMCQ = !isTrueFalse; // single_choice, multiple_choice, mcq, passage, image_based, or default

            // Options extraction
            let rawOptions: Array<{
              option_key: string;
              option_text: string;
              option_image_url?: string | null;
              media_id?: string | null;
              image_url?: string | null;
              is_correct: boolean;
              sort_order: number;
            }> = [];
            if (Array.isArray(item.options) && item.options.length > 0) {
              rawOptions = item.options.map((o: any, idx: number) => ({
                option_key: String(o.option_key || String.fromCharCode(65 + idx)).toUpperCase().trim(),
                option_text: String(o.option_text || o.text || "").trim(),
                option_image_url: o.option_image_url || o.image_url || null,
                media_id: o.media_id || null,
                image_url: o.image_url || o.option_image_url || null,
                is_correct: Boolean(o.is_correct || o.correct),
                sort_order: Number(o.sort_order) || idx + 1
              }));
            } else {
              const keys = ["A", "B", "C", "D", "E", "F"];
              const correctKey = String(item.correct_option || item.correct_answer || item.answer || "").toUpperCase().trim();
              keys.forEach((k, idx) => {
                const optVal = item[`option_${k.toLowerCase()}`] || item[`option${k}`] || item[`option_${k}`] || item[`opt_${k.toLowerCase()}`];
                const optImg = item[`option_${k.toLowerCase()}_image`] || item[`option${k}_image`] || item[`option_${k.toLowerCase()}_image_url`];
                if ((optVal !== undefined && optVal !== null && String(optVal).trim() !== "") || optImg || ["A", "B", "C", "D"].includes(k)) {
                  rawOptions.push({
                    option_key: k,
                    option_text: optVal ? String(optVal).trim() : "",
                    option_image_url: optImg ? String(optImg).trim() : null,
                    is_correct: correctKey === k,
                    sort_order: idx + 1
                  });
                }
              });
            }

            // If correct_option key(s) specified explicitly
            const correctKeyRaw = String(item.correct_option || item.correct_answer || item.answer || "").toUpperCase().trim();
            if (correctKeyRaw) {
              const correctKeys = correctKeyRaw.split(/[,;\s]+/).map(k => k.trim()).filter(Boolean);
              rawOptions.forEach(opt => {
                if (correctKeys.includes(opt.option_key)) {
                  opt.is_correct = true;
                }
              });
            }

            // Strict validation per question type:
            if (isMCQ) {
              // Enforce exactly 4 options: A, B, C, D
              if (rawOptions.length !== 4) {
                errors.push({
                  index: originalIndex,
                  statement,
                  error: `MCQ requires exactly 4 options (Option A, Option B, Option C, Option D). Found ${rawOptions.length} option(s).`
                });
                continue;
              }

              const validKeys = ["A", "B", "C", "D"];
              // Re-normalize keys to A, B, C, D in order
              rawOptions.forEach((o, idx) => {
                o.option_key = validKeys[idx];
                o.sort_order = idx + 1;
              });

              // Check for empty option content (allow option_text OR option_image_url OR media_id)
              const emptyOpt = rawOptions.find(o => !o.option_text?.trim() && !o.option_image_url && !o.media_id && !o.image_url);
              if (emptyOpt) {
                errors.push({
                  index: originalIndex,
                  statement,
                  error: `Option ${emptyOpt.option_key} has neither text nor image. All 4 MCQ options must have content.`
                });
                continue;
              }

              // Correct answer check
              const correctOptions = rawOptions.filter(o => o.is_correct);
              if (correctOptions.length === 0) {
                errors.push({
                  index: originalIndex,
                  statement,
                  error: "No valid correct answer specified. MCQ must have a correct option (A, B, C, or D)."
                });
                continue;
              }

              if (rawQType === "single_choice" || (!rawQType && correctOptions.length === 1)) {
                if (correctOptions.length > 1) {
                  errors.push({
                    index: originalIndex,
                    statement,
                    error: `Single choice MCQ cannot have multiple correct options (${correctOptions.map(o => o.option_key).join(", ")}).`
                  });
                  continue;
                }
              }
            } else if (isTrueFalse) {
              // Enforce exactly 2 options: A and B
              if (rawOptions.length !== 2) {
                errors.push({
                  index: originalIndex,
                  statement,
                  error: `True/False question requires exactly 2 options (Option A: True, Option B: False). Found ${rawOptions.length} option(s).`
                });
                continue;
              }

              const emptyOpt = rawOptions.find(o => !o.option_text);
              if (emptyOpt) {
                errors.push({
                  index: originalIndex,
                  statement,
                  error: `Option ${emptyOpt.option_key} has empty text.`
                });
                continue;
              }

              const correctOptions = rawOptions.filter(o => o.is_correct);
              if (correctOptions.length !== 1) {
                errors.push({
                  index: originalIndex,
                  statement,
                  error: "True/False question must have exactly one correct option (A or B)."
                });
                continue;
              }
            } else {
              if (rawOptions.length < 2) {
                errors.push({ index: originalIndex, statement, error: "Question must have at least 2 options." });
                continue;
              }
              if (!rawOptions.some(o => o.is_correct)) {
                errors.push({ index: originalIndex, statement, error: "No correct option specified." });
                continue;
              }
            }

            // Taxonomy resolution:
            const langVal = String(item.language_id || item.language || item.language_code || "en").toLowerCase().trim();
            const matchedLang = languages.find(l => l.id === langVal || l.code?.toLowerCase() === langVal || l.name?.toLowerCase() === langVal) || defaultLang;

            const diffVal = String(item.difficulty_id || item.difficulty || item.difficulty_code || "medium").toLowerCase().trim();
            const matchedDiff = difficulties.find(d => d.id === diffVal || d.code?.toLowerCase() === diffVal || d.name?.toLowerCase() === diffVal) || defaultDiff;

            const classVal = String(item.class_id || item.class_name || item.class || "").toLowerCase().trim();
            const matchedClass = classVal
              ? classes.find(c => c.id.toLowerCase() === classVal || c.name?.toLowerCase() === classVal || c.code?.toLowerCase() === classVal || c.name?.toLowerCase() === `class ${classVal}`)
              : undefined;

            const catVal = String(item.exam_category_id || item.exam_category_name || item.exam_category || item.exam_id || "").toLowerCase().trim();
            const matchedCat = catVal
              ? examCategories.find(ec => ec.id.toLowerCase() === catVal || ec.name?.toLowerCase() === catVal || ec.code?.toLowerCase() === catVal)
              : undefined;

            const examVal = String(item.exam_id || item.exam_name || item.exam || "").toLowerCase().trim();
            const matchedExam = matchedCat
              ? exams.find(e => e.id === matchedCat.exam_id)
              : examVal
                ? exams.find(e => e.id.toLowerCase() === examVal || e.name?.toLowerCase() === examVal || e.code?.toLowerCase() === examVal)
                : undefined;

            const subVal = String(item.subject_id || item.subject_name || item.subject || "").toLowerCase().trim();
            const matchedSub = subVal
              ? subjects.find(s => s.id.toLowerCase() === subVal || s.name?.toLowerCase() === subVal || s.code?.toLowerCase() === subVal)
              : undefined;

            const topVal = String(item.topic_id || item.topic_name || item.topic || "").toLowerCase().trim();
            const matchedTopic = topVal
              ? topics.find(t =>
                  t.id.toLowerCase() === topVal ||
                  (matchedSub ? t.subject_id === matchedSub.id && t.name?.toLowerCase() === topVal : t.name?.toLowerCase() === topVal)
                )
              : undefined;

            // Validate hierarchical relationships before inserting
            const inferredBulkAudience =
              item.audience === "aspirant" || item.audience === "student"
                ? item.audience
                : (matchedCat || matchedExam)
                  ? "aspirant"
                  : "student";

            const mappedSubjectsForParent =
              inferredBulkAudience === "student"
                ? matchedClass
                  ? Array.from(scopedLookup.subjectIdsByClass.get(matchedClass.id) || [])
                  : []
                : matchedCat
                  ? Array.from(scopedLookup.subjectIdsByCategory.get(matchedCat.id) || [])
                  : [];

            const subjectHasAnyMappings = Boolean(
              matchedSub &&
                mappings.mappingsAvailable &&
                ((scopedLookup.classIdsBySubject.get(matchedSub.id)?.length || 0) > 0 ||
                  (scopedLookup.categoryIdsBySubject.get(matchedSub.id)?.length || 0) > 0)
            );

            // Preserve bulk upload convenience when no class/category string was provided in legacy CSV unless audience track conflict exists
            const bulkHasExplicitTrackParent = Boolean(classVal || catVal || examVal);
            const bulkValidation = bulkHasExplicitTrackParent || topVal || subVal
              ? validateQuestionTaxonomyHierarchy(
                  {
                    audience: item.audience || (bulkHasExplicitTrackParent ? inferredBulkAudience : undefined),
                    classId: matchedClass?.id || (classVal ? "__invalid__" : null),
                    examCategoryId: matchedCat?.id || null,
                    examId: matchedExam?.id || (!matchedCat && examVal ? "__invalid__" : null),
                    subjectId: matchedSub?.id || (subVal ? "__invalid__" : null),
                    topicId: matchedTopic?.id || (topVal ? "__invalid__" : null),
                    isUpdate: !bulkHasExplicitTrackParent,
                  },
                  {
                    classExists: Boolean(matchedClass),
                    examCategoryExists: Boolean(matchedCat),
                    examExists: Boolean(matchedExam),
                    subjectExists: Boolean(matchedSub),
                    topicRecord: matchedTopic || null,
                    mappedSubjectIdsForParent: mappedSubjectsForParent,
                    subjectHasAnyMappings,
                  }
                )
              : { valid: true as const, audience: inferredBulkAudience, error: undefined };

            if (!bulkValidation.valid) {
              errors.push({
                index: originalIndex,
                statement,
                error: bulkValidation.error || "Invalid taxonomy mapping for bulk question."
              });
              continue;
            }

            const langCode = (matchedLang?.code || "EN").toUpperCase();
            const targetCode = inferredBulkAudience === "aspirant" ? "ASP" : "STU";
            const catCode = matchedExam ? "EXM" : matchedClass ? "CLS" : "GEN";
            const subCode = (matchedSub?.code || "GEN").toUpperCase().slice(0, 3);
            const rand5 = Math.floor(10000 + Math.random() * 90000);
            const questionCode = `${langCode}-${targetCode}-${catCode}-${subCode}-${rand5}`;

            const qType = isTrueFalse
              ? "true_false"
              : rawQType === "multiple_choice" || (rawOptions.filter(o => o.is_correct).length > 1 && !["single_choice", "true_false"].includes(rawQType))
                ? "multiple_choice"
                : "single_choice";

            const marks = Math.max(0.5, Number(item.marks) || 1.0);
            const negMarks = Math.max(0, Number(item.negative_marks) || 0.0);
            const sessionType = item.session_type === "mock" ? "mock" : "quiz";

            const q = await tx.questions.create({
              data: {
                question_code: questionCode,
                created_by: userId,
                question_type: qType as any,
                statement:
                  sanitizeSerializedContentForStorage(statement, item.image_media_id) ?? statement,
                explanation: item.explanation
                  ? sanitizeSerializedContentForStorage(
                      String(item.explanation).trim(),
                      item.explanation_image_media_id
                    ) || null
                  : null,
                language_id: matchedLang.id,
                difficulty_id: matchedDiff.id,
                marks,
                negative_marks: negMarks,
                status: initialStatus as any,
                is_active: true,
                question_target: targetCode === "ASP" ? "aspirant" : "student",
                session_type: sessionType,
                class_id: matchedClass?.id || null,
                exam_category_id: matchedCat?.id || null
              }
            });

            await tx.question_options.createMany({
              data: rawOptions.map(opt => ({
                question_id: q.id,
                option_key: opt.option_key,
                option_text: sanitizeOptionTextForStorage(
                  opt.option_text ? String(opt.option_text).trim() : "",
                  opt.option_image_url,
                  opt.media_id
                ),
                is_correct: opt.is_correct,
                sort_order: opt.sort_order,
                media_id: opt.media_id || null
              }))
            });

            // Link any uploaded media assets to this newly created question
            const mediaIdsToLink = extractMediaIdsFromSerializedQuestion({
              statement,
              explanation: item.explanation,
              media_ids: Array.isArray(item.media_ids) ? item.media_ids : undefined,
              image_media_id: item.image_media_id,
              explanation_image_media_id: item.explanation_image_media_id,
              options: rawOptions,
            });
            if (item.media_id && !mediaIdsToLink.includes(item.media_id)) {
              mediaIdsToLink.push(item.media_id);
            }

            if (mediaIdsToLink.length > 0) {
              await tx.question_media.updateMany({
                where:
                  role === "admin"
                    ? { id: { in: mediaIdsToLink } }
                    : { id: { in: mediaIdsToLink }, created_by: userId },
                data: { question_id: q.id },
              });
            }

            if (matchedSub) {
              await tx.question_subjects.create({
                data: { question_id: q.id, subject_id: matchedSub.id }
              });
            }

            if (matchedTopic) {
              await tx.question_topics.create({
                data: { question_id: q.id, topic_id: matchedTopic.id }
              });
            }

            if (matchedExam) {
              await tx.question_exams.create({
                data: { question_id: q.id, exam_id: matchedExam.id }
              });
            }

            const itemMediaIds: string[] = Array.isArray(item.media_ids)
              ? item.media_ids
              : item.media_id
                ? [item.media_id]
                : [];
            if (itemMediaIds.length > 0) {
              await tx.question_media.updateMany({
                where: { id: { in: itemMediaIds }, created_by: userId },
                data: { question_id: q.id }
              });
            }

            const submissionComment =
              initialStatus === "approved"
                ? "Bulk created and auto-approved by administrator."
                : (payload as any)?.source === "bulk_upload"
                  ? "Submitted via Bulk Question Upload"
                  : "Submitted via Bulk Question Entry";

            await tx.question_reviews.create({
              data: {
                question_id: q.id,
                reviewer_id: userId,
                action: initialStatus === "approved" ? "approved" as any : "submitted" as any,
                comment: submissionComment
              }
            });

            createdQuestions.push({ id: q.id, question_code: q.question_code, status: q.status });
          }
        }, { timeout: 30000, maxWait: 10000 });
      }

      return {
        success: true,
        total: inputList.length,
        imported: createdQuestions.length,
        skipped: errors.length,
        duplicates: duplicateCount,
        status: initialStatus,
        errors,
        questions: createdQuestions
      };
    } catch (err: any) {
      logger.error("[QuestionService.bulkCreateQuestions] error:", err.message || err);
      return { success: false, error: err.message || "Failed to bulk import questions." };
    }
  }
}
