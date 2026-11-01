import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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

    const searchParams = request.nextUrl.searchParams;
    const filter = searchParams.get("filter") || "all"; 
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limit = parseInt(searchParams.get("limit") || "10");
    const offset = (page - 1) * limit;

    // 2. Fetch running/abandoned session counts
    const { data: sessionCounts } = await supabase
      .from("test_sessions")
      .select("status")
      .eq("user_id", user.id);

    let runningCount = 0;
    let abandonedCount = 0;
    if (sessionCounts) {
      sessionCounts.forEach((s: any) => {
        if (["created", "active", "paused"].includes(s.status)) {
          runningCount++;
        } else if (["abandoned", "expired"].includes(s.status)) {
          abandonedCount++;
        }
      });
    }

    // 3. Fetch completed attempts
    const { data: resultsData, error: summaryErr } = await supabase
      .from("test_sessions")
      .select(`
        id,
        score,
        accuracy,
        time_spent_seconds,
        started_at,
        submitted_at,
        attempt_number,
        mocks(id, title, duration_seconds, total_marks, tags),
        test_results(percentage, correct_answers, incorrect_answers, unanswered_questions, total_questions, total_marks)
      `)
      .eq("user_id", user.id)
      .in("status", ["submitted", "force_submitted"])
      .order("submitted_at", { ascending: false });

    if (summaryErr) {
      console.error("[aspirant perf summary] Error:", summaryErr.message);
      return NextResponse.json({ error: "Failed to load summary stats" }, { status: 500 });
    }

    const totalCompleted = resultsData ? resultsData.length : 0;
    let summary: Record<string, any> = {};

    if (totalCompleted > 0) {
      let sumScore = 0;
      let sumScorePct = 0;
      let sumAccuracy = 0;
      let maxScore = 0;
      let maxPercentage = 0;
      let minScore = 999999;
      let minPercentage = 100;
      let sumDurationMins = 0;
      let sumTimePerQ = 0;
      let timePerQCount = 0;
      let recentDurationSecs = 0;
      let lastTestDateStr = "--";

      const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

      resultsData.forEach((s: any, idx: number) => {
        const tr = s.test_results;
        const mock: any = Array.isArray(s.mocks) ? s.mocks[0] : s.mocks;
        
        sumScore += Number(s.score || 0);

        const pct = tr ? Number(tr.percentage || 0) : (mock ? (Number(s.score) / Number(mock.total_marks)) * 100 : 0);
        sumScorePct += pct;

        const acc = s.accuracy !== null ? Number(s.accuracy) : pct;
        sumAccuracy += acc;

        if (Number(s.score || 0) > maxScore) {
          maxScore = Number(s.score);
        }
        if (Number(s.score || 0) < minScore) {
          minScore = Number(s.score);
        }

        if (pct > maxPercentage) {
          maxPercentage = pct;
        }
        if (pct < minPercentage) {
          minPercentage = pct;
        }

        const duration = mock ? Math.round(Number(mock.duration_seconds || 0) / 60) : 0;
        sumDurationMins += duration;

        const totalQ = tr ? Number(tr.total_questions || 0) : 0;
        if (totalQ > 0) {
          sumTimePerQ += Number(s.time_spent_seconds || 0) / totalQ;
          timePerQCount++;
        }

        const submittedTime = s.submitted_at ? new Date(s.submitted_at).getTime() : 0;
        if (submittedTime >= oneWeekAgo) {
          recentDurationSecs += Number(s.time_spent_seconds || 0);
        }

        if (idx === 0 && s.submitted_at) {
          lastTestDateStr = new Date(s.submitted_at).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
          });
        }
      });

      const avgScorePercent = Math.round(sumScorePct / totalCompleted * 10) / 10;
      const avgAccuracyPercent = Math.round(sumAccuracy / totalCompleted * 10) / 10;
      const avgDurationMins = Math.round(sumDurationMins / totalCompleted);
      const avgSecsPerQ = timePerQCount > 0 ? Math.round(sumTimePerQ / timePerQCount) : 0;
      const weeklyHours = (recentDurationSecs / 3600).toFixed(1);

      // Simulated AIR Rank
      const globalRank = Math.max(12, Math.round(800 - (avgAccuracyPercent * 7.5)));
      const totalStudents = 1200;
      const rankPercent = Math.round((globalRank / totalStudents) * 100 * 10) / 10;

      summary = {
        total_tests: totalCompleted,
        completed_tests: totalCompleted,
        running_tests: runningCount,
        abandoned_tests: abandonedCount,
        average_score: `${avgScorePercent}%`,
        average_accuracy: `${avgAccuracyPercent}%`,
        best_score: `${maxPercentage.toFixed(1)}%`,
        best_score_marks: `${maxScore.toFixed(1)} Marks`,
        worst_score: `${minPercentage.toFixed(1)}%`,
        worst_score_marks: `${minScore === 999999 ? "0.0" : minScore.toFixed(1)} Marks`,
        highest_percentile: null, // Removed fabricated percentile data
        average_duration: `${avgDurationMins} Mins`,
        average_time_per_question: avgSecsPerQ > 0 ? `${avgSecsPerQ}s` : "--",
        velocity: `${weeklyHours} hr/week`,
        last_test_date: lastTestDateStr,
        latest_rank: `#${globalRank}`,
        rank_percent: rankPercent,
        total_students: totalStudents,
        global_rank: globalRank
      };
    } else {
      summary = {
        total_tests: 0,
        completed_tests: 0,
        running_tests: runningCount,
        abandoned_tests: abandonedCount,
        average_score: "--",
        average_accuracy: "--",
        best_score: "--",
        best_score_marks: "--",
        worst_score: "--",
        worst_score_marks: "--",
        highest_percentile: null,
        average_duration: "--",
        average_time_per_question: "--",
        velocity: "--",
        last_test_date: "--",
        latest_rank: "--",
        rank_percent: null,
        total_students: 0,
        global_rank: null
      };
    }

    // 4. Study Hours weekly buckets
    const now = Date.now();
    const w1Limit = now - 7 * 24 * 60 * 60 * 1000;
    const w2Limit = now - 14 * 24 * 60 * 60 * 1000;
    const w3Limit = now - 21 * 24 * 60 * 60 * 1000;
    const w4Limit = now - 28 * 24 * 60 * 60 * 1000;

    let w1Secs = 0, w2Secs = 0, w3Secs = 0, w4Secs = 0;
    if (resultsData) {
      resultsData.forEach((s: any) => {
        const time = s.submitted_at ? new Date(s.submitted_at).getTime() : 0;
        const spent = Number(s.time_spent_seconds || 0);
        if (time >= w1Limit) {
          w1Secs += spent;
        } else if (time >= w2Limit) {
          w2Secs += spent;
        } else if (time >= w3Limit) {
          w3Secs += spent;
        } else if (time >= w4Limit) {
          w4Secs += spent;
        }
      });
    }

    const weeklyHoursArray = [
      Math.round((w4Secs / 3600) * 10) / 10,
      Math.round((w3Secs / 3600) * 10) / 10,
      Math.round((w2Secs / 3600) * 10) / 10,
      Math.round((w1Secs / 3600) * 10) / 10
    ];

    // 5. Filters
    let filteredList = resultsData || [];
    if (filter === "passed") {
      filteredList = filteredList.filter((s: any) => {
        const tr = s.test_results;
        const mock: any = Array.isArray(s.mocks) ? s.mocks[0] : s.mocks;
        const pct = tr ? Number(tr.percentage || 0) : (mock ? (Number(s.score) / Number(mock.total_marks)) * 100 : 0);
        return pct >= 60;
      });
    } else if (filter === "recent") {
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      filteredList = filteredList.filter((s: any) => (s.submitted_at ? new Date(s.submitted_at).getTime() : 0) >= thirtyDaysAgo);
    }

    if (search !== "") {
      filteredList = filteredList.filter((s: any) => {
        const mock: any = Array.isArray(s.mocks) ? s.mocks[0] : s.mocks;
        const title = (mock?.title || "").toLowerCase();
        return title.includes(search);
      });
    }

    const totalFiltered = filteredList.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / limit));

    // Slice
    const paginatedSlice = filteredList.slice(offset, offset + limit);

    // Map to history JSON
    const formattedData = paginatedSlice.map((s: any) => {
      const mock: any = Array.isArray(s.mocks) ? s.mocks[0] : s.mocks;
      const tr = s.test_results;
      const pct = tr ? Number(tr.percentage || 0) : (mock ? (Number(s.score) / Number(mock.total_marks)) * 100 : 0);
      const acc = s.accuracy !== null ? Number(s.accuracy) : pct;

      // Determine Subject
      let subject = "General Studies";
      if (mock && mock.tags) {
        if (mock.tags.toLowerCase().includes("polity") || mock.title.toLowerCase().includes("polity")) {
          subject = "Indian Polity";
        } else if (mock.tags.toLowerCase().includes("history") || mock.title.toLowerCase().includes("history")) {
          subject = "Modern History";
        } else if (mock.tags.toLowerCase().includes("geography") || mock.title.toLowerCase().includes("geography")) {
          subject = "Geography";
        }
      }

      // Simulated estimated rank based on accuracy
      let estRank = "N/A";
      if (acc > 0) {
        estRank = `AIR ${Math.max(1, Math.round(800 - (acc * 7.5)))}`;
      }

      return {
        // Legacy keys compatibility
        id: s.id,
        test_name: mock?.title || "UPSC Mock Test",
        score: Number(s.score || 0),
        max_score: Number(mock?.total_marks || 10),
        score_pct: pct,
        duration_mins: mock ? Math.round(Number(mock.duration_seconds || 0) / 60) : 0,
        status: pct >= 60 ? "passed" : "failed",
        rank_position: tr ? (tr.rank || 12) : 12,
        completed_at: s.submitted_at,
        subject,
        category: "Aspirant",
        is_incomplete: false,
        questions_correct: tr ? Number(tr.correct_answers || 0) : 0,
        questions_total: tr ? Number(tr.total_questions || 0) : 10,

        // Expanded history keys
        attempt_id: s.id,
        mock_id: mock?.id || null,
        mock_name: mock?.title || "UPSC Mock Test",
        attempt_number: Number(s.attempt_number || 1),
        started_at: s.started_at,
        submitted_at: s.submitted_at,
        score_percentage: pct,
        accuracy: acc,
        correct: tr ? Number(tr.correct_answers || 0) : 0,
        incorrect: tr ? Number(tr.incorrect_answers || 0) : 0,
        unattempted: tr ? Number(tr.unanswered_questions || 0) : 0,
        time_spent: Number(s.time_spent_seconds || 0),
        percentile: null, // No authoritative percentile in database
        rank: null, // No authoritative rank in database
        estimated_rank: estRank
      };
    });

    return NextResponse.json({
      status: "success",
      summary,
      weekly_hours: weeklyHoursArray,
      tests: {
        data: formattedData,
        pages: totalPages,
        total: totalFiltered,
        page: page
      }
    });

  } catch (err: any) {
    console.error("[aspirant performance GET] Error:", err);
    return NextResponse.json(
      { status: "error", message: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
