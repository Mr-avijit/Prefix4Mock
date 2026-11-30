// src/services/rankings.service.ts
import { getAdminClient } from "../config/supabase";
import { prisma } from "../config/prisma";
import { Prisma } from "@prisma/client";
import { logger } from "../utils/logger";

// Interfaces
export interface RankingsTaxonomy {
  boards: Array<{ id: string; name: string; code: string }>;
  classes: Array<{ id: string; name: string; code: string; sort_order: number }>;
  academic_streams: Array<{
    id: string;
    name: string;
    code: string;
    min_class_sort_order: number;
    max_class_sort_order: number;
  }>;
  subjects: Array<{ id: string; name: string; code: string }>;
  exams: Array<{ id: string; name: string; code: string; exam_type: string }>;
  exam_categories: Array<{ id: string; name: string; code: string; exam_id: string }>;
  languages: Array<{ id: string; name: string; code: string }>;
  states: Array<{ id: string; name: string; code: string; country: string }>;
}

export interface RankingsSummary {
  period?: "7d" | "30d" | "90d" | "all";
  period_label?: string;
  student: {
    top_student: {
      name: string;
      avatar: string;
      score: string;
      class?: string;
      school?: string;
    } | null;
    avg_score: number;
    attendance: number;
    assignments: number;
    sparkline: number[];
  };
  aspirant: {
    top_aspirant: {
      name: string;
      avatar: string;
      score: string;
      exam?: string;
    } | null;
    avg_mock_score: number;
    highest_accuracy: number;
    active_testers?: number;
    sparkline: number[];
  };
  expert: {
    top_expert: {
      name: string;
      avatar: string;
      rating: string;
      subject?: string;
    } | null;
    questions_created: number;
    approved_questions?: number;
    approval_rate: number;
    avg_rating: number;
    sparkline: number[];
  };
}

export interface RankingListItem {
  id: string;
  unique_id: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  class?: string;
  school_name?: string;
  assignments?: number;
  attendance?: number;
  accuracy?: string;
  rank: number;
  score: string;
  // Aspirant specific
  target_exam?: string;
  mocks?: number;
  air?: number;
  percentile?: string;
  // Expert specific
  questions?: number;
  approvals?: number;
  rating?: string;
  // Common & Taxonomy filters
  board?: string;
  stream?: string;
  exam_category?: string;
  subject: string;
  language: string;
  account_status: string;
  state: string;
  country: string;
}

export interface CandidateNoteItem {
  id: string;
  user_id: string;
  admin_id: string;
  admin_name: string;
  admin_email: string;
  note_type: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface UserRankingsAnalytics {
  id: string;
  name: string;
  avatar: string;
  email: string;
  phone: string;
  role: string;
  batch: string;
  online_status: "online" | "offline";
  class: string;
  subject: string;
  global_rank: string;
  weekly_rank: string;
  monthly_rank: string;
  admin_notes: string;
  expert_feedback: string;
  notes_history?: CandidateNoteItem[];
  account_status?: string;
  last_login: string;
  last_active_device: string;
  last_active_ip: string;
  last_active_browser: string;
  last_active_system: string;
  performance: {
    correct: number;
    wrong: number;
    skipped: number;
    avg_accuracy: string;
    avg_time: string;
    negative_marks: string;
  };
  subject_performance: Array<{ subject: string; accuracy: number }>;
  difficulty_distribution: { easy: number; medium: number; hard: number };
  language_distribution: { English: number; Bengali: number };
  mock_history: Array<{ date: string; score: number; rank: number; status: string }>;
  timeline: Array<{ event: string; time: string; details: string }>;
  achievements: {
    badges: Array<{ title: string; desc: string }>;
    downloads: Array<{ title: string }>;
  };
}

export interface RankingsListParams {
  role: "student" | "aspirant" | "expert";
  search: string;
  page: number;
  limit: number;
  sortBy: string;
  sortOrder: "ASC" | "DESC";
  period?: "7d" | "30d" | "90d" | "all";
  filters: {
    board?: string;
    class?: string;
    stream?: string;
    subject?: string;
    exam?: string;
    examCategory?: string;
    language?: string;
    status?: string;
    state?: string;
    country?: string;
  };
}


// In-memory note storage for session persistence
const sessionNotes: Record<string, { admin_notes: string; expert_feedback: string }> = {};


export class RankingsService {
  /**
   * Helper to resolve if caller is verified SuperAdmin.
   * Checks callerUser.role === 'superadmin' OR callerUser.adminProfile.admin_level === 'super_admin' OR queries DB admin_profiles.
   */
  static async resolveIsSuperAdmin(callerUser?: { id?: string; role?: string; adminProfile?: { admin_level: string } | null }): Promise<boolean> {
    if (!callerUser || !callerUser.id) return false;
    if (callerUser.role === "superadmin") return true;
    if (callerUser.role !== "admin") return false;

    if (callerUser.adminProfile?.admin_level) {
      const level = callerUser.adminProfile.admin_level.toLowerCase().trim();
      return level === "super_admin" || level === "superadmin";
    }

    try {
      const profile = await prisma.admin_profiles.findFirst({
        where: { user_id: callerUser.id },
        select: { admin_level: true },
      });
      const level = (profile?.admin_level || "").toLowerCase().trim();
      return level === "super_admin" || level === "superadmin";
    } catch {
      return false;
    }
  }

  /**
   * Helper to resolve period date range and intervals
   */
  static resolvePeriod(
    periodInput?: string
  ): { period: "7d" | "30d" | "90d" | "all"; days: number | null; label: string } {
    const p = (periodInput || "7d").toLowerCase();
    if (p === "30d") return { period: "30d", days: 29, label: "30-Day Trend" };
    if (p === "90d") return { period: "90d", days: 89, label: "90-Day Trend" };
    if (p === "all") return { period: "all", days: null, label: "12-Month Trend" };
    return { period: "7d", days: 6, label: "7-Day Trend" };
  }

  /**
   * Fetch active dynamic taxonomy for rankings filters
   */
  static async getRankingsTaxonomy(
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ): Promise<{ success: boolean; data: RankingsTaxonomy | null; error?: string }> {
    try {
      if (!callerUser || callerUser.role !== "admin") {
        return { success: false, data: null, error: "Unauthorized access: Administrative privileges required." };
      }

      const [boards, classes, streams, subjects, exams, examCategories, languages, states] = await Promise.all([
        prisma.boards.findMany({
          where: { status: "active" },
          select: { id: true, name: true, code: true },
          orderBy: { name: "asc" },
        }),
        prisma.classes.findMany({
          where: { status: "active" },
          select: { id: true, name: true, code: true, sort_order: true },
          orderBy: { sort_order: "asc" },
        }),
        prisma.academic_streams.findMany({
          where: { is_active: true },
          select: { id: true, name: true, code: true, min_class_sort_order: true, max_class_sort_order: true },
          orderBy: { sort_order: "asc" },
        }),
        prisma.subjects.findMany({
          where: { status: "active" },
          select: { id: true, name: true, code: true },
          orderBy: { name: "asc" },
        }),
        prisma.exams.findMany({
          where: { status: "active" },
          select: { id: true, name: true, code: true, exam_type: true },
          orderBy: { name: "asc" },
        }),
        prisma.exam_categories.findMany({
          where: { status: "active" },
          select: { id: true, name: true, code: true, exam_id: true },
          orderBy: { name: "asc" },
        }),
        prisma.languages.findMany({
          where: { status: "active" },
          select: { id: true, name: true, code: true },
          orderBy: { name: "asc" },
        }),
        prisma.states.findMany({
          where: { is_active: true },
          select: { id: true, name: true, code: true, country: true },
          orderBy: { sort_order: "asc" },
        }),
      ]);

      return {
        success: true,
        data: {
          boards,
          classes,
          academic_streams: streams,
          subjects,
          exams,
          exam_categories: examCategories,
          languages,
          states,
        },
      };
    } catch (error: any) {
      logger.error("[RankingsService.getRankingsTaxonomy] Error:", error.message || error);
      return { success: false, data: null, error: error.message };
    }
  }

  /**
   * Fetch stats summaries for rankings dashboard cards from real database tables using efficient SQL aggregation with period filtering
   */
  static async getRankingsSummary(
    role: "student" | "aspirant" | "expert",
    periodOrCaller?: "7d" | "30d" | "90d" | "all" | { id?: string; role?: string; [key: string]: any },
    maybeCaller?: { id?: string; role?: string; [key: string]: any }
  ): Promise<{ success: boolean; data: RankingsSummary | null; error?: string }> {
    try {
      let isExplicitPeriod = false;
      let periodParam = "7d";
      let callerUser: { id?: string; role?: string; [key: string]: any } | undefined;

      if (typeof periodOrCaller === "string") {
        isExplicitPeriod = true;
        periodParam = periodOrCaller;
        callerUser = maybeCaller;
      } else if (typeof periodOrCaller === "object" && periodOrCaller !== null) {
        callerUser = periodOrCaller;
      }

      if (!callerUser || callerUser.role !== "admin") {
        return { success: false, data: null, error: "Unauthorized access: Administrative privileges required." };
      }

      const { period, days: resolvedDays, label: periodLabel } = RankingsService.resolvePeriod(periodParam);
      // For explicit period queries (Phase 4), filter aggregates by period; for legacy/unspecified period calls (Phase 3), maintain lifetime totals
      const statsDays = isExplicitPeriod ? resolvedDays : null;
      const sparklineDays = resolvedDays;

      // 1. Database-level aggregation for Student Summary
      const studentAggRes = await prisma.$queryRaw<any[]>`
        WITH student_users AS (
          SELECT ur.user_id
          FROM user_roles ur
          JOIN roles r ON r.id = ur.role_id AND r.code = 'student'
          JOIN users u ON u.id = ur.user_id AND u.account_status != 'deleted'
        ),
        session_stats AS (
          SELECT
            COUNT(ts.id)::int AS total_started,
            COUNT(ts.id) FILTER (WHERE ts.status IN ('submitted', 'force_submitted'))::int AS total_completed,
            COALESCE(ROUND(AVG(ts.score) FILTER (WHERE ts.status IN ('submitted', 'force_submitted')), 1), 0)::float AS avg_score
          FROM test_sessions ts
          WHERE ts.user_id IN (SELECT user_id FROM student_users)
            ${statsDays !== null ? Prisma.sql`AND ts.started_at >= CURRENT_DATE - (${statsDays} * interval '1 day')` : Prisma.empty}
        ),
        top_student_rank AS (
          SELECT
            ts.user_id,
            COALESCE(ROUND(AVG(ts.score), 1), 0)::float AS avg_score,
            COALESCE(ROUND(AVG(ts.accuracy), 1), 0)::float AS avg_accuracy,
            COUNT(ts.id)::int AS completed_count
          FROM test_sessions ts
          WHERE ts.user_id IN (SELECT user_id FROM student_users)
            AND ts.status IN ('submitted', 'force_submitted')
            ${statsDays !== null ? Prisma.sql`AND ts.started_at >= CURRENT_DATE - (${statsDays} * interval '1 day')` : Prisma.empty}
          GROUP BY ts.user_id
          ORDER BY avg_score DESC, avg_accuracy DESC, completed_count DESC
          LIMIT 1
        ),
        lifetime_top_student AS (
          SELECT
            ts.user_id,
            COALESCE(ROUND(AVG(ts.score), 1), 0)::float AS avg_score,
            COALESCE(ROUND(AVG(ts.accuracy), 1), 0)::float AS avg_accuracy
          FROM test_sessions ts
          WHERE ts.user_id IN (SELECT user_id FROM student_users)
            AND ts.status IN ('submitted', 'force_submitted')
          GROUP BY ts.user_id
          ORDER BY avg_score DESC, avg_accuracy DESC
          LIMIT 1
        ),
        sparkline_series AS (
          ${
            sparklineDays !== null
              ? Prisma.sql`
                SELECT
                  to_char(d::date, 'YYYY-MM-DD') AS bucket,
                  COUNT(ts.id)::int AS daily_count
                FROM generate_series(CURRENT_DATE - (${sparklineDays} * interval '1 day'), CURRENT_DATE, '1 day'::interval) d
                LEFT JOIN test_sessions ts ON ts.started_at::date = d::date 
                  AND ts.user_id IN (SELECT user_id FROM student_users)
                GROUP BY d::date
                ORDER BY d::date ASC
              `
              : Prisma.sql`
                SELECT
                  to_char(m, 'YYYY-MM') AS bucket,
                  COUNT(ts.id)::int AS daily_count
                FROM generate_series(date_trunc('month', CURRENT_DATE) - interval '11 months', date_trunc('month', CURRENT_DATE), '1 month'::interval) m
                LEFT JOIN test_sessions ts ON date_trunc('month', ts.started_at) = m
                  AND ts.user_id IN (SELECT user_id FROM student_users)
                GROUP BY m
                ORDER BY m ASC
              `
          }
        )
        SELECT
          (SELECT total_started FROM session_stats) AS total_started,
          (SELECT total_completed FROM session_stats) AS total_completed,
          (SELECT avg_score FROM session_stats) AS avg_score,
          COALESCE((SELECT user_id FROM top_student_rank), (SELECT user_id FROM lifetime_top_student)) AS top_student_id,
          COALESCE((SELECT avg_score FROM top_student_rank), (SELECT avg_score FROM lifetime_top_student), 0) AS top_student_score,
          COALESCE((SELECT avg_accuracy FROM top_student_rank), (SELECT avg_accuracy FROM lifetime_top_student), 0) AS top_student_accuracy,
          (SELECT COALESCE(json_agg(daily_count), '[]'::json) FROM sparkline_series) AS sparkline
      `;

      let topStudent = null;
      const studentAgg = studentAggRes[0];
      if (studentAgg?.top_student_id) {
        const userRes = await prisma.$queryRaw<Array<{ email: string }>>`SELECT email FROM users WHERE id = ${studentAgg.top_student_id}::uuid LIMIT 1`;
        const topStudEmail = userRes[0]?.email || "";
        const topProf = await prisma.user_profiles.findFirst({
          where: { user_id: studentAgg.top_student_id },
          select: { display_name: true, avatar_url: true },
        });
        const topStudProfile = await prisma.student_profiles.findFirst({
          where: { user_id: studentAgg.top_student_id },
          select: { school_name: true, classes: { select: { name: true } } },
        });
        const fullName = topProf?.display_name || topStudEmail.split("@")[0] || "Student";
        topStudent = {
          name: fullName,
          avatar: topProf?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=1e293b&color=94a3b8`,
          score: `${studentAgg.top_student_accuracy || 0}%`,
          class: topStudProfile?.classes?.name || "Class 10",
          school: topStudProfile?.school_name || "Enrolled Institution",
        };
      }

      const studentStarted = Number(studentAgg?.total_started || 0);
      const studentCompleted = Number(studentAgg?.total_completed || 0);
      const studentCompletionRate = studentStarted > 0 ? Math.round((studentCompleted / studentStarted) * 100) : 0;

      // 2. Database-level aggregation for Aspirant Summary
      const aspirantAggRes = await prisma.$queryRaw<any[]>`
        WITH aspirant_users AS (
          SELECT ur.user_id
          FROM user_roles ur
          JOIN roles r ON r.id = ur.role_id AND r.code = 'aspirant'
          JOIN users u ON u.id = ur.user_id AND u.account_status != 'deleted'
        ),
        session_stats AS (
          SELECT
            COUNT(ts.id)::int AS total_started,
            COUNT(ts.id) FILTER (WHERE ts.status IN ('submitted', 'force_submitted'))::int AS total_completed,
            COUNT(DISTINCT ts.user_id)::int AS active_testers,
            COALESCE(ROUND(AVG(ts.score) FILTER (WHERE ts.status IN ('submitted', 'force_submitted')), 1), 0)::float AS avg_score,
            COALESCE(MAX(ts.accuracy) FILTER (WHERE ts.status IN ('submitted', 'force_submitted')), 0)::float AS highest_accuracy
          FROM test_sessions ts
          WHERE ts.user_id IN (SELECT user_id FROM aspirant_users)
            ${statsDays !== null ? Prisma.sql`AND ts.started_at >= CURRENT_DATE - (${statsDays} * interval '1 day')` : Prisma.empty}
        ),
        top_aspirant_rank AS (
          SELECT
            ts.user_id,
            COALESCE(ROUND(AVG(ts.score), 1), 0)::float AS avg_score,
            COALESCE(ROUND(AVG(ts.accuracy), 1), 0)::float AS avg_accuracy,
            COUNT(ts.id)::int AS completed_count
          FROM test_sessions ts
          WHERE ts.user_id IN (SELECT user_id FROM aspirant_users)
            AND ts.status IN ('submitted', 'force_submitted')
            ${statsDays !== null ? Prisma.sql`AND ts.started_at >= CURRENT_DATE - (${statsDays} * interval '1 day')` : Prisma.empty}
          GROUP BY ts.user_id
          ORDER BY avg_score DESC, avg_accuracy DESC, completed_count DESC
          LIMIT 1
        ),
        lifetime_top_aspirant AS (
          SELECT
            ts.user_id,
            COALESCE(ROUND(AVG(ts.score), 1), 0)::float AS avg_score,
            COALESCE(ROUND(AVG(ts.accuracy), 1), 0)::float AS avg_accuracy
          FROM test_sessions ts
          WHERE ts.user_id IN (SELECT user_id FROM aspirant_users)
            AND ts.status IN ('submitted', 'force_submitted')
          GROUP BY ts.user_id
          ORDER BY avg_score DESC, avg_accuracy DESC
          LIMIT 1
        ),
        sparkline_series AS (
          ${
            sparklineDays !== null
              ? Prisma.sql`
                SELECT
                  to_char(d::date, 'YYYY-MM-DD') AS bucket,
                  COUNT(ts.id)::int AS daily_count
                FROM generate_series(CURRENT_DATE - (${sparklineDays} * interval '1 day'), CURRENT_DATE, '1 day'::interval) d
                LEFT JOIN test_sessions ts ON ts.started_at::date = d::date 
                  AND ts.user_id IN (SELECT user_id FROM aspirant_users)
                GROUP BY d::date
                ORDER BY d::date ASC
              `
              : Prisma.sql`
                SELECT
                  to_char(m, 'YYYY-MM') AS bucket,
                  COUNT(ts.id)::int AS daily_count
                FROM generate_series(date_trunc('month', CURRENT_DATE) - interval '11 months', date_trunc('month', CURRENT_DATE), '1 month'::interval) m
                LEFT JOIN test_sessions ts ON date_trunc('month', ts.started_at) = m
                  AND ts.user_id IN (SELECT user_id FROM aspirant_users)
                GROUP BY m
                ORDER BY m ASC
              `
          }
        )
        SELECT
          (SELECT total_started FROM session_stats) AS total_started,
          (SELECT total_completed FROM session_stats) AS total_completed,
          (SELECT active_testers FROM session_stats) AS active_testers,
          (SELECT avg_score FROM session_stats) AS avg_mock_score,
          (SELECT highest_accuracy FROM session_stats) AS highest_accuracy,
          COALESCE((SELECT user_id FROM top_aspirant_rank), (SELECT user_id FROM lifetime_top_aspirant)) AS top_aspirant_id,
          COALESCE((SELECT avg_score FROM top_aspirant_rank), (SELECT avg_score FROM lifetime_top_aspirant), 0) AS top_aspirant_score,
          COALESCE((SELECT avg_accuracy FROM top_aspirant_rank), (SELECT avg_accuracy FROM lifetime_top_aspirant), 0) AS top_aspirant_accuracy,
          (SELECT COALESCE(json_agg(daily_count), '[]'::json) FROM sparkline_series) AS sparkline
      `;

      let topAspirant = null;
      const aspirantAgg = aspirantAggRes[0];
      if (aspirantAgg?.top_aspirant_id) {
        const userRes = await prisma.$queryRaw<Array<{ email: string }>>`SELECT email FROM users WHERE id = ${aspirantAgg.top_aspirant_id}::uuid LIMIT 1`;
        const topAspEmail = userRes[0]?.email || "";
        const topProf = await prisma.user_profiles.findFirst({
          where: { user_id: aspirantAgg.top_aspirant_id },
          select: { display_name: true, avatar_url: true },
        });
        const topAspProfile = await prisma.aspirant_profiles.findFirst({
          where: { user_id: aspirantAgg.top_aspirant_id },
          select: { exams: { select: { name: true } } },
        });
        const fullName = topProf?.display_name || topAspEmail.split("@")[0] || "Aspirant";
        topAspirant = {
          name: fullName,
          avatar: topProf?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=1e293b&color=94a3b8`,
          score: `${aspirantAgg.top_aspirant_score || 0}`,
          exam: topAspProfile?.exams?.name || "Competitive Exam",
        };
      }

      // 3. Database-level aggregation for Expert Summary
      const expertAggRes = await prisma.$queryRaw<any[]>`
        WITH expert_users AS (
          SELECT ur.user_id
          FROM user_roles ur
          JOIN roles r ON r.id = ur.role_id AND r.code = 'expert'
          JOIN users u ON u.id = ur.user_id AND u.account_status != 'deleted'
        ),
        question_stats AS (
          SELECT
            COUNT(q.id)::int AS total_questions,
            COUNT(q.id) FILTER (WHERE q.status = 'approved')::int AS approved_questions,
            COUNT(q.id) FILTER (WHERE q.status = 'pending_review')::int AS pending_questions,
            COUNT(q.id) FILTER (WHERE q.status = 'rejected')::int AS rejected_questions,
            COUNT(q.id) FILTER (WHERE q.status = 'draft')::int AS draft_questions
          FROM questions q
          WHERE q.created_by IN (SELECT user_id FROM expert_users)
            ${statsDays !== null ? Prisma.sql`AND q.created_at >= CURRENT_DATE - (${statsDays} * interval '1 day')` : Prisma.empty}
        ),
        top_expert_rank AS (
          SELECT
            q.created_by AS user_id,
            COUNT(q.id)::int AS total_questions,
            COUNT(q.id) FILTER (WHERE q.status = 'approved')::int AS approved_questions
          FROM questions q
          WHERE q.created_by IN (SELECT user_id FROM expert_users)
            ${statsDays !== null ? Prisma.sql`AND q.created_at >= CURRENT_DATE - (${statsDays} * interval '1 day')` : Prisma.empty}
          GROUP BY q.created_by
          ORDER BY approved_questions DESC, total_questions DESC
          LIMIT 1
        ),
        lifetime_top_expert AS (
          SELECT
            q.created_by AS user_id,
            COUNT(q.id)::int AS total_questions,
            COUNT(q.id) FILTER (WHERE q.status = 'approved')::int AS approved_questions
          FROM questions q
          WHERE q.created_by IN (SELECT user_id FROM expert_users)
          GROUP BY q.created_by
          ORDER BY approved_questions DESC, total_questions DESC
          LIMIT 1
        ),
        sparkline_series AS (
          ${
            sparklineDays !== null
              ? Prisma.sql`
                SELECT
                  to_char(d::date, 'YYYY-MM-DD') AS bucket,
                  COUNT(q.id)::int AS daily_count
                FROM generate_series(CURRENT_DATE - (${sparklineDays} * interval '1 day'), CURRENT_DATE, '1 day'::interval) d
                LEFT JOIN questions q ON q.created_at::date = d::date 
                  AND q.created_by IN (SELECT user_id FROM expert_users)
                GROUP BY d::date
                ORDER BY d::date ASC
              `
              : Prisma.sql`
                SELECT
                  to_char(m, 'YYYY-MM') AS bucket,
                  COUNT(q.id)::int AS daily_count
                FROM generate_series(date_trunc('month', CURRENT_DATE) - interval '11 months', date_trunc('month', CURRENT_DATE), '1 month'::interval) m
                LEFT JOIN questions q ON date_trunc('month', q.created_at) = m
                  AND q.created_by IN (SELECT user_id FROM expert_users)
                GROUP BY m
                ORDER BY m ASC
              `
          }
        )
        SELECT
          (SELECT total_questions FROM question_stats) AS total_questions,
          (SELECT approved_questions FROM question_stats) AS approved_questions,
          (SELECT pending_questions FROM question_stats) AS pending_questions,
          (SELECT rejected_questions FROM question_stats) AS rejected_questions,
          (SELECT draft_questions FROM question_stats) AS draft_questions,
          COALESCE((SELECT user_id FROM top_expert_rank), (SELECT user_id FROM lifetime_top_expert)) AS top_expert_id,
          COALESCE((SELECT total_questions FROM top_expert_rank), (SELECT total_questions FROM lifetime_top_expert), 0) AS top_expert_total,
          COALESCE((SELECT approved_questions FROM top_expert_rank), (SELECT approved_questions FROM lifetime_top_expert), 0) AS top_expert_approved,
          (SELECT COALESCE(json_agg(daily_count), '[]'::json) FROM sparkline_series) AS sparkline
      `;

      let topExpert = null;
      const expertAgg = expertAggRes[0];
      if (expertAgg?.top_expert_id) {
        const userRes = await prisma.$queryRaw<Array<{ email: string }>>`SELECT email FROM users WHERE id = ${expertAgg.top_expert_id}::uuid LIMIT 1`;
        const topExpEmail = userRes[0]?.email || "";
        const topProf = await prisma.user_profiles.findFirst({
          where: { user_id: expertAgg.top_expert_id },
          select: { display_name: true, avatar_url: true },
        });
        const topExpProfile = await prisma.expert_profiles.findFirst({
          where: { user_id: expertAgg.top_expert_id },
          select: { specialization: true },
        });
        const fullName = topProf?.display_name || topExpEmail.split("@")[0] || "Subject Expert";
        const topApproved = Number(expertAgg.top_expert_approved || 0);
        topExpert = {
          name: fullName,
          avatar: topProf?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=1e293b&color=94a3b8`,
          rating: topApproved > 0 ? `${topApproved} Approved` : "N/A",
          subject: topExpProfile?.specialization || "General Studies",
        };
      }

      const totalQuestions = Number(expertAgg?.total_questions || 0);
      const approvedQuestions = Number(expertAgg?.approved_questions || 0);
      const expertApprovalRate = totalQuestions > 0 ? Math.round((approvedQuestions / totalQuestions) * 100) : 0;

      const data: RankingsSummary = {
        period,
        period_label: periodLabel,
        student: {
          top_student: topStudent,
          avg_score: studentAgg?.avg_score || 0,
          attendance: studentCompletionRate,
          assignments: Number(studentAgg?.total_completed || 0),
          sparkline: Array.isArray(studentAgg?.sparkline) ? studentAgg.sparkline : [0, 0, 0, 0, 0, 0, 0],
        },
        aspirant: {
          top_aspirant: topAspirant,
          avg_mock_score: aspirantAgg?.avg_mock_score || 0,
          highest_accuracy: aspirantAgg?.highest_accuracy || 0,
          active_testers: Number(aspirantAgg?.active_testers || 0),
          sparkline: Array.isArray(aspirantAgg?.sparkline) ? aspirantAgg.sparkline : [0, 0, 0, 0, 0, 0, 0],
        },
        expert: {
          top_expert: topExpert,
          questions_created: totalQuestions,
          approved_questions: approvedQuestions,
          approval_rate: expertApprovalRate,
          avg_rating: 0,
          sparkline: Array.isArray(expertAgg?.sparkline) ? expertAgg.sparkline : [0, 0, 0, 0, 0, 0, 0],
        },
      };

      return { success: true, data };
    } catch (error: any) {
      logger.error("[RankingsService.getRankingsSummary] Error:", error.message || error);
      return { success: false, data: null, error: error.message };
    }
  }



  /**
   * Fetch rankings listings from real database tables with filtering, search, sorting and database-level pagination
   */
  static async getRankingsList(
    params: RankingsListParams,
    callerUser?: { id: string; role?: string }
  ) {
    try {
      const role: "student" | "aspirant" | "expert" =
        params.role === "aspirant" || params.role === "expert" ? params.role : "student";
      const page = Math.max(1, isNaN(params.page) ? 1 : Number(params.page));
      const limit = Math.min(100, Math.max(1, isNaN(params.limit) ? 10 : Number(params.limit)));
      const offset = (page - 1) * limit;
      const search = typeof params.search === "string" ? params.search.trim() : "";
      const sortOrder: "ASC" | "DESC" = params.sortOrder === "DESC" ? "DESC" : "ASC";
      const rawSortBy = (params.sortBy || "rank").toLowerCase();
      const filters = params.filters || {};
      const periodResolution = params.period ? RankingsService.resolvePeriod(params.period) : null;
      const periodDays = periodResolution?.days ?? null;

      const studentSortKeys = ["rank", "score", "accuracy", "name", "assignments", "attendance", "class", "school_name"];
      const aspirantSortKeys = ["rank", "score", "accuracy", "name", "mocks", "air", "percentile", "target_exam"];
      const expertSortKeys = ["rank", "questions", "approvals", "rating", "score", "name"];

      let sortBy = "rank";
      if (role === "student" && studentSortKeys.includes(rawSortBy)) sortBy = rawSortBy;
      else if (role === "aspirant" && aspirantSortKeys.includes(rawSortBy)) sortBy = rawSortBy;
      else if (role === "expert" && expertSortKeys.includes(rawSortBy)) sortBy = rawSortBy;

      if (!callerUser || callerUser.role !== "admin") {
        return {
          success: false,
          rows: [],
          pagination: {
            total: 0,
            page: 1,
            limit: params.limit || 10,
            pages: 0,
            hasNext: false,
            hasPrev: false,
          },
          isSuperAdmin: false,
          error: "Unauthorized access: Administrative privileges required.",
        };
      }

      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);

      // Dynamic WHERE conditions for search & advanced taxonomy filters
      const whereConditions: Prisma.Sql[] = [Prisma.sql`1=1`];
      if (search) {
        const q = `%${search.toLowerCase()}%`;
        whereConditions.push(
          Prisma.sql`(
            LOWER(full_name) LIKE ${q} OR 
            LOWER(email) LIKE ${q} OR 
            LOWER(COALESCE(phone, '')) LIKE ${q} OR 
            LOWER(unique_id) LIKE ${q} OR 
            LOWER(COALESCE(school_name, '')) LIKE ${q}
          )`
        );
      }
      if (filters.board) {
        whereConditions.push(Prisma.sql`LOWER(board_name) = LOWER(${filters.board})`);
      }
      if (filters.class) {
        whereConditions.push(Prisma.sql`LOWER(class_name) = LOWER(${filters.class})`);
      }
      if (filters.stream) {
        whereConditions.push(Prisma.sql`LOWER(stream_name) = LOWER(${filters.stream})`);
      }
      if (filters.exam) {
        whereConditions.push(Prisma.sql`LOWER(target_exam) = LOWER(${filters.exam})`);
      }
      if (filters.examCategory) {
        whereConditions.push(
          Prisma.sql`(LOWER(exam_category_name) = LOWER(${filters.examCategory}) OR LOWER(exam_category_name) LIKE ${'%' + filters.examCategory.toLowerCase() + '%'})`
        );
      }
      if (filters.subject) {
        whereConditions.push(Prisma.sql`LOWER(subject_name) = LOWER(${filters.subject})`);
      }
      if (filters.status) {
        whereConditions.push(Prisma.sql`LOWER(account_status) = LOWER(${filters.status})`);
      }
      if (filters.state) {
        whereConditions.push(Prisma.sql`LOWER(state) = LOWER(${filters.state})`);
      }
      if (filters.country) {
        whereConditions.push(Prisma.sql`LOWER(country) = LOWER(${filters.country})`);
      }
      if (filters.language) {
        whereConditions.push(Prisma.sql`LOWER(language) = LOWER(${filters.language})`);
      }
      const whereSql = Prisma.join(whereConditions, " AND ");

      // Dynamic ORDER BY logic preserving official_rank
      let orderSql: Prisma.Sql;
      if (sortBy === "score") {
        orderSql = sortOrder === "ASC"
          ? (role === "expert" ? Prisma.sql`approvals ASC, official_rank ASC` : Prisma.sql`total_score ASC, official_rank ASC`)
          : (role === "expert" ? Prisma.sql`approvals DESC, official_rank ASC` : Prisma.sql`total_score DESC, official_rank ASC`);
      } else if (sortBy === "accuracy") {
        orderSql = sortOrder === "ASC" ? Prisma.sql`avg_accuracy ASC, official_rank ASC` : Prisma.sql`avg_accuracy DESC, official_rank ASC`;
      } else if (sortBy === "name") {
        orderSql = sortOrder === "ASC" ? Prisma.sql`full_name ASC, official_rank ASC` : Prisma.sql`full_name DESC, official_rank ASC`;
      } else if (sortBy === "assignments" || sortBy === "mocks") {
        orderSql = sortOrder === "ASC" ? Prisma.sql`attempts ASC, official_rank ASC` : Prisma.sql`attempts DESC, official_rank ASC`;
      } else if (sortBy === "class") {
        orderSql = sortOrder === "ASC" ? Prisma.sql`class_name ASC, official_rank ASC` : Prisma.sql`class_name DESC, official_rank ASC`;
      } else if (sortBy === "questions") {
        orderSql = sortOrder === "ASC" ? Prisma.sql`questions ASC, official_rank ASC` : Prisma.sql`questions DESC, official_rank ASC`;
      } else if (sortBy === "approvals") {
        orderSql = sortOrder === "ASC" ? Prisma.sql`approvals ASC, official_rank ASC` : Prisma.sql`approvals DESC, official_rank ASC`;
      } else if (sortBy === "rating") {
        orderSql = sortOrder === "ASC" ? Prisma.sql`rating ASC, official_rank ASC` : Prisma.sql`rating DESC, official_rank ASC`;
      } else if (sortBy === "percentile") {
        orderSql = sortOrder === "ASC" ? Prisma.sql`total_score ASC, official_rank ASC` : Prisma.sql`total_score DESC, official_rank ASC`;
      } else { // default "rank" or "air"
        orderSql = sortOrder === "DESC" ? Prisma.sql`official_rank DESC, full_name ASC` : Prisma.sql`official_rank ASC, full_name ASC`;
      }

      let query: Prisma.Sql;
      if (role === "student") {
        query = Prisma.sql`
          WITH user_candidates AS (
            SELECT
              u.id,
              CONCAT('UID-', UPPER(SUBSTRING(u.id::text, 1, 8))) AS unique_id,
              u.email,
              u.phone,
              u.account_status::text AS account_status,
              u.created_at,
              COALESCE(p.display_name, NULLIF(TRIM(CONCAT(p.first_name, ' ', p.last_name)), ''), SPLIT_PART(u.email, '@', 1)) AS full_name,
              p.avatar_url,
              COALESCE(p.state, 'West Bengal') AS state,
              COALESCE(p.city, 'Kolkata') AS city,
              'India' AS country,
              'English' AS language,
              COALESCE(c.name, 'Class 10') AS class_name,
              COALESCE(sp.school_name, 'Recognized School') AS school_name,
              COALESCE(b.name, 'CBSE') AS board_name,
              COALESCE(sp.stream, 'General') AS stream_name,
              COALESCE(sp.stream, 'General') AS subject_name
            FROM users u
            JOIN user_roles ur ON ur.user_id = u.id
            JOIN roles r ON r.id = ur.role_id AND r.code = 'student'
            LEFT JOIN user_profiles p ON p.user_id = u.id
            LEFT JOIN student_profiles sp ON sp.user_id = u.id
            LEFT JOIN classes c ON c.id = sp.class_id
            LEFT JOIN boards b ON b.id = sp.board_id
            WHERE u.account_status != 'deleted'
          ),
          session_aggregates AS (
            SELECT
              ts.user_id,
              COUNT(ts.id)::int AS total_started,
              COUNT(ts.id) FILTER (WHERE ts.status IN ('submitted', 'force_submitted', 'expired'))::int AS attempts,
              COALESCE(SUM(ts.score) FILTER (WHERE ts.status IN ('submitted', 'force_submitted', 'expired')), 0)::float AS total_score,
              COALESCE(AVG(ts.score) FILTER (WHERE ts.status IN ('submitted', 'force_submitted', 'expired')), 0)::float AS avg_score,
              COALESCE(AVG(ts.accuracy) FILTER (WHERE ts.status IN ('submitted', 'force_submitted', 'expired')), 0)::float AS avg_accuracy
            FROM test_sessions ts
            ${periodDays !== null ? Prisma.sql`WHERE ts.started_at >= CURRENT_DATE - (${periodDays} * interval '1 day')` : Prisma.empty}
            GROUP BY ts.user_id
          ),
          ranked_candidates AS (
            SELECT
              c.*,
              COALESCE(s.attempts, 0) AS attempts,
              COALESCE(s.attempts, 0) AS assignments,
              CASE 
                WHEN COALESCE(s.total_started, 0) > 0 
                THEN ROUND((COALESCE(s.attempts, 0)::numeric / s.total_started::numeric) * 100, 1)
                ELSE 0.0 
              END AS attendance,
              COALESCE(s.total_score, 0)::float AS total_score,
              COALESCE(s.avg_accuracy, 0)::float AS avg_accuracy,
              ROUND(COALESCE(s.avg_score, 0)::numeric, 1)::text AS score,
              ROUND(COALESCE(s.avg_accuracy, 0)::numeric, 1)::text AS accuracy,
              DENSE_RANK() OVER (
                ORDER BY
                  COALESCE(s.total_score, 0) DESC,
                  COALESCE(s.avg_accuracy, 0) DESC,
                  COALESCE(s.attempts, 0) DESC,
                  c.full_name ASC
              )::int AS official_rank
            FROM user_candidates c
            LEFT JOIN session_aggregates s ON s.user_id = c.id
          ),
          filtered_candidates AS (
            SELECT *
            FROM ranked_candidates
            WHERE ${whereSql}
          )
          SELECT
            (SELECT COUNT(*)::int FROM filtered_candidates) AS total_count,
            COALESCE(json_agg(p.*), '[]'::json) AS page_rows
          FROM (
            SELECT * FROM filtered_candidates
            ORDER BY ${orderSql}
            LIMIT ${limit} OFFSET ${offset}
          ) p
        `;
      } else if (role === "aspirant") {
        query = Prisma.sql`
          WITH user_candidates AS (
            SELECT
              u.id,
              CONCAT('UID-', UPPER(SUBSTRING(u.id::text, 1, 8))) AS unique_id,
              u.email,
              u.phone,
              u.account_status::text AS account_status,
              u.created_at,
              COALESCE(p.display_name, NULLIF(TRIM(CONCAT(p.first_name, ' ', p.last_name)), ''), SPLIT_PART(u.email, '@', 1)) AS full_name,
              p.avatar_url,
              COALESCE(p.state, 'West Bengal') AS state,
              COALESCE(p.city, 'Kolkata') AS city,
              'India' AS country,
              'English' AS language,
              COALESCE(ex.name, 'Competitive Exam') AS target_exam,
              COALESCE(ec.name, ex.exam_type, 'Competitive Exam') AS exam_category_name,
              COALESCE(ex.name, 'Competitive Exam') AS subject_name,
              'General' AS class_name,
              'Recognized School' AS school_name
            FROM users u
            JOIN user_roles ur ON ur.user_id = u.id
            JOIN roles r ON r.id = ur.role_id AND r.code = 'aspirant'
            LEFT JOIN user_profiles p ON p.user_id = u.id
            LEFT JOIN aspirant_profiles ap ON ap.user_id = u.id
            LEFT JOIN exams ex ON ex.id = ap.target_exam_id
            LEFT JOIN exam_categories ec ON ec.exam_id = ex.id
            WHERE u.account_status != 'deleted'
          ),
          session_aggregates AS (
            SELECT
              ts.user_id,
              COUNT(ts.id)::int AS attempts,
              COALESCE(SUM(ts.score), 0)::float AS total_score,
              COALESCE(AVG(ts.score), 0)::float AS avg_score,
              COALESCE(AVG(ts.accuracy), 0)::float AS avg_accuracy
            FROM test_sessions ts
            WHERE ts.status IN ('submitted', 'force_submitted', 'expired')
            ${periodDays !== null ? Prisma.sql`AND ts.started_at >= CURRENT_DATE - (${periodDays} * interval '1 day')` : Prisma.empty}
            GROUP BY ts.user_id
          ),
          ranked_candidates AS (
            SELECT
              c.*,
              COALESCE(s.attempts, 0) AS mocks,
              COALESCE(s.attempts, 0) AS attempts,
              COALESCE(s.total_score, 0)::float AS total_score,
              COALESCE(s.avg_accuracy, 0)::float AS avg_accuracy,
              ROUND(COALESCE(s.avg_score, 0)::numeric, 1)::text AS score,
              ROUND(COALESCE(s.avg_accuracy, 0)::numeric, 1)::text AS accuracy,
              DENSE_RANK() OVER (
                ORDER BY
                  COALESCE(s.total_score, 0) DESC,
                  COALESCE(s.avg_accuracy, 0) DESC,
                  COALESCE(s.attempts, 0) DESC,
                  c.full_name ASC
              )::int AS official_rank
            FROM user_candidates c
            LEFT JOIN session_aggregates s ON s.user_id = c.id
          ),
          filtered_candidates AS (
            SELECT 
              *,
              official_rank AS air,
              ROUND((GREATEST(1, ((SELECT COUNT(*) FROM user_candidates) - official_rank + 1))::numeric / GREATEST(1, (SELECT COUNT(*) FROM user_candidates))::numeric) * 100, 1)::text AS percentile
            FROM ranked_candidates
            WHERE ${whereSql}
          )
          SELECT
            (SELECT COUNT(*)::int FROM filtered_candidates) AS total_count,
            COALESCE(json_agg(p.*), '[]'::json) AS page_rows
          FROM (
            SELECT * FROM filtered_candidates
            ORDER BY ${orderSql}
            LIMIT ${limit} OFFSET ${offset}
          ) p
        `;
      } else {
        query = Prisma.sql`
          WITH user_candidates AS (
            SELECT
              u.id,
              CONCAT('UID-', UPPER(SUBSTRING(u.id::text, 1, 8))) AS unique_id,
              u.email,
              u.phone,
              u.account_status::text AS account_status,
              u.created_at,
              COALESCE(p.display_name, NULLIF(TRIM(CONCAT(p.first_name, ' ', p.last_name)), ''), SPLIT_PART(u.email, '@', 1)) AS full_name,
              p.avatar_url,
              COALESCE(p.state, 'West Bengal') AS state,
              COALESCE(p.city, 'Kolkata') AS city,
              'India' AS country,
              'English' AS language,
              COALESCE(sub.name, ep.specialization, 'General') AS subject_name,
              'General' AS class_name,
              'Recognized School' AS school_name
            FROM users u
            JOIN user_roles ur ON ur.user_id = u.id
            JOIN roles r ON r.id = ur.role_id AND r.code = 'expert'
            LEFT JOIN user_profiles p ON p.user_id = u.id
            LEFT JOIN expert_profiles ep ON ep.user_id = u.id
            LEFT JOIN subjects sub ON sub.id = ep.specialization_subject_id
            WHERE u.account_status != 'deleted'
          ),
          expert_question_aggregates AS (
            SELECT
              q.created_by AS user_id,
              COUNT(q.id)::int AS total_questions,
              COUNT(q.id) FILTER (WHERE q.status = 'approved')::int AS approved_questions
            FROM questions q
            WHERE q.created_by IS NOT NULL
            ${periodDays !== null ? Prisma.sql`AND q.created_at >= CURRENT_DATE - (${periodDays} * interval '1 day')` : Prisma.empty}
            GROUP BY q.created_by
          ),
          ranked_experts AS (
            SELECT
              c.*,
              COALESCE(qa.total_questions, 0) AS questions,
              COALESCE(qa.approved_questions, 0) AS approvals,
              CASE 
                WHEN COALESCE(qa.total_questions, 0) > 0 
                THEN ROUND((COALESCE(qa.approved_questions, 0)::numeric / qa.total_questions::numeric) * 100, 1)::text || '%'
                ELSE 'N/A'
              END AS rating,
              COALESCE(qa.approved_questions, 0)::text AS score,
              DENSE_RANK() OVER (
                ORDER BY
                  COALESCE(qa.approved_questions, 0) DESC,
                  COALESCE(qa.total_questions, 0) DESC,
                  c.full_name ASC
              )::int AS official_rank
            FROM user_candidates c
            LEFT JOIN expert_question_aggregates qa ON qa.user_id = c.id
          ),
          filtered_experts AS (
            SELECT *
            FROM ranked_experts
            WHERE ${whereSql}
          )
          SELECT
            (SELECT COUNT(*)::int FROM filtered_experts) AS total_count,
            COALESCE(json_agg(p.*), '[]'::json) AS page_rows
          FROM (
            SELECT * FROM filtered_experts
            ORDER BY ${orderSql}
            LIMIT ${limit} OFFSET ${offset}
          ) p
        `;
      }

      const res = await prisma.$queryRaw<Array<{ total_count: number; page_rows: any }>>(query);
      const totalCount = res[0]?.total_count || 0;
      const rawRows = (res[0]?.page_rows as any[]) || [];

      const formattedRows: RankingListItem[] = rawRows.map((r: any) => {
        const fullName = r.full_name || r.email.split("@")[0];
        const email = isSuperAdmin ? r.email : RankingsService.maskEmail(r.email);
        const phone = isSuperAdmin ? (r.phone || "") : RankingsService.maskPhone(r.phone || "");
        const avatar =
          r.avatar_url ||
          `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=1e293b&color=94a3b8`;

        const item: RankingListItem = {
          id: r.id,
          unique_id: r.unique_id,
          name: fullName,
          email,
          phone,
          avatar,
          rank: Number(r.official_rank) || 1,
          score: String(r.score ?? "0.0"),
          accuracy: String(r.accuracy ?? "0.0"),
          assignments: Number(r.assignments ?? r.attempts ?? 0),
          attendance: Number(r.attendance ?? 0),
          board: r.board_name,
          stream: r.stream_name,
          exam_category: r.exam_category_name,
          subject: r.subject_name || "General",
          language: r.language || "English",
          account_status: r.account_status || "active",
          state: r.state || "West Bengal",
          country: r.country || "India",
          class: r.class_name || "Class 10",
          school_name: r.school_name || "Recognized School",
        };

        if (role === "aspirant") {
          item.target_exam = r.target_exam || "Competitive Exam";
          item.mocks = Number(r.mocks ?? r.attempts ?? 0);
          item.air = Number(r.air ?? r.official_rank ?? 1);
          item.percentile = String(r.percentile ?? "0.0");
        } else if (role === "expert") {
          item.questions = Number(r.questions ?? 0);
          item.approvals = Number(r.approvals ?? 0);
          item.rating = String(r.rating ?? "4.5");
        }

        return item;
      });

      const totalPages = Math.ceil(totalCount / limit) || 1;

      return {
        success: true,
        rows: formattedRows,
        isSuperAdmin,
        pagination: {
          total: totalCount,
          page,
          limit,
          pages: totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
        },
      };
    } catch (error: any) {
      logger.error("[RankingsService.getRankingsList] Database query error:", error.message || error);
      return { success: false, error: error.message || "Failed to load rankings list" };
    }
  }

  /**
   * Fetch detailed user analytics profile from database
   */


  static async getUserRankingsAnalytics(
    userId: string,
    role: "student" | "aspirant" | "expert",
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ): Promise<{ success: boolean; data: UserRankingsAnalytics | null; error?: string }> {
    try {
      if (!callerUser || callerUser.role !== "admin") {
        return { success: false, data: null, error: "Unauthorized access: Administrative privileges required." };
      }

      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);

      const adminClient = getAdminClient();

      const { data: user, error: uErr } = await adminClient
        .from("users")
        .select("id, email, phone, account_status, created_at")
        .eq("id", userId)
        .maybeSingle();

      if (uErr || !user) {
        return { success: false, data: null, error: "Candidate not found." };
      }

      const { data: profile } = await adminClient
        .from("user_profiles")
        .select("display_name, first_name, last_name, avatar_url, city, state")
        .eq("user_id", userId)
        .maybeSingle();

      const fullName = profile?.display_name || `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() || user.email;

      // Fetch real test sessions
      const { data: sessions } = await adminClient
        .from("test_sessions")
        .select("id, score, accuracy, submitted_at, time_spent_seconds, mocks(title)")
        .eq("user_id", userId)
        .in("status", ["submitted", "force_submitted"])
        .order("submitted_at", { ascending: false });

      const totalSessions = sessions?.length || 0;
      const avgScore = totalSessions > 0
        ? (sessions!.reduce((acc: number, s: any) => acc + (Number(s.score) || 0), 0) / totalSessions).toFixed(1)
        : "0";
      const avgAccuracy = totalSessions > 0
        ? (sessions!.reduce((acc: number, s: any) => acc + (Number(s.accuracy) || 0), 0) / totalSessions).toFixed(1)
        : "0";

      // Fetch persistent notes from PostgreSQL candidate_admin_notes
      let persistentNotes: Array<{
        id: string;
        user_id: string;
        admin_id: string;
        note_type: string;
        content: string;
        created_at: Date;
        updated_at: Date;
        admin_email: string | null;
      }> = [];

      try {
        persistentNotes = await prisma.$queryRaw<typeof persistentNotes>`
          SELECT 
            can.id,
            can.user_id,
            can.admin_id,
            can.note_type,
            can.content,
            can.created_at,
            can.updated_at,
            u.email as admin_email
          FROM public.candidate_admin_notes can
          LEFT JOIN public.users u ON u.id = can.admin_id
          WHERE can.user_id = ${userId}::uuid
          ORDER BY can.created_at DESC
        `;
      } catch (dbNotesErr: any) {
        logger.warn("[RankingsService.getUserRankingsAnalytics] Failed to query candidate_admin_notes from DB:", dbNotesErr.message);
      }

      const latestAdminNote = persistentNotes.find(n => n.note_type === "admin_note")?.content || "";
      const latestExpertFeedback = persistentNotes.find(n => n.note_type === "expert_feedback")?.content || "";
      const saved = sessionNotes[userId] || { admin_notes: "", expert_feedback: "" };

      const notesHistory: CandidateNoteItem[] = persistentNotes.map(n => ({
        id: n.id,
        user_id: n.user_id,
        admin_id: n.admin_id,
        admin_name: n.admin_email ? n.admin_email.split("@")[0] : "Admin",
        admin_email: isSuperAdmin ? (n.admin_email || "N/A") : RankingsService.maskEmail(n.admin_email || ""),
        note_type: n.note_type,
        content: n.content,
        created_at: n.created_at ? new Date(n.created_at).toISOString() : new Date().toISOString(),
        updated_at: n.updated_at ? new Date(n.updated_at).toISOString() : new Date().toISOString(),
      }));

      const mockHistory = (sessions || []).map((s: any, idx: number) => ({
        date: s.submitted_at ? new Date(s.submitted_at).toLocaleDateString() : "Recent",
        score: Number(s.score) || 0,
        rank: idx + 1,
        status: `${s.accuracy || 0}%`,
      }));

      const timeline = [
        {
          event: "Account Created",
          time: user.created_at ? new Date(user.created_at).toLocaleDateString() : "Platform Registration",
          details: `Registered as ${role.toUpperCase()}`,
        },
      ];

      if (sessions && sessions.length > 0) {
        timeline.unshift({
          event: `Attempted ${(sessions[0].mocks as any)?.title || "Live Mock"}`,
          time: sessions[0].submitted_at ? new Date(sessions[0].submitted_at).toLocaleDateString() : "Recent",
          details: `Score: ${sessions[0].score}, Accuracy: ${sessions[0].accuracy}%`,
        });
      }

      let officialRankStr = "N/A";
      try {
        if (role === "student" || role === "aspirant") {
          const rankRes = await prisma.$queryRaw<Array<{ official_rank: number }>>`
            WITH user_candidates AS (
              SELECT u.id,
                     COALESCE(p.display_name, NULLIF(TRIM(CONCAT(p.first_name, ' ', p.last_name)), ''), SPLIT_PART(u.email, '@', 1)) AS full_name
              FROM users u
              JOIN user_roles ur ON ur.user_id = u.id
              JOIN roles r ON r.id = ur.role_id AND r.code = ${role}
              LEFT JOIN user_profiles p ON p.user_id = u.id
              WHERE u.account_status != 'deleted'
            ),
            session_aggregates AS (
              SELECT ts.user_id,
                     COUNT(ts.id)::int AS attempts,
                     COALESCE(SUM(ts.score), 0)::float AS total_score,
                     COALESCE(AVG(ts.accuracy), 0)::float AS avg_accuracy
              FROM test_sessions ts
              WHERE ts.status IN ('submitted', 'force_submitted', 'expired')
              GROUP BY ts.user_id
            ),
            ranked AS (
              SELECT c.id,
                     DENSE_RANK() OVER (
                       ORDER BY COALESCE(s.total_score, 0) DESC, COALESCE(s.avg_accuracy, 0) DESC, COALESCE(s.attempts, 0) DESC, c.full_name ASC
                     )::int AS official_rank
              FROM user_candidates c
              LEFT JOIN session_aggregates s ON s.user_id = c.id
            )
            SELECT official_rank FROM ranked WHERE id = ${userId}::uuid
          `;
          if (rankRes && rankRes[0]?.official_rank) {
            officialRankStr = `#${rankRes[0].official_rank}`;
          }
        } else if (role === "expert") {
          const rankRes = await prisma.$queryRaw<Array<{ official_rank: number }>>`
            WITH user_candidates AS (
              SELECT u.id,
                     COALESCE(p.display_name, NULLIF(TRIM(CONCAT(p.first_name, ' ', p.last_name)), ''), SPLIT_PART(u.email, '@', 1)) AS full_name
              FROM users u
              JOIN user_roles ur ON ur.user_id = u.id
              JOIN roles r ON r.id = ur.role_id AND r.code = 'expert'
              LEFT JOIN user_profiles p ON p.user_id = u.id
              WHERE u.account_status != 'deleted'
            ),
            expert_question_aggregates AS (
              SELECT q.created_by AS user_id,
                     COUNT(q.id)::int AS total_questions,
                     COUNT(q.id) FILTER (WHERE q.status = 'approved')::int AS approved_questions
              FROM questions q
              WHERE q.created_by IS NOT NULL
              GROUP BY q.created_by
            ),
            ranked AS (
              SELECT c.id,
                     DENSE_RANK() OVER (
                       ORDER BY COALESCE(qa.approved_questions, 0) DESC, COALESCE(qa.total_questions, 0) DESC, c.full_name ASC
                     )::int AS official_rank
              FROM user_candidates c
              LEFT JOIN expert_question_aggregates qa ON qa.user_id = c.id
            )
            SELECT official_rank FROM ranked WHERE id = ${userId}::uuid
          `;
          if (rankRes && rankRes[0]?.official_rank) {
            officialRankStr = `#${rankRes[0].official_rank}`;
          }
        }
      } catch (rErr: any) {
        logger.warn("[getUserRankingsAnalytics] Failed to compute official rank: " + (rErr.message || rErr));
      }

      let avgTimeStr = "N/A";
      const sessionsWithTime = (sessions || []).filter((s: any) => typeof s.time_spent_seconds === "number" && s.time_spent_seconds > 0);
      if (sessionsWithTime.length > 0) {
        const totalTime = sessionsWithTime.reduce((acc: number, s: any) => acc + s.time_spent_seconds, 0);
        const avgSec = Math.round(totalTime / sessionsWithTime.length);
        const mins = Math.floor(avgSec / 60);
        const secs = avgSec % 60;
        avgTimeStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
      }

      const data: UserRankingsAnalytics = {
        id: user.id,
        name: fullName,
        avatar: profile?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=1e293b&color=94a3b8`,
        email: isSuperAdmin ? user.email : RankingsService.maskEmail(user.email),
        phone: isSuperAdmin ? user.phone || "" : RankingsService.maskPhone(user.phone || ""),
        role: role.toUpperCase(),
        batch: "Prefix Candidate",
        online_status: "offline",
        class: "Class 10",
        subject: "General",
        global_rank: officialRankStr,
        weekly_rank: "N/A",
        monthly_rank: "N/A",
        account_status: user.account_status || "active",
        admin_notes: latestAdminNote || saved.admin_notes || "",
        expert_feedback: latestExpertFeedback || saved.expert_feedback || "",
        notes_history: notesHistory,
        last_login: "Active Session",
        last_active_device: "Secure Browser",
        last_active_ip: "Verified",
        last_active_browser: "Chrome",
        last_active_system: "Web App",
        performance: {
          correct: Math.round(Number(avgScore)),
          wrong: 0,
          skipped: 0,
          avg_accuracy: avgAccuracy ? `${avgAccuracy}%` : "0.0%",
          avg_time: avgTimeStr,
          negative_marks: "0.0",
        },
        subject_performance: Number(avgAccuracy) > 0 ? [{ subject: "General", accuracy: Number(avgAccuracy) || 0 }] : [],
        difficulty_distribution: { easy: 0, medium: 0, hard: 0 },
        language_distribution: { English: 0, Bengali: 0 },
        mock_history: mockHistory,
        timeline,
        achievements: {
          badges: [{ title: "Verified Account", desc: "Identity verified by Prefix Platform" }],
          downloads: [],
        },
      };

      return { success: true, data };
    } catch (error: any) {
      return { success: false, data: null, error: error.message };
    }
  }

  /**
   * Save notes for a specific candidate
   */


  static async saveUserRankingsNotes(
    adminUserId: string,
    userId: string,
    adminNotes: string,
    expertFeedback: string = "",
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ) {
    try {
      if (!callerUser || callerUser.role !== "admin" || callerUser.id !== adminUserId) {
        return { success: false, error: "Unauthorized access: Valid administrative session required." };
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(userId) || !uuidRegex.test(adminUserId)) {
        return { success: false, error: "Invalid target user ID or admin ID format." };
      }

      // Check target candidate exists
      const targetExists = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM public.users WHERE id = ${userId}::uuid LIMIT 1
      `;
      if (!targetExists || targetExists.length === 0) {
        return { success: false, error: "Target candidate user does not exist." };
      }

      // Content length checks
      if (adminNotes && adminNotes.length > 5000) {
        return { success: false, error: "Admin notes exceed maximum allowed length of 5000 characters." };
      }
      if (expertFeedback && expertFeedback.length > 5000) {
        return { success: false, error: "Expert feedback exceeds maximum allowed length of 5000 characters." };
      }

      // Persist admin notes to PostgreSQL
      if (adminNotes !== undefined && adminNotes.trim() !== "") {
        const existingAdmin = await prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM public.candidate_admin_notes 
          WHERE user_id = ${userId}::uuid 
            AND note_type = 'admin_note' 
            AND admin_id = ${adminUserId}::uuid 
          LIMIT 1
        `;
        if (existingAdmin && existingAdmin.length > 0) {
          await prisma.$executeRaw`
            UPDATE public.candidate_admin_notes 
            SET content = ${adminNotes.trim()}, updated_at = NOW() 
            WHERE id = ${existingAdmin[0].id}::uuid
          `;
        } else {
          await prisma.$executeRaw`
            INSERT INTO public.candidate_admin_notes (user_id, admin_id, note_type, content, created_at, updated_at) 
            VALUES (${userId}::uuid, ${adminUserId}::uuid, 'admin_note', ${adminNotes.trim()}, NOW(), NOW())
          `;
        }
      }

      // Persist expert feedback to PostgreSQL
      if (expertFeedback !== undefined && expertFeedback.trim() !== "") {
        const existingExpert = await prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM public.candidate_admin_notes 
          WHERE user_id = ${userId}::uuid 
            AND note_type = 'expert_feedback' 
            AND admin_id = ${adminUserId}::uuid 
          LIMIT 1
        `;
        if (existingExpert && existingExpert.length > 0) {
          await prisma.$executeRaw`
            UPDATE public.candidate_admin_notes 
            SET content = ${expertFeedback.trim()}, updated_at = NOW() 
            WHERE id = ${existingExpert[0].id}::uuid
          `;
        } else {
          await prisma.$executeRaw`
            INSERT INTO public.candidate_admin_notes (user_id, admin_id, note_type, content, created_at, updated_at) 
            VALUES (${userId}::uuid, ${adminUserId}::uuid, 'expert_feedback', ${expertFeedback.trim()}, NOW(), NOW())
          `;
        }
      }

      sessionNotes[userId] = {
        admin_notes: adminNotes,
        expert_feedback: expertFeedback,
      };

      return { success: true };
    } catch (error: any) {
      logger.error("[RankingsService.saveUserRankingsNotes] Error:", error.message || error);
      return { success: false, error: error.message || "Failed to persist notes." };
    }
  }

  /**
   * Get all persistent notes for a candidate
   */
  static async getUserNotes(
    userId: string,
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ) {
    try {
      if (!callerUser || callerUser.role !== "admin") {
        return { success: false, data: null, error: "Unauthorized access: Administrative privileges required." };
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(userId)) {
        return { success: false, data: null, error: "Invalid user ID format." };
      }

      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);

      const notes = await prisma.$queryRaw<Array<{
        id: string;
        user_id: string;
        admin_id: string;
        note_type: string;
        content: string;
        created_at: Date;
        updated_at: Date;
        admin_email: string | null;
      }>>`
        SELECT 
          can.id,
          can.user_id,
          can.admin_id,
          can.note_type,
          can.content,
          can.created_at,
          can.updated_at,
          u.email as admin_email
        FROM public.candidate_admin_notes can
        LEFT JOIN public.users u ON u.id = can.admin_id
        WHERE can.user_id = ${userId}::uuid
        ORDER BY can.created_at DESC
      `;

      const formatted: CandidateNoteItem[] = (notes || []).map(n => ({
        id: n.id,
        user_id: n.user_id,
        admin_id: n.admin_id,
        admin_name: n.admin_email ? n.admin_email.split("@")[0] : "Admin",
        admin_email: isSuperAdmin ? (n.admin_email || "N/A") : RankingsService.maskEmail(n.admin_email || ""),
        note_type: n.note_type,
        content: n.content,
        created_at: n.created_at ? new Date(n.created_at).toISOString() : new Date().toISOString(),
        updated_at: n.updated_at ? new Date(n.updated_at).toISOString() : new Date().toISOString(),
      }));

      return { success: true, data: formatted };
    } catch (error: any) {
      logger.error("[RankingsService.getUserNotes] Error:", error.message || error);
      return { success: false, data: null, error: error.message || "Failed to fetch notes." };
    }
  }

  /**
   * Create an individual persistent note
   */
  static async createNote(
    userId: string,
    adminUserId: string,
    content: string,
    noteType: string = "admin_note",
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ) {
    try {
      if (!callerUser || callerUser.role !== "admin" || callerUser.id !== adminUserId) {
        return { success: false, error: "Unauthorized access: Valid administrative session required." };
      }

      if (!content || content.trim() === "") {
        return { success: false, error: "Note content cannot be empty or whitespace only." };
      }

      if (content.length > 5000) {
        return { success: false, error: "Note content exceeds maximum allowed length of 5000 characters." };
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(userId) || !uuidRegex.test(adminUserId)) {
        return { success: false, error: "Invalid user ID or admin ID format." };
      }

      const targetExists = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM public.users WHERE id = ${userId}::uuid LIMIT 1
      `;
      if (!targetExists || targetExists.length === 0) {
        return { success: false, error: "Target candidate user does not exist." };
      }

      const inserted = await prisma.$queryRaw<Array<{
        id: string;
        user_id: string;
        admin_id: string;
        note_type: string;
        content: string;
        created_at: Date;
        updated_at: Date;
      }>>`
        INSERT INTO public.candidate_admin_notes (user_id, admin_id, note_type, content, created_at, updated_at)
        VALUES (${userId}::uuid, ${adminUserId}::uuid, ${noteType}, ${content.trim()}, NOW(), NOW())
        RETURNING id, user_id, admin_id, note_type, content, created_at, updated_at
      `;

      if (!inserted || inserted.length === 0) {
        return { success: false, error: "Failed to create note." };
      }

      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);
      return {
        success: true,
        data: {
          id: inserted[0].id,
          user_id: inserted[0].user_id,
          admin_id: inserted[0].admin_id,
          admin_name: callerUser.email ? callerUser.email.split("@")[0] : "Admin",
          admin_email: isSuperAdmin ? (callerUser.email || "") : RankingsService.maskEmail(callerUser.email || ""),
          note_type: inserted[0].note_type,
          content: inserted[0].content,
          created_at: new Date(inserted[0].created_at).toISOString(),
          updated_at: new Date(inserted[0].updated_at).toISOString(),
        },
      };
    } catch (error: any) {
      logger.error("[RankingsService.createNote] Error:", error.message || error);
      return { success: false, error: error.message || "Failed to create note." };
    }
  }

  /**
   * Update an existing persistent note
   */
  static async updateNote(
    noteId: string,
    content: string,
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ) {
    try {
      if (!callerUser || callerUser.role !== "admin") {
        return { success: false, error: "Unauthorized access: Valid administrative session required." };
      }

      if (!content || content.trim() === "") {
        return { success: false, error: "Note content cannot be empty or whitespace only." };
      }

      if (content.length > 5000) {
        return { success: false, error: "Note content exceeds maximum allowed length of 5000 characters." };
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(noteId)) {
        return { success: false, error: "Invalid note ID format." };
      }

      const existing = await prisma.$queryRaw<Array<{ id: string; admin_id: string }>>`
        SELECT id, admin_id FROM public.candidate_admin_notes WHERE id = ${noteId}::uuid LIMIT 1
      `;
      if (!existing || existing.length === 0) {
        return { success: false, error: "Note not found." };
      }

      const isAuthor = existing[0].admin_id === callerUser.id;
      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);

      if (!isAuthor && !isSuperAdmin) {
        return { success: false, error: "Forbidden: You do not have permission to modify notes authored by other administrators." };
      }

      const updated = await prisma.$queryRaw<Array<{
        id: string;
        user_id: string;
        admin_id: string;
        note_type: string;
        content: string;
        created_at: Date;
        updated_at: Date;
      }>>`
        UPDATE public.candidate_admin_notes 
        SET content = ${content.trim()}, updated_at = NOW() 
        WHERE id = ${noteId}::uuid
        RETURNING id, user_id, admin_id, note_type, content, created_at, updated_at
      `;

      return {
        success: true,
        data: {
          id: updated[0].id,
          user_id: updated[0].user_id,
          admin_id: updated[0].admin_id,
          note_type: updated[0].note_type,
          content: updated[0].content,
          created_at: new Date(updated[0].created_at).toISOString(),
          updated_at: new Date(updated[0].updated_at).toISOString(),
        },
      };
    } catch (error: any) {
      logger.error("[RankingsService.updateNote] Error:", error.message || error);
      return { success: false, error: error.message || "Failed to update note." };
    }
  }

  /**
   * Delete an existing persistent note
   */
  static async deleteNote(
    noteId: string,
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ) {
    try {
      if (!callerUser || callerUser.role !== "admin") {
        return { success: false, error: "Unauthorized access: Valid administrative session required." };
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(noteId)) {
        return { success: false, error: "Invalid note ID format." };
      }

      const existing = await prisma.$queryRaw<Array<{ id: string; admin_id: string }>>`
        SELECT id, admin_id FROM public.candidate_admin_notes WHERE id = ${noteId}::uuid LIMIT 1
      `;
      if (!existing || existing.length === 0) {
        return { success: false, error: "Note not found." };
      }

      const isAuthor = existing[0].admin_id === callerUser.id;
      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);

      if (!isAuthor && !isSuperAdmin) {
        return { success: false, error: "Forbidden: You do not have permission to delete notes authored by other administrators." };
      }

      await prisma.$executeRaw`
        DELETE FROM public.candidate_admin_notes WHERE id = ${noteId}::uuid
      `;

      return { success: true };
    } catch (error: any) {
      logger.error("[RankingsService.deleteNote] Error:", error.message || error);
      return { success: false, error: error.message || "Failed to delete note." };
    }
  }

  private static maskEmail(email: string) {
    if (!email || email === "") return "N/A";
    const parts = email.split("@");
    if (parts.length < 2) return "***";
    const name = parts[0];
    const len = name.length;
    if (len <= 2) {
      return name.substring(0, 1) + "*@" + parts[1];
    }
    return name.substring(0, 1) + "*".repeat(len - 2) + name.substring(len - 1) + "@" + parts[1];
  }

  private static maskPhone(phone: string) {
    if (!phone || phone === "") return "N/A";
    const len = phone.length;
    if (len <= 4) return "****";
    return "*".repeat(len - 4) + phone.substring(len - 4);
  }

  /**
   * Execute bulk operational action on candidates
   */
  static async executeBulkAction(
    action: "verify" | "suspend" | "activate",
    userIds: string[],
    reason: string = "",
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ) {
    try {
      if (!callerUser || callerUser.role !== "admin") {
        return { success: false, error: "Unauthorized access: Administrative privileges required." };
      }

      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);
      if (!isSuperAdmin) {
        return { success: false, error: "Forbidden: Super Administrator privileges required for bulk operational actions." };
      }

      if (!["verify", "suspend", "activate"].includes(action)) {
        return { success: false, error: "Invalid action. Supported actions: verify, suspend, activate." };
      }

      if (!Array.isArray(userIds) || userIds.length === 0) {
        return { success: false, error: "No candidate IDs provided for bulk action." };
      }

      if (userIds.length > 100) {
        return { success: false, error: "Bulk action batch size exceeds maximum limit of 100 candidates." };
      }

      // Deduplicate IDs
      const uniqueIds = Array.from(new Set(userIds));
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const invalidIds = uniqueIds.filter(id => !uuidRegex.test(id));
      if (invalidIds.length > 0) {
        return { success: false, error: `Invalid UUID format for IDs: ${invalidIds.slice(0, 3).join(", ")}` };
      }

      // Fetch candidates from database
      const existingCandidates = await prisma.$queryRaw<Array<{
        id: string;
        email: string;
        account_status: string;
      }>>`
        SELECT id, email, account_status::text as account_status
        FROM public.users
        WHERE id IN (${Prisma.join(uniqueIds.map(id => Prisma.sql`${id}::uuid`))})
      `;

      const existingMap = new Map(existingCandidates.map(c => [c.id, c]));
      const successfulIds: string[] = [];
      const failedItems: Array<{ id: string; reason: string }> = [];

      const targetStatus = action === "verify" ? "approved" : action === "suspend" ? "suspended" : "active";

      for (const id of uniqueIds) {
        const candidate = existingMap.get(id);
        if (!candidate) {
          failedItems.push({ id, reason: "Candidate record not found in database." });
          continue;
        }

        if (id === callerUser.id) {
          failedItems.push({ id, reason: "Self-action prohibited: You cannot modify your own administrative account." });
          continue;
        }

        try {
          if (action === "verify") {
            await prisma.$executeRaw`
              UPDATE public.users 
              SET account_status = 'approved'::public.account_status_enum,
                  email_verified_at = COALESCE(email_verified_at, NOW()),
                  updated_at = NOW()
              WHERE id = ${id}::uuid
            `;
          } else if (action === "suspend") {
            await prisma.$executeRaw`
              UPDATE public.users 
              SET account_status = 'suspended'::public.account_status_enum,
                  updated_at = NOW()
              WHERE id = ${id}::uuid
            `;
          } else {
            await prisma.$executeRaw`
              UPDATE public.users 
              SET account_status = 'active'::public.account_status_enum,
                  updated_at = NOW()
              WHERE id = ${id}::uuid
            `;
          }

          // Record audit log
          try {
            await prisma.$executeRaw`
              INSERT INTO public.audit_logs (
                actor_user_id,
                actor_role,
                action,
                resource_type,
                resource_id,
                before_data,
                after_data,
                reason,
                created_at
              ) VALUES (
                ${callerUser.id}::uuid,
                'admin',
                ${'candidate_' + action},
                'user',
                ${id}::uuid,
                ${JSON.stringify({ account_status: candidate.account_status })}::jsonb,
                ${JSON.stringify({ account_status: targetStatus })}::jsonb,
                ${reason || `Bulk ${action} executed by administrator`},
                NOW()
              )
            `;
          } catch (auditErr: any) {
            logger.warn("[RankingsService.executeBulkAction] Failed to write audit log:", auditErr.message);
          }

          successfulIds.push(id);
        } catch (itemErr: any) {
          failedItems.push({ id, reason: itemErr.message || "Failed to update record in database." });
        }
      }

      return {
        success: successfulIds.length > 0,
        action,
        totalRequested: uniqueIds.length,
        processedCount: successfulIds.length,
        failedCount: failedItems.length,
        successfulIds,
        failedItems,
      };
    } catch (error: any) {
      logger.error("[RankingsService.executeBulkAction] Fatal Error:", error.message || error);
      return { success: false, error: error.message || "Failed to execute bulk action." };
    }
  }

  /**
   * Update an individual candidate's operational status
   */
  static async updateCandidateStatus(
    targetUserId: string,
    newStatus: "active" | "suspended" | "approved",
    reason: string = "",
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ) {
    try {
      if (!callerUser || callerUser.role !== "admin") {
        return { success: false, error: "Unauthorized access: Administrative privileges required." };
      }

      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);
      if (!isSuperAdmin) {
        return { success: false, error: "Forbidden: Super Administrator privileges required to change candidate account status." };
      }

      if (!["active", "suspended", "approved"].includes(newStatus)) {
        return { success: false, error: "Invalid status. Allowed values: active, suspended, approved." };
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(targetUserId)) {
        return { success: false, error: "Invalid user ID format." };
      }

      if (targetUserId === callerUser.id) {
        return { success: false, error: "Self-action prohibited: You cannot modify your own administrative account status." };
      }

      const candidate = await prisma.$queryRaw<Array<{ id: string; email: string; account_status: string }>>`
        SELECT id, email, account_status::text as account_status FROM public.users WHERE id = ${targetUserId}::uuid LIMIT 1
      `;
      if (!candidate || candidate.length === 0) {
        return { success: false, error: "Candidate not found." };
      }

      const beforeStatus = candidate[0].account_status;

      if (newStatus === "approved") {
        await prisma.$executeRaw`
          UPDATE public.users 
          SET account_status = 'approved'::public.account_status_enum,
              email_verified_at = COALESCE(email_verified_at, NOW()),
              updated_at = NOW()
          WHERE id = ${targetUserId}::uuid
        `;
      } else if (newStatus === "suspended") {
        await prisma.$executeRaw`
          UPDATE public.users 
          SET account_status = 'suspended'::public.account_status_enum,
              updated_at = NOW()
          WHERE id = ${targetUserId}::uuid
        `;
      } else {
        await prisma.$executeRaw`
          UPDATE public.users 
          SET account_status = 'active'::public.account_status_enum,
              updated_at = NOW()
          WHERE id = ${targetUserId}::uuid
        `;
      }

      // Record audit log
      try {
        await prisma.$executeRaw`
          INSERT INTO public.audit_logs (
            actor_user_id,
            actor_role,
            action,
            resource_type,
            resource_id,
            before_data,
            after_data,
            reason,
            created_at
          ) VALUES (
            ${callerUser.id}::uuid,
            'admin',
            ${'candidate_status_' + newStatus},
            'user',
            ${targetUserId}::uuid,
            ${JSON.stringify({ account_status: beforeStatus })}::jsonb,
            ${JSON.stringify({ account_status: newStatus })}::jsonb,
            ${reason || `Candidate status changed to ${newStatus}`},
            NOW()
          )
        `;
      } catch (auditErr: any) {
        logger.warn("[RankingsService.updateCandidateStatus] Failed to write audit log:", auditErr.message);
      }

      return {
        success: true,
        data: {
          userId: targetUserId,
          previousStatus: beforeStatus,
          newStatus,
        },
      };
    } catch (error: any) {
      logger.error("[RankingsService.updateCandidateStatus] Error:", error.message || error);
      return { success: false, error: error.message || "Failed to update candidate status." };
    }
  }

  /**
   * Export authentic rankings data to CSV format
   */
  static async exportRankingsCSV(
    params: {
      role?: "student" | "aspirant" | "expert";
      period?: "7d" | "30d" | "90d" | "all";
      search?: string;
      filters?: any;
      userIds?: string[];
    },
    callerUser?: { id?: string; role?: string; [key: string]: any }
  ) {
    try {
      if (!callerUser || callerUser.role !== "admin" || !callerUser.id) {
        return { success: false, error: "Unauthorized access: Administrative privileges required." };
      }

      const isSuperAdmin = await RankingsService.resolveIsSuperAdmin(callerUser);
      const role = params.role || "student";

      // Fetch rankings data using authentic getRankingsList engine
      const listResult = await RankingsService.getRankingsList(
        {
          role,
          search: params.search || "",
          page: 1,
          limit: 1000,
          sortBy: "rank",
          sortOrder: "ASC",
          period: params.period,
          filters: params.filters || {},
        },
        callerUser as { id: string; role?: string }
      );

      let rows = listResult.rows || [];

      // If specific selected userIds were requested, filter down to them
      if (Array.isArray(params.userIds) && params.userIds.length > 0) {
        const idSet = new Set(params.userIds);
        rows = rows.filter(r => idSet.has(r.id));
      }

      // Generate CSV columns according to role
      let csvHeaders: string[] = [];
      let csvRows: string[][] = [];

      const escapeCSV = (val: any) => {
        if (val === null || val === undefined) return '""';
        let str = String(val).replace(/"/g, '""');
        if (/^[=\+\-@]/.test(str)) {
          str = `'` + str;
        }
        return `"${str}"`;
      };

      if (role === "student") {
        csvHeaders = [
          "Rank",
          "Candidate Name",
          "Unique ID",
          "Email",
          "Account Status",
          "Class",
          "School Name",
          "Board",
          "Assignments Completed",
          "Attendance (%)",
          "Accuracy (%)",
          "Score",
          "State",
        ];
        csvRows = rows.map(r => [
          escapeCSV(r.rank),
          escapeCSV(r.name),
          escapeCSV(r.unique_id),
          escapeCSV(isSuperAdmin ? r.email : RankingsService.maskEmail(r.email)),
          escapeCSV(r.account_status || "active"),
          escapeCSV(r.class || "N/A"),
          escapeCSV(r.school_name || "N/A"),
          escapeCSV(r.board || "N/A"),
          escapeCSV(r.assignments || 0),
          escapeCSV(r.attendance || 0),
          escapeCSV(r.accuracy || "0.0"),
          escapeCSV(r.score || "0.0"),
          escapeCSV(r.state || "N/A"),
        ]);
      } else if (role === "aspirant") {
        csvHeaders = [
          "AIR Rank",
          "Candidate Name",
          "Unique ID",
          "Email",
          "Account Status",
          "Target Exam",
          "Exam Category",
          "Mocks Taken",
          "Accuracy (%)",
          "Percentile (%)",
          "Overall Score",
          "State",
        ];
        csvRows = rows.map(r => [
          escapeCSV(r.air || r.rank),
          escapeCSV(r.name),
          escapeCSV(r.unique_id),
          escapeCSV(isSuperAdmin ? r.email : RankingsService.maskEmail(r.email)),
          escapeCSV(r.account_status || "active"),
          escapeCSV(r.target_exam || "N/A"),
          escapeCSV(r.exam_category || "N/A"),
          escapeCSV(r.mocks || 0),
          escapeCSV(r.accuracy || "0.0"),
          escapeCSV(r.percentile || "0.0"),
          escapeCSV(r.score || "0.0"),
          escapeCSV(r.state || "N/A"),
        ]);
      } else {
        csvHeaders = [
          "Rank",
          "Expert Name",
          "Unique ID",
          "Email",
          "Account Status",
          "Subject",
          "Questions Created",
          "Approved Questions",
          "Approval Rating",
          "Contribution Score",
          "State",
        ];
        csvRows = rows.map(r => [
          escapeCSV(r.rank),
          escapeCSV(r.name),
          escapeCSV(r.unique_id),
          escapeCSV(isSuperAdmin ? r.email : RankingsService.maskEmail(r.email)),
          escapeCSV(r.account_status || "active"),
          escapeCSV(r.subject || "N/A"),
          escapeCSV(r.questions || 0),
          escapeCSV(r.approvals || 0),
          escapeCSV(r.rating || "N/A"),
          escapeCSV(r.score || "0.0"),
          escapeCSV(r.state || "N/A"),
        ]);
      }

      const csvContent = [csvHeaders.join(","), ...csvRows.map(r => r.join(","))].join("\r\n");

      return {
        success: true,
        data: {
          csv: csvContent,
          filename: `platform_rankings_${role}_${params.period || "30d"}_${new Date().toISOString().split("T")[0]}.csv`,
          rowCount: rows.length,
        },
      };
    } catch (error: any) {
      logger.error("[RankingsService.exportRankingsCSV] Error:", error.message || error);
      return { success: false, error: error.message || "Failed to generate CSV export." };
    }
  }

  }
