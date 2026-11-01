import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/student/mocks/save-answer
 * Saves a single question answer and optionally updates the per-session progress snapshot.
 * Returns server_time_remaining for client timer sync.
 *
 * Body: {
 *   sessionId: string,
 *   questionId: string,
 *   selectedOptionIds: string[],
 *   timeSpentSeconds?: number,
 *   review_flags?: string[],
 *   visited_questions?: string[],
 *   question_timings?: Record<string, number>,
 *   current_question_id?: string,
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const body = await request.json();
    const {
      sessionId,
      questionId,
      selectedOptionIds,
      timeSpentSeconds,
      review_flags,
      visited_questions,
      question_timings,
      current_question_id,
    } = body;

    if (!sessionId || !questionId || !Array.isArray(selectedOptionIds)) {
      return NextResponse.json({ error: "Missing or invalid parameters" }, { status: 400 });
    }

    // 1. Fetch test session and verify ownership & status
    const { data: session, error: sessErr } = await supabase
      .from("test_sessions")
      .select("id, user_id, status, started_at, time_limit_seconds")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessErr || !session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (session.user_id !== user.id) {
      return NextResponse.json({ error: "Unauthorized access to this session" }, { status: 403 });
    }

    if (session.status !== "active" && session.status !== "created") {
      return NextResponse.json({ error: "Exam session is not active" }, { status: 400 });
    }

    // 2. Upsert the answer
    const { data: existingAns } = await supabase
      .from("test_answers")
      .select("id")
      .eq("session_id", sessionId)
      .eq("question_id", questionId)
      .maybeSingle();

    if (existingAns) {
      const { error: updErr } = await supabase
        .from("test_answers")
        .update({
          selected_option_ids: selectedOptionIds,
          time_spent_seconds: Number(timeSpentSeconds || 0),
          answered_at: new Date().toISOString()
        })
        .eq("id", existingAns.id);
      if (updErr) throw new Error(updErr.message);
    } else {
      const { error: insErr } = await supabase
        .from("test_answers")
        .insert({
          session_id: sessionId,
          question_id: questionId,
          selected_option_ids: selectedOptionIds,
          time_spent_seconds: Number(timeSpentSeconds || 0),
          is_correct: false,
          marks_awarded: 0.00
        });
      if (insErr) throw new Error(insErr.message);
    }

    // 3. Update session snapshot fields and last_activity_at
    const sessionUpdate: Record<string, any> = {
      last_activity_at: new Date().toISOString(),
    };
    if (review_flags !== undefined)      sessionUpdate.review_flags      = review_flags;
    if (visited_questions !== undefined) sessionUpdate.visited_questions  = visited_questions;
    if (question_timings !== undefined)  sessionUpdate.question_timings   = question_timings;
    if (current_question_id !== undefined && current_question_id) {
      sessionUpdate.current_question_id = current_question_id;
    }

    await supabase
      .from("test_sessions")
      .update(sessionUpdate)
      .eq("id", sessionId);

    // 4. Compute server-authoritative time remaining
    const startedAt = session.started_at ? new Date(session.started_at).getTime() : null;
    const timeLimitSecs = Number(session.time_limit_seconds ?? 2700);
    let serverTimeRemaining = timeLimitSecs;

    if (startedAt) {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      serverTimeRemaining = Math.max(0, timeLimitSecs - elapsed);
    }

    return NextResponse.json({
      success: true,
      message: "Answer saved successfully.",
      server_time_remaining: serverTimeRemaining,
    });

  } catch (err: any) {
    console.error("[save-answer POST] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

