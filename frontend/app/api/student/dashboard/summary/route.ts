import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SubscriptionService } from "@/lib/services/subscription.service";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    // 1. Fetch User Role to verify role
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = (rolesData as any)?.roles?.code || "student";
    if (userRole !== "student" && userRole !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 2. Fetch Subscription Entitlement Details
    let entitlement = null;
    try {
      entitlement = await SubscriptionService.getSubscriptionEntitlement(user.id);
    } catch (e: any) {
      console.error("[summary API] Failed to get entitlement:", e.message);
    }

    // 3. Compute KPI metrics from DB
    // 3a. Mocks completed
    const { count: completedCount } = await supabase
      .from("test_sessions")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .in("status", ["submitted", "force_submitted"]);

    // 3b. Average Score and Correct Answers / XP
    const { data: resultsData } = await supabase
      .from("test_sessions")
      .select("id, score, mocks(total_marks), test_results(percentage, correct_answers)")
      .eq("user_id", user.id)
      .in("status", ["submitted", "force_submitted"]);

    let avgScore = 0;
    let totalCorrectAnswers = 0;
    let validResultsCount = 0;

    if (resultsData && resultsData.length > 0) {
      let sumPercentage = 0;
      resultsData.forEach((s: any) => {
        const tr = Array.isArray(s.test_results) ? s.test_results[0] : s.test_results;
        const mock = Array.isArray(s.mocks) ? s.mocks[0] : s.mocks;
        // Prefer test_results.percentage; fall back to (session.score / mock.total_marks * 100)
        const pct = tr?.percentage != null
          ? Number(tr.percentage)
          : mock?.total_marks
            ? (Number(s.score || 0) / Number(mock.total_marks)) * 100
            : 0;
        sumPercentage += pct;
        totalCorrectAnswers += parseInt(tr?.correct_answers || 0);
        validResultsCount++;
      });
      if (validResultsCount > 0) {
        avgScore = Number((sumPercentage / validResultsCount).toFixed(1));
      }
    }

    // 3c. Study Time (sum of time_spent_seconds in test_sessions)
    const { data: sessionsTime } = await supabase
      .from("test_sessions")
      .select("time_spent_seconds")
      .eq("user_id", user.id);

    let totalSeconds = 0;
    if (sessionsTime) {
      sessionsTime.forEach((s: any) => {
        totalSeconds += s.time_spent_seconds || 0;
      });
    }
    const hrs = (totalSeconds / 3600).toFixed(1);

    // 3d. XP Achievements: derived as (correct_answers * 10) + (completions * 50)
    const xpPoints = (totalCorrectAnswers * 10) + ((completedCount || 0) * 50);

    // 3e. Streak Days calculation
    const streakDays = await getStreakDays(supabase, user.id);

    // 4. Fetch Score Progression (last 6 completed mock exams)
    const { data: recentAttempts } = await supabase
      .from("test_sessions")
      .select(`
        id,
        submitted_at,
        mocks(title, mock_code),
        test_results(percentage)
      `)
      .eq("user_id", user.id)
      .in("status", ["submitted", "force_submitted"])
      .order("submitted_at", { ascending: true })
      .limit(6);

    const chartData = (recentAttempts || []).map((attempt: any, idx: number) => {
      const mockTitle = attempt.mocks?.title || `Mock ${idx + 1}`;
      const percentage = attempt.test_results?.percentage || 0;
      return {
        label: attempt.mocks?.mock_code || `Mock ${idx + 1}`,
        title: mockTitle,
        score: Number(percentage)
      };
    });

    // 5. Fetch Study Schedule (e.g. available or upcoming mocks)
    const { data: upcomingMocks } = await supabase
      .from("mocks")
      .select(`
        id,
        title,
        status,
        target_role,
        scheduled_at,
        starts_at
      `)
      .eq("target_role", "student")
      .eq("status", "live")
      .order("created_at", { ascending: false })
      .limit(3);

    const schedule = (upcomingMocks || []).map((m: any) => ({
      id: m.id,
      title: m.title,
      dateText: m.starts_at 
        ? new Date(m.starts_at).toLocaleDateString("en-IN", { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        : "Available Anytime"
    }));

    return NextResponse.json({
      success: true,
      stats: {
        mocksTaken: completedCount || 0,
        avgScore,
        timeSpent: `${hrs} hrs`,
        xpPoints,
        streakDays,
        targetScore: 85
      },
      chartData,
      schedule,
      entitlement
    });
  } catch (err: any) {
    console.error("[summary GET] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

async function getStreakDays(supabase: any, userId: string): Promise<number> {
  const { data, error } = await supabase
    .from("test_sessions")
    .select("created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data || data.length === 0) return 0;

  const dates = data.map((d: any) => new Date(d.created_at).toDateString());
  const uniqueDates = Array.from(new Set(dates)).map(d => new Date(d as string));

  let streak = 0;
  let current = new Date();
  current.setHours(0, 0, 0, 0);

  // Check if there's an attempt today
  const hasAttemptToday = uniqueDates.some(d => d.getTime() === current.getTime());

  if (!hasAttemptToday) {
    // Check if there was an attempt yesterday
    const yesterday = new Date(current.getTime() - 24 * 60 * 60 * 1000);
    const hasAttemptYesterday = uniqueDates.some(d => d.getTime() === yesterday.getTime());
    if (!hasAttemptYesterday) {
      return 0;
    }
    // Start streak count from yesterday
    current = yesterday;
  }

  while (true) {
    const hasAttempt = uniqueDates.some(d => d.getTime() === current.getTime());
    if (hasAttempt) {
      streak++;
      current = new Date(current.getTime() - 24 * 60 * 60 * 1000);
    } else {
      break;
    }
  }
  return streak;
}
