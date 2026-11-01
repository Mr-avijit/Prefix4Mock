import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/student/mocks/open/config
 * Returns wizard configuration: languages, difficulty options, instructions text,
 * and mock metadata (question count, duration, marks, negative marks).
 * Values come from system_settings.open_mock_config.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const { data: configSetting } = await supabase
      .from("system_settings")
      .select("value")
      .eq("key", "open_mock_config")
      .maybeSingle();

    const config = (configSetting?.value as any) || {};

    return NextResponse.json({
      success: true,
      question_count: config.question_count ?? 30,
      duration_mins: config.duration_mins ?? 45,
      marks_correct: config.marks_correct ?? 1.00,
      marks_negative: config.marks_negative ?? 0.25,
      languages: config.languages ?? ["English", "Bengali", "Hindi"],
      difficulties: config.difficulties ?? [
        { code: "easy",     name: "Easy",     desc: "Basic fundamentals",    icon: "sentiment_satisfied" },
        { code: "medium",   name: "Medium",   desc: "Standard questions",    icon: "sentiment_neutral" },
        { code: "hard",     name: "Hard",     desc: "Advanced challenges",   icon: "sentiment_extremely_dissatisfied" },
        { code: "adaptive", name: "Adaptive", desc: "Scales with score",     icon: "psychology" },
        { code: "mixed",    name: "Mixed",    desc: "Mixed difficulty pool", icon: "tune" },
      ],
      instructions: config.instructions ??
        "This is a secure assessment session. Switching windows or tabs is monitored. Ensure you are in a distraction-free environment before proceeding.",
    });

  } catch (err: any) {
    console.error("[open/config GET] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
