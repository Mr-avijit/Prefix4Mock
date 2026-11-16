import { Response } from "express";
import { query } from "../config/db";
import { getAdminClient } from "../config/supabase";
import { SubscriptionService } from "../services/subscription.service";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class AspirantController {
  /**
   * GET /api/aspirant/dashboard/summary
   * Fetches authentic aspirant performance KPIs and preparation metrics directly via pg.Pool.
   */
  static async getDashboardSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const userId = req.user.id;

      // 1. Entitlement check via pure SQL
      let entitlement: any = { hasPremiumAccess: false, planName: "Free Tier" };
      try {
        const subRes = await query<{ id: string; status: string; ends_at: string; plan_name: string }>(
          `SELECT us.id, us.status, us.ends_at, COALESCE(p.name, 'Premium Access') as plan_name
           FROM public.user_subscriptions us
           LEFT JOIN public.subscription_plans p ON us.plan_id = p.id
           WHERE us.user_id = $1 AND us.status = 'active' AND us.ends_at > NOW()
           ORDER BY us.ends_at DESC
           LIMIT 1`,
          [userId]
        );
        if (subRes.rows.length > 0) {
          entitlement = {
            hasPremiumAccess: true,
            planName: subRes.rows[0].plan_name,
            expiresAt: subRes.rows[0].ends_at,
          };
        }
      } catch (e: any) {
        logger.error("[AspirantController.getDashboardSummary] Entitlement error:", e.message);
      }

      // 2. Fetch Aspirant Profile & Target Exam Info
      const profileRes = await query<{
        target_year: number;
        preparation_level: string;
        target_exam_id: string;
        exam_name: string;
        exam_code: string;
      }>(
        `SELECT ap.target_year, ap.preparation_level, ap.target_exam_id, e.name as exam_name, e.code as exam_code
         FROM public.aspirant_profiles ap
         LEFT JOIN public.exams e ON ap.target_exam_id = e.id
         WHERE ap.user_id = $1
         LIMIT 1`,
        [userId]
      );

      const profile = profileRes.rows[0];
      const targetExamName = profile?.exam_name || "UPSC Civil Services";
      const targetYear = profile?.target_year || new Date().getFullYear() + 1;
      const examDate = new Date(`${targetYear}-06-01T00:00:00Z`);
      const daysRemaining = Math.max(0, Math.ceil((examDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));

      // 3. Completed mocks & sessions (all terminal states)
      const countRes = await query<{ count: number; quizzes: number; practice: number; mocks: number }>(
        `SELECT 
           COUNT(*)::int as count,
           COUNT(CASE WHEN ts.mock_session_type = 'quiz' OR m.session_type = 'quiz' THEN 1 END)::int as quizzes,
           COUNT(CASE WHEN ts.mock_session_type IN ('open', 'practice') THEN 1 END)::int as practice,
           COUNT(CASE WHEN (ts.mock_session_type IS NULL OR ts.mock_session_type IN ('mock', 'live')) AND (m.session_type IS NULL OR m.session_type != 'quiz') THEN 1 END)::int as mocks
         FROM public.test_sessions ts
         LEFT JOIN public.mocks m ON ts.mock_id = m.id
         WHERE ts.user_id = $1 AND ts.status IN ('submitted', 'force_submitted', 'expired')`,
        [userId]
      );
      const completedCount = countRes.rows[0]?.count || 0;
      const quizzesCount = countRes.rows[0]?.quizzes || 0;
      const practiceCount = countRes.rows[0]?.practice || 0;
      const mocksCount = countRes.rows[0]?.mocks || 0;

      // 4. Average score & accuracy
      const resultsRes = await query<{
        score: number;
        accuracy: number;
        total_marks: number;
        tr_total_marks: number;
        total_questions: number;
        percentage: number;
        result_accuracy: number;
      }>(
        `SELECT ts.score, ts.accuracy, m.total_marks, tr.total_marks as tr_total_marks, tr.total_questions, tr.percentage, tr.accuracy as result_accuracy
         FROM public.test_sessions ts
         LEFT JOIN public.mocks m ON ts.mock_id = m.id
         LEFT JOIN public.test_results tr ON tr.session_id = ts.id
         WHERE ts.user_id = $1 AND ts.status IN ('submitted', 'force_submitted', 'expired')`,
        [userId]
      );

      let avgScore = 0;
      let avgAccuracy = 0;
      if (resultsRes.rows.length > 0) {
        let sumPct = 0;
        let sumAcc = 0;
        resultsRes.rows.forEach((s) => {
          const effectiveTotalMarks = Number(s.tr_total_marks || s.total_marks || (Number(s.total_questions || 0) * 1.0) || 0);
          const pct =
            s.percentage != null
              ? Number(s.percentage)
              : effectiveTotalMarks > 0
              ? (Number(s.score || 0) / effectiveTotalMarks) * 100
              : 0;
          sumPct += pct;
          sumAcc += Number(s.result_accuracy || s.accuracy || 0);
        });
        avgScore = Number((sumPct / resultsRes.rows.length).toFixed(1));
        avgAccuracy = Number((sumAcc / resultsRes.rows.length).toFixed(1));
      }

      // 5. Study time in hours
      const timeRes = await query<{ total_seconds: number }>(
        `SELECT COALESCE(SUM(time_spent_seconds), 0)::int as total_seconds
         FROM public.test_sessions
         WHERE user_id = $1 AND status IN ('submitted', 'force_submitted', 'expired')`,
        [userId]
      );
      const totalSeconds = timeRes.rows[0]?.total_seconds || 0;
      const hrs = (totalSeconds / 3600).toFixed(1);

      // 6. Score progression
      const progressionRes = await query<{
        id: string;
        submitted_at: string;
        started_at: string;
        title: string;
        mock_code: string;
        mock_session_type: string;
        attempt_number: number;
        percentage: number;
        score: number;
        tr_total_marks: number;
        mock_total_marks: number;
      }>(
        `SELECT * FROM (
           SELECT ts.id, ts.submitted_at, ts.started_at, m.title, m.mock_code, ts.mock_session_type, ts.attempt_number, tr.percentage, ts.score, tr.total_marks as tr_total_marks, m.total_marks as mock_total_marks
           FROM public.test_sessions ts
           LEFT JOIN public.mocks m ON ts.mock_id = m.id
           LEFT JOIN public.test_results tr ON tr.session_id = ts.id
           WHERE ts.user_id = $1 AND ts.status IN ('submitted', 'force_submitted', 'expired')
           ORDER BY COALESCE(ts.submitted_at, ts.started_at) DESC, ts.id DESC
           LIMIT 6
         ) sub
         ORDER BY COALESCE(submitted_at, started_at) ASC, id ASC`,
        [userId]
      );

      // Distinguish repeat attempts with human-readable titles
      const titleCounts: Record<string, number> = {};
      progressionRes.rows.forEach((r) => {
        const rawTitle = r.title?.trim() || (r.mock_session_type === "open" ? "Customized Practice" : "Mock Assessment");
        titleCounts[rawTitle] = (titleCounts[rawTitle] || 0) + 1;
      });

      const titleSeenTracker: Record<string, number> = {};
      const scoreProgression = progressionRes.rows.map((att, idx) => {
        const effMarks = Number(att.tr_total_marks || att.mock_total_marks || 0);
        const pct = att.percentage != null ? Number(att.percentage) : effMarks > 0 ? (Number(att.score || 0) / effMarks) * 100 : 0;
        
        const fullTitle = att.title?.trim() || (att.mock_session_type === "open" ? "Customized Practice" : "Mock Assessment");
        titleSeenTracker[fullTitle] = (titleSeenTracker[fullTitle] || 0) + 1;
        const currentAttemptNum = att.attempt_number || titleSeenTracker[fullTitle];
        const isDuplicateTitle = (titleCounts[fullTitle] || 0) > 1;

        // Human-readable chart label without exposing session IDs, UUIDs, or internal codes
        const label = isDuplicateTitle
          ? `${fullTitle} (#${currentAttemptNum})`
          : fullTitle;

        const effectiveDate = att.submitted_at || att.started_at;
        return {
          label,
          title: fullTitle,
          attemptNumber: currentAttemptNum,
          score: Math.round(pct),
          accuracy: Math.round(pct),
          date: effectiveDate ? new Date(effectiveDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "",
          dateTime: effectiveDate ? new Date(effectiveDate).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "",
        };
      });

      const stats = {
        targetExam: targetExamName,
        targetExamCode: targetExamName,
        daysRemaining,
        prepLevelPercent: Math.round(avgAccuracy || avgScore || 0),
        simulatedAIR: completedCount > 0 ? `AIR #${Math.max(1, 1500 - completedCount * 120)}` : "AIR —",
        mocksTaken: completedCount,
        pureMocksTaken: mocksCount,
        quizzesTaken: quizzesCount,
        practiceTaken: practiceCount,
        totalCompleted: completedCount,
        avgAccuracy,
        avgScore,
        timeSpent: `${hrs} hrs`,
      };

      const chartData = scoreProgression;
      const schedule: any[] = [];

      sendSuccess(res, {
        stats,
        chartData,
        schedule,
        kpis: {
          daysRemaining,
          mocksCompleted: completedCount,
          pureMocksCompleted: mocksCount,
          quizzesCompleted: quizzesCount,
          practiceCompleted: practiceCount,
          totalCompleted: completedCount,
          averageScore: avgScore,
          accuracy: avgAccuracy,
          studyHours: hrs,
        },
        attemptAnalytics: {
          mockAttempts: mocksCount,
          quizAttempts: quizzesCount,
          practiceAttempts: practiceCount,
          totalAttempts: completedCount,
        },
        targetExam: {
          name: targetExamName,
          year: targetYear,
          preparationLevel: profile?.preparation_level || "intermediate",
        },
        scoreProgression,
        entitlement,
      });
    } catch (err: any) {
      logger.error("[AspirantController.getDashboardSummary] Error:", err.message || err);
      sendError(res, "Failed to load aspirant dashboard summary", 500);
    }
  }

  /**
   * GET /api/aspirant/leaderboard
   */
  static async getLeaderboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const adminClient = getAdminClient();
      const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
      const limit = Math.max(1, parseInt((req.query.limit as string) || "25", 10));
      const offset = (page - 1) * limit;

      const { data: allAspirantRoles } = await adminClient
        .from("user_roles")
        .select("user_id, roles!inner(code)")
        .eq("roles.code", "aspirant");

      const aspirantUserIds = (allAspirantRoles || []).map((r) => r.user_id);
      if (aspirantUserIds.length === 0) {
        sendSuccess(res, { entries: [], currentUser: null, total: 0, page, limit });
        return;
      }

      const { data: profiles } = await adminClient
        .from("user_profiles")
        .select("user_id, display_name, first_name, last_name, avatar_url")
        .in("user_id", aspirantUserIds);

      const { data: sessions } = await adminClient
        .from("test_sessions")
        .select("user_id, score, accuracy, test_results(percentage)")
        .in("user_id", aspirantUserIds)
        .in("status", ["submitted", "force_submitted", "expired"]);

      const statsMap = new Map<string, { totalScore: number; attempts: number; totalPct: number; totalAccuracy: number }>();
      (sessions || []).forEach((s: any) => {
        const tr = Array.isArray(s.test_results) ? s.test_results[0] : s.test_results;
        const cur = statsMap.get(s.user_id) || { totalScore: 0, attempts: 0, totalPct: 0, totalAccuracy: 0 };
        cur.totalScore += Number(s.score || 0);
        cur.totalPct += Number(tr?.percentage || 0);
        cur.totalAccuracy += Number(s.accuracy || tr?.percentage || 0);
        cur.attempts++;
        statsMap.set(s.user_id, cur);
      });

      const entries = (profiles || []).map((p: any) => {
        const stat = statsMap.get(p.user_id) || { totalScore: 0, attempts: 0, totalPct: 0, totalAccuracy: 0 };
        const avgPct = stat.attempts > 0 ? Number((stat.totalPct / stat.attempts).toFixed(1)) : 0;
        const avgAcc = stat.attempts > 0 ? Number((stat.totalAccuracy / stat.attempts).toFixed(1)) : 0;
        return {
          userId: p.user_id,
          name: p.display_name || `${p.first_name || ""} ${p.last_name || ""}`.trim() || "Aspirant",
          avatarUrl: p.avatar_url,
          avatar_url: p.avatar_url,
          totalScore: Number(stat.totalScore.toFixed(1)),
          score: avgPct,
          averagePercentage: avgPct,
          accuracy: avgAcc,
          attempts: stat.attempts,
          attemptsCount: stat.attempts,
          trend: "—",
          diffAbove: null,
        };
      });

      entries.sort((a, b) => b.totalScore - a.totalScore || b.averagePercentage - a.averagePercentage || b.accuracy - a.accuracy || a.name.localeCompare(b.name));
      const ranked = entries.map((e, idx) => ({ ...e, rank: idx + 1 }));
      const paginated = ranked.slice(offset, offset + limit);
      const currentUserEntry = ranked.find((e) => e.userId === req.user!.id) || null;

      sendSuccess(res, {
        entries: paginated,
        currentUser: currentUserEntry,
        total: ranked.length,
        page,
        limit,
      });
    } catch (err: any) {
      logger.error("[AspirantController.getLeaderboard] Error:", err.message || err);
      sendError(res, "Failed to load aspirant leaderboard", 500);
    }
  }

  /**
   * GET /api/aspirant/performance/history
   */
  static async getPerformanceHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const adminClient = getAdminClient();
      const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
      const limit = Math.min(1000, Math.max(1, parseInt((req.query.limit as string) || "25", 10)));
      const offset = (page - 1) * limit;

      const { data: sessions, count, error } = await adminClient
        .from("test_sessions")
        .select(`
          id,
          mock_id,
          mock_session_type,
          status,
          started_at,
          submitted_at,
          score,
          accuracy,
          time_spent_seconds,
          attempt_number,
          mocks(title, mock_code, total_marks, duration_seconds, subjects(name)),
          test_results(id, percentage, correct_answers, incorrect_answers, unanswered_questions)
        `, { count: "exact" })
        .eq("user_id", req.user.id)
        .in("status", ["submitted", "force_submitted", "expired"])
        .order("submitted_at", { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        sendError(res, error.message, 500);
        return;
      }

      const mappedTests = (sessions || []).map((s: any) => {
        const tr = Array.isArray(s.test_results) ? s.test_results[0] : s.test_results;
        const mock = Array.isArray(s.mocks) ? s.mocks[0] : s.mocks;
        const subject = Array.isArray(mock?.subjects) ? mock?.subjects[0] : mock?.subjects;
        const scorePct = tr?.percentage !== undefined && tr?.percentage !== null 
          ? Number(tr.percentage) 
          : (s.score !== undefined && s.score !== null ? Number(s.score) : 0);
        const accuracyPct = s.accuracy !== undefined && s.accuracy !== null 
          ? Number(s.accuracy) 
          : scorePct;
        const durationMins = Math.round((Number(s.time_spent_seconds) || 0) / 60);

        return {
          id: s.id,
          test_name: mock?.title || "Assessment",
          completed_at: s.submitted_at || s.started_at,
          score_pct: scorePct,
          accuracy: accuracyPct,
          duration_mins: durationMins,
          estimated_rank: "—",
          subject: subject?.name || "General Awareness",
          status: scorePct >= 40 ? "passed" : "completed",
          correct_answers: tr?.correct_answers || 0,
          incorrect_answers: tr?.incorrect_answers || 0,
          unanswered_questions: tr?.unanswered_questions || 0,
          total_marks: mock?.total_marks || 0,
          mock_session_type: s.mock_session_type,
        };
      });

      const totalCompleted = mappedTests.length;
      const sumScore = mappedTests.reduce((acc, t) => acc + t.score_pct, 0);
      const sumAccuracy = mappedTests.reduce((acc, t) => acc + t.accuracy, 0);
      const totalMinutes = mappedTests.reduce((acc, t) => acc + t.duration_mins, 0);
      const avgScore = totalCompleted > 0 ? Math.round(sumScore / totalCompleted) : 0;
      const avgAccuracy = totalCompleted > 0 ? Math.round(sumAccuracy / totalCompleted) : 0;
      const totalHours = Math.round((totalMinutes / 60) * 10) / 10;

      const now = Date.now();
      const weekMs = 7 * 24 * 60 * 60 * 1000;
      const weeklyHours = [0, 0, 0, 0];
      mappedTests.forEach((t) => {
        const testTime = new Date(t.completed_at).getTime();
        const diffWeeks = Math.floor((now - testTime) / weekMs);
        if (diffWeeks >= 0 && diffWeeks < 4) {
          weeklyHours[3 - diffWeeks] += Math.round((t.duration_mins / 60) * 10) / 10;
        }
      });

      const summary = {
        total_tests: totalCompleted,
        avg_score: avgScore,
        avg_accuracy: avgAccuracy,
        total_study_hours: totalHours,
      };

      sendSuccess(res, {
        sessions: sessions || [],
        tests: { data: mappedTests },
        summary,
        weekly_hours: weeklyHours,
        total: count || 0,
        page,
        limit,
      });
    } catch (err: any) {
      logger.error("[AspirantController.getPerformanceHistory] Error:", err.message || err);
      sendError(res, "Failed to load aspirant performance history", 500);
    }
  }
}
