import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SubscriptionService } from "@/lib/services/subscription.service";

/**
 * POST /api/student/mocks/open/session
 * Creates a new Open Mock session (no pre-curated mock  -  questions generated dynamically).
 * Returns { sessionId } which the client uses to enter the wizard flow.
 *
 * Security:
 *  - Auth required (Supabase JWT)
 *  - Role: student | aspirant
 *  - Entitlement: active subscription or free trial
 *  - Prevents duplicate active open mock sessions per user
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    // 1. Verify role
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = ((rolesData as any)?.roles?.code || "student").toLowerCase();

    if (!["student", "aspirant"].includes(userRole)) {
      return NextResponse.json({ error: "Role not eligible for open mock" }, { status: 403 });
    }

    // 2. Verify subscription / trial entitlement
    let entitlement = null;
    try {
      entitlement = await SubscriptionService.getSubscriptionEntitlement(user.id);
    } catch (e: any) {
      console.error("[open/session] Entitlement check failed:", e.message);
    }

    if (!entitlement || !entitlement.hasPremiumAccess) {
      return NextResponse.json({
        error: "Subscription Expired",
        message: "You must have an active subscription or free trial to attempt mock exams.",
      }, { status: 402 });
    }

    // 3. Check for duplicate active open mock session
    const { data: existingSession } = await supabase
      .from("test_sessions")
      .select("id, status, wizard_step, wizard_status")
      .eq("user_id", user.id)
      .eq("mock_session_type", "open")
      .in("status", ["created", "active", "paused"])
      .maybeSingle();

    if (existingSession) {
      // Resume existing open mock session
      return NextResponse.json({
        success: true,
        sessionId: existingSession.id,
        resumed: true,
        wizard_step: existingSession.wizard_step,
        wizard_status: existingSession.wizard_status,
        message: "Resuming your existing open mock session.",
      });
    }

    // 4. Fetch open_mock_config for time_limit_seconds
    const { data: configSetting } = await supabase
      .from("system_settings")
      .select("value")
      .eq("key", "open_mock_config")
      .maybeSingle();

    const config = (configSetting?.value as any) || {};
    const durationMins = Number(config.duration_mins ?? 45);
    const timeLimitSeconds = durationMins * 60;

    // 5. Create new open mock session
    const { data: newSession, error: insertErr } = await supabase
      .from("test_sessions")
      .insert({
        mock_id: null,
        user_id: user.id,
        mock_session_type: "open",
        status: "created",
        wizard_step: 1,
        wizard_status: "pending",
        wizard_state: {},
        time_limit_seconds: timeLimitSeconds,
        attempt_number: 1,
      })
      .select("id")
      .single();

    if (insertErr || !newSession) {
      console.error("[open/session] Insert error:", insertErr?.message);
      return NextResponse.json({ error: "Failed to initialize open mock session" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      sessionId: newSession.id,
      resumed: false,
      message: "Open mock session created. Proceed to wizard.",
    });

  } catch (err: any) {
    console.error("[open/session POST] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
