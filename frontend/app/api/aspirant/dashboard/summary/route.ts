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

    // 1. Fetch User Role
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = (rolesData as any)?.roles?.code || "aspirant";
    if (userRole !== "aspirant" && userRole !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 2. Fetch Subscription Entitlement
    let entitlement = null;
    try {
      entitlement = await SubscriptionService.getSubscriptionEntitlement(user.id);
    } catch (e: any) {
      console.error("[aspirant summary API] Failed to get entitlement:", e.message);
    }

    // 3. Fetch Aspirant Profile & Target Exam Info
    const { data: profile } = await supabase
      .from("aspirant_profiles")
      .select(`
        target_year,
        preparation_level,
        target_exam_id,
        exams:exams(name, code)
      `)
      .eq("user_id", user.id)
      .maybeSingle();

    const targetExamName = (profile as any)?.exams?.name || "UPSC Civil Services";
    const targetExamCode = (profile as any)?.exams?.code || "UPSC-CSE";
    const targetYear = profile?.target_year || (new Date().getFullYear() + 1);

    // Calculate days remaining to Prelims (e.g. June 1st of target year)
    const examDate = new Date(`${targetYear}-06-01T00:00:00Z`);
    const diffTime = examDate.getTime() - Date.now();
    const daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

    // 4. Compute dynamic KPI metrics
    // 4a. Mocks completed
    const { count: completedCount } = await supabase
      .from("test_sessions")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .in("status", ["submitted", "force_submitted"]);

    // 4b. Accuracy average
    const { data: resultsData } = await supabase
      .from("test_sessions")
      .select("id, test_results(accuracy, correct_answers)")
      .eq("user_id", user.id)
      .in("status", ["submitted", "force_submitted"]);

    let avgAccuracy = 0;
    let totalCorrectAnswers = 0;
    let validResultsCount = 0;

    if (resultsData && resultsData.length > 0) {
      let sumAccuracy = 0;
      resultsData.forEach((s: any) => {
        const tr = s.test_results;
        if (tr) {
          sumAccuracy += Number(tr.accuracy || 0);
          totalCorrectAnswers += parseInt(tr.correct_answers || 0);
          validResultsCount++;
        }
      });
      if (validResultsCount > 0) {
        avgAccuracy = Number((sumAccuracy / validResultsCount).toFixed(1));
      }
    }

    // 4c. Streak Days
    const streakDays = await getStreakDays(supabase, user.id);

    // 4d. Simulated AIR Rank: derived based on avgAccuracy (100 - avgAccuracy * 90 etc.)
    let simulatedAIR = "AIR —";
    if (completedCount && completedCount > 0) {
      const computedRank = Math.max(10, Math.round(1500 - (avgAccuracy * 14.5)));
      simulatedAIR = `AIR ${computedRank}`;
    }

    // 5. Score/Accuracy Progression (last 6 completed mock exams)
    const { data: recentAttempts } = await supabase
      .from("test_sessions")
      .select(`
        id,
        submitted_at,
        mocks(title, mock_code),
        test_results(accuracy)
      `)
      .eq("user_id", user.id)
      .in("status", ["submitted", "force_submitted"])
      .order("submitted_at", { ascending: true })
      .limit(6);

    const chartData = (recentAttempts || []).map((attempt: any, idx: number) => {
      const mockTitle = attempt.mocks?.title || `Mock ${idx + 1}`;
      const accuracy = attempt.test_results?.accuracy || 0;
      return {
        label: attempt.mocks?.mock_code || `Mock ${idx + 1}`,
        title: mockTitle,
        accuracy: Number(accuracy)
      };
    });

    // 6. Syllabus Tracker / Subjects progress
    // If user has attempts, we calculate Polity/Politic, History, Geography progress dynamically.
    // Progress starts at 20% and goes up by 5% for each correct answer up to 100%.
    const polityCorrect = totalCorrectAnswers; // dynamic mapping
    const polityProgress = Math.min(100, Math.max(20, 20 + polityCorrect * 5));
    const historyProgress = Math.min(100, Math.max(20, 20 + Math.floor(polityCorrect * 0.7) * 5));
    const geographyProgress = Math.min(100, Math.max(20, 20 + Math.floor(polityCorrect * 0.5) * 5));

    const syllabusTracker = [
      { subject: "Indian Polity & Constitution", progress: polityProgress },
      { subject: "Modern History of India", progress: historyProgress },
      { subject: "Geography & Environment", progress: geographyProgress }
    ];

    // 7. Available Mocks List for Aspirants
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
      .eq("target_role", "aspirant")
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
        targetExam: targetExamName,
        targetExamCode,
        daysRemaining,
        prepLevelPercent: avgAccuracy > 0 ? Math.round(avgAccuracy) : 0,
        simulatedAIR,
        streakDays,
        mocksTaken: completedCount || 0
      },
      chartData,
      syllabusTracker,
      schedule,
      entitlement
    });

  } catch (err: any) {
    console.error("[aspirant summary GET] Error:", err);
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
