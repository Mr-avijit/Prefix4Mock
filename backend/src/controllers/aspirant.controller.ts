import { Response } from "express";
import { getAdminClient } from "../config/supabase";
import { SubscriptionService } from "../services/subscription.service";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class AspirantController {
  /**
   * GET /api/aspirant/dashboard/summary
   */
  static async getDashboardSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const adminClient = getAdminClient();

      let entitlement = null;
      try {
        entitlement = await SubscriptionService.getSubscriptionEntitlement(req.user.id);
      } catch (e: any) {
        logger.error("[AspirantController.getDashboardSummary] Entitlement error:", e.message);
      }

      // Fetch Aspirant Profile & Target Exam Info
      const { data: profile } = await adminClient
        .from("aspirant_profiles")
        .select(`
          target_year,
          preparation_level,
          target_exam_id,
          exams:exams(name, code)
        `)
        .eq("user_id", req.user.id)
        .maybeSingle();

      const targetExamName = (profile as any)?.exams?.name || "UPSC Civil Services";
      const targetYear = profile?.target_year || new Date().getFullYear() + 1;
      const examDate = new Date(`${targetYear}-06-01T00:00:00Z`);
      const daysRemaining = Math.max(0, Math.ceil((examDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));

      // Completed mocks
      const { count: completedCount } = await adminClient
        .from("test_sessions")
        .select("*", { count: "exact", head: true })
        .eq("user_id", req.user.id)
        .in("status", ["submitted", "force_submitted"]);

      // Average score & accuracy
      const { data: resultsData } = await adminClient
        .from("test_sessions")
        .select("id, score, accuracy, mocks(total_marks), test_results(percentage, accuracy)")
        .eq("user_id", req.user.id)
        .in("status", ["submitted", "force_submitted"]);

      let avgScore = 0;
      let avgAccuracy = 0;
      if (resultsData && resultsData.length > 0) {
        let sumPct = 0;
        let sumAcc = 0;
        resultsData.forEach((s: any) => {
          const tr = Array.isArray(s.test_results) ? s.test_results[0] : s.test_results;
          sumPct += Number(tr?.percentage || 0);
          sumAcc += Number(tr?.accuracy || s.accuracy || 0);
        });
        avgScore = Number((sumPct / resultsData.length).toFixed(1));
        avgAccuracy = Number((sumAcc / resultsData.length).toFixed(1));
      }

      // Study time
      const { data: sessionsTime } = await adminClient
        .from("test_sessions")
        .select("time_spent_seconds")
        .eq("user_id", req.user.id);

      let totalSeconds = 0;
      (sessionsTime || []).forEach((s) => {
        totalSeconds += s.time_spent_seconds || 0;
      });
      const hrs = (totalSeconds / 3600).toFixed(1);

      // Score progression
      const { data: recentAttempts } = await adminClient
        .from("test_sessions")
        .select(`
          id,
          submitted_at,
          mocks(title, mock_code),
          test_results(percentage)
        `)
        .eq("user_id", req.user.id)
        .in("status", ["submitted", "force_submitted"])
        .order("submitted_at", { ascending: true })
        .limit(6);

      const scoreProgression = (recentAttempts || []).map((att: any, idx: number) => {
        const mock = Array.isArray(att.mocks) ? att.mocks[0] : att.mocks;
        const res = Array.isArray(att.test_results) ? att.test_results[0] : att.test_results;
        return {
          label: mock?.mock_code || `Mock #${idx + 1}`,
          title: mock?.title || "Assessment",
          score: Math.round(Number(res?.percentage || 0)),
          date: att.submitted_at ? new Date(att.submitted_at).toLocaleDateString() : "",
        };
      });

      sendSuccess(res, {
        kpis: {
          daysRemaining,
          mocksCompleted: completedCount || 0,
          averageScore: avgScore,
          accuracy: avgAccuracy,
          studyHours: hrs,
        },
        targetExam: {
          name: targetExamName,
          year: targetYear,
          preparationLevel: profile?.preparation_level || "intermediate",
        },
        scoreProgression,
        entitlement: entitlement || { hasPremiumAccess: false, planName: "Free Tier" },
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
        .select("user_id, score, test_results(percentage)")
        .in("user_id", aspirantUserIds)
        .in("status", ["submitted", "force_submitted"]);

      const statsMap = new Map<string, { totalScore: number; attempts: number; totalPct: number }>();
      (sessions || []).forEach((s: any) => {
        const tr = Array.isArray(s.test_results) ? s.test_results[0] : s.test_results;
        const cur = statsMap.get(s.user_id) || { totalScore: 0, attempts: 0, totalPct: 0 };
        cur.totalScore += Number(s.score || 0);
        cur.totalPct += Number(tr?.percentage || 0);
        cur.attempts++;
        statsMap.set(s.user_id, cur);
      });

      const entries = (profiles || []).map((p: any) => {
        const stat = statsMap.get(p.user_id) || { totalScore: 0, attempts: 0, totalPct: 0 };
        const avgPct = stat.attempts > 0 ? Number((stat.totalPct / stat.attempts).toFixed(1)) : 0;
        return {
          userId: p.user_id,
          name: p.display_name || `${p.first_name || ""} ${p.last_name || ""}`.trim() || "Aspirant",
          avatarUrl: p.avatar_url,
          totalScore: stat.totalScore,
          attemptsCount: stat.attempts,
          averagePercentage: avgPct,
        };
      });

      entries.sort((a, b) => b.totalScore - a.totalScore || b.averagePercentage - a.averagePercentage);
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
      const limit = Math.min(25, Math.max(1, parseInt((req.query.limit as string) || "10", 10)));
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
          mocks(title, mock_code, total_marks, duration_seconds),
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

      sendSuccess(res, {
        sessions: sessions || [],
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
