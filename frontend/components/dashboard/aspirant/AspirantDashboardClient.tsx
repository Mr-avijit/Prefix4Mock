"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Compass,
  Hourglass,
  Sliders,
  Award,
  ChevronRight,
  Calendar,
  CheckCircle,
  FileText,
  Bookmark,
  Zap,
  Shield,
  Play,
  Activity
} from "lucide-react";
import TestHubClient from "@/components/dashboard/student/mock/TestHubClient";
import { AspirantDashboardSkeleton } from "@/components/dashboard/shared/DashboardSkeletons";
import ExecuteSessionModal from "@/components/dashboard/student/mock/ExecuteSessionModal";

// Module-level cache to prevent duplicate fetches & unnecessary skeleton unmounts
let cachedAspirantSummary: any = null;
let cachedAspirantSummaryTime = 0;
const CACHE_TTL_MS = 60000; // 60s memory cache

export default function AspirantDashboardClient() {
  const router = useRouter();
  
  // Local states
  const [loading, setLoading] = useState(!cachedAspirantSummary);
  const [data, setData] = useState<any>(cachedAspirantSummary);
  const [showSessionModal, setShowSessionModal] = useState(false);

  // Fetch Summary Data with caching & optional force refresh
  const fetchSummary = (force = false) => {
    if (!force && cachedAspirantSummary && Date.now() - cachedAspirantSummaryTime < CACHE_TTL_MS) {
      setData(cachedAspirantSummary);
      setLoading(false);
      return;
    }

    if (!data && !cachedAspirantSummary) {
      setLoading(true);
    }

    fetch("/api/aspirant/dashboard/summary")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load dashboard data");
        return res.json();
      })
      .then((json) => {
        const payload = json?.data || json || {};
        cachedAspirantSummary = payload;
        cachedAspirantSummaryTime = Date.now();
        setData(payload);
        setLoading(false);
      })
      .catch((e) => {
        console.error("[AspirantDashboard] Summary fetch error:", e);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchSummary();

    const handleSubmissionRefresh = () => fetchSummary(true);
    window.addEventListener("prefix4mock_assessment_submitted", handleSubmissionRefresh);

    return () => {
      window.removeEventListener("prefix4mock_assessment_submitted", handleSubmissionRefresh);
    };
  }, []);

  // Skeleton Loader View
  if (loading) {
    return <AspirantDashboardSkeleton />;
  }

  const { stats, syllabusTracker, schedule, entitlement, journey } = data || {};
  const mockAttempts =
    data?.attemptAnalytics?.mockAttempts ??
    stats?.pureMocksTaken ??
    data?.kpis?.pureMocksCompleted ??
    0;
  const quizAttempts =
    data?.attemptAnalytics?.quizAttempts ??
    stats?.quizzesTaken ??
    data?.kpis?.quizzesCompleted ??
    0;
  const mocksAttemptedCount = stats?.mocksTaken ?? stats?.pureMocksTaken ?? data?.kpis?.mocksCompleted ?? 0;
  const hasAttempts = mockAttempts > 0 || quizAttempts > 0 || mocksAttemptedCount > 0;
  const isTrial = entitlement?.state === "FREE_TRIAL";
  const isPremium = entitlement?.state === "ACTIVE";

  return (
    <div className="space-y-5 relative">
      
      {/* ── Header Overview Bar ───────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200/50 dark:border-slate-800/50 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-wrap">
          <div>
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase block">
              Aspirant Insights Center
            </span>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
              Competitive Exam Insights
            </h1>
          </div>

          {/* Integrated 7-Day Induction Journey Notch Pill */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 text-[10px] select-none shadow-sm"
            title={
              journey?.isCompleted
                ? "7-Day Induction Journey Completed"
                : `Day ${journey?.currentDay ?? 1} of 7 Active (${journey?.daysRemaining ?? 7}d remaining)`
            }
          >
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1 hidden lg:inline">
              7D Journey:
            </span>
            {(journey?.dayStates || [
              { day: 1, label: "Day 1", status: "current" },
              { day: 2, label: "Day 2", status: "upcoming" },
              { day: 3, label: "Day 3", status: "upcoming" },
              { day: 4, label: "Day 4", status: "upcoming" },
              { day: 5, label: "Day 5", status: "upcoming" },
              { day: 6, label: "Day 6", status: "upcoming" },
              { day: 7, label: "Day 7", status: "upcoming" },
            ]).map((st: any) => {
              const isDone = st.status === "completed";
              const isCurr = st.status === "current";
              return (
                <span
                  key={`notch-d-${st.day}`}
                  className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold leading-none transition-all ${
                    isDone
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                      : isCurr
                      ? "bg-sky-600 text-white font-extrabold shadow-sm ring-1 ring-sky-400/40"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {isDone ? "✓" : `D${st.day}`}
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5 select-none flex-wrap">
          {/* Streak Indicator (Authentic Activity Driven) */}
          {(stats?.streakDays ?? data?.kpis?.streakDays ?? 0) > 0 ? (
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20 shadow-sm">
              <Zap size={11} className="animate-pulse fill-amber-500" />
              {stats?.streakDays ?? data?.kpis?.streakDays ?? 0} DAY STREAK
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-900/60 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-800">
              <Zap size={11} className="text-slate-400" />
              0 Day Streak
            </span>
          )}

          {/* Target Exam code */}
          <span className="flex items-center gap-1.5 text-[10px] font-bold text-sky-500 bg-sky-500/10 px-2.5 py-1 rounded-full border border-sky-500/20">
            <Compass size={11} className="animate-spin" style={{ animationDuration: "12s" }} />
            TARGET: {stats?.targetExamCode || "UPSC"}
          </span>

          {/* Entitlement Badge */}
          {isTrial && (
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
              Free Trial ({entitlement.trialDaysRemaining} days left)
            </span>
          )}
          {isPremium && (
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
              <Shield size={11} />
              Premium Active
            </span>
          )}
          {!isTrial && !isPremium && (
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-rose-500 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20">
              Trial Expired
            </span>
          )}

          {/* Primary Action Button */}
          <button
            onClick={() => setShowSessionModal(true)}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold shadow-md shadow-sky-600/10 transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Play size={11} className="fill-white" />
            <span>Execute Session</span>
          </button>
        </div>
      </div>

      {/* ── KPI Grid (Row 1) ────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">

        {/* KPI Card 1: Target Exam Name */}
        <div className="p-3.5 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between min-h-[110px] sm:min-h-[120px] h-auto hover:scale-[1.02] hover:border-sky-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-655 dark:bg-sky-500/15 dark:text-sky-400 shrink-0">
              <Compass size={15} />
            </div>
            <span className="text-xs sm:text-sm font-black tracking-tight text-slate-800 dark:text-white leading-tight max-w-[130px] sm:max-w-[160px] text-right truncate">
              {stats?.targetExam || "UPSC Exam"}
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-tight block truncate">
              Target Exam
            </span>
            <span className="text-[8px] sm:text-[9px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase truncate">
              Targeting next session
            </span>
          </div>
        </div>

        {/* KPI Card 2: Countdown Days */}
        <div className="p-3.5 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between min-h-[110px] sm:min-h-[120px] h-auto hover:scale-[1.02] hover:border-rose-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400 shrink-0">
              <Hourglass size={15} />
            </div>
            <span className="text-xl sm:text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none min-w-0 text-right truncate">
              {stats?.daysRemaining || 0} Days
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-tight block truncate">
              Countdown to Exam
            </span>
            <span className="text-[8px] sm:text-[9px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase truncate">
              Remaining days to Prelims
            </span>
          </div>
        </div>

        {/* KPI Card 3: Syllabus Completed */}
        <div className="p-3.5 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between min-h-[110px] sm:min-h-[120px] h-auto hover:scale-[1.02] hover:border-indigo-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-650 dark:bg-indigo-500/15 dark:text-indigo-400 shrink-0">
              <Sliders size={15} />
            </div>
            <span className="text-xl sm:text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none min-w-0 text-right truncate">
              {stats?.prepLevelPercent || 0}%
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-tight block truncate">
              Syllabus Progress
            </span>
            <span className="text-[8px] sm:text-[9px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase truncate">
              Based on overall mock accuracy
            </span>
          </div>
        </div>

        {/* KPI Card 4: Simulated Rank */}
        <div className="p-3.5 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between min-h-[110px] sm:min-h-[120px] h-auto hover:scale-[1.02] hover:border-amber-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-650 dark:bg-amber-500/15 dark:text-amber-450 shrink-0">
              <Award size={15} />
            </div>
            <span className="text-base sm:text-xl font-black tracking-tight text-slate-800 dark:text-white leading-none min-w-0 text-right truncate">
              {stats?.simulatedAIR || "AIR —"}
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-tight block truncate">
              Simulated AIR Rank
            </span>
            <span className="text-[8px] sm:text-[9px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase truncate">
              Score-based estimation
            </span>
          </div>
        </div>
      </div>

      {/* ── Analytics Grid (Row 2: Chart & Side Cards) ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Attempt Analytics Chart Card */}
        <div className="lg:col-span-2 p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[320px]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">
                Attempt Analytics
              </h3>
              <p className="text-xs text-slate-550 dark:text-slate-400 mt-0.5">
                Comparison of Mock Test and Quiz Session attempts
              </p>
            </div>
            {/* Quick Summary Pill */}
            <div className="flex items-center gap-2 text-[10px] font-bold">
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                Mocks: {mockAttempts}
              </span>
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-500 border border-purple-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                Quizzes: {quizAttempts}
              </span>
            </div>
          </div>

          <div className="flex-1 mt-4 relative w-full min-h-0 flex items-center justify-center">
            <AttemptAnalyticsChart
              mockAttempts={mockAttempts}
              quizAttempts={quizAttempts}
              onExecuteSession={() => setShowSessionModal(true)}
            />
          </div>
        </div>

        {/* Syllabus tracker topics list */}
        <div className="p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl space-y-4 h-[320px] flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide flex items-center gap-2">
            <Bookmark size={15} className="text-sky-500" />
            Syllabus Tracker
          </h3>

          <div className="flex-1 space-y-3 pt-2 overflow-y-auto no-scrollbar">
            {syllabusTracker && syllabusTracker.length > 0 ? (
              syllabusTracker.map((item: any, idx: number) => (
                <div key={idx} className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-500/5 border border-slate-200/40 dark:border-slate-800/30">
                  {idx === 0 ? <CheckCircle size={13} className="text-emerald-400 shrink-0" /> :
                   idx === 1 ? <Sliders size={13} className="text-sky-400 shrink-0" /> :
                               <FileText size={13} className="text-amber-405 shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{item.subject}</p>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-1.5 overflow-hidden">
                      <div className={`h-full rounded-full ${idx === 0 ? "bg-emerald-500" : idx === 1 ? "bg-sky-500" : "bg-amber-500"}`} style={{ width: `${item.progress}%` }} />
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 shrink-0">{item.progress}%</span>
                </div>
              ))
            ) : null}
          </div>
        </div>

      </div>

      {/* ── Test Hub ─────────────────────────────────────────────────── */}
      <TestHubClient />

      {/* ── Unified Execute Session Modal ────────────────────────────── */}
      <ExecuteSessionModal
        open={showSessionModal}
        onClose={() => setShowSessionModal(false)}
        role="aspirant"
      />

    </div>
  );
}

// ── Attempt Analytics SVG Chart Component (Mock Tests vs Quiz Sessions) ──────
function AttemptAnalyticsChart({
  mockAttempts,
  quizAttempts,
  onExecuteSession,
}: {
  mockAttempts: number;
  quizAttempts: number;
  onExecuteSession?: () => void;
}) {
  const [hoveredCategory, setHoveredCategory] = useState<"mock" | "quiz" | null>(null);

  const hasAnyAttempts = mockAttempts > 0 || quizAttempts > 0;

  if (!hasAnyAttempts) {
    return (
      <div className="text-center py-6">
        <Activity className="w-10 h-10 text-slate-400 dark:text-slate-600 mx-auto mb-3 animate-pulse" />
        <p className="text-slate-700 dark:text-slate-300 font-semibold text-sm">
          No assessment attempts recorded
        </p>
        <p className="text-xs text-slate-400 mt-1 max-w-[280px] leading-relaxed mx-auto">
          Complete your first mock test or quiz to start tracking and visualizing your attempts.
        </p>
        {onExecuteSession && (
          <button
            onClick={onExecuteSession}
            className="mt-4 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all shadow-md cursor-pointer"
          >
            Execute Session
          </button>
        )}
      </div>
    );
  }

  const svgW = 580;
  const svgH = 200;
  const padL = 50;
  const padR = 40;
  const padT = 32;
  const padB = 40;

  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const maxVal = Math.max(5, Math.ceil(Math.max(mockAttempts, quizAttempts) * 1.25));

  // Ticks for Y-axis (integer ticks from 0 to maxVal)
  const ticks = Array.from(
    new Set([0, Math.round(maxVal * 0.33), Math.round(maxVal * 0.67), maxVal])
  ).sort((a, b) => a - b);

  const barW = 40;

  // Mock Tests Bar
  const mockCenterX = padL + chartW * 0.3;
  const mockHeight = (mockAttempts / maxVal) * chartH;
  const mockBarH = mockAttempts > 0 ? Math.max(8, mockHeight) : 2;
  const mockY = padT + chartH - mockBarH;

  // Quiz Sessions Bar
  const quizCenterX = padL + chartW * 0.7;
  const quizHeight = (quizAttempts / maxVal) * chartH;
  const quizBarH = quizAttempts > 0 ? Math.max(8, quizHeight) : 2;
  const quizY = padT + chartH - quizBarH;

  return (
    <div className="w-full h-full relative select-none">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-full text-slate-200 dark:text-slate-800 overflow-visible"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <linearGradient id="aspirantMockAttemptsGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(99, 102, 241)" stopOpacity="1" />
            <stop offset="100%" stopColor="rgb(79, 70, 229)" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="aspirantQuizAttemptsGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(168, 85, 247)" stopOpacity="1" />
            <stop offset="100%" stopColor="rgb(147, 51, 234)" stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Y Axis Guidelines & Labels */}
        {ticks.map((val) => {
          const ratio = val / maxVal;
          const y = padT + chartH - ratio * chartH;
          return (
            <g key={`ytick-${val}`} className="opacity-40 dark:opacity-20 text-slate-350 dark:text-slate-650">
              <line
                x1={padL}
                y1={y}
                x2={svgW - padR}
                y2={y}
                stroke="currentColor"
                strokeWidth={val === 0 ? "1.5" : "1"}
                strokeDasharray={val === 0 ? "" : "4 4"}
              />
              <text
                x={padL - 10}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 font-bold text-[10px]"
              >
                {val}
              </text>
            </g>
          );
        })}

        {/* ── Mock Tests Bar ────────────────────────────────────────── */}
        <g
          className="group/mock cursor-pointer"
          onMouseEnter={() => setHoveredCategory("mock")}
          onMouseLeave={() => setHoveredCategory(null)}
          onFocus={() => setHoveredCategory("mock")}
          onBlur={() => setHoveredCategory(null)}
          tabIndex={0}
          role="button"
          aria-label={`Mock Tests: ${mockAttempts} attempts`}
        >
          {/* Transparent Hover Hitbox */}
          <rect
            x={mockCenterX - barW}
            y={padT}
            width={barW * 2}
            height={chartH + 30}
            fill="transparent"
          />

          {/* Bar Fill */}
          <rect
            x={mockCenterX - barW / 2}
            y={mockY}
            width={barW}
            height={mockBarH}
            rx={mockAttempts > 0 ? "8" : "1"}
            fill={mockAttempts > 0 ? "url(#aspirantMockAttemptsGrad)" : "rgba(99, 102, 241, 0.3)"}
            className={`transition-all duration-150 ${
              hoveredCategory === "mock" ? "brightness-110 filter drop-shadow(0 0 10px rgba(99,102,241,0.5))" : ""
            }`}
          />

          {/* Value Count Label Above Bar */}
          <text
            x={mockCenterX}
            y={mockY - 10}
            textAnchor="middle"
            className="fill-slate-900 dark:fill-white font-extrabold text-[13px] tracking-tight"
          >
            {mockAttempts}
          </text>

          {/* X Axis Category Label */}
          <text
            x={mockCenterX}
            y={padT + chartH + 22}
            textAnchor="middle"
            className={`font-extrabold text-[11px] uppercase tracking-wider transition-colors ${
              hoveredCategory === "mock"
                ? "fill-indigo-500 dark:fill-indigo-400"
                : "fill-slate-600 dark:fill-slate-400"
            }`}
          >
            Mock Tests
          </text>
        </g>

        {/* ── Quiz Sessions Bar ─────────────────────────────────────── */}
        <g
          className="group/quiz cursor-pointer"
          onMouseEnter={() => setHoveredCategory("quiz")}
          onMouseLeave={() => setHoveredCategory(null)}
          onFocus={() => setHoveredCategory("quiz")}
          onBlur={() => setHoveredCategory(null)}
          tabIndex={0}
          role="button"
          aria-label={`Quiz Sessions: ${quizAttempts} attempts`}
        >
          {/* Transparent Hover Hitbox */}
          <rect
            x={quizCenterX - barW}
            y={padT}
            width={barW * 2}
            height={chartH + 30}
            fill="transparent"
          />

          {/* Bar Fill */}
          <rect
            x={quizCenterX - barW / 2}
            y={quizY}
            width={barW}
            height={quizBarH}
            rx={quizAttempts > 0 ? "8" : "1"}
            fill={quizAttempts > 0 ? "url(#aspirantQuizAttemptsGrad)" : "rgba(168, 85, 247, 0.3)"}
            className={`transition-all duration-150 ${
              hoveredCategory === "quiz" ? "brightness-110 filter drop-shadow(0 0 10px rgba(168,85,247,0.5))" : ""
            }`}
          />

          {/* Value Count Label Above Bar */}
          <text
            x={quizCenterX}
            y={quizY - 10}
            textAnchor="middle"
            className="fill-slate-900 dark:fill-white font-extrabold text-[13px] tracking-tight"
          >
            {quizAttempts}
          </text>

          {/* X Axis Category Label */}
          <text
            x={quizCenterX}
            y={padT + chartH + 22}
            textAnchor="middle"
            className={`font-extrabold text-[11px] uppercase tracking-wider transition-colors ${
              hoveredCategory === "quiz"
                ? "fill-purple-500 dark:fill-purple-400"
                : "fill-slate-600 dark:fill-slate-400"
            }`}
          >
            Quiz Sessions
          </text>
        </g>

        {/* ── Precision Hover Tooltip (Category Name and Attempt Count ONLY) ── */}
        {hoveredCategory !== null && (() => {
          const isMock = hoveredCategory === "mock";
          const count = isMock ? mockAttempts : quizAttempts;
          const categoryName = isMock ? "Mock Tests" : "Quiz Sessions";
          const targetX = isMock ? mockCenterX : quizCenterX;
          const targetY = isMock ? mockY : quizY;

          const boxW = 120;
          const boxH = 38;
          let boxX = targetX - boxW / 2;
          boxX = Math.max(padL, Math.min(svgW - padR - boxW, boxX));
          const boxY = Math.max(6, targetY - boxH - 24);

          return (
            <g className="pointer-events-none transition-all duration-150">
              <rect
                x={boxX}
                y={boxY}
                width={boxW}
                height={boxH}
                rx="6"
                className="fill-slate-900/95 dark:fill-slate-950/95 stroke-slate-700/80 dark:stroke-slate-600/80 shadow-2xl"
              />
              <polygon
                points={`${targetX - 4},${boxY + boxH} ${targetX + 4},${boxY + boxH} ${targetX},${boxY + boxH + 4}`}
                className="fill-slate-900 dark:fill-slate-950 stroke-slate-700/80 dark:stroke-slate-600/80"
              />
              <text
                x={boxX + boxW / 2}
                y={boxY + 16}
                textAnchor="middle"
                className="fill-white font-bold text-[10px]"
              >
                {categoryName}
              </text>
              <text
                x={boxX + boxW / 2}
                y={boxY + 29}
                textAnchor="middle"
                className={`font-black text-[10px] ${
                  isMock ? "fill-indigo-400" : "fill-purple-400"
                }`}
              >
                {count} {count === 1 ? "attempt" : "attempts"}
              </text>
            </g>
          );
        })()}
      </svg>
    </div>
  );
}
