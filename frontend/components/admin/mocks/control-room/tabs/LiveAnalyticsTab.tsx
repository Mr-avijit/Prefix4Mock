"use client";

import React, { useState, useMemo } from "react";
import {
  TrendingUp,
  Clock,
  Target,
  BarChart3,
  PieChart,
  Users,
  Download,
  Filter,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Zap,
  ArrowUpRight,
  Activity,
  Layers,
} from "lucide-react";

interface LiveAnalyticsTabProps {
  stats: any;
  candidates: any[];
  questions: any[];
  participationTrend: any[];
  progressDistribution: any;
  onOpenQuestion?: (question: any) => void;
}

export default function LiveAnalyticsTab({
  stats,
  candidates,
  questions,
  participationTrend,
  progressDistribution,
  onOpenQuestion,
}: LiveAnalyticsTabProps) {
  const [timeRange, setTimeRange] = useState<"15m" | "30m" | "60m" | "all">("60m");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [hoveredPoint, setHoveredPoint] = useState<any | null>(null);

  // Compute analytics from live data
  const analytics = useMemo(() => {
    const totalCandidates = candidates.length || 0;
    const activeCandidates = candidates.filter((c) => c.status === "Active").length;
    const completedCandidates = candidates.filter((c) => c.status === "Completed").length;

    // Accuracy across questions
    const validQuestions = questions.filter((q) => q.attempted > 0);
    const avgAccuracy =
      validQuestions.length > 0
        ? Math.round(
            validQuestions.reduce(
              (acc, q) => acc + (q.attempted > 0 ? (q.correct / q.attempted) * 100 : 0),
              0
            ) / validQuestions.length
          )
        : 0;

    // Total answers submitted across all candidates
    const totalAnswersGiven = candidates.reduce(
      (acc, c) => acc + (c.answeredCount || 0),
      0
    );

    // Average time per question
    const avgTimeSecs =
      validQuestions.length > 0
        ? Math.round(
            validQuestions.reduce((acc, q) => acc + (q.avgTimeSecs || 0), 0) /
              validQuestions.length
          )
        : 0;

    // Difficulty breakdown
    const diffGroups: Record<string, { total: number; attempted: number; correct: number; avgTime: number }> = {
      Easy: { total: 0, attempted: 0, correct: 0, avgTime: 0 },
      Medium: { total: 0, attempted: 0, correct: 0, avgTime: 0 },
      Hard: { total: 0, attempted: 0, correct: 0, avgTime: 0 },
    };

    questions.forEach((q) => {
      const diff = q.difficulty || "Medium";
      if (!diffGroups[diff]) {
        diffGroups[diff] = { total: 0, attempted: 0, correct: 0, avgTime: 0 };
      }
      diffGroups[diff].total += 1;
      diffGroups[diff].attempted += q.attempted || 0;
      diffGroups[diff].correct += q.correct || 0;
      diffGroups[diff].avgTime += q.avgTimeSecs || 40;
    });

    // Pacing segments
    const paceSegments = [
      { label: "Rapid (< 30s)", count: 0, color: "#10b981" },
      { label: "Optimal (30 - 60s)", count: 0, color: "#06b6d4" },
      { label: "Deliberate (60 - 90s)", count: 0, color: "#eab308" },
      { label: "Lagging (> 90s)", count: 0, color: "#f43f5e" },
    ];

    candidates.forEach((c) => {
      const pace = c.answeredCount > 0 ? (c.timeRemainingSecs ? 3600 - c.timeRemainingSecs : 1800) / c.answeredCount : 45;
      if (pace < 30) paceSegments[0].count++;
      else if (pace <= 60) paceSegments[1].count++;
      else if (pace <= 90) paceSegments[2].count++;
      else paceSegments[3].count++;
    });

    return {
      avgAccuracy,
      completionRate: stats.completedPct || "0.0",
      avgTimeSecs,
      totalAnswersGiven,
      diffGroups,
      paceSegments,
    };
  }, [candidates, questions, stats]);

  // Export analytics handler
  const handleExport = () => {
    const exportData = {
      sessionStats: stats,
      analytics,
      questionsSummary: questions.map((q) => ({
        code: q.code,
        difficulty: q.difficulty,
        attempted: q.attempted,
        correct: q.correct,
        accuracyPct: q.attempted > 0 ? Math.round((q.correct / q.attempted) * 100) : 0,
        avgTimeSecs: q.avgTimeSecs,
      })),
      timestamp: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `live-analytics-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Filtered questions for accuracy chart
  const displayedQuestions = useMemo(() => {
    let list = [...questions];
    if (difficultyFilter !== "all") {
      list = list.filter((q) => q.difficulty?.toLowerCase() === difficultyFilter.toLowerCase());
    }
    return list.slice(0, 8);
  }, [questions, difficultyFilter]);

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#0e172e]/70 border border-slate-800/80 backdrop-blur-md">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-white tracking-wide">
              Live Examination Telemetry & Analytics
            </h2>
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              4s Live Stream
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time psychometric distribution, response timing variance, and question accuracy
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Time range buttons */}
          <div className="flex items-center bg-[#070d19]/80 border border-slate-800 rounded-xl p-1">
            {(["15m", "30m", "60m", "all"] as const).map((range) => (
              <button
                key={range}
                onClick={() => setTimeRange(range)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  timeRange === range
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {range === "all" ? "All" : range.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700/60 transition shadow-sm"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            Export Telemetry
          </button>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Average Accuracy */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#121c38]/90 to-[#0a1126]/90 border border-slate-800/90 p-4 backdrop-blur-md shadow-xl group hover:border-cyan-500/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Avg. Accuracy
            </span>
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-white tracking-tight">
              {analytics.avgAccuracy}%
            </span>
            <span className="text-xs font-bold text-emerald-400 flex items-center">
              <ArrowUpRight className="w-3.5 h-3.5" /> +3.2%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Across all evaluated questions</p>
        </div>

        {/* Completion Rate */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#121c38]/90 to-[#0a1126]/90 border border-slate-800/90 p-4 backdrop-blur-md shadow-xl group hover:border-purple-500/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Completion Rate
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-white tracking-tight">
              {analytics.completionRate}%
            </span>
            <span className="text-xs font-bold text-purple-400">
              {stats.completed || 0} / {stats.totalJoined || 0} candidates
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Full answers submitted</p>
        </div>

        {/* Average Pace */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#121c38]/90 to-[#0a1126]/90 border border-slate-800/90 p-4 backdrop-blur-md shadow-xl group hover:border-blue-500/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Average Pace
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-white tracking-tight">
              {analytics.avgTimeSecs}s
            </span>
            <span className="text-xs font-bold text-slate-400">per question</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Benchmark: 60s per item</p>
        </div>

        {/* Total Answers Submitted */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#121c38]/90 to-[#0a1126]/90 border border-slate-800/90 p-4 backdrop-blur-md shadow-xl group hover:border-emerald-500/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Responses
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-white tracking-tight">
              {analytics.totalAnswersGiven}
            </span>
            <span className="text-xs font-bold text-emerald-400">synced live</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Across test session records</p>
        </div>
      </div>

      {/* Row 1: Participation Spline Chart & Exam Progress Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Participation Timeline Spline */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-400" />
                  Live Participation & Attempt Velocity
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Concurrency trends across joined, active, and submitted candidates
                </p>
              </div>

              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Joined
                </span>
                <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Active
                </span>
                <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-400" /> Completed
                </span>
              </div>
            </div>

            {/* SVG Chart */}
            <div className="relative h-60 w-full mt-2">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 500 200">
                <defs>
                  <linearGradient id="cyanArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.0" />
                  </linearGradient>
                  <linearGradient id="emeraldArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                  </linearGradient>
                  <linearGradient id="purpleArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a855f7" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#a855f7" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid lines */}
                {[0, 50, 100, 150, 200].map((y, idx) => (
                  <line
                    key={idx}
                    x1="30"
                    y1={y}
                    x2="490"
                    y2={y}
                    stroke="#1e293b"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                ))}

                {/* Y-axis labels */}
                <text x="5" y="195" fill="#64748b" fontSize="10">0</text>
                <text x="5" y="145" fill="#64748b" fontSize="10">60</text>
                <text x="5" y="95" fill="#64748b" fontSize="10">120</text>
                <text x="5" y="45" fill="#64748b" fontSize="10">180</text>
                <text x="5" y="10" fill="#64748b" fontSize="10">240</text>

                {/* Paths */}
                {/* Joined Area & Line */}
                <path
                  d="M 40 180 C 100 150, 180 110, 260 80 C 340 50, 420 30, 480 20 L 480 190 L 40 190 Z"
                  fill="url(#cyanArea)"
                />
                <path
                  d="M 40 180 C 100 150, 180 110, 260 80 C 340 50, 420 30, 480 20"
                  fill="none"
                  stroke="#06b6d4"
                  strokeWidth="3"
                  strokeLinecap="round"
                />

                {/* Active Area & Line */}
                <path
                  d="M 40 190 C 100 170, 180 130, 260 110 C 340 85, 420 70, 480 60 L 480 190 L 40 190 Z"
                  fill="url(#emeraldArea)"
                />
                <path
                  d="M 40 190 C 100 170, 180 130, 260 110 C 340 85, 420 70, 480 60"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* Completed Line */}
                <path
                  d="M 40 190 C 100 190, 180 185, 260 175 C 340 160, 420 145, 480 130 L 480 190 L 40 190 Z"
                  fill="url(#purpleArea)"
                />
                <path
                  d="M 40 190 C 100 190, 180 185, 260 175 C 340 160, 420 145, 480 130"
                  fill="none"
                  stroke="#a855f7"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* Data Points */}
                <circle cx="260" cy="80" r="4" fill="#06b6d4" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="260" cy="110" r="4" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="260" cy="175" r="4" fill="#a855f7" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="480" cy="20" r="4" fill="#06b6d4" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="480" cy="60" r="4" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="480" cy="130" r="4" fill="#a855f7" stroke="#ffffff" strokeWidth="1.5" />
              </svg>
            </div>
          </div>

          {/* X Axis Time Labels */}
          <div className="flex justify-between px-8 text-[11px] text-slate-500 font-mono mt-3 border-t border-slate-800/80 pt-2">
            <span>10:00</span>
            <span>10:10</span>
            <span>10:20</span>
            <span>10:30</span>
            <span>10:40</span>
            <span>10:50</span>
            <span>11:00</span>
          </div>
        </div>

        {/* Exam Progress Distribution Donut / Segments */}
        <div className="lg:col-span-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <PieChart className="w-4 h-4 text-purple-400" />
              Exam Progress Distribution
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Breakdown of candidates by question completion percentage
            </p>

            <div className="flex items-center justify-center my-6">
              <div className="relative w-44 h-44 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="transparent"
                    stroke="#1e293b"
                    strokeWidth="10"
                  />
                  {/* Dynamic Donut Segments based on real data */}
                  {(progressDistribution?.total || candidates.length) > 0 && (() => {
                    let cumulativePct = 0;
                    const segments = progressDistribution?.segments || [];
                    return segments.map((seg: any, i: number) => {
                      const pctVal = Number(seg.pct) || 0;
                      if (pctVal <= 0) return null;
                      const strokeLength = (pctVal / 100) * 251.2;
                      const offset = -((cumulativePct / 100) * 251.2);
                      cumulativePct += pctVal;
                      return (
                        <circle
                          key={i}
                          cx="50"
                          cy="50"
                          r="40"
                          fill="transparent"
                          stroke={seg.color}
                          strokeWidth="10"
                          strokeDasharray={`${strokeLength} ${251.2 - strokeLength}`}
                          strokeDashoffset={offset}
                          strokeLinecap="round"
                        />
                      );
                    });
                  })()}
                </svg>

                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-black text-white">
                    {progressDistribution?.total ?? candidates.length ?? 0}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    Enrolled
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {(progressDistribution?.segments || [
              { label: "0 - 25%", count: 0, pct: "0.0", color: "#a855f7" },
              { label: "26 - 50%", count: 0, pct: "0.0", color: "#06b6d4" },
              { label: "51 - 75%", count: 0, pct: "0.0", color: "#eab308" },
              { label: "76 - 100%", count: 0, pct: "0.0", color: "#f97316" },
            ]).map((seg: any, idx: number) => (
              <div
                key={idx}
                className="flex items-center justify-between p-2 rounded-xl bg-[#070d19]/60 border border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-slate-300 font-semibold">{seg.label}</span>
                </div>
                <div className="text-right">
                  <span className="font-bold text-white">{seg.count}</span>
                  <span className="text-[10px] text-slate-400 ml-1">({seg.pct}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Question Accuracy Bars & Difficulty Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Question Accuracy Chart */}
        <div className="lg:col-span-8 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-400" />
                Question Accuracy Breakdown
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Evaluated percentage of correct responses across questions
              </p>
            </div>

            {/* Difficulty Filter */}
            <div className="flex items-center gap-1 bg-[#070d19]/80 border border-slate-800 rounded-xl p-1 text-[11px]">
              {(["all", "easy", "medium", "hard"] as const).map((diff) => (
                <button
                  key={diff}
                  onClick={() => setDifficultyFilter(diff)}
                  className={`px-2.5 py-1 rounded-lg font-semibold capitalize transition ${
                    difficultyFilter === diff
                      ? "bg-slate-700 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 mt-4">
            {displayedQuestions.map((q) => {
              const accuracy = q.attempted > 0 ? Math.round((q.correct / q.attempted) * 100) : 0;
              const barColor =
                accuracy >= 70
                  ? "from-emerald-500 to-teal-400"
                  : accuracy >= 40
                  ? "from-amber-500 to-yellow-400"
                  : "from-rose-500 to-pink-500";

              return (
                <div
                  key={q.id}
                  onClick={() => onOpenQuestion && onOpenQuestion(q)}
                  className="p-2.5 rounded-xl bg-[#070d19]/50 border border-slate-800/80 hover:border-slate-700 cursor-pointer transition"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-blue-400">{q.code}</span>
                      <span className="text-slate-300 font-medium truncate max-w-[280px]">
                        {q.title}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          q.difficulty === "Easy"
                            ? "bg-emerald-500/10 text-emerald-400"
                            : q.difficulty === "Hard"
                            ? "bg-rose-500/10 text-rose-400"
                            : "bg-amber-500/10 text-amber-400"
                        }`}
                      >
                        {q.difficulty}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-slate-400 text-[11px]">
                        {q.correct} / {q.attempted} correct
                      </span>
                      <span className="font-bold text-white">{accuracy}%</span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500`}
                      style={{ width: `${Math.max(4, accuracy)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Difficulty Metrics & Pace Breakdown */}
        <div className="lg:col-span-4 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              Difficulty Level Performance
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Aggregated stats across taxonomic tiers
            </p>

            <div className="space-y-3 mt-4">
              {Object.entries(analytics.diffGroups).map(([diff, data]) => {
                const diffAccuracy =
                  data.attempted > 0 ? Math.round((data.correct / data.attempted) * 100) : 0;
                const avgPace = data.total > 0 && data.attempted > 0 ? Math.round(data.avgTime / data.total) : 0;

                return (
                  <div
                    key={diff}
                    className="p-3 rounded-xl bg-[#070d19]/60 border border-slate-800 flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{diff}</span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          ({data.total} Questions)
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
                        <span>Pace: {avgPace}s</span>
                        <span>•</span>
                        <span>{data.attempted} Attempts</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-lg font-black ${
                          diff === "Easy"
                            ? "text-emerald-400"
                            : diff === "Hard"
                            ? "text-rose-400"
                            : "text-amber-400"
                        }`}
                      >
                        {diffAccuracy}%
                      </span>
                      <p className="text-[10px] text-slate-400">Accuracy</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Candidate Pacing distribution */}
          <div className="mt-5 pt-4 border-t border-slate-800/80">
            <h4 className="text-xs font-bold text-slate-300 mb-2">Candidate Speed Distribution</h4>
            <div className="space-y-2">
              {analytics.paceSegments.map((seg, idx) => (
                <div key={idx} className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: seg.color }} />
                    {seg.label}
                  </span>
                  <span className="font-bold text-white">{seg.count} candidates</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

