import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const body = await request.json();
    const { sessionId, timeSpentSeconds } = body;

    if (!sessionId) {
      return NextResponse.json({ error: "Missing sessionId parameter" }, { status: 400 });
    }

    // 1. Fetch test session and verify ownership & status
    const { data: session, error: sessErr } = await supabase
      .from("test_sessions")
      .select("id, mock_id, user_id, status, started_at, mock_session_type, question_ids, wizard_state")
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

    const isOpenMock = session.mock_session_type === "open";
    let questionIds: string[] = [];
    let questionRules: Record<string, { marks: number; negative_marks: number }> = {};
    let totalMarks = 0;

    if (isOpenMock) {
      // ── Open Mock Evaluation Flow ──
      if (!session.question_ids || !Array.isArray(session.question_ids)) {
        return NextResponse.json({ error: "Open mock session has no questions generated" }, { status: 400 });
      }
      questionIds = session.question_ids as string[];

      // Fetch question marks dynamically (never trust client)
      const { data: qs } = await supabase
        .from("questions")
        .select("id, marks, negative_marks")
        .in("id", questionIds);

      // Fetch config for fallbacks
      const { data: configSetting } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "open_mock_config")
        .maybeSingle();
      const config = (configSetting?.value as any) || {};
      const fallbackCorrect = Number(config.marks_correct ?? 1.00);
      const fallbackNegative = Number(config.marks_negative ?? 0.25);

      qs?.forEach((q: any) => {
        const m = Number(q.marks ?? fallbackCorrect);
        const nm = Number(q.negative_marks ?? fallbackNegative);
        questionRules[q.id] = { marks: m, negative_marks: nm };
        totalMarks += m;
      });

    } else {
      // ── Live Mock Evaluation Flow ──
      const { data: mock } = await supabase
        .from("mocks")
        .select("id, total_marks, negative_marks")
        .eq("id", session.mock_id)
        .single();

      if (!mock) {
        return NextResponse.json({ error: "Mock not found" }, { status: 404 });
      }

      const { data: mockQuestions } = await supabase
        .from("mock_questions")
        .select(`
          question_id,
          marks_override,
          negative_marks_override,
          question:questions(id, marks, negative_marks)
        `)
        .eq("mock_id", session.mock_id);

      if (!mockQuestions || mockQuestions.length === 0) {
        return NextResponse.json({ error: "Mock has no questions associated" }, { status: 400 });
      }

      questionIds = mockQuestions.map((mq: any) => mq.question_id);

      mockQuestions.forEach((mq: any) => {
        const q = mq.question as any;
        const m = Number(mq.marks_override || q?.marks || 1);
        const nm = Number(mq.negative_marks_override || q?.negative_marks || 0);
        questionRules[mq.question_id] = { marks: m, negative_marks: nm };
        totalMarks += m;
      });
    }

    // 2. Fetch correct options
    const { data: correctOptions } = await supabase
      .from("question_options")
      .select("id, question_id")
      .in("question_id", questionIds)
      .eq("is_correct", true);

    const correctOptionsMap: Record<string, string[]> = {};
    correctOptions?.forEach((opt: any) => {
      if (!correctOptionsMap[opt.question_id]) {
        correctOptionsMap[opt.question_id] = [];
      }
      correctOptionsMap[opt.question_id].push(opt.id);
    });

    // 3. Fetch student's answers
    const { data: savedAnswers } = await supabase
      .from("test_answers")
      .select("*")
      .eq("session_id", sessionId);

    const studentAnswersMap: Record<string, any> = {};
    savedAnswers?.forEach((ans: any) => {
      studentAnswersMap[ans.question_id] = ans;
    });

    // 4. Evaluate answers
    let attemptedCount = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let computedScore = 0;

    for (const qId of questionIds) {
      const rule = questionRules[qId] || { marks: 1, negative_marks: 0 };
      const studentAns = studentAnswersMap[qId];

      if (!studentAns || !studentAns.selected_option_ids || studentAns.selected_option_ids.length === 0) {
        continue;
      }

      attemptedCount++;
      const selectedIds = Array.isArray(studentAns.selected_option_ids)
        ? studentAns.selected_option_ids
        : JSON.parse(JSON.stringify(studentAns.selected_option_ids));

      const correctIds = correctOptionsMap[qId] || [];
      const isCorrect = selectedIds.length === correctIds.length &&
        selectedIds.every((id: string) => correctIds.includes(id));

      let marksAwarded = 0;
      if (isCorrect) {
        correctCount++;
        marksAwarded = rule.marks;
        computedScore += rule.marks;
      } else {
        incorrectCount++;
        marksAwarded = -rule.negative_marks;
        computedScore -= rule.negative_marks;
      }

      // Update test_answers with server-evaluated correctness
      await supabase
        .from("test_answers")
        .update({
          is_correct: isCorrect,
          marks_awarded: marksAwarded
        })
        .eq("id", studentAns.id);
    }

    const unansweredCount = questionIds.length - attemptedCount;
    const scorePercentage = totalMarks > 0 ? Number(((computedScore / totalMarks) * 100).toFixed(2)) : 0;
    const accuracy = attemptedCount > 0 ? Number(((correctCount / attemptedCount) * 100).toFixed(2)) : 0;

    // Time spent calculation
    let elapsedSeconds = Number(timeSpentSeconds || 0);
    if (!elapsedSeconds && session.started_at) {
      elapsedSeconds = Math.round((Date.now() - new Date(session.started_at).getTime()) / 1000);
    }

    // 5. Update session record
    const { error: sessUpErr } = await supabase
      .from("test_sessions")
      .update({
        status: "submitted",
        score: computedScore,
        accuracy: accuracy,
        time_spent_seconds: elapsedSeconds,
        submitted_at: new Date().toISOString()
      })
      .eq("id", sessionId);

    if (sessUpErr) throw new Error(sessUpErr.message);

    // 6. Insert results record (with wizard snapshot if open mock)
    const { error: resultErr } = await supabase
      .from("test_results")
      .insert({
        session_id: sessionId,
        total_questions: questionIds.length,
        attempted_questions: attemptedCount,
        correct_answers: correctCount,
        incorrect_answers: incorrectCount,
        unanswered_questions: unansweredCount,
        total_marks: totalMarks,
        score: computedScore,
        percentage: scorePercentage,
        accuracy: accuracy,
        wizard_config: isOpenMock ? session.wizard_state : null,
        result_data: {
          evaluated_at: new Date().toISOString(),
          evaluation_source: "server-route"
        }
      });

    if (resultErr) throw new Error(resultErr.message);

    return NextResponse.json({
      success: true,
      result: {
        score: computedScore,
        percentage: scorePercentage,
        accuracy,
        correctAnswers: correctCount,
        attemptedQuestions: attemptedCount
      }
    });

  } catch (err: any) {
    console.error("[submit POST] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

