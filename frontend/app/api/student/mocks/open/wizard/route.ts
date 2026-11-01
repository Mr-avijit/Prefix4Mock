import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/student/mocks/open/wizard
 * Saves wizard step progress. DB is the authoritative source of truth for step number.
 * Client sends current selections; server validates and advances the step.
 *
 * Body: {
 *   sessionId: string,
 *   language?: string,
 *   categoryId?: string,
 *   categoryName?: string,
 *   examId?: string,
 *   examName?: string,
 *   difficulty?: string,
 *   termsChecked?: boolean,
 * }
 *
 * Returns: { wizard_step: number, wizard_status: string }
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const body = await request.json();
    const { sessionId, language, categoryId, categoryName, examId, examName, difficulty, termsChecked } = body;

    if (!sessionId) {
      return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
    }

    // 1. Load current session (ownership check + status check)
    const { data: session, error: sessErr } = await supabase
      .from("test_sessions")
      .select("id, user_id, status, mock_session_type, wizard_step, wizard_status, wizard_state")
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

    if (!["created", "active"].includes(session.status)) {
      return NextResponse.json({ error: "Session is not in a modifiable state" }, { status: 400 });
    }

    // 2. Build updated wizard state (merge incoming fields into existing state)
    const currentState = (session.wizard_state as any) || {};
    const updatedState: Record<string, any> = { ...currentState };

    if (language !== undefined)     updatedState.language     = language;
    if (categoryId !== undefined)   updatedState.categoryId   = categoryId;
    if (categoryName !== undefined) updatedState.categoryName = categoryName;
    if (examId !== undefined)       updatedState.examId       = examId;
    if (examName !== undefined)     updatedState.examName     = examName;
    if (difficulty !== undefined)   updatedState.difficulty   = difficulty;
    if (termsChecked !== undefined) updatedState.termsChecked = !!termsChecked;

    // 3. Determine next wizard step from the state (server-authoritative)
    let nextStep = 1;
    if (updatedState.language)     nextStep = 2;
    if (updatedState.categoryId)   nextStep = 3;
    if (updatedState.examName)     nextStep = 4;
    if (updatedState.difficulty)   nextStep = 5;
    if (updatedState.termsChecked) nextStep = 6;

    // Determine wizard status
    const wizardStatus = (nextStep >= 6 && updatedState.termsChecked) ? "ready" : "pending";

    // 4. Persist to DB
    const { error: updateErr } = await supabase
      .from("test_sessions")
      .update({
        wizard_state: updatedState,
        wizard_step: nextStep,
        wizard_status: wizardStatus,
      })
      .eq("id", sessionId);

    if (updateErr) throw new Error(updateErr.message);

    return NextResponse.json({
      success: true,
      wizard_step: nextStep,
      wizard_status: wizardStatus,
      wizard_state: updatedState,
    });

  } catch (err: any) {
    console.error("[open/wizard POST] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
