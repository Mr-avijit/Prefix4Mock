import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    // 1. Fetch secure role of requesting user
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = (rolesData as any)?.roles?.code || "student";
    if (userRole !== "student" && userRole !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 2. Fetch query parameters
    const searchParams = request.nextUrl.searchParams;
    const timeframe = searchParams.get("timeframe") || "all"; // all | month | week
    const category = searchParams.get("category") || "overall"; // overall | accuracy | most_improved
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "25"));
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const offset = (page - 1) * limit;

    // 3. Fetch all active student user IDs
    const { data: allStudentRoles, error: rolesErr } = await supabase
      .from("user_roles")
      .select("user_id, roles!inner(code)")
      .eq("roles.code", "student");

    if (rolesErr || !allStudentRoles) {
      return NextResponse.json({ error: "Failed to load user roles" }, { status: 500 });
    }

    const studentUserIds = allStudentRoles.map((r: any) => r.user_id);
    if (studentUserIds.length === 0) {
      return NextResponse.json({
        success: true,
        entries: [],
        currentUser: null,
        total: 0,
        page,
        limit
      });
    }

    // 4. Fetch profiles for these student user IDs
    const { data: profiles, error: profileErr } = await supabase
      .from("user_profiles")
      .select("user_id, display_name, first_name, last_name, avatar_url")
      .in("user_id", studentUserIds);

    if (profileErr || !profiles) {
      return NextResponse.json({ error: "Failed to load user profiles" }, { status: 500 });
    }

    // Map profiles by user_id
    const profileMap = new Map<string, any>();
    profiles.forEach((p: any) => {
      const fullName = p.display_name || `${p.first_name || ""} ${p.last_name || ""}`.trim();
      profileMap.set(p.user_id, {
        name: fullName || "Student",
        avatar_url: p.avatar_url
      });
    });

    // 5. Fetch account status to filter out inactive users
    const { data: activeUsers, error: usersErr } = await supabase
      .from("users")
      .select("id, account_status")
      .in("id", studentUserIds);

    if (usersErr || !activeUsers) {
      return NextResponse.json({ error: "Failed to load user statuses" }, { status: 500 });
    }

    const activeUserSet = new Set(
      activeUsers
        .filter((u: any) => (u.account_status || "ACTIVE").toUpperCase() === "ACTIVE")
        .map((u: any) => u.id)
    );

    // Filter studentUserIds by active users
    const activeStudentIds = studentUserIds.filter((uid: any) => activeUserSet.has(uid));
    if (activeStudentIds.length === 0) {
      return NextResponse.json({
        success: true,
        entries: [],
        currentUser: null,
        total: 0,
        page,
        limit
      });
    }

    // 6. Fetch test sessions for active students
    // Fetch mocks and test_results to compute exact percentages
    const { data: sessions, error: sessionsErr } = await supabase
      .from("test_sessions")
      .select(`
        id,
        user_id,
        score,
        accuracy,
        submitted_at,
        status,
        mocks(total_marks),
        test_results(percentage)
      `)
      .in("status", ["submitted", "force_submitted"])
      .in("user_id", activeStudentIds);

    if (sessionsErr || !sessions) {
      return NextResponse.json({ error: "Failed to load test sessions" }, { status: 500 });
    }

    // 7. Timeframe cutoffs
    const now = Date.now();
    let currentCutoff = 0;
    let priorCutoff = 0;
    let priorStart = 0;

    if (timeframe === "month") {
      currentCutoff = now - 30 * 24 * 60 * 60 * 1000;
      priorCutoff = currentCutoff;
      priorStart = now - 60 * 24 * 60 * 60 * 1000;
    } else if (timeframe === "week") {
      currentCutoff = now - 7 * 24 * 60 * 60 * 1000;
      priorCutoff = currentCutoff;
      priorStart = now - 14 * 24 * 60 * 60 * 1000;
    }

    // Helper: calculate session stats
    const getSessionPct = (s: any) => {
      if (s.test_results?.percentage !== undefined && s.test_results?.percentage !== null) {
        return Number(s.test_results.percentage);
      }
      const mock = Array.isArray(s.mocks) ? s.mocks[0] : s.mocks;
      if (mock && mock.total_marks > 0) {
        return (Number(s.score || 0) / Number(mock.total_marks)) * 100;
      }
      return 0;
    };

    const getSessionAcc = (s: any, pct: number) => {
      return s.accuracy !== null && s.accuracy !== undefined ? Number(s.accuracy) : pct;
    };

    // Group sessions by user for current and prior periods
    const userCurrentSessionsMap = new Map<string, any[]>();
    const userPriorSessionsMap = new Map<string, any[]>();

    sessions.forEach((s: any) => {
      const ts = s.submitted_at ? new Date(s.submitted_at).getTime() : 0;
      if (timeframe === "all" || ts >= currentCutoff) {
        if (!userCurrentSessionsMap.has(s.user_id)) {
          userCurrentSessionsMap.set(s.user_id, []);
        }
        userCurrentSessionsMap.get(s.user_id)!.push(s);
      } else if (timeframe !== "all" && ts >= priorStart && ts < priorCutoff) {
        if (!userPriorSessionsMap.has(s.user_id)) {
          userPriorSessionsMap.set(s.user_id, []);
        }
        userPriorSessionsMap.get(s.user_id)!.push(s);
      }
    });

    // Helper: Aggregate user details
    const aggregateUser = (userId: string, sList: any[]) => {
      let sumScorePct = 0;
      let sumAccuracy = 0;
      let latestTime = 0;
      let latestAttemptAt = "";

      sList.forEach((s) => {
        const pct = getSessionPct(s);
        const acc = getSessionAcc(s, pct);
        sumScorePct += pct;
        sumAccuracy += acc;

        const ts = s.submitted_at ? new Date(s.submitted_at).getTime() : 0;
        if (ts > latestTime) {
          latestTime = ts;
          latestAttemptAt = s.submitted_at;
        }
      });

      const attempts = sList.length;
      return {
        userId,
        attempts,
        score: Math.round((sumScorePct / attempts) * 10) / 10,
        accuracy: Math.round((sumAccuracy / attempts) * 10) / 10,
        latest_attempt_at: latestAttemptAt
      };
    };

    // Calculate overall rankings for current and prior lists
    const currentAggregates: any[] = [];
    userCurrentSessionsMap.forEach((sList, userId) => {
      currentAggregates.push(aggregateUser(userId, sList));
    });

    const priorAggregates: any[] = [];
    userPriorSessionsMap.forEach((sList, userId) => {
      priorAggregates.push(aggregateUser(userId, sList));
    });

    // Ranking formulas sorting functions
    const sortOverall = (a: any, b: any) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      if (b.attempts !== a.attempts) return b.attempts - a.attempts;
      const tA = a.latest_attempt_at ? new Date(a.latest_attempt_at).getTime() : 0;
      const tB = b.latest_attempt_at ? new Date(b.latest_attempt_at).getTime() : 0;
      return tB - tA;
    };

    const sortAccuracy = (a: any, b: any) => {
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      if (b.score !== a.score) return b.score - a.score;
      if (b.attempts !== a.attempts) return b.attempts - a.attempts;
      const tA = a.latest_attempt_at ? new Date(a.latest_attempt_at).getTime() : 0;
      const tB = b.latest_attempt_at ? new Date(b.latest_attempt_at).getTime() : 0;
      return tB - tA;
    };

    // Sort current and prior for overall and accuracy
    const currentSortedOverall = [...currentAggregates].sort(sortOverall);
    const currentSortedAccuracy = [...currentAggregates].sort(sortAccuracy);

    const priorSortedOverall = [...priorAggregates].sort(sortOverall);
    const priorSortedAccuracy = [...priorAggregates].sort(sortAccuracy);

    // Map user_id to their ranks in prior lists
    const priorOverallRankMap = new Map<string, number>();
    priorSortedOverall.forEach((item, idx) => {
      priorOverallRankMap.set(item.userId, idx + 1);
    });

    const priorAccuracyRankMap = new Map<string, number>();
    priorSortedAccuracy.forEach((item, idx) => {
      priorAccuracyRankMap.set(item.userId, idx + 1);
    });

    // Map user_id to their scores in prior period (for most_improved)
    const priorScoreMap = new Map<string, number>();
    priorAggregates.forEach((item) => {
      priorScoreMap.set(item.userId, item.score);
    });

    // Construct final leaderboard entries
    let leaderboardEntries: any[] = [];

    if (category === "accuracy") {
      leaderboardEntries = currentSortedAccuracy.map((item, index) => {
        const currentRank = index + 1;
        const priorRank = priorAccuracyRankMap.get(item.userId);
        let trend = "—";
        if (priorRank !== undefined && timeframe !== "all") {
          const diff = priorRank - currentRank;
          if (diff > 0) trend = `↑ ${diff}`;
          else if (diff < 0) trend = `↓ ${Math.abs(diff)}`;
        }

        const prof = profileMap.get(item.userId) || { name: "Student", avatar_url: null };
        return {
          rank: currentRank,
          userId: item.userId,
          name: prof.name,
          avatar_url: prof.avatar_url,
          score: item.score,
          accuracy: item.accuracy,
          attempts: item.attempts,
          trend
        };
      });
    } else if (category === "most_improved") {
      // Calculate growth: only eligible if attempts exist in both current and prior periods
      // Note: timeframe all will not yield any entries because priorStart is 0
      const growthEntries: any[] = [];
      currentAggregates.forEach((item) => {
        const priorScore = priorScoreMap.get(item.userId);
        if (priorScore !== undefined) {
          const growth = Math.round((item.score - priorScore) * 10) / 10;
          growthEntries.push({
            ...item,
            growth
          });
        }
      });

      // Sort by growth (descending), then current score
      growthEntries.sort((a, b) => {
        if (b.growth !== a.growth) return b.growth - a.growth;
        return sortOverall(a, b);
      });

      leaderboardEntries = growthEntries.map((item, index) => {
        const prof = profileMap.get(item.userId) || { name: "Student", avatar_url: null };
        return {
          rank: index + 1,
          userId: item.userId,
          name: prof.name,
          avatar_url: prof.avatar_url,
          score: item.score,
          accuracy: item.accuracy,
          attempts: item.attempts,
          trend: item.growth >= 0 ? `↑ ${item.growth}%` : `↓ ${Math.abs(item.growth)}%`
        };
      });
    } else {
      // Default: OVERALL
      leaderboardEntries = currentSortedOverall.map((item, index) => {
        const currentRank = index + 1;
        const priorRank = priorOverallRankMap.get(item.userId);
        let trend = "—";
        if (priorRank !== undefined && timeframe !== "all") {
          const diff = priorRank - currentRank;
          if (diff > 0) trend = `↑ ${diff}`;
          else if (diff < 0) trend = `↓ ${Math.abs(diff)}`;
        }

        const prof = profileMap.get(item.userId) || { name: "Student", avatar_url: null };
        return {
          rank: currentRank,
          userId: item.userId,
          name: prof.name,
          avatar_url: prof.avatar_url,
          score: item.score,
          accuracy: item.accuracy,
          attempts: item.attempts,
          trend
        };
      });
    }

    // 8. Find Current User position context
    let currentUserEntry: any = null;
    const userIndex = leaderboardEntries.findIndex((e) => e.userId === user.id);

    if (userIndex !== -1) {
      const userRankItem = leaderboardEntries[userIndex];
      // Calculate difference from user above
      let diffAbove = null;
      if (userIndex > 0) {
        diffAbove = Math.round((leaderboardEntries[userIndex - 1].score - userRankItem.score) * 10) / 10;
      }
      // Calculate difference from user below
      let diffBelow = null;
      if (userIndex < leaderboardEntries.length - 1) {
        diffBelow = Math.round((userRankItem.score - leaderboardEntries[userIndex + 1].score) * 10) / 10;
      }

      currentUserEntry = {
        ...userRankItem,
        diffAbove,
        diffBelow
      };
    } else {
      // Current user is not ranked because they have 0 completed sessions in the current timeframe
      const prof = profileMap.get(user.id) || { name: "You", avatar_url: null };
      currentUserEntry = {
        rank: "Unranked",
        userId: user.id,
        name: prof.name,
        avatar_url: prof.avatar_url,
        score: 0,
        accuracy: 0,
        attempts: 0,
        trend: "—",
        diffAbove: null,
        diffBelow: null
      };
    }

    // 9. Filter by search query (display name matching)
    let filteredEntries = leaderboardEntries;
    if (search !== "") {
      filteredEntries = leaderboardEntries.filter((e) =>
        e.name.toLowerCase().includes(search)
      );
    }

    const totalFiltered = filteredEntries.length;
    const paginatedSlice = filteredEntries.slice(offset, offset + limit);

    return NextResponse.json({
      success: true,
      entries: paginatedSlice,
      currentUser: currentUserEntry,
      total: totalFiltered,
      page,
      limit
    });

  } catch (err: any) {
    console.error("[student leaderboard API GET] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
