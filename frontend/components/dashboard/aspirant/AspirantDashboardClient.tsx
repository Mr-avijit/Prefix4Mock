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

export default function AspirantDashboardClient() {
  const router = useRouter();
  
  // Local states
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [showSessionModal, setShowSessionModal] = useState(false);

  // Fetch Summary Data
  const fetchSummary = () => {
    setLoading(true);
    fetch("/api/aspirant/dashboard/summary")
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
    return <AspirantDashboardSkeleton />;
  }

  const { stats, chartData, syllabusTracker, schedule, entitlement } = data || {};
  const hasAttempts = stats?.mocksTaken > 0;
  const isTrial = entitlement?.state === "FREE_TRIAL";
  const isPremium = entitlement?.state === "ACTIVE";

  return (
    <div className="space-y-5 relative">
      
      {/* ── Header Overview Bar ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-4">
        <div>
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase block">
            Aspirant Insights Center
          </span>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Competitive Exam Insights
          </h1>
        </div>

        <div className="flex items-center gap-3 select-none">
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
            className="flex items-center gap-1.5 px-4 py-1.5 bg-sky-655 hover:bg-sky-600 text-white rounded-lg text-xs font-bold shadow-md transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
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

        {/* Accuracy Progression Chart Card */}
        <div className="lg:col-span-2 p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[320px]">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">
              Accuracy Velocity
            </h3>
            <p className="text-xs text-slate-550 dark:text-slate-400 mt-0.5">
              Detailed GS mock test accuracy progression (%)
            </p>
          </div>

          <div className="flex-1 mt-6 relative w-full min-h-0 flex items-center justify-center">
            {hasAttempts ? (
              <AccuracyChart chartData={chartData} />
            ) : (
              <div className="text-center py-6">
                <Activity className="w-10 h-10 text-slate-450 dark:text-slate-600 mx-auto mb-3 animate-pulse" />
                <p className="text-slate-700 dark:text-slate-300 font-semibold text-sm">No performance data yet</p>
                <p className="text-xs text-slate-400 mt-1 max-w-[280px] leading-relaxed">
                  Complete your first competitive mock test to visualize and track your subject accuracy.
                </p>
                <button
                  onClick={() => setShowSessionModal(true)}
                  className="mt-4 px-4 py-1.5 bg-sky-655 hover:bg-sky-600 text-white rounded-lg text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  Execute Session
                </button>
              </div>
            )}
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

// Accuracy SVG progression chart component (for GS mocks)
function AccuracyChart({ chartData }: { chartData: any[] }) {
  const defaultLabels = ["GS Mock 1", "GS Mock 2", "GS Mock 3", "GS Mock 4", "GS Mock 5", "GS Mock 6"];
  const displayData = defaultLabels.map((label, idx) => {
    if (idx < chartData.length) {
      return { label: chartData[idx].label, accuracy: chartData[idx].accuracy };
    }
    return { label, accuracy: 0 };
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

  const points = displayData.map((d, idx) => {
    const x = padL + (idx / (displayData.length - 1)) * chartW;
    const ratio = (d.accuracy - minVal) / (maxVal - minVal);
    const y = padT + chartH - ratio * chartH;
    return { x, y, accuracy: d.accuracy, label: d.label };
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
      className="w-full h-full text-slate-200 dark:text-slate-805 overflow-visible"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="aspirantScoreGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgb(14, 165, 233)" stopOpacity="0.25" />
          <stop offset="100%" stopColor="rgb(14, 165, 233)" stopOpacity="0.00" />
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
      {areaD && <path d={areaD} fill="url(#aspirantScoreGrad)" />}

      {/* Score Line */}
      {pathD && (
        <path
          d={pathD}
          fill="none"
          stroke="rgb(14, 165, 233)"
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
            fill="rgb(14, 165, 233)"
            className="stroke-white dark:stroke-slate-900 stroke-2 transition-all duration-150 group-hover/dot:r-5"
          />
          <text
            x={pt.x}
            y={pt.y - 10}
            textAnchor="middle"
            className="fill-slate-800 dark:fill-slate-200 font-extrabold text-[9px] opacity-0 group-hover/dot:opacity-100 transition-opacity"
          >
            {pt.accuracy}%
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
