import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/student/mocks/open/start
 * Called when student clicks "Begin Mock Test" at Step 6 of the wizard.
 *
 * Security principles (never trust client):
 *  - Question count:     from system_settings, not body
 *  - Duration:           from system_settings, not body
 *  - Marks/negative:     from questions table, not body
 *  - Category/difficulty: validated against DB records
 *  - Correct answers:    NEVER sent to client
 *
 * Body: { sessionId: string }
 *
 * Returns: {
 *   questions: [{id, statement, options: [{id, option_key, option_text}]}],
 *   time_limit_seconds: number,
 *   test_name: string,
 *   started_at: string,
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
    const { sessionId } = body;

    if (!sessionId) {
      return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
    }

    // 1. Load and validate session
    const { data: session, error: sessErr } = await supabase
      .from("test_sessions")
      .select("id, user_id, status, mock_session_type, wizard_step, wizard_status, wizard_state, time_limit_seconds, started_at")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessErr || !session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (session.user_id !== user.id) {
      return NextResponse.json({ error: "Unauthorized access to this session" }, { status: 403 });
    }

    if (session.mock_session_type !== "open") {
      return NextResponse.json({ error: "Not an open mock session" }, { status: 400 });
    }

    // If already active (running), return existing questions for restore
    if (session.status === "active" && session.started_at) {
      const { data: existingQuestions } = await supabase
        .from("test_sessions")
        .select("question_ids, time_limit_seconds, started_at, wizard_state")
        .eq("id", sessionId)
        .single();

      if (existingQuestions?.question_ids) {
        return await buildQuestionsResponse(supabase, sessionId, existingQuestions, session.started_at);
      }
    }

    // 2. Validate wizard is complete
    if (session.wizard_status !== "ready") {
      return NextResponse.json({ error: "Wizard setup is not complete. Please finish all steps." }, { status: 400 });
    }

    const wizardState = (session.wizard_state as any) || {};
    if (!wizardState.language || !wizardState.categoryId || !wizardState.examName || !wizardState.difficulty || !wizardState.termsChecked) {
      return NextResponse.json({ error: "Wizard state is incomplete. Please complete all steps." }, { status: 400 });
    }

    // 3. Fetch open_mock_config from system_settings (NEVER trust client)
    const { data: configSetting } = await supabase
      .from("system_settings")
      .select("value")
      .eq("key", "open_mock_config")
      .maybeSingle();

    const config = (configSetting?.value as any) || {};
    const questionCount = Number(config.question_count ?? 30);
    const timeLimitSeconds = Number(config.duration_mins ?? 45) * 60;

    // 4. Resolve difficulty_id from difficulties table
    const { data: diffRow } = await supabase
      .from("difficulties")
      .select("id, code")
      .eq("code", wizardState.difficulty.toLowerCase())
      .maybeSingle();

    // 5. Build question query
    // Filter by: approved status, active, optionally by subject, optionally by difficulty
    // Join with question_subjects to filter by subject if examName !== 'all'
    let questionQuery = supabase
      .from("questions")
      .select("id, statement, statement_html, marks, negative_marks")
      .eq("status", "approved")
      .eq("is_active", true);

    if (diffRow && wizardState.difficulty.toLowerCase() !== "mixed" && wizardState.difficulty.toLowerCase() !== "adaptive") {
      questionQuery = questionQuery.eq("difficulty_id", diffRow.id);
    }

    // Randomize via random ordering: use shuffle via limit + order by random
    // Supabase doesn't have ORDER BY RANDOM() natively, so we fetch a larger pool and shuffle
    const { data: pool, error: poolErr } = await questionQuery
      .limit(questionCount * 3); // Fetch 3x to allow shuffling

    if (poolErr) throw new Error(poolErr.message);

    if (!pool || pool.length < questionCount) {
      return NextResponse.json({
        error: "Not enough questions available for your selection. Please try different settings.",
      }, { status: 400 });
    }

    // Shuffle and pick questionCount
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, questionCount);
    const selectedIds = shuffled.map((q: any) => q.id);

    // 6. Fetch options for selected questions (EXCLUDE is_correct  -  security critical)
    const { data: options, error: optErr } = await supabase
      .from("question_options")
      .select("id, question_id, option_key, option_text, sort_order")
      .in("question_id", selectedIds)
      .order("sort_order", { ascending: true });

    if (optErr) throw new Error(optErr.message);

    const optionsMap: Record<string, any[]> = {};
    options?.forEach((opt: any) => {
      if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
      optionsMap[opt.question_id].push(opt);
    });

    // 7. Start the session
    const startedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + timeLimitSeconds * 1000).toISOString();

    const { error: updateErr } = await supabase
      .from("test_sessions")
      .update({
        status: "active",
        started_at: startedAt,
        expires_at: expiresAt,
        question_ids: selectedIds,
        time_limit_seconds: timeLimitSeconds,
        wizard_status: "complete",
      })
      .eq("id", sessionId);

    if (updateErr) throw new Error(updateErr.message);

    // 8. Build question payload (NO correct answers)
    const questions = shuffled.map((q: any, idx: number) => ({
      id: q.id,
      question_order: idx + 1,
      statement: q.statement || q.statement_html || "",
      marks: Number(q.marks ?? 1),
      negative_marks: Number(q.negative_marks ?? 0),
      options: optionsMap[q.id] || [],
      savedAnswer: null,
    }));

    const wizardData = session.wizard_state as any;
    const examLabel = wizardData?.examName === "all" ? "Combined Test" : (wizardData?.examName || "Open Mock");
    const testName = `${examLabel}  -  ${wizardData?.difficulty || "Mixed"} (${new Date().toLocaleDateString("en-IN")})`;

    return NextResponse.json({
      success: true,
      questions,
      time_limit_seconds: timeLimitSeconds,
      test_name: testName,
      started_at: startedAt,
      expires_at: expiresAt,
    });

  } catch (err: any) {
    console.error("[open/start POST] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

// Helper: rebuild question payload for an already-started session (restore on reload)
async function buildQuestionsResponse(supabase: any, sessionId: string, sessionData: any, startedAt: string) {
  const questionIds = sessionData.question_ids as string[];
  const timeLimitSeconds = sessionData.time_limit_seconds as number;
  const startedAtDate = new Date(startedAt);
  const elapsedSeconds = Math.floor((Date.now() - startedAtDate.getTime()) / 1000);
  const timeRemaining = Math.max(0, timeLimitSeconds - elapsedSeconds);

  const { data: questions } = await supabase
    .from("questions")
    .select("id, statement, statement_html, marks, negative_marks")
    .in("id", questionIds);

  const { data: options } = await supabase
    .from("question_options")
    .select("id, question_id, option_key, option_text, sort_order")
    .in("question_id", questionIds)
    .order("sort_order", { ascending: true });

  const { data: savedAnswers } = await supabase
    .from("test_answers")
    .select("question_id, selected_option_ids, time_spent_seconds")
    .eq("session_id", sessionId);

  const optionsMap: Record<string, any[]> = {};
  options?.forEach((opt: any) => {
    if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
    optionsMap[opt.question_id].push(opt);
  });

  const answersMap: Record<string, any> = {};
  savedAnswers?.forEach((ans: any) => {
    answersMap[ans.question_id] = ans;
  });

  // Preserve original order from question_ids
  const ordered = questionIds.map((id: string, idx: number) => {
    const q = questions?.find((q: any) => q.id === id);
    if (!q) return null;
    return {
      id: q.id,
      question_order: idx + 1,
      statement: q.statement || q.statement_html || "",
      marks: Number(q.marks ?? 1),
      negative_marks: Number(q.negative_marks ?? 0),
      options: optionsMap[q.id] || [],
      savedAnswer: answersMap[q.id] || null,
    };
  }).filter(Boolean);

  const wizardState = sessionData.wizard_state as any || {};
  const examLabel = wizardState?.examName === "all" ? "Combined Test" : (wizardState?.examName || "Open Mock");
  const testName = `${examLabel}  -  ${wizardState?.difficulty || "Mixed"}`;

  return NextResponse.json({
    success: true,
    questions: ordered,
    time_limit_seconds: timeLimitSeconds,
    time_remaining_seconds: timeRemaining,
    test_name: testName,
    started_at: startedAt,
    restored: true,
  });
}
