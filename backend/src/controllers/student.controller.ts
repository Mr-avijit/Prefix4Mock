import { Response } from "express";
import { query } from "../config/db";
import { getAdminClient } from "../config/supabase";
import { SubscriptionService } from "../services/subscription.service";
import { QuizKeyService } from "../services/quiz-key.service";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class StudentController {
  /**
   * Helper to calculate active streak days from test_sessions via pg.Pool
   */
  private static async getStreakDays(userId: string): Promise<number> {
    try {
      const res = await query<{ sub_date: string }>(
        `SELECT DISTINCT to_char(submitted_at, 'YYYY-MM-DD') as sub_date
         FROM public.test_sessions
         WHERE user_id = $1
           AND status IN ('submitted', 'force_submitted')
           AND submitted_at IS NOT NULL
         ORDER BY sub_date DESC`,
        [userId]
      );

      if (res.rows.length === 0) return 0;

      const uniqueDates = res.rows.map((r) => r.sub_date);
      let streak = 0;
      let checkDate = new Date();

      for (let i = 0; i < uniqueDates.length; i++) {
        const expectedDateStr = checkDate.toISOString().split("T")[0];
        if (uniqueDates.includes(expectedDateStr)) {
          streak++;
          checkDate.setDate(checkDate.getDate() - 1);
        } else if (i === 0) {
          checkDate.setDate(checkDate.getDate() - 1);
          const yesterdayStr = checkDate.toISOString().split("T")[0];
          if (uniqueDates.includes(yesterdayStr)) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
          } else {
            break;
          }
        } else {
          break;
        }
      }
      return streak;
    } catch {
      return 0;
    }
  }

  /**
   * GET /api/student/dashboard/summary
   * Fetches authentic student performance KPIs and data directly via pg.Pool.
   */
  static async getDashboardSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const userId = req.user.id;

      // 1. Subscription entitlement check via pure SQL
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
        logger.error("[StudentController.getDashboardSummary] Entitlement error:", e.message);
      }

      // 2. Completed mocks count
      const countRes = await query<{ count: number }>(
        `SELECT count(*)::int as count 
         FROM public.test_sessions 
         WHERE user_id = $1 AND status IN ('submitted', 'force_submitted')`,
        [userId]
      );
      const completedCount = countRes.rows[0]?.count || 0;

      // 3. Average score & correct answers
      const resultsRes = await query<{
        score: number;
        total_marks: number;
        percentage: number;
        correct_answers: number;
      }>(
        `SELECT ts.score, m.total_marks, tr.percentage, tr.correct_answers
         FROM public.test_sessions ts
         LEFT JOIN public.mocks m ON ts.mock_id = m.id
         LEFT JOIN public.test_results tr ON tr.session_id = ts.id
         WHERE ts.user_id = $1 AND ts.status IN ('submitted', 'force_submitted')`,
        [userId]
      );

      let avgScore = 0;
      let totalCorrectAnswers = 0;
      let validResultsCount = 0;

      if (resultsRes.rows.length > 0) {
        let sumPercentage = 0;
        resultsRes.rows.forEach((r) => {
          const pct =
            r.percentage != null
              ? Number(r.percentage)
              : r.total_marks
              ? (Number(r.score || 0) / Number(r.total_marks)) * 100
              : 0;
          sumPercentage += pct;
          totalCorrectAnswers += Number(r.correct_answers || 0);
          validResultsCount++;
        });
        if (validResultsCount > 0) {
          avgScore = Number((sumPercentage / validResultsCount).toFixed(1));
        }
      }

      // 4. Total study time in seconds
      const timeRes = await query<{ total_seconds: number }>(
        `SELECT COALESCE(SUM(time_spent_seconds), 0)::int as total_seconds
         FROM public.test_sessions
         WHERE user_id = $1`,
        [userId]
      );
      const totalSeconds = timeRes.rows[0]?.total_seconds || 0;
      const hrs = (totalSeconds / 3600).toFixed(1);
      const xpPoints = totalCorrectAnswers * 10 + completedCount * 50;
      const streakDays = await StudentController.getStreakDays(userId);

      // 5. Score progression (last 6 completed)
      const progressionRes = await query<{
        id: string;
        submitted_at: string;
        title: string;
        mock_code: string;
        percentage: number;
      }>(
        `SELECT ts.id, ts.submitted_at, m.title, m.mock_code, tr.percentage
         FROM public.test_sessions ts
         LEFT JOIN public.mocks m ON ts.mock_id = m.id
         LEFT JOIN public.test_results tr ON tr.session_id = ts.id
         WHERE ts.user_id = $1 AND ts.status IN ('submitted', 'force_submitted')
         ORDER BY ts.submitted_at ASC
         LIMIT 6`,
        [userId]
      );

      const scoreProgression = progressionRes.rows.map((att, idx) => ({
        label: att.mock_code || `Mock #${idx + 1}`,
        title: att.title || "Mock Assessment",
        score: Math.round(Number(att.percentage || 0)),
        date: att.submitted_at ? new Date(att.submitted_at).toLocaleDateString() : "",
      }));

      // 6. Weak areas breakdown (from subject performance if table exists, safe fallback)
      let weakAreas: any[] = [];
      try {
        const weakRes = await query<{ subject_name: string; accuracy_percentage: number; questions_attempted: number }>(
          `SELECT subject_name, accuracy_percentage, questions_attempted
           FROM public.user_subject_performance
           WHERE user_id = $1
           ORDER BY accuracy_percentage ASC
           LIMIT 5`,
          [userId]
        );
        weakAreas = weakRes.rows.map((s) => ({
          subject: s.subject_name,
          accuracy: Math.round(Number(s.accuracy_percentage || 0)),
          attempted: s.questions_attempted,
        }));
      } catch (_) {
        weakAreas = [];
      }

      // 7. Active / upcoming live mocks
      const upcomingRes = await query<{
        id: string;
        title: string;
        mock_code: string;
        duration_seconds: number;
        total_marks: number;
        status: string;
        created_at: string;
      }>(
        `SELECT id, title, mock_code, duration_seconds, total_marks, status, created_at
         FROM public.mocks
         WHERE status = 'live' AND (target_role IS NULL OR target_role IN ('student', 'all'))
         ORDER BY created_at DESC
         LIMIT 4`
      );

      const stats = {
        mocksTaken: completedCount,
        avgScore,
        timeSpent: `${hrs} hrs`,
        xpPoints,
        streakDays,
        targetScore: 85,
      };

      const chartData = scoreProgression;
      const schedule = upcomingRes.rows.map((m) => ({
        id: m.id,
        title: m.title,
        dateText: m.created_at ? new Date(m.created_at).toLocaleDateString() : "Upcoming",
      }));

      sendSuccess(res, {
        stats,
        chartData,
        schedule,
        kpis: {
          mocksCompleted: completedCount,
          averageScore: avgScore,
          studyHours: hrs,
          xpPoints,
          streakDays,
        },
        scoreProgression,
        weakAreas,
        upcomingMocks: upcomingRes.rows,
        entitlement,
      });
    } catch (err: any) {
      logger.error("[getDashboardSummary] Error:", err.message || err);
      sendError(res, "Failed to load dashboard summary", 500);
    }
  }

  /**
   * GET /api/student/leaderboard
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

      const { data: allStudentRoles, error: rolesErr } = await adminClient
        .from("user_roles")
        .select("user_id, roles!inner(code)")
        .eq("roles.code", "student");

      if (rolesErr || !allStudentRoles) {
        sendError(res, "Failed to load student roles", 500);
        return;
      }

      const studentUserIds = allStudentRoles.map((r) => r.user_id);
      if (studentUserIds.length === 0) {
        sendSuccess(res, { entries: [], currentUser: null, total: 0, page, limit });
        return;
      }

      const { data: profiles } = await adminClient
        .from("user_profiles")
        .select("user_id, display_name, first_name, last_name, avatar_url")
        .in("user_id", studentUserIds);

      const { data: sessions } = await adminClient
        .from("test_sessions")
        .select("user_id, score, accuracy, test_results(percentage, correct_answers)")
        .in("user_id", studentUserIds)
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
          name: p.display_name || `${p.first_name || ""} ${p.last_name || ""}`.trim() || "Student",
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
      logger.error("[getLeaderboard] Error:", err.message || err);
      sendError(res, "Failed to load leaderboard", 500);
    }
  }

  /**
   * GET /api/student/performance/history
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
      logger.error("[getPerformanceHistory] Error:", err.message || err);
      sendError(res, "Failed to load performance history", 500);
    }
  }

  /**
   * GET /api/student/mocks/available
   * Supports ?session_type=mock|quiz|all & ?status=live|scheduled|all
   */
  static async getAvailableMocks(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const adminClient = getAdminClient();
      const userRole = (req.user.role || "student").toLowerCase();
      const { session_type, status } = req.query;

      let query = adminClient
        .from("mocks")
        .select(`
          id, mock_code, title, description, session_type, status,
          duration_seconds, est_duration_mins, total_marks, negative_marks,
          target_role, difficulty_level, scheduled_at, starts_at, ends_at,
          visibility, instructions, venue,
          classes:class_id(id, name),
          subjects:subject_id(id, name)
        `);

      const allowedPublicStatuses = ["live", "scheduled", "completed"];
      if (status && status !== "all") {
        if (!allowedPublicStatuses.includes(String(status))) {
          sendSuccess(res, { mocks: [] });
          return;
        }
        query = query.eq("status", status);
      } else {
        query = query.in("status", ["live", "scheduled"]);
      }

      if (userRole !== "admin") {
        query = query.neq("visibility", "private");
      }

      if (session_type && session_type !== "all") {
        query = query.eq("session_type", session_type);
      }

      query = query.in("target_role", [userRole, "all"]).order("created_at", { ascending: false });

      const { data: mocks, error } = await query;

      if (error) {
        sendError(res, error.message, 500);
        return;
      }

      // Fetch user's registered sessions
      const mockIds = (mocks || []).map((m: any) => m.id);
      let registeredMockIds = new Set<string>();
      if (mockIds.length > 0) {
        const { data: registrations } = await adminClient
          .from("session_registrations")
          .select("mock_id")
          .eq("user_id", req.user.id)
          .in("mock_id", mockIds);

        if (registrations) {
          registeredMockIds = new Set(registrations.map((r: any) => r.mock_id));
        }
      }

      // Check existing active test sessions
      const activeSessionMap: Record<string, string> = {};
      if (mockIds.length > 0) {
        const { data: activeSessions } = await adminClient
          .from("test_sessions")
          .select("id, mock_id")
          .eq("user_id", req.user.id)
          .in("mock_id", mockIds)
          .in("status", ["created", "active", "paused"]);

        if (activeSessions) {
          activeSessions.forEach((s: any) => {
            activeSessionMap[s.mock_id] = s.id;
          });
        }
      }

      const enhancedMocks = (mocks || []).map((m: any) => ({
        ...m,
        is_registered: registeredMockIds.has(m.id),
        active_session_id: activeSessionMap[m.id] || null,
        requires_entry_key: m.session_type === "quiz",
      }));

      sendSuccess(res, { mocks: enhancedMocks });
    } catch (err: any) {
      logger.error("[getAvailableMocks] Error:", err.message || err);
      sendError(res, "Failed to load available mocks", 500);
    }
  }

  /**
   * GET /api/student/mocks/:mockId/details
   * Returns pre-exam session metadata, rules, registration status
   */
  static async getSessionDetailsBeforeStart(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { mockId } = req.params;
      const adminClient = getAdminClient();
      const userRole = (req.user.role || "student").toLowerCase();

      const { data: mock, error } = await adminClient
        .from("mocks")
        .select(`
          id, mock_code, title, description, session_type, status,
          duration_seconds, est_duration_mins, total_marks, negative_marks,
          target_role, difficulty_level, scheduled_at, starts_at, ends_at,
          visibility, instructions, venue,
          classes:class_id(id, name),
          subjects:subject_id(id, name)
        `)
        .eq("id", mockId)
        .maybeSingle();

      if (error || !mock) {
        sendError(res, "Session not found", 404);
        return;
      }

      if (userRole !== "admin" && ["draft", "pending_review", "rejected", "archived"].includes(mock.status)) {
        sendError(res, "Session not found", 404);
        return;
      }

      if (mock.target_role !== userRole && mock.target_role !== "all") {
        sendError(res, "Unauthorized to access this session", 403);
        return;
      }

      // Check registration status
      const { data: registration } = await adminClient
        .from("session_registrations")
        .select("id, registered_at, status")
        .eq("mock_id", mockId)
        .eq("user_id", req.user.id)
        .maybeSingle();

      // Check existing active session
      const { data: existingSession } = await adminClient
        .from("test_sessions")
        .select("id, status, started_at")
        .eq("mock_id", mockId)
        .eq("user_id", req.user.id)
        .in("status", ["created", "active", "paused"])
        .maybeSingle();

      // Count questions
      const { count: questionCount } = await adminClient
        .from("mock_questions")
        .select("question_id", { count: "exact", head: true })
        .eq("mock_id", mockId);

      sendSuccess(res, {
        session: {
          ...mock,
          is_registered: !!registration,
          registration_status: registration?.status || null,
          active_session_id: existingSession?.id || null,
          requires_entry_key: mock.session_type === "quiz",
          question_count: questionCount || 0,
        },
      });
    } catch (err: any) {
      logger.error("[getSessionDetailsBeforeStart] Error:", err.message || err);
      sendError(res, "Failed to load session details", 500);
    }
  }

  /**
   * POST /api/student/mocks/:mockId/register
   * Pre-registers a participant for an upcoming or live session
   */
  static async registerForSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { mockId } = req.params;
      const adminClient = getAdminClient();
      const userRole = (req.user.role || "student").toLowerCase();

      const { data: mock, error } = await adminClient
        .from("mocks")
        .select("id, status, target_role, session_type")
        .eq("id", mockId)
        .maybeSingle();

      if (error || !mock) {
        sendError(res, "Session not found", 404);
        return;
      }

      if (userRole !== "admin" && ["draft", "pending_review", "rejected", "archived"].includes(mock.status)) {
        sendError(res, "Session not found", 404);
        return;
      }

      if (mock.target_role !== userRole && mock.target_role !== "all") {
        sendError(res, "You are not eligible for this session category", 403);
        return;
      }

      if (!["scheduled", "live"].includes(mock.status)) {
        sendError(res, "Registration is not available for this session status", 400);
        return;
      }

      const { data: reg, error: regErr } = await adminClient
        .from("session_registrations")
        .upsert(
          {
            mock_id: mockId,
            user_id: req.user.id,
            status: "registered",
            registered_at: new Date().toISOString(),
          },
          { onConflict: "mock_id,user_id" }
        )
        .select()
        .single();

      if (regErr) {
        sendError(res, "Failed to register for session", 500);
        return;
      }

      sendSuccess(res, { registration: reg }, "Successfully registered for session");
    } catch (err: any) {
      logger.error("[registerForSession] Error:", err.message || err);
      sendError(res, "Failed to register for session", 500);
    }
  }

  /**
   * POST /api/student/mocks/start
   * Atomically verifies Quiz Entry Key (if Quiz), enforces rate-limiting, and creates test session
   */
  static async startMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { mockId, entryKey } = req.body;
      if (!mockId) {
        sendError(res, "Missing mockId parameter", 400);
        return;
      }

      const adminClient = getAdminClient();
      const userRole = (req.user.role || "student").toLowerCase();
      const clientIp = (req.ip || req.headers?.["x-forwarded-for"]?.toString() || "127.0.0.1").split(",")[0].trim();

      // 1. Fetch Mock session
      const { data: mock, error: mockErr } = await adminClient
        .from("mocks")
        .select("id, status, target_role, duration_seconds, session_type, visibility, starts_at")
        .eq("id", mockId)
        .maybeSingle();

      if (mockErr || !mock) {
        sendError(res, "Session not found", 404);
        return;
      }

      // Check scheduled session start window
      if (mock.status === "scheduled") {
        if (mock.starts_at && new Date(mock.starts_at).getTime() > Date.now()) {
          sendError(res, `This session is scheduled to start at ${new Date(mock.starts_at).toLocaleString()}`, 400);
          return;
        }
        // If scheduled start time has passed, transition to live
        await adminClient.from("mocks").update({ status: "live" }).eq("id", mockId);
        mock.status = "live";
      }

      if (mock.status !== "live") {
        sendError(res, "Selected session is not currently live or active", 400);
        return;
      }
      if (mock.target_role !== userRole && mock.target_role !== "all") {
        sendError(res, "Unauthorized to access this session category", 403);
        return;
      }

      // Check registration for Mock sessions (Quiz verifies key below)
      if (mock.session_type === "mock") {
        const { data: registration } = await adminClient
          .from("session_registrations")
          .select("id")
          .eq("mock_id", mockId)
          .eq("user_id", req.user.id)
          .maybeSingle();

        if (!registration) {
          sendError(res, "Registration is required before starting this Mock session. Please register first.", 403);
          return;
        }
      }

      // 2. Quiz Session: Mandatory Entry Key Verification & Distributed Rate Limiting
      if (mock.session_type === "quiz") {
        if (!entryKey || typeof entryKey !== "string" || entryKey.trim().length === 0) {
          sendError(res, "Entry Key is required to participate in this Quiz session.", 400);
          return;
        }

        const verifyResult = await QuizKeyService.verifyKey(mockId, entryKey, req.user.id, clientIp);
        if (verifyResult.locked) {
          res.status(429).json({
            success: false,
            error: verifyResult.error,
            locked: true,
            lockedUntil: verifyResult.lockedUntil,
          });
          return;
        }
        if (!verifyResult.valid) {
          res.status(403).json({
            success: false,
            error: verifyResult.error,
            attemptsRemaining: verifyResult.attemptsRemaining,
          });
          return;
        }

        // Auto-register upon successful key verification
        try {
          await adminClient.from("session_registrations").upsert(
            {
              mock_id: mockId,
              user_id: req.user.id,
              status: "registered",
              registered_at: new Date().toISOString(),
            },
            { onConflict: "mock_id,user_id" }
          );
        } catch (regErr) {
          logger.warn("[startMock] Auto-registration error:", regErr);
        }
      }

      // 3. Subscription check: Only required for private / premium sessions
      if (mock.visibility === "private") {
        let entitlement = null;
        try {
          entitlement = await SubscriptionService.getSubscriptionEntitlement(req.user.id);
        } catch (e: any) {
          logger.error("[startMock] Entitlement check failed:", e.message);
        }
        if (!entitlement || !entitlement.hasPremiumAccess) {
          sendError(res, "You must have an active subscription or free trial to attempt mock exams.", 402);
          return;
        }
      }

      // 4. Check duplicate ongoing session
      const { data: existingSession } = await adminClient
        .from("test_sessions")
        .select("id, status")
        .eq("user_id", req.user.id)
        .eq("mock_id", mockId)
        .in("status", ["created", "active", "paused"])
        .maybeSingle();

      if (existingSession) {
        res.status(409).json({
          success: false,
          sessionId: existingSession.id,
          status: "conflict",
          message: "An active session already exists for this mock.",
        });
        return;
      }

      // 5. Prior attempts count
      const { count: priorAttemptsCount } = await adminClient
        .from("test_sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", req.user.id)
        .eq("mock_id", mockId)
        .in("status", ["submitted", "expired", "abandoned", "force_submitted"]);

      const nextAttemptNumber = (priorAttemptsCount || 0) + 1;
      const expiresAt = new Date(Date.now() + mock.duration_seconds * 1000).toISOString();

      const { data: newSession, error: insertErr } = await adminClient
        .from("test_sessions")
        .insert({
          mock_id: mockId,
          user_id: req.user.id,
          status: "active",
          mock_session_type: "live",
          started_at: new Date().toISOString(),
          time_limit_seconds: mock.duration_seconds,
          expires_at: expiresAt,
          attempt_number: nextAttemptNumber,
        })
        .select("id, started_at, time_limit_seconds, expires_at")
        .single();

      if (insertErr || !newSession) {
        sendError(res, "Failed to initialize test session", 500);
        return;
      }

      sendSuccess(res, { session: newSession }, "Session started successfully");
    } catch (err: any) {
      logger.error("[startMock] Error:", err.message || err);
      sendError(res, "Failed to start mock exam", 500);
    }
  }

  /**
   * POST /api/student/mocks/save-answer
   */
  static async saveAnswer(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const {
        sessionId,
        questionId,
        selectedOptionIds,
        timeSpentSeconds,
        review_flags,
        visited_questions,
        question_timings,
        current_question_id,
      } = req.body;

      if (!sessionId || !questionId || !Array.isArray(selectedOptionIds)) {
        sendError(res, "Missing or invalid parameters", 400);
        return;
      }

      const adminClient = getAdminClient();
      const { data: session, error: sessErr } = await adminClient
        .from("test_sessions")
        .select("id, user_id, status, started_at, time_limit_seconds, expires_at, answers_snapshot")
        .eq("id", sessionId)
        .maybeSingle();

      if (sessErr || !session || session.user_id !== req.user.id) {
        sendError(res, "Session not found or unauthorized", 404);
        return;
      }
      if (!["created", "active"].includes(session.status)) {
        sendError(res, "Exam session is not active", 400);
        return;
      }

      // Server-side authoritative expiry check
      const now = Date.now();
      const expiresAtMs = session.expires_at ? new Date(session.expires_at).getTime() : now + (session.time_limit_seconds || 3600) * 1000;
      if (now >= expiresAtMs) {
        sendError(res, "Exam session has expired and is no longer accepting answers", 400);
        return;
      }

      // Upsert into canonical relational table: public.test_answers
      const { data: existingAnswer } = await adminClient
        .from("test_answers")
        .select("id")
        .eq("session_id", sessionId)
        .eq("question_id", questionId)
        .maybeSingle();

      if (existingAnswer) {
        await adminClient
          .from("test_answers")
          .update({
            selected_option_ids: selectedOptionIds,
            time_spent_seconds: timeSpentSeconds || 0,
            answered_at: new Date().toISOString(),
          })
          .eq("id", existingAnswer.id);
      } else {
        await adminClient
          .from("test_answers")
          .insert({
            session_id: sessionId,
            question_id: questionId,
            selected_option_ids: selectedOptionIds,
            time_spent_seconds: timeSpentSeconds || 0,
            answered_at: new Date().toISOString(),
          });
      }

      // Update snapshot on test_sessions
      const currentAnswers = (session.answers_snapshot as any) || {};
      currentAnswers[questionId] = selectedOptionIds;

      const updatePayload: Record<string, any> = {
        answers_snapshot: currentAnswers,
        updated_at: new Date().toISOString(),
      };
      if (review_flags) updatePayload.review_flags = review_flags;
      if (visited_questions) updatePayload.visited_questions = visited_questions;
      if (question_timings) updatePayload.question_timings = question_timings;
      if (current_question_id) updatePayload.current_question_id = current_question_id;

      await adminClient.from("test_sessions").update(updatePayload).eq("id", sessionId);

      const serverTimeRemaining = Math.max(0, Math.round((expiresAtMs - now) / 1000));

      sendSuccess(res, { server_time_remaining: serverTimeRemaining }, "Answer saved");
    } catch (err: any) {
      logger.error("[saveAnswer] Error:", err.message || err);
      sendError(res, "Failed to save answer", 500);
    }
  }

  /**
   * POST /api/student/mocks/heartbeat
   */
  static async heartbeat(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { sessionId, answers, review_flags, visited_questions, question_timings, current_question_id } = req.body;
      if (!sessionId) {
        sendError(res, "sessionId is required", 400);
        return;
      }

      const adminClient = getAdminClient();
      const { data: session } = await adminClient
        .from("test_sessions")
        .select("id, user_id, status, started_at, time_limit_seconds, expires_at")
        .eq("id", sessionId)
        .maybeSingle();

      if (!session || session.user_id !== req.user.id) {
        sendError(res, "Session not found or unauthorized", 404);
        return;
      }

      const now = Date.now();
      const expiresAtMs = session.expires_at ? new Date(session.expires_at).getTime() : now + (session.time_limit_seconds || 3600) * 1000;
      const serverTimeRemaining = Math.max(0, Math.round((expiresAtMs - now) / 1000));
      const autoSubmit = serverTimeRemaining <= 0;

      const updatePayload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (answers) updatePayload.answers_snapshot = answers;
      if (review_flags) updatePayload.review_flags = review_flags;
      if (visited_questions) updatePayload.visited_questions = visited_questions;
      if (question_timings) updatePayload.question_timings = question_timings;
      if (current_question_id) updatePayload.current_question_id = current_question_id;

      await adminClient.from("test_sessions").update(updatePayload).eq("id", sessionId);

      sendSuccess(res, {
        status: "success",
        server_time_remaining: serverTimeRemaining,
        auto_submit: autoSubmit,
      });
    } catch (err: any) {
      logger.error("[heartbeat] Error:", err.message || err);
      sendError(res, "Heartbeat failed", 500);
    }
  }

  /**
   * POST /api/student/mocks/submit
   */
  static async submitMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { sessionId, timeSpentSeconds } = req.body;
      if (!sessionId) {
        sendError(res, "Missing sessionId parameter", 400);
        return;
      }

      const adminClient = getAdminClient();
      const { data: session } = await adminClient
        .from("test_sessions")
        .select("id, mock_id, user_id, status, started_at, mock_session_type, question_ids, answers_snapshot")
        .eq("id", sessionId)
        .maybeSingle();

      if (!session || session.user_id !== req.user.id) {
        sendError(res, "Session not found or unauthorized", 404);
        return;
      }

      if (!["active", "created"].includes(session.status)) {
        sendError(res, "Exam session is not active", 400);
        return;
      }

      const isOpenMock = session.mock_session_type === "open";
      let questionIds: string[] = [];
      let questionRules: Record<string, { marks: number; negative_marks: number }> = {};
      let totalMarks = 0;

      if (isOpenMock) {
        questionIds = (session.question_ids as string[]) || [];
        const { data: qs } = await adminClient.from("questions").select("id, marks, negative_marks").in("id", questionIds);
        (qs || []).forEach((q: any) => {
          const m = Number(q.marks ?? 1.0);
          const nm = Number(q.negative_marks ?? 0.25);
          questionRules[q.id] = { marks: m, negative_marks: nm };
          totalMarks += m;
        });
      } else {
        const { data: mock } = await adminClient.from("mocks").select("id, total_marks, negative_marks").eq("id", session.mock_id).single();
        const { data: mockQuestions } = await adminClient
          .from("mock_questions")
          .select("question_id, marks_override, negative_marks_override, question:questions(id, marks, negative_marks)")
          .eq("mock_id", session.mock_id);

        questionIds = (mockQuestions || []).map((mq: any) => mq.question_id);
        (mockQuestions || []).forEach((mq: any) => {
          const m = Number(mq.marks_override ?? mq.question?.marks ?? 1.0);
          const nm = Number(mq.negative_marks_override ?? mq.question?.negative_marks ?? 0.25);
          questionRules[mq.question_id] = { marks: m, negative_marks: nm };
          totalMarks += m;
        });
      }

      // Fetch correct options for questions
      const { data: correctOptions } = await adminClient
        .from("question_options")
        .select("id, question_id, is_correct")
        .in("question_id", questionIds)
        .eq("is_correct", true);

      const correctOptionMap: Record<string, string[]> = {};
      (correctOptions || []).forEach((opt: any) => {
        if (!correctOptionMap[opt.question_id]) correctOptionMap[opt.question_id] = [];
        correctOptionMap[opt.question_id].push(opt.id);
      });

      // Fetch user's saved responses: from answers_snapshot AND test_answers
      const responseMap: Record<string, string[]> = { ...((session.answers_snapshot as any) || {}) };

      const { data: userAnswers } = await adminClient
        .from("test_answers")
        .select("question_id, selected_option_ids")
        .eq("session_id", sessionId);

      (userAnswers || []).forEach((a: any) => {
        if (a.selected_option_ids && Array.isArray(a.selected_option_ids) && a.selected_option_ids.length > 0) {
          responseMap[a.question_id] = a.selected_option_ids;
        }
      });

      // Calculate score and update each test_answers record
      let correctCount = 0;
      let incorrectCount = 0;
      let unansweredCount = 0;
      let calculatedScore = 0;

      for (const qId of questionIds) {
        const userSelected = responseMap[qId] || [];
        const correctOnes = correctOptionMap[qId] || [];
        const rule = questionRules[qId] || { marks: 1.0, negative_marks: 0.25 };

        let isCorrect = false;
        let marksAwarded = 0;

        if (!userSelected || userSelected.length === 0) {
          unansweredCount++;
        } else {
          const isExactMatch =
            userSelected.length === correctOnes.length &&
            userSelected.every((id) => correctOnes.includes(id));

          if (isExactMatch) {
            correctCount++;
            marksAwarded = rule.marks;
            calculatedScore += rule.marks;
            isCorrect = true;
          } else {
            incorrectCount++;
            marksAwarded = -rule.negative_marks;
            calculatedScore -= rule.negative_marks;
          }
        }

        // Update or insert test_answers
        try {
          const { data: ansRecord } = await adminClient
            .from("test_answers")
            .select("id")
            .eq("session_id", sessionId)
            .eq("question_id", qId)
            .maybeSingle();

          if (ansRecord) {
            await adminClient
              .from("test_answers")
              .update({
                is_correct: isCorrect,
                marks_awarded: marksAwarded,
                selected_option_ids: userSelected,
              })
              .eq("id", ansRecord.id);
          } else if (userSelected.length > 0) {
            await adminClient
              .from("test_answers")
              .insert({
                session_id: sessionId,
                question_id: qId,
                is_correct: isCorrect,
                marks_awarded: marksAwarded,
                selected_option_ids: userSelected,
              });
          }
        } catch (ansErr) {
          logger.warn(`[submitMock] Error updating test_answer for question ${qId}:`, ansErr);
        }
      }

      const finalScore = Math.max(0, calculatedScore);
      const attemptedCount = correctCount + incorrectCount;
      const accuracy = attemptedCount > 0 ? (correctCount / attemptedCount) * 100 : 0;
      const percentage = totalMarks > 0 ? (finalScore / totalMarks) * 100 : 0;
      const submittedAt = new Date().toISOString();

      // Update test_sessions
      await adminClient.from("test_sessions").update({
        status: "submitted",
        submitted_at: submittedAt,
        time_spent_seconds: timeSpentSeconds || 0,
        score: finalScore,
        accuracy: Number(accuracy.toFixed(2)),
      }).eq("id", sessionId);

      // Insert or update test_results
      const { data: resultRecord, error: resultErr } = await adminClient.from("test_results").upsert({
        session_id: sessionId,
        total_questions: questionIds.length,
        attempted_questions: attemptedCount,
        correct_answers: correctCount,
        incorrect_answers: incorrectCount,
        unanswered_questions: unansweredCount,
        total_marks: totalMarks,
        score: finalScore,
        percentage: Number(percentage.toFixed(2)),
        accuracy: Number(accuracy.toFixed(2)),
        created_at: submittedAt,
      }, { onConflict: "session_id" }).select("id").single();

      if (resultErr) {
        logger.error("[submitMock] Failed to insert result:", resultErr.message);
      }

      // Refresh live leaderboard if live mock
      if (!isOpenMock && session.mock_id) {
        try {
          await adminClient.rpc("refresh_mock_leaderboard", { p_mock_id: session.mock_id });
        } catch {}
      }

      sendSuccess(res, {
        resultId: resultRecord?.id || null,
        sessionId,
        score: finalScore,
        percentage: Number(percentage.toFixed(2)),
        accuracy: Number(accuracy.toFixed(2)),
        correctAnswers: correctCount,
        incorrectAnswers: incorrectCount,
        unansweredQuestions: unansweredCount,
      }, "Mock submitted successfully");
    } catch (err: any) {
      logger.error("[submitMock] Error:", err.message || err);
      sendError(res, "Failed to submit mock", 500);
    }
  }

  /**
   * GET /api/student/mocks/history
   */
  static async getMockHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const adminClient = getAdminClient();
      const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
      const limit = Math.min(25, Math.max(1, parseInt((req.query.limit as string) || "10", 10)));
      const offset = (page - 1) * limit;

      const { data: sessions, error, count } = await adminClient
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
          time_limit_seconds,
          attempt_number,
          wizard_state,
          mock:mocks(id, title, mock_code, duration_seconds, total_marks),
          result:test_results(
            id,
            total_questions,
            attempted_questions,
            correct_answers,
            incorrect_answers,
            unanswered_questions,
            total_marks,
            score,
            percentage,
            accuracy
          )
        `, { count: "exact" })
        .eq("user_id", req.user.id)
        .in("status", ["submitted", "expired", "force_submitted"])
        .order("created_at", { ascending: false })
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
        totalPages: Math.ceil((count || 0) / limit),
      });
    } catch (err: any) {
      logger.error("[getMockHistory] Error:", err.message || err);
      sendError(res, "Failed to load mock history", 500);
    }
  }

  /**
   * GET /api/student/mocks/history/:sessionId
   */
  static async getMockHistorySession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { sessionId } = req.params;
      const adminClient = getAdminClient();

      const { data: session } = await adminClient
        .from("test_sessions")
        .select("id, user_id, mock_id, mock_session_type, question_ids, question_timings, wizard_state, answers_snapshot, started_at, submitted_at")
        .eq("id", sessionId)
        .maybeSingle();

      if (!session || session.user_id !== req.user.id) {
        sendError(res, "Session not found or unauthorized", 404);
        return;
      }

      let questionIds: string[] = [];
      if (session.mock_session_type === "open" && session.question_ids) {
        questionIds = session.question_ids as string[];
      } else if (session.mock_id) {
        const { data: mq } = await adminClient
          .from("mock_questions")
          .select("question_id, question_order")
          .eq("mock_id", session.mock_id)
          .order("question_order", { ascending: true });
        questionIds = (mq || []).map((r: any) => r.question_id);
      }

      if (questionIds.length === 0) {
        sendSuccess(res, { questions: [], wizard_state: null });
        return;
      }

      const { data: questions } = await adminClient.from("questions").select("id, statement, statement_html").in("id", questionIds);
      const { data: options } = await adminClient.from("question_options").select("id, question_id, option_key, option_text, is_correct, sort_order").in("question_id", questionIds);
      const { data: userAnswers } = await adminClient
        .from("test_answers")
        .select("question_id, selected_option_ids, time_spent_seconds, is_correct, marks_awarded")
        .eq("session_id", sessionId);

      const optionsByQ: Record<string, any[]> = {};
      (options || []).forEach((opt: any) => {
        if (!optionsByQ[opt.question_id]) optionsByQ[opt.question_id] = [];
        optionsByQ[opt.question_id].push(opt);
      });

      const responseMap: Record<string, any> = {};
      if (session.answers_snapshot && typeof session.answers_snapshot === "object") {
        Object.entries(session.answers_snapshot).forEach(([qId, selected]) => {
          responseMap[qId] = {
            question_id: qId,
            selected_options: Array.isArray(selected) ? selected : [],
            time_spent_seconds: 0,
          };
        });
      }

      (userAnswers || []).forEach((r: any) => {
        responseMap[r.question_id] = {
          question_id: r.question_id,
          selected_options: r.selected_option_ids || [],
          time_spent_seconds: r.time_spent_seconds || 0,
          is_correct: r.is_correct,
          marks_awarded: r.marks_awarded,
        };
      });

      const detailedQuestions = (questions || []).map((q: any) => ({
        id: q.id,
        statement: q.statement,
        statement_html: q.statement_html,
        options: optionsByQ[q.id] || [],
        userResponse: responseMap[q.id] || null,
      }));

      sendSuccess(res, { questions: detailedQuestions, wizard_state: session.wizard_state });
    } catch (err: any) {
      logger.error("[getMockHistorySession] Error:", err.message || err);
      sendError(res, "Failed to load session history breakdown", 500);
    }
  }

  /**
   * GET /api/student/mocks/session/:id
   */
  static async getSessionDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id: sessionId } = req.params;
      const adminClient = getAdminClient();

      const { data: session } = await adminClient
        .from("test_sessions")
        .select(`
          id, mock_id, user_id, status, expires_at, started_at,
          mock_session_type, wizard_step, wizard_status, wizard_state,
          question_ids, time_limit_seconds,
          answers_snapshot, review_flags, visited_questions, question_timings, current_question_id,
          attempt_number
        `)
        .eq("id", sessionId)
        .maybeSingle();

      if (!session || session.user_id !== req.user.id) {
        sendError(res, "Session not found or unauthorized", 404);
        return;
      }

      if (["submitted", "force_submitted"].includes(session.status)) {
        const { data: result } = await adminClient.from("test_results").select("id").eq("session_id", sessionId).maybeSingle();
        sendSuccess(res, {
          state: "completed",
          resultId: result?.id || null,
          mock_session_type: session.mock_session_type,
        });
        return;
      }

      // Check expiry
      const now = Date.now();
      const expiresAtMs = session.expires_at ? new Date(session.expires_at).getTime() : now + (session.time_limit_seconds || 3600) * 1000;
      const timeRemaining = Math.max(0, Math.round((expiresAtMs - now) / 1000));

      if (timeRemaining <= 0 && session.status === "active") {
        sendSuccess(res, { state: "expired", mock_session_type: session.mock_session_type });
        return;
      }

      // If open mock wizard in progress
      if (session.mock_session_type === "open" && session.status === "created") {
        sendSuccess(res, {
          state: "wizard",
          mock_session_type: "open",
          wizard_step: session.wizard_step || 1,
          wizard_status: session.wizard_status || "in_progress",
          wizard_state: session.wizard_state || {},
        });
        return;
      }

      // Running session: fetch questions without is_correct
      let questionIds: string[] = [];
      if (session.mock_session_type === "open" && session.question_ids) {
        questionIds = session.question_ids as string[];
      } else if (session.mock_id) {
        const { data: mq } = await adminClient
          .from("mock_questions")
          .select("question_id, question_order")
          .eq("mock_id", session.mock_id)
          .order("question_order", { ascending: true });
        questionIds = (mq || []).map((r: any) => r.question_id);
      }

      const { data: questions } = await adminClient.from("questions").select("id, statement, statement_html, marks, negative_marks").in("id", questionIds);
      const { data: options } = await adminClient.from("question_options").select("id, question_id, option_key, option_text, sort_order").in("question_id", questionIds);

      const optionsByQ: Record<string, any[]> = {};
      (options || []).forEach((opt: any) => {
        if (!optionsByQ[opt.question_id]) optionsByQ[opt.question_id] = [];
        optionsByQ[opt.question_id].push({
          id: opt.id,
          option_key: opt.option_key,
          option_text: opt.option_text,
          sort_order: opt.sort_order,
        });
      });

      // Merge saved answers from answers_snapshot and test_answers
      const answersMap: Record<string, string[]> = { ...((session.answers_snapshot as any) || {}) };
      const { data: testAnswers } = await adminClient
        .from("test_answers")
        .select("question_id, selected_option_ids, time_spent_seconds")
        .eq("session_id", sessionId);

      const timingsMap: Record<string, number> = { ...((session.question_timings as any) || {}) };
      (testAnswers || []).forEach((a: any) => {
        if (a.selected_option_ids && Array.isArray(a.selected_option_ids) && a.selected_option_ids.length > 0) {
          answersMap[a.question_id] = a.selected_option_ids;
        }
        if (a.time_spent_seconds) {
          timingsMap[a.question_id] = a.time_spent_seconds;
        }
      });

      const sanitizedQuestions = (questions || []).map((q: any) => ({
        id: q.id,
        statement: q.statement,
        statement_html: q.statement_html,
        marks: q.marks,
        negative_marks: q.negative_marks,
        options: optionsByQ[q.id] || [],
        savedAnswer: answersMap[q.id]
          ? { selected_option_ids: answersMap[q.id], time_spent_seconds: timingsMap[q.id] || 0 }
          : null,
      }));

      // Fetch mock metadata if available
      let mockInfo: any = {
        id: session.mock_id || session.id,
        title: session.mock_session_type === "open" ? "Open Practice Mock" : "Mock Session",
        duration_seconds: session.time_limit_seconds || 3600,
        total_marks: 100,
        negative_marks: 0,
        instructions: null,
      };

      if (session.mock_id) {
        const { data: mockData } = await adminClient
          .from("mocks")
          .select("id, title, duration_seconds, total_marks, negative_marks, instructions, session_type")
          .eq("id", session.mock_id)
          .maybeSingle();
        if (mockData) {
          mockInfo = mockData;
        }
      }

      sendSuccess(res, {
        state: "running",
        mock_session_type: session.mock_session_type,
        time_remaining: timeRemaining,
        questions: sanitizedQuestions,
        answers: answersMap,
        review_flags: session.review_flags || [],
        visited_questions: session.visited_questions || [],
        question_timings: session.question_timings || {},
        current_question_id: session.current_question_id || (sanitizedQuestions[0]?.id ?? null),
        mock: mockInfo,
        session: {
          id: session.id,
          mockId: session.mock_id,
          status: session.status,
          timeRemainingSeconds: timeRemaining,
          answers: answersMap,
        },
      });
    } catch (err: any) {
      logger.error("[getSessionDetails] Error:", err.message || err);
      sendError(res, "Failed to load session details", 500);
    }
  }

  /**
   * GET /api/student/mocks/open/config
   */
  static async getOpenMockConfig(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminClient = getAdminClient();
      const { data: configSetting } = await adminClient
        .from("system_settings")
        .select("value")
        .eq("key", "open_mock_config")
        .maybeSingle();

      const config = (configSetting?.value as any) || {};
      sendSuccess(res, {
        question_count: config.question_count ?? 30,
        duration_mins: config.duration_mins ?? 45,
        marks_correct: config.marks_correct ?? 1.0,
        marks_negative: config.marks_negative ?? 0.25,
        languages: config.languages ?? ["English", "Bengali", "Hindi"],
        difficulties: config.difficulties ?? [
          { code: "easy", name: "Easy", desc: "Basic fundamentals", icon: "sentiment_satisfied" },
          { code: "medium", name: "Medium", desc: "Standard questions", icon: "sentiment_neutral" },
          { code: "hard", name: "Hard", desc: "Advanced challenges", icon: "sentiment_extremely_dissatisfied" },
          { code: "adaptive", name: "Adaptive", desc: "Scales with score", icon: "psychology" },
          { code: "mixed", name: "Mixed", desc: "Mixed difficulty pool", icon: "tune" },
        ],
        instructions:
          config.instructions ??
          "This is a secure assessment session. Switching windows or tabs is monitored. Ensure you are in a distraction-free environment before proceeding.",
      });
    } catch (err: any) {
      logger.error("[getOpenMockConfig] Error:", err.message || err);
      sendError(res, "Failed to load open mock config", 500);
    }
  }

  /**
   * POST /api/student/mocks/open/session
   */
  static async createOpenMockSession(req: AuthenticatedRequest, res: Response): Promise<void> {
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
        logger.error("[createOpenMockSession] Entitlement error:", e.message);
      }
      if (!entitlement || !entitlement.hasPremiumAccess) {
        sendError(res, "You must have an active subscription or free trial to attempt mock exams.", 402);
        return;
      }

      // Check duplicate
      const { data: existingSession } = await adminClient
        .from("test_sessions")
        .select("id, status, wizard_step, wizard_status")
        .eq("user_id", req.user.id)
        .eq("mock_session_type", "open")
        .in("status", ["created", "active", "paused"])
        .maybeSingle();

      if (existingSession) {
        sendSuccess(res, {
          sessionId: existingSession.id,
          status: "resumed",
          wizard_step: existingSession.wizard_step || 1,
        });
        return;
      }

      const { data: newSession, error: createErr } = await adminClient
        .from("test_sessions")
        .insert({
          user_id: req.user.id,
          mock_session_type: "open",
          status: "created",
          wizard_step: 1,
          wizard_status: "in_progress",
          wizard_state: {},
        })
        .select("id")
        .single();

      if (createErr || !newSession) {
        sendError(res, "Failed to create open mock session", 500);
        return;
      }

      sendSuccess(res, { sessionId: newSession.id, wizard_step: 1 });
    } catch (err: any) {
      logger.error("[createOpenMockSession] Error:", err.message || err);
      sendError(res, "Failed to create open mock session", 500);
    }
  }

  /**
   * POST /api/student/mocks/open/wizard
   */
  static async saveOpenMockWizard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { sessionId, ...wizardUpdates } = req.body;
      if (!sessionId) {
        sendError(res, "sessionId is required", 400);
        return;
      }

      const adminClient = getAdminClient();
      const { data: session } = await adminClient
        .from("test_sessions")
        .select("id, user_id, wizard_state, wizard_step, status")
        .eq("id", sessionId)
        .maybeSingle();

      if (!session || session.user_id !== req.user.id) {
        sendError(res, "Session not found or unauthorized", 404);
        return;
      }

      const mergedState = { ...(session.wizard_state as any), ...wizardUpdates };
      let nextStep = session.wizard_step || 1;
      if (wizardUpdates.language) nextStep = Math.max(nextStep, 2);
      if (wizardUpdates.categoryId) nextStep = Math.max(nextStep, 3);
      if (wizardUpdates.examId) nextStep = Math.max(nextStep, 4);
      if (wizardUpdates.difficulty) nextStep = Math.max(nextStep, 5);
      if (wizardUpdates.termsChecked) nextStep = Math.max(nextStep, 6);

      await adminClient.from("test_sessions").update({
        wizard_state: mergedState,
        wizard_step: nextStep,
        updated_at: new Date().toISOString(),
      }).eq("id", sessionId);

      sendSuccess(res, { wizard_step: nextStep, wizard_status: "in_progress" });
    } catch (err: any) {
      logger.error("[saveOpenMockWizard] Error:", err.message || err);
      sendError(res, "Failed to update wizard state", 500);
    }
  }

  /**
   * POST /api/student/mocks/open/start
   */
  static async startOpenMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { sessionId } = req.body;
      if (!sessionId) {
        sendError(res, "sessionId is required", 400);
        return;
      }

      const adminClient = getAdminClient();
      const { data: session } = await adminClient
        .from("test_sessions")
        .select("id, user_id, status, wizard_state, started_at, time_limit_seconds")
        .eq("id", sessionId)
        .maybeSingle();

      if (!session || session.user_id !== req.user.id) {
        sendError(res, "Session not found or unauthorized", 404);
        return;
      }

      // Fetch config
      const { data: configSetting } = await adminClient
        .from("system_settings")
        .select("value")
        .eq("key", "open_mock_config")
        .maybeSingle();

      const config = (configSetting?.value as any) || {};
      const questionCount = config.question_count ?? 30;
      const durationMins = config.duration_mins ?? 45;
      const timeLimitSeconds = durationMins * 60;

      // Select random approved questions
      const { data: questions } = await adminClient
        .from("questions")
        .select("id, statement, statement_html, marks, negative_marks")
        .eq("status", "approved")
        .eq("is_active", true)
        .limit(questionCount);

      if (!questions || questions.length === 0) {
        sendError(res, "No questions available in the question bank matching criteria", 400);
        return;
      }

      const qIds = questions.map((q) => q.id);
      const { data: options } = await adminClient
        .from("question_options")
        .select("id, question_id, option_key, option_text, sort_order")
        .in("question_id", qIds);

      const optionsByQ: Record<string, any[]> = {};
      (options || []).forEach((opt: any) => {
        if (!optionsByQ[opt.question_id]) optionsByQ[opt.question_id] = [];
        optionsByQ[opt.question_id].push(opt);
      });

      const startedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + timeLimitSeconds * 1000).toISOString();

      await adminClient.from("test_sessions").update({
        status: "active",
        started_at: startedAt,
        time_limit_seconds: timeLimitSeconds,
        expires_at: expiresAt,
        question_ids: qIds,
        wizard_status: "completed",
      }).eq("id", sessionId);

      const sanitizedQuestions = questions.map((q) => ({
        id: q.id,
        statement: q.statement,
        statement_html: q.statement_html,
        marks: q.marks,
        negative_marks: q.negative_marks,
        options: optionsByQ[q.id] || [],
      }));

      sendSuccess(res, {
        questions: sanitizedQuestions,
        time_limit_seconds: timeLimitSeconds,
        test_name: "Open Practice Assessment",
        started_at: startedAt,
      });
    } catch (err: any) {
      logger.error("[startOpenMock] Error:", err.message || err);
      sendError(res, "Failed to start open mock", 500);
    }
  }

  /**
   * GET /api/student/mocks/open/taxonomy
   * Robust taxonomy resolver for Customized Practice (Open Mock) Wizard:
   * - Step 2: Returns classes (Student) or competitive exams (Aspirant)
   * - Step 3: Returns subjects or exam categories under the chosen parent
   */
  static async getOpenMockTaxonomy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminClient = getAdminClient();
      const parentId = (req.query.parentId as string) || (req.query.parent_id as string);
      const role = (req.query.role as string) || req.user?.role || "student";
      const type = (req.query.type as string);

      if (parentId) {
        // Step 3: If parent is an exam, check if exam_categories exist for it
        const { data: examCats } = await adminClient
          .from("exam_categories")
          .select("id, name, code")
          .eq("exam_id", parentId)
          .order("name", { ascending: true });

        if (examCats && examCats.length > 0) {
          sendSuccess(res, { type: "categories", items: examCats });
          return;
        }

        // Otherwise return active subjects
        const { data: subjects } = await adminClient
          .from("subjects")
          .select("id, name, code")
          .order("name", { ascending: true });

        sendSuccess(res, { type: "subjects", items: subjects || [] });
        return;
      }

      // Step 2: If Aspirant role or type explicitly requested as exams/categories
      if (role === "aspirant" || type === "exam" || type === "exams") {
        const { data: exams } = await adminClient
          .from("exams")
          .select("id, name, code, exam_type")
          .order("name", { ascending: true });

        sendSuccess(res, { type: "exams", items: exams || [] });
        return;
      }

      // Step 2: Default to classes for Student
      const { data: classes } = await adminClient
        .from("classes")
        .select("id, name, code, sort_order")
        .order("sort_order", { ascending: true });

      sendSuccess(res, { type: "classes", items: classes || [] });
    } catch (err: any) {
      logger.error("[getOpenMockTaxonomy] Error:", err.message || err);
      sendError(res, "Failed to load taxonomy", 500);
    }
  }
}
