import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SubscriptionService } from "@/lib/services/subscription.service";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const body = await request.json();
    const { mockId } = body;

    if (!mockId) {
      return NextResponse.json({ error: "Missing mockId parameter" }, { status: 400 });
    }

    // 1. Verify User Role
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = ((rolesData as any)?.roles?.code || "student").toLowerCase();

    // 2. Fetch the mock to verify status & role access
    const { data: mock, error: mockErr } = await supabase
      .from("mocks")
      .select("id, status, target_role, duration_seconds")
      .eq("id", mockId)
      .maybeSingle();

    if (mockErr || !mock) {
      return NextResponse.json({ error: "Mock exam not found" }, { status: 404 });
    }

    if (mock.status !== "live") {
      return NextResponse.json({ error: "Selected mock is not live or available" }, { status: 400 });
    }

    if (mock.target_role !== userRole && mock.target_role !== "all") {
      return NextResponse.json({ error: "Unauthorized to access this mock category" }, { status: 403 });
    }

    // 3. Verify Subscription / Trial Entitlement (Server-side Enforcement)
    let entitlement = null;
    try {
      entitlement = await SubscriptionService.getSubscriptionEntitlement(user.id);
    } catch (e: any) {
      console.error("[start API] Entitlement check failed:", e.message);
    }

    if (!entitlement || !entitlement.hasPremiumAccess) {
      return NextResponse.json({
        error: "Subscription Expired",
        message: "You must have an active subscription or free trial to attempt mock exams."
      }, { status: 402 }); // 402 Payment Required
    }

    // 4. Duplicate Check (Check for an active ongoing session for this mock & user)
    const { data: existingSession } = await supabase
      .from("test_sessions")
      .select("id, status")
      .eq("user_id", user.id)
      .eq("mock_id", mockId)
      .in("status", ["created", "active", "paused"])
      .maybeSingle();

    if (existingSession) {
      return NextResponse.json({
        success: false,
        sessionId: existingSession.id,
        status: "conflict",
        message: "An active session already exists for this mock. Please submit or wait for it to expire before starting a new attempt."
      }, { status: 409 });
    }

    // 5. Fetch count of prior completed/submitted attempts to calculate next attempt_number
    const { count: priorAttemptsCount } = await supabase
      .from("test_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("mock_id", mockId)
      .in("status", ["submitted", "expired", "abandoned", "force_submitted"]);

    const nextAttemptNumber = (priorAttemptsCount || 0) + 1;

    // 6. Create a new test session record
    const expiresAt = new Date(Date.now() + mock.duration_seconds * 1000).toISOString();
    
    const { data: newSession, error: insertErr } = await supabase
      .from("test_sessions")
      .insert({
        mock_id: mockId,
        user_id: user.id,
        status: "active",
        started_at: new Date().toISOString(),
        expires_at: expiresAt,
        score: 0.00,
        accuracy: 0.00,
        time_spent_seconds: 0,
        attempt_number: nextAttemptNumber
      })
      .select("id")
      .single();

    if (insertErr || !newSession) {
      console.error("[start API] Insertion error:", insertErr?.message);
      return NextResponse.json({ error: "Failed to initialize exam session" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      sessionId: newSession.id,
      status: "success",
      message: "Session initialized successfully."
    });

  } catch (err: any) {
    console.error("[start POST] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
