import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/student/mocks/history
 * Returns paginated test history for the logged-in user.
 * Includes both Live Mock and Open Mock sessions.
 *
 * Query params:
 *  ?page=1 (default 1)
 *  ?limit=10 (default 10, max 25)
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(25, Math.max(1, parseInt(searchParams.get("limit") || "10", 10)));
    const offset = (page - 1) * limit;

    // Fetch sessions with result joined, ordered by most recent
    const { data: sessions, error: sessErr, count } = await supabase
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
      .eq("user_id", user.id)
      .in("status", ["submitted", "expired", "force_submitted"])
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (sessErr) {
      console.error("[history GET] DB error:", sessErr.message);
      return NextResponse.json({ error: "Failed to fetch test history" }, { status: 500 });
    }

    // Build response items
    const items = (sessions || []).map((s: any) => {
      const result = Array.isArray(s.result) ? s.result[0] : s.result;
      const mock = s.mock;

      // Compute test name
      let testName = "Mock Test";
      if (s.mock_session_type === "open") {
        const ws = s.wizard_state || {};
        const examLabel = ws.examName === "all" ? "Combined Test" : (ws.examName || "Open Mock");
        testName = `${examLabel}  -  ${ws.difficulty || "Mixed"}`;
      } else if (mock?.title) {
        testName = mock.title;
      }

      return {
        sessionId: s.id,
        mockId: s.mock_id,
        sessionType: s.mock_session_type,
        testName,
        status: s.status,
        attemptNumber: s.attempt_number,
        startedAt: s.started_at,
        submittedAt: s.submitted_at,
        timeSpentSeconds: s.time_spent_seconds,
        timeLimitSeconds: s.time_limit_seconds,
        score: result?.score ?? s.score,
        totalMarks: result?.total_marks ?? mock?.total_marks ?? 0,
        percentage: result?.percentage ?? null,
        accuracy: result?.accuracy ?? s.accuracy,
        totalQuestions: result?.total_questions ?? 0,
        attemptedQuestions: result?.attempted_questions ?? 0,
        correctAnswers: result?.correct_answers ?? 0,
        incorrectAnswers: result?.incorrect_answers ?? 0,
        unansweredQuestions: result?.unanswered_questions ?? 0,
        resultId: result?.id ?? null,
        wizardState: s.mock_session_type === "open" ? (s.wizard_state || null) : null,
      };
    });

    return NextResponse.json({
      success: true,
      items,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
        hasMore: offset + limit < (count || 0),
      },
    });

  } catch (err: any) {
    console.error("[history GET] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
