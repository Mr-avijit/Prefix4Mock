"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Award,
  Clock,
  Zap,
  Trophy,
  ChevronRight,
  Calendar,
  CheckCircle2,
  TrendingUp,
  Bookmark,
  Shield,
  Play,
  Activity
} from "lucide-react";
import { StudentDashboardSkeleton } from "@/components/dashboard/shared/DashboardSkeletons";
import ExecuteSessionModal from "@/components/dashboard/student/mock/ExecuteSessionModal";

export default function StudentDashboardClient() {
  const router = useRouter();

  // Local states
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [showSessionModal, setShowSessionModal] = useState(false);

  // Fetch Dashboard Summary Data
  const fetchSummary = () => {
    setLoading(true);
    fetch("/api/student/dashboard/summary")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load dashboard data");
        return res.json();
      })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  // Skeleton Loader View
  if (loading) {
    return <StudentDashboardSkeleton />;
  }

  const { stats, chartData, schedule, entitlement } = data || {};
  const hasAttempts = stats?.mocksTaken > 0;
  const isTrial = entitlement?.state === "FREE_TRIAL";
  const isPremium = entitlement?.state === "ACTIVE";

  return (
    <div className="space-y-5 relative">

      {/* ── Header Overview Bar ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-4">
        <div>
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase block">
            Academic Control Center
          </span>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Student Performance Overview
          </h1>
        </div>

        <div className="flex items-center gap-3 select-none">
          {/* Streak Indicator */}
          <span className="flex items-center gap-1.5 text-[10px] font-bold text-indigo-500 bg-indigo-500/10 dark:bg-indigo-550/5 px-2.5 py-1 rounded-full border border-indigo-500/20">
            <Zap size={11} className="animate-pulse" />
            {stats?.streakDays || 0} DAY STREAK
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
            className="flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-md shadow-indigo-600/10 transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Play size={11} className="fill-white" />
            <span>Execute Session</span>
          </button>
        </div>
      </div>

      {/* ── KPI Grid (Row 1) ────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">

        {/* KPI Card 1: Mocks Completed */}
        <div className="p-3.5 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between min-h-[110px] sm:min-h-[120px] h-auto hover:scale-[1.02] hover:border-indigo-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-650 dark:bg-indigo-500/15 dark:text-indigo-400 shrink-0">
              <BookOpen size={15} />
            </div>
            <span className="text-xl sm:text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none min-w-0 text-right truncate">
              {stats?.mocksTaken || 0}
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-tight block truncate">
              Mocks Attempted
            </span>
            <span className="text-[8px] sm:text-[9px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase truncate">
              {hasAttempts ? "Synced with database" : "No mock attempts yet"}
            </span>
          </div>
        </div>

        {/* KPI Card 2: Average Score */}
        <div className="p-3.5 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between min-h-[110px] sm:min-h-[120px] h-auto hover:scale-[1.02] hover:border-emerald-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-650 dark:bg-emerald-500/15 dark:text-emerald-450 shrink-0">
              <Award size={15} />
            </div>
            <span className="text-xl sm:text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none min-w-0 text-right truncate">
              {hasAttempts ? `${stats.avgScore}%` : "—"}
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-tight block truncate">
              Average Score
            </span>
            <span className="text-[8px] sm:text-[9px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase truncate">
              Target: {stats?.targetScore || 85}% Accuracy
            </span>
          </div>
        </div>

        {/* KPI Card 3: Time Spent */}
        <div className="p-3.5 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between min-h-[110px] sm:min-h-[120px] h-auto hover:scale-[1.02] hover:border-sky-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-655 dark:bg-sky-500/15 dark:text-sky-400 shrink-0">
              <Clock size={15} />
            </div>
            <span className="text-xl sm:text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none min-w-0 text-right truncate">
              {stats?.timeSpent || "0.0 hrs"}
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-tight block truncate">
              Study Time
            </span>
            <span className="text-[8px] sm:text-[9px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase truncate">
              Total session hours
            </span>
          </div>
        </div>

        {/* KPI Card 4: Reward Level */}
        <div className="p-3.5 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between min-h-[110px] sm:min-h-[120px] h-auto hover:scale-[1.02] hover:border-amber-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-650 dark:bg-amber-500/15 dark:text-amber-450 shrink-0">
              <Trophy size={15} />
            </div>
            <span className="text-xl sm:text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none min-w-0 text-right truncate">
              {stats?.xpPoints || 0}
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-tight block truncate">
              XP Achievements
            </span>
            <span className="text-[8px] sm:text-[9px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase truncate">
              10 XP per correct option
            </span>
          </div>
        </div>
      </div>

      {/* ── Analytics Grid (Row 2: Chart & Side Cards) ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Score Progression Chart Card */}
        <div className="lg:col-span-2 p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[320px]">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">
              Score Progression
            </h3>
            <p className="text-xs text-slate-550 dark:text-slate-400 mt-0.5">
              Performance across your last 6 mock exams
            </p>
          </div>

          <div className="flex-1 mt-6 relative w-full min-h-0 flex items-center justify-center">
            {hasAttempts ? (
              <ScoreChart chartData={chartData} />
            ) : (
              <div className="text-center py-6">
                <Activity className="w-10 h-10 text-slate-405 dark:text-slate-600 mx-auto mb-3 animate-pulse" />
                <p className="text-slate-700 dark:text-slate-300 font-semibold text-sm">No performance data yet</p>
                <p className="text-xs text-slate-400 mt-1 max-w-[280px] leading-relaxed">
                  Complete your first mock test to start tracking and visualizing your performance history.
                </p>
                <button
                  onClick={() => setShowSessionModal(true)}
                  className="mt-4 px-4 py-1.5 bg-indigo-650 hover:bg-indigo-750 text-white rounded-lg text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  Execute Session
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Study Schedule / Task list */}
        <div className="p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl space-y-4 h-[320px] flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide flex items-center gap-2">
            <Bookmark size={15} className="text-indigo-550" />
            Study Schedule
          </h3>

          <div className="flex-1 space-y-3 pt-2 overflow-y-auto no-scrollbar">
            {schedule && schedule.length > 0 ? (
              schedule.map((item: any) => (
                <div
                  key={item.id}
                  onClick={() => setShowSessionModal(true)}
                  className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-500/5 hover:bg-slate-500/10 border border-slate-200/40 dark:border-slate-800/30 cursor-pointer transition-colors"
                >
                  <Calendar size={13} className="text-indigo-400 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{item.title}</p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500">{item.dateText}</p>
                  </div>
                  <ChevronRight size={12} className="text-slate-400" />
                </div>
              ))
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-4">
                <Calendar className="w-8 h-8 text-slate-400 dark:text-slate-650 mb-2" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-350">No Mocks Scheduled</p>
                <p className="text-[10px] text-slate-450 mt-1 max-w-[200px]">Keep an eye out for newly published tests from your educators.</p>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* ── Unified Execute Session Modal ────────────────────────────── */}
      <ExecuteSessionModal
        open={showSessionModal}
        onClose={() => setShowSessionModal(false)}
        role="student"
      />

    </div>
  );
}

// Score SVG Progression Chart Component
function ScoreChart({ chartData }: { chartData: any[] }) {
  // Ensure we have enough points (fill up to 6 points if necessary)
  const defaultLabels = ["Mock 1", "Mock 2", "Mock 3", "Mock 4", "Mock 5", "Mock 6"];
  const displayData = defaultLabels.map((label, idx) => {
    if (idx < chartData.length) {
      return chartData[idx];
    }
    return { label, score: 0 };
  });

  const svgW = 580;
  const svgH = 180;
  const padL = 40;
  const padR = 20;
  const padT = 20;
  const padB = 30;

  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const maxVal = 100;
  const minVal = 0;

  // Calculate coordinates
  const points = displayData.map((d, idx) => {
    const x = padL + (idx / (displayData.length - 1)) * chartW;
    const ratio = (d.score - minVal) / (maxVal - minVal);
    const y = padT + chartH - ratio * chartH;
    return { x, y, score: d.score, label: d.label };
  });

  const pathD = points.length > 0
    ? `M ${points[0].x} ${points[0].y} ` + points.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
    : "";

  const areaD = points.length > 0
    ? `${pathD} L ${points[points.length - 1].x} ${padT + chartH} L ${points[0].x} ${padT + chartH} Z`
    : "";

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-full text-slate-200 dark:text-slate-800 overflow-visible"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="studentScoreGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgb(99, 102, 241)" stopOpacity="0.25" />
          <stop offset="100%" stopColor="rgb(99, 102, 241)" stopOpacity="0.00" />
        </linearGradient>
      </defs>

      {/* Y Axis Guidelines */}
      {[25, 50, 75, 100].map((val) => {
        const ratio = val / maxVal;
        const y = padT + chartH - ratio * chartH;
        return (
          <g key={val} className="opacity-40 dark:opacity-20 text-slate-350 dark:text-slate-650">
            <line
              x1={padL}
              y1={y}
              x2={svgW - padR}
              y2={y}
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text
              x={padL - 10}
              y={y + 3}
              textAnchor="end"
              className="fill-slate-400 dark:fill-slate-500 font-bold text-[9px]"
            >
              {val}%
            </text>
          </g>
        );
      })}

      {/* Gradient Area */}
      {areaD && <path d={areaD} fill="url(#studentScoreGrad)" />}

      {/* Score Line */}
      {pathD && (
        <path
          d={pathD}
          fill="none"
          stroke="rgb(99, 102, 241)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Score Data Dots */}
      {points.map((pt, idx) => (
        <g key={idx} className="group/dot cursor-pointer">
          <circle
            cx={pt.x}
            cy={pt.y}
            r="4"
            fill="rgb(99, 102, 241)"
            className="stroke-white dark:stroke-slate-900 stroke-2 transition-all duration-150 group-hover/dot:r-5"
          />
          <text
            x={pt.x}
            y={pt.y - 10}
            textAnchor="middle"
            className="fill-slate-800 dark:fill-slate-200 font-extrabold text-[9px] opacity-0 group-hover/dot:opacity-100 transition-opacity"
          >
            {pt.score}%
          </text>
          <text
            x={pt.x}
            y={svgH - 5}
            textAnchor="middle"
            className="fill-slate-400 dark:fill-slate-555 font-bold text-[9px]"
          >
            {pt.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
