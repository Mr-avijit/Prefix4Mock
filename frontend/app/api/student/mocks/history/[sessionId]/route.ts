import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/student/mocks/history/[sessionId]
 * Returns per-question breakdown for Test Hub lazy expansion.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const { sessionId } = await params;

    const { data: session, error: sessErr } = await supabase
      .from("test_sessions")
      .select("id, user_id, mock_id, mock_session_type, question_ids, question_timings, wizard_state, started_at, submitted_at")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessErr || !session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (session.user_id !== user.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    let questionIds: string[] = [];

    if (session.mock_session_type === "open" && session.question_ids) {
      questionIds = session.question_ids as string[];
    } else if (session.mock_id) {
      const { data: mq } = await supabase
        .from("mock_questions")
        .select("question_id, question_order")
        .eq("mock_id", session.mock_id)
        .order("question_order", { ascending: true });
      questionIds = (mq || []).map((r: any) => r.question_id);
    }

    if (questionIds.length === 0) {
      return NextResponse.json({ success: true, questions: [], wizard_state: null });
    }

    const { data: questions } = await supabase
      .from("questions")
      .select("id, statement, statement_html")
      .in("id", questionIds);

    const { data: options } = await supabase
      .from("question_options")
      .select("id, question_id, option_key, option_text, is_correct, sort_order")
      .in("question_id", questionIds)
      .order("sort_order", { ascending: true });

    const { data: answers } = await supabase
      .from("test_answers")
      .select("question_id, selected_option_ids, is_correct, marks_awarded, time_spent_seconds")
      .eq("session_id", sessionId);

    const optionsMap: Record<string, any[]> = {};
    options?.forEach((opt: any) => {
      if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
      optionsMap[opt.question_id].push(opt);
    });

    const answersMap: Record<string, any> = {};
    answers?.forEach((ans: any) => { answersMap[ans.question_id] = ans; });

    const timings = (session.question_timings as any) || {};

    const breakdown = questionIds.map((qId: string, idx: number) => {
      const q = questions?.find((q: any) => q.id === qId);
      const ans = answersMap[qId];
      const opts = optionsMap[qId] || [];
      const timingMs = timings[qId] || 0;

      return {
        questionNumber: idx + 1,
        questionId: qId,
        statement: q?.statement || q?.statement_html || "(Question not found)",
        options: opts,
        selectedOptionIds: ans?.selected_option_ids || [],
        isCorrect: ans?.is_correct ?? null,
        marksAwarded: ans?.marks_awarded ?? 0,
        timeSpentSeconds: Math.round((ans?.time_spent_seconds || timingMs / 1000)),
        status: !ans ? "skipped" : (ans.is_correct ? "correct" : "incorrect"),
      };
    });

    return NextResponse.json({
      success: true,
      sessionId,
      sessionType: session.mock_session_type,
      wizardState: session.mock_session_type === "open" ? (session.wizard_state || null) : null,
      questions: breakdown,
    });

  } catch (err: any) {
    console.error("[history/[sessionId] GET] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}