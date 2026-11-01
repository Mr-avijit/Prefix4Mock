import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/student/mocks/heartbeat
 * Full state sync heartbeat called every 90 seconds during an active test.
 * Saves complete state snapshot to DB and returns server-authoritative time remaining.
 *
 * Body: {
 *   sessionId: string,
 *   answers: Record<string, string[]>,      // {questionId: [optionId, ...]}
 *   review_flags: string[],                  // [questionId, ...]
 *   visited_questions: string[],             // [questionId, ...]
 *   question_timings: Record<string, number>,// {questionId: ms_spent}
 *   current_question_id?: string,
 * }
 *
 * Returns: {
 *   status: "success",
 *   server_time_remaining: number,  // seconds
 *   auto_submit: boolean,           // true if server says time is up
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
      answers,
      review_flags,
      visited_questions,
      question_timings,
      current_question_id,
    } = body;

    if (!sessionId) {
      return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
    }

    // 1. Load session (ownership + status check)
    const { data: session, error: sessErr } = await supabase
      .from("test_sessions")
      .select("id, user_id, status, started_at, time_limit_seconds, expires_at")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessErr || !session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (session.user_id !== user.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    if (!["active", "created"].includes(session.status)) {
      return NextResponse.json({ error: "Session is not active" }, { status: 400 });
    }

    // 2. Compute server-authoritative time remaining
    const startedAt = new Date(session.started_at || Date.now()).getTime();
    const timeLimitSecs = Number(session.time_limit_seconds ?? 2700);
    const elapsedSecs = Math.floor((Date.now() - startedAt) / 1000);
    const serverTimeRemaining = Math.max(0, timeLimitSecs - elapsedSecs);
    const autoSubmit = serverTimeRemaining <= 0;

    // 3. Update snapshot in DB
    const updatePayload: Record<string, any> = {
      last_activity_at: new Date().toISOString(),
    };

    if (answers !== undefined)           updatePayload.answers_snapshot    = answers;
    if (review_flags !== undefined)      updatePayload.review_flags        = review_flags;
    if (visited_questions !== undefined) updatePayload.visited_questions   = visited_questions;
    if (question_timings !== undefined)  updatePayload.question_timings    = question_timings;
    if (current_question_id !== undefined && current_question_id) {
      updatePayload.current_question_id = current_question_id;
    }

    if (autoSubmit) {
      updatePayload.status = "expired";
    }

    await supabase
      .from("test_sessions")
      .update(updatePayload)
      .eq("id", sessionId);

    return NextResponse.json({
      status: "success",
      server_time_remaining: serverTimeRemaining,
      auto_submit: autoSubmit,
    });

  } catch (err: any) {
    console.error("[heartbeat POST] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
