"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Trophy,
  Search,
  ChevronDown,
  AlertCircle,
  Bookmark,
  Award,
  TrendingUp,
  Activity,
  Flame,
  ArrowRight,
  Sparkles,
  Info
} from "lucide-react";
import LeaderboardSkeleton from "./LeaderboardSkeleton";

interface LeaderboardClientProps {
  role: "student" | "aspirant";
}

export default function LeaderboardClient({ role }: LeaderboardClientProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Data states
  const [entries, setEntries] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [total, setTotal] = useState(0);

  // Filters
  const [timeframe, setTimeframe] = useState<string>("all"); // all | month | week
  const [category, setCategory] = useState<string>("overall"); // overall | accuracy | most_improved
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const limit = 10; // Items per page for table

  // Accent color helpers based on role
  const isStudent = role === "student";
  const themeAccent = isStudent ? "indigo" : "sky";
  const themeTextClass = isStudent ? "text-indigo-400" : "text-sky-400";
  const themeBtnBgClass = isStudent
    ? "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-650/20"
    : "bg-sky-600 hover:bg-sky-700 shadow-sky-655/20";
  const themeBorderFocusClass = isStudent ? "focus:border-indigo-600" : "focus:border-sky-600";
  const themeActiveTabClass = isStudent
    ? "border-indigo-600 text-white bg-indigo-500/5"
    : "border-sky-600 text-white bg-sky-500/5";

  // Fetch Leaderboard entries from API
  const fetchLeaderboard = () => {
    setLoading(true);
    setError(null);
    
    const apiPath = `/api/${role}/leaderboard?timeframe=${timeframe}&category=${category}&search=${encodeURIComponent(search)}&page=${page}&limit=${limit}`;
    
    fetch(apiPath)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to retrieve leaderboard rankings");
        return res.json();
      })
      .then((json) => {
        const payload = json?.data || json || {};
        if (json.success || json.status === "success" || payload.entries) {
          const rawEntries = Array.isArray(payload.entries) ? payload.entries : [];
          const normalized = rawEntries.map((e: any) => ({
            ...e,
            avatar_url: e.avatar_url || e.avatarUrl || null,
            score: e.score !== undefined ? e.score : (e.averagePercentage ?? 0),
            accuracy: e.accuracy !== undefined ? e.accuracy : (e.averagePercentage ?? 0),
            attempts: e.attempts !== undefined ? e.attempts : (e.attemptsCount ?? 0),
            trend: e.trend || "—",
          }));
          setEntries(normalized);

          const cu = payload.currentUser || null;
          if (cu) {
            setCurrentUser({
              ...cu,
              avatar_url: cu.avatar_url || cu.avatarUrl || null,
              score: cu.score !== undefined ? cu.score : (cu.averagePercentage ?? 0),
              accuracy: cu.accuracy !== undefined ? cu.accuracy : (cu.averagePercentage ?? 0),
              attempts: cu.attempts !== undefined ? cu.attempts : (cu.attemptsCount ?? 0),
              trend: cu.trend || "—",
            });
          } else {
            setCurrentUser(null);
          }

          setTotal(payload.total || normalized.length);
        } else {
          throw new Error(json.error || "Failed to load rankings");
        }
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || "Failed to fetch leaderboard data.");
        setLoading(false);
      });
  };

  // Trigger refetch on filter change
  useEffect(() => {
    fetchLeaderboard();
  }, [timeframe, category, page]);

  // Debounced search trigger (can hit enter or click search button)
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLeaderboard();
  };

  const handleRetry = () => {
    fetchLeaderboard();
  };

  // Determine top 3 from current page or overall (we render them if they are on page 1)
  const top3 = page === 1 ? entries.slice(0, 3) : [];
  const mainTableEntries = page === 1 ? entries.slice(3) : entries;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  // Check if current user is visible in the current list
  const isCurrentUserVisible = entries.some((e) => e.userId === currentUser?.userId);

  if (loading) {
    return (
      <div className="p-6 md:p-8 w-full select-none">
        <LeaderboardSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto text-center py-16 space-y-6 text-slate-200 border border-rose-500/20 bg-rose-500/5 p-8 rounded-2xl shadow-2xl backdrop-blur-xl my-12">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto animate-pulse" />
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-white uppercase tracking-wider">Unable to load leaderboard</h2>
          <p className="text-xs text-slate-450 leading-relaxed max-w-[280px] mx-auto">
            Something went wrong while loading rankings. Please verify your connection or try again.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
          <button
            onClick={handleRetry}
            className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
          >
            Retry
          </button>
          <Link
            href={isStudent ? "/student/mocks" : "/aspirant/dashboard"}
            className={`w-full sm:w-auto text-center px-5 py-2.5 ${themeBtnBgClass} text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors shadow-lg cursor-pointer`}
          >
            Execute Mock
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-slate-200">
      
      {/* ── Header ────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-850 pb-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white leading-none font-display">Competitive Leaderboard</h1>
          <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-widest font-bold font-sans flex items-center gap-1.5">
            {role.toUpperCase()} COMPETE INDEX · REAL-TIME STANDINGS & ACCURACY RATIOS
          </p>
        </div>

        {/* Timeframe Selectors */}
        <div className="flex items-center bg-slate-900/80 border border-slate-800 rounded-xl p-0.5 gap-0.5 select-none">
          {[
            { value: "all", label: "All Time" },
            { value: "month", label: "Monthly" },
            { value: "week", label: "Weekly" }
          ].map((tf) => (
            <button
              key={tf.value}
              onClick={() => { setTimeframe(tf.value); setPage(1); }}
              className={`px-4 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wide transition-all cursor-pointer ${
                timeframe === tf.value
                  ? isStudent
                    ? "bg-indigo-650 text-white shadow-sm shadow-indigo-650/30"
                    : "bg-sky-650 text-white shadow-sm shadow-sky-655/30"
                  : "text-slate-500 hover:text-slate-350"
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Category tabs (Phase 5.4A.12) ────────────────── */}
      <div className="flex border-b border-slate-850 gap-2 sm:gap-4 pb-0.5 select-none overflow-x-auto no-scrollbar flex-nowrap">
        {[
          { id: "overall", label: "Overall Standings", icon: Trophy },
          { id: "mock", label: "Mock Sessions", icon: Award },
          { id: "quiz", label: "Quiz Sessions", icon: Sparkles },
          { id: "accuracy", label: "Accuracy Leader", icon: TrendingUp },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = category === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => { setCategory(tab.id); setPage(1); }}
              className={`flex items-center gap-2 pb-2 px-2 border-b-2 text-xs font-black uppercase tracking-wider transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                isActive
                  ? themeActiveTabClass
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              <Icon size={14} className={isActive ? themeTextClass : "text-slate-500"} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── Empty State ────────────────── */}
      {entries.length === 0 ? (
        <div className="max-w-md mx-auto text-center py-16 space-y-6 text-slate-200 border border-slate-800/80 bg-slate-900/40 p-8 rounded-2xl shadow-2xl backdrop-blur-xl">
          <Trophy className="w-12 h-12 text-slate-500 mx-auto mb-2" />
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white uppercase tracking-wider">Leaderboard Isn't Ready Yet</h2>
            <p className="text-xs text-slate-450 leading-relaxed max-w-[280px] mx-auto">
              Complete your first mock test to enter the leaderboard rankings.
            </p>
          </div>
          <Link
            href={isStudent ? "/student/mocks" : "/aspirant/dashboard"}
            className={`inline-block px-5 py-2.5 ${themeBtnBgClass} text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors shadow-lg cursor-pointer animate-pulse`}
          >
            Execute Mock
          </Link>
        </div>
      ) : (
        <>
          {/* ── Top 3 Podium (Only visible on page 1) ────────────────── */}
          {page === 1 && top3.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end pt-4 max-w-4xl mx-auto select-none">
              
              {/* RANK 2 - SILVER (Left) */}
              {top3.length >= 2 && (
                <div className="bg-[#0b1220]/45 border border-slate-800/80 p-5 rounded-2xl flex flex-col items-center space-y-3 h-[190px] justify-center order-2 md:order-1 relative overflow-hidden hover:border-slate-700/80 transition-all shadow-sm">
                  <div className="absolute top-2 left-3 text-[9px] font-black text-slate-500 uppercase tracking-widest">#2 Rank</div>
                  <div className="relative">
                    {top3[1].avatar_url ? (
                      <img src={top3[1].avatar_url} alt={top3[1].name} className="w-14 h-14 rounded-full border border-slate-750 object-cover" />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-slate-800 flex items-center justify-center border border-slate-750">
                        <span className="text-sm font-bold text-slate-400">{top3[1].name.substring(0, 2).toUpperCase()}</span>
                      </div>
                    )}
                    <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-black text-slate-200 border border-slate-900 shadow-lg">🥈</span>
                  </div>
                  <div className="text-center">
                    <p className={`text-xs font-black truncate max-w-[150px] ${top3[1].userId === currentUser?.userId ? "text-indigo-400 font-extrabold" : "text-white"}`}>
                      {top3[1].name} {top3[1].userId === currentUser?.userId && "(You)"}
                    </p>
                    <p className="text-[10px] text-slate-450 mt-0.5">{top3[1].attempts} Mocks</p>
                  </div>
                  <div className="px-3 py-1 bg-slate-950/40 rounded-lg border border-slate-850 flex items-center gap-1.5">
                    <span className="text-xs font-black text-white">{top3[1].score}%</span>
                    <span className="text-[8px] font-black text-slate-500">Avg</span>
                  </div>
                </div>
              )}

              {/* RANK 1 - GOLD (Center - Taller) */}
              {top3.length >= 1 && (
                <div className="bg-[#0b1220]/60 border border-slate-700/60 p-6 rounded-2xl flex flex-col items-center space-y-4 h-[220px] justify-center order-1 md:order-2 shadow-xl shadow-yellow-950/5 relative overflow-hidden hover:border-yellow-500/25 transition-all">
                  <div className="absolute top-2.5 left-4 text-[9px] font-black text-yellow-500 uppercase tracking-widest flex items-center gap-1">
                    <Sparkles size={10} /> Top Performer
                  </div>
                  <div className="relative">
                    {top3[0].avatar_url ? (
                      <img src={top3[0].avatar_url} alt={top3[0].name} className="w-16 h-16 rounded-full border border-yellow-550/40 object-cover shadow-lg shadow-yellow-500/5" />
                    ) : (
                      <div className="w-16 h-16 rounded-full bg-yellow-500/10 flex items-center justify-center border border-yellow-550/40">
                        <span className="text-base font-black text-yellow-500">{top3[0].name.substring(0, 2).toUpperCase()}</span>
                      </div>
                    )}
                    <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-yellow-500 flex items-center justify-center text-xs font-black border-2 border-slate-900 shadow-xl">🥇</span>
                  </div>
                  <div className="text-center">
                    <p className={`text-sm font-black truncate max-w-[160px] ${top3[0].userId === currentUser?.userId ? "text-indigo-400 font-extrabold" : "text-white"}`}>
                      {top3[0].name} {top3[0].userId === currentUser?.userId && "(You)"}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{top3[0].attempts} Mocks Completed</p>
                  </div>
                  <div className="px-4 py-1.5 bg-yellow-500/5 rounded-xl border border-yellow-500/20 flex items-center gap-1.5 shadow-[inset_0_0_8px_rgba(234,179,8,0.05)]">
                    <span className="text-sm font-black text-yellow-500">{top3[0].score}%</span>
                    <span className="text-[9px] font-black text-yellow-500/60">Avg</span>
                  </div>
                </div>
              )}

              {/* RANK 3 - BRONZE (Right) */}
              {top3.length >= 3 && (
                <div className="bg-[#0b1220]/45 border border-slate-800/80 p-5 rounded-2xl flex flex-col items-center space-y-3 h-[175px] justify-center order-3 md:order-3 relative overflow-hidden hover:border-slate-700/80 transition-all shadow-sm">
                  <div className="absolute top-2 left-3 text-[9px] font-black text-slate-500 uppercase tracking-widest">#3 Rank</div>
                  <div className="relative">
                    {top3[2].avatar_url ? (
                      <img src={top3[2].avatar_url} alt={top3[2].name} className="w-12 h-12 rounded-full border border-slate-800 object-cover" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center border border-slate-800">
                        <span className="text-xs font-bold text-slate-400">{top3[2].name.substring(0, 2).toUpperCase()}</span>
                      </div>
                    )}
                    <span className="absolute -bottom-1 -right-1 w-5.5 h-5.5 rounded-full bg-amber-700 flex items-center justify-center text-[9px] font-black text-slate-100 border border-slate-900 shadow-md">🥉</span>
                  </div>
                  <div className="text-center">
                    <p className={`text-xs font-black truncate max-w-[140px] ${top3[2].userId === currentUser?.userId ? "text-indigo-400 font-extrabold" : "text-white"}`}>
                      {top3[2].name} {top3[2].userId === currentUser?.userId && "(You)"}
                    </p>
                    <p className="text-[10px] text-slate-450 mt-0.5">{top3[2].attempts} Mocks</p>
                  </div>
                  <div className="px-3 py-1 bg-slate-950/40 rounded-lg border border-slate-850 flex items-center gap-1.5">
                    <span className="text-xs font-black text-white">{top3[2].score}%</span>
                    <span className="text-[8px] font-black text-slate-500">Avg</span>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* ── Sticky/Persistent Current-User position ────────────────── */}
          {currentUser && !isCurrentUserVisible && (
            <div className="p-4 rounded-2xl border border-indigo-500/30 bg-indigo-550/5 max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[inset_0_0_12px_rgba(99,102,241,0.05)] select-none">
              <div className="flex items-center gap-3">
                <span className="text-base font-black text-indigo-400 w-12 text-center uppercase tracking-wider">
                  #{currentUser.rank}
                </span>
                {currentUser.avatar_url ? (
                  <img src={currentUser.avatar_url} alt={currentUser.name} className="w-10 h-10 rounded-full border border-indigo-500/20 object-cover" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20">
                    <span className="text-xs font-bold text-indigo-400">{currentUser.name.substring(0, 2).toUpperCase()}</span>
                  </div>
                )}
                <div className="text-left">
                  <p className="text-xs font-black text-white flex items-center gap-1.5">
                    {currentUser.name} <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 font-extrabold uppercase">You</span>
                  </p>
                  <p className="text-[9.5px] text-slate-450 mt-0.5">
                    {currentUser.attempts} attempts logged in selected filter.
                  </p>
                </div>
              </div>
              
              <div className="flex gap-6 items-center text-xs font-bold text-slate-400">
                <div className="flex flex-col text-right">
                  <span className="text-white font-black">{currentUser.score}%</span>
                  <span className="text-[8px] text-slate-500 uppercase">Avg Score</span>
                </div>
                <div className="flex flex-col text-right">
                  <span className="text-white font-black">{currentUser.accuracy}%</span>
                  <span className="text-[8px] text-slate-500 uppercase">Avg Accuracy</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-lg ${
                    (currentUser.trend || "").includes("↑")
                      ? "bg-emerald-500/10 text-emerald-450"
                      : (currentUser.trend || "").includes("↓")
                        ? "bg-rose-500/10 text-rose-455"
                        : "bg-slate-800 text-slate-400"
                  }`}>
                    {currentUser.trend || "—"}
                  </span>
                  <span className="text-[8px] text-slate-500 uppercase mt-0.5">Trend</span>
                </div>

                {/* Rank gap helper */}
                {currentUser.diffAbove !== null && (
                  <div className="text-[9px] text-slate-450 border-l border-slate-800 pl-4 flex items-center gap-1.5">
                    <Info size={10} className="text-slate-500" />
                    <span>Need {currentUser.diffAbove}% to rank up</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Leaderboard Table ────────────────── */}
          <div className="bg-[#0b1220]/40 border border-slate-800/80 rounded-2xl p-6 space-y-4">
            
            {/* Table actions bar */}
            <div className="flex justify-between items-center flex-wrap gap-4 pb-2 border-b border-slate-850">
              <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest">
                All Ranked Standings ({total})
              </h4>
              <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-64 select-text">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-3.5 h-3.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search user..."
                  className={`w-full bg-slate-950 border border-slate-850 rounded-xl pl-9 pr-4 py-1.5 text-xs font-bold text-white outline-none transition-all placeholder-slate-600 ${themeBorderFocusClass}`}
                />
              </form>
            </div>

            {/* Desktop Table view */}
            <div className="hidden md:block overflow-x-auto w-full relative">
              <table className="w-full text-left border-collapse text-xs select-none">
                <thead>
                  <tr className="border-b border-slate-850 text-[9px] font-black text-slate-500 uppercase tracking-widest bg-slate-950/20">
                    <th className="py-3 px-4 w-16">Rank</th>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4 text-center w-28">Score</th>
                    <th className="py-3 px-4 text-center w-28">Accuracy</th>
                    <th className="py-3 px-4 text-center w-28">Attempts</th>
                    <th className="py-3 px-4 text-center w-24">Trend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850">
                  {mainTableEntries.map((row) => {
                    const isSelf = row.userId === currentUser?.userId;
                    return (
                      <tr
                        key={row.userId}
                        className={`hover:bg-slate-900/20 text-slate-350 transition-colors ${
                          isSelf ? "bg-indigo-500/5 text-white font-extrabold border-l-2 border-indigo-500" : ""
                        }`}
                      >
                        <td className="py-3.5 px-4 font-black">
                          {row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : row.rank === 3 ? "🥉" : `#${row.rank}`}
                        </td>
                        <td className="py-3.5 px-4 flex items-center gap-3">
                          {row.avatar_url ? (
                            <img src={row.avatar_url} alt={row.name} className="w-7 h-7 rounded-full object-cover" />
                          ) : (
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black uppercase ${
                              isSelf ? "bg-indigo-500/20 text-indigo-400" : "bg-slate-850 text-slate-400"
                            }`}>
                              {row.name.substring(0, 2)}
                            </div>
                          )}
                          <span className={isSelf ? "text-indigo-400 font-extrabold" : "text-white font-bold"}>
                            {row.name} {isSelf && "(You)"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-white">{row.score}%</td>
                        <td className="py-3.5 px-4 text-center text-slate-400">{row.accuracy}%</td>
                        <td className="py-3.5 px-4 text-center text-slate-400">{row.attempts}</td>
                        <td className="py-3.5 px-4 text-center">
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-lg ${
                            (row.trend || "").includes("↑")
                              ? "bg-emerald-500/10 text-emerald-450"
                              : (row.trend || "").includes("↓")
                                ? "bg-rose-500/10 text-rose-455"
                                : "bg-slate-850 text-slate-400"
                          }`}>
                            {row.trend || "—"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards list view */}
            <div className="md:hidden space-y-3">
              {mainTableEntries.map((row) => {
                const isSelf = row.userId === currentUser?.userId;
                return (
                  <div
                    key={row.userId}
                    className={`p-4 rounded-xl border border-slate-850 space-y-2.5 transition-all ${
                      isSelf ? "bg-indigo-500/5 border-indigo-500/40" : "bg-slate-950/20"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-black text-slate-400 mr-1">
                          {row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : row.rank === 3 ? "🥉" : `#${row.rank}`}
                        </span>
                        {row.avatar_url ? (
                          <img src={row.avatar_url} alt={row.name} className="w-6 h-6 rounded-full object-cover" />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-slate-850 flex items-center justify-center text-[9px] font-bold text-slate-400">
                            {row.name.substring(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span className={`text-xs font-bold ${isSelf ? "text-indigo-400" : "text-white"}`}>
                          {row.name} {isSelf && "(You)"}
                        </span>
                      </div>
                      <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-md ${
                        (row.trend || "").includes("↑")
                          ? "bg-emerald-500/10 text-emerald-450"
                          : (row.trend || "").includes("↓")
                            ? "bg-rose-500/10 text-rose-455"
                            : "bg-slate-850 text-slate-400"
                      }`}>
                        {row.trend || "—"}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[10px] pt-1.5 border-t border-slate-850 text-slate-400">
                      <div>
                        <p className="font-extrabold text-white">{row.score}%</p>
                        <p className="text-[8px] text-slate-500 uppercase mt-0.5">Score</p>
                      </div>
                      <div>
                        <p className="font-extrabold text-white">{row.accuracy}%</p>
                        <p className="text-[8px] text-slate-500 uppercase mt-0.5">Accuracy</p>
                      </div>
                      <div>
                        <p className="font-extrabold text-white">{row.attempts}</p>
                        <p className="text-[8px] text-slate-500 uppercase mt-0.5">Mocks</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Table Pagination */}
            <div className="flex justify-between items-center pt-3 border-t border-slate-850 flex-wrap gap-2 text-xs select-none">
              <button
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-850 text-slate-350 hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer font-bold"
              >
                Prev
              </button>
              <span className="font-bold text-slate-500">
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page === totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-850 text-slate-350 hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer font-bold"
              >
                Next
              </button>
            </div>

          </div>
        </>
      )}

    </div>
  );
}
