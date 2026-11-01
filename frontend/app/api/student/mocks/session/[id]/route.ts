import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/student/mocks/session/[id]
 * Universal session restore endpoint for both Live Mock and Open Mock.
 *
 * Returns state-based response:
 *  - mock_session_type: 'live' | 'open'
 *  - state: 'wizard' | 'running' | 'completed' | 'expired'
 *  - For wizard state: returns wizard_data (step + state)
 *  - For running state: returns questions array + time_remaining
 *  - IDOR protected: user can only access their own sessions
 *
 * Security: is_correct is NEVER returned in question options.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const { id: sessionId } = await params;

    // 1. Fetch full session data
    const { data: session, error: sessErr } = await supabase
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

    if (sessErr || !session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // IDOR protection
    if (session.user_id !== user.id) {
      return NextResponse.json({ error: "Unauthorized access to this session" }, { status: 403 });
    }

    // 2. Handle terminal states
    if (session.status === "submitted" || session.status === "force_submitted") {
      // Fetch result for redirect
      const { data: result } = await supabase
        .from("test_results")
        .select("id")
        .eq("session_id", sessionId)
        .maybeSingle();
      return NextResponse.json({
        success: true,
        state: "completed",
        sessionId,
        mock_session_type: session.mock_session_type,
        result_id: result?.id || null,
      });
    }

    if (session.status === "expired" || session.status === "abandoned") {
      return NextResponse.json({
        success: true,
        state: "expired",
        sessionId,
        mock_session_type: session.mock_session_type,
      });
    }

    // 3. Check server-side expiry
    const startedAt = session.started_at ? new Date(session.started_at).getTime() : null;
    const timeLimitSecs = Number(session.time_limit_seconds ?? 2700);
    let timeRemaining = 0;

    if (startedAt) {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      timeRemaining = Math.max(0, timeLimitSecs - elapsed);

      if (timeRemaining <= 0 && session.status === "active") {
        await supabase.from("test_sessions").update({ status: "expired" }).eq("id", sessionId);
        return NextResponse.json({ success: true, state: "expired", sessionId, mock_session_type: session.mock_session_type });
      }
    }

    // 4. Open Mock — wizard state
    if (session.mock_session_type === "open" && session.wizard_status !== "complete") {
      return NextResponse.json({
        success: true,
        state: "wizard",
        sessionId,
        mock_session_type: "open",
        wizard_data: {
          wizard_step: session.wizard_step ?? 1,
          wizard_status: session.wizard_status ?? "pending",
          ...(session.wizard_state as any || {}),
        },
      });
    }

    // 5. Running session — return questions
    const questionIds: string[] =
      (session.mock_session_type === "open" && session.question_ids)
        ? (session.question_ids as string[])
        : [];

    let questions: any[] = [];

    if (session.mock_session_type === "open" && questionIds.length > 0) {
      // Open mock: fetch questions by IDs
      const { data: qs } = await supabase
        .from("questions")
        .select("id, statement, statement_html, marks, negative_marks")
        .in("id", questionIds);

      const { data: opts } = await supabase
        .from("question_options")
        .select("id, question_id, option_key, option_text, sort_order")
        .in("question_id", questionIds)
        .order("sort_order", { ascending: true });

      const { data: savedAnswers } = await supabase
        .from("test_answers")
        .select("question_id, selected_option_ids, time_spent_seconds")
        .eq("session_id", sessionId);

      const optMap: Record<string, any[]> = {};
      opts?.forEach((o: any) => { if (!optMap[o.question_id]) optMap[o.question_id] = []; optMap[o.question_id].push(o); });

      const ansMap: Record<string, any> = {};
      savedAnswers?.forEach((a: any) => { ansMap[a.question_id] = a; });

      questions = questionIds.map((qId: string, idx: number) => {
        const q = qs?.find((q: any) => q.id === qId);
        return {
          id: qId,
          question_order: idx + 1,
          statement: q?.statement || q?.statement_html || "",
          marks: Number(q?.marks ?? 1),
          negative_marks: Number(q?.negative_marks ?? 0),
          options: optMap[qId] || [],
          savedAnswer: ansMap[qId]
            ? { selected_option_ids: ansMap[qId].selected_option_ids || [], time_spent_seconds: ansMap[qId].time_spent_seconds || 0 }
            : null,
        };
      });

    } else if (session.mock_id) {
      // Live mock: fetch questions from mock_questions
      const { data: mockQuestions } = await supabase
        .from("mock_questions")
        .select(`
          question_id, question_order, marks_override, negative_marks_override,
          question:questions(id, question_code, statement, question_type, marks, negative_marks)
        `)
        .eq("mock_id", session.mock_id)
        .order("question_order", { ascending: true });

      const liveQIds = (mockQuestions || []).map((mq: any) => mq.question_id);

      const { data: opts } = await supabase
        .from("question_options")
        .select("id, question_id, option_key, option_text, sort_order")
        .in("question_id", liveQIds)
        .order("sort_order", { ascending: true });

      const { data: savedAnswers } = await supabase
        .from("test_answers")
        .select("question_id, selected_option_ids, time_spent_seconds")
        .eq("session_id", sessionId);

      const optMap: Record<string, any[]> = {};
      opts?.forEach((o: any) => { if (!optMap[o.question_id]) optMap[o.question_id] = []; optMap[o.question_id].push(o); });

      const ansMap: Record<string, any> = {};
      savedAnswers?.forEach((a: any) => { ansMap[a.question_id] = a; });

      questions = (mockQuestions || []).map((mq: any) => {
        const q = mq.question as any;
        return {
          id: mq.question_id,
          question_order: mq.question_order,
          question_code: q?.question_code || "",
          statement: q?.statement || "",
          question_type: q?.question_type || "single_choice",
          marks: Number(mq.marks_override || q?.marks || 1),
          negative_marks: Number(mq.negative_marks_override || q?.negative_marks || 0),
          options: optMap[mq.question_id] || [],
          savedAnswer: ansMap[mq.question_id]
            ? { selected_option_ids: ansMap[mq.question_id].selected_option_ids || [], time_spent_seconds: ansMap[mq.question_id].time_spent_seconds || 0 }
            : null,
        };
      });
    }

    // 6. Fetch mock metadata for live mock
    let mock = null;
    if (session.mock_id) {
      const { data: mockData } = await supabase
        .from("mocks")
        .select("id, title, description, duration_seconds, total_marks, negative_marks, instructions")
        .eq("id", session.mock_id)
        .single();
      mock = mockData;
    }

    // Build test name for open mock
    const wizardState = (session.wizard_state as any) || {};
    const testName = session.mock_session_type === "open"
      ? `${wizardState.examName === "all" ? "Combined Test" : (wizardState.examName || "Open Mock")} — ${wizardState.difficulty || "Mixed"}`
      : (mock?.title || "Mock Test");

    return NextResponse.json({
      success: true,
      state: "running",
      sessionId,
      mock_session_type: session.mock_session_type,
      session: {
        id: sessionId,
        startedAt: session.started_at,
        timeRemainingSeconds: timeRemaining,
        time_limit_seconds: timeLimitSecs,
        current_question_id: session.current_question_id || null,
      },
      // Progress snapshot for full restore
      answers_snapshot: session.answers_snapshot || {},
      review_flags: session.review_flags || [],
      visited_questions: session.visited_questions || [],
      question_timings: session.question_timings || {},
      test_name: testName,
      mock,
      questions,
    });

  } catch (err: any) {
    console.error("[session GET] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
