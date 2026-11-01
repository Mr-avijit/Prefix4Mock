"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  HelpCircle,
  Activity,
  Database,
  Users,
  Clock,
  GraduationCap,
  User,
  CheckCircle2,
  TrendingUp,
  Calendar,
  Radio
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  getAdminDashboardSummary,
  generateAdminReport
} from "@/lib/actions/adminDashboard";
import toast from "react-hot-toast";

interface AdminDashboardClientProps {
  initialStats: {
    totalUsers: number;
    expertsCount: number;
    aspirantsCount: number;
    totalQuestions: number;
    pendingApprovals: number;
    pendingExperts: number;
    pendingAspirants: number;
    activeExams: number;
    approvedQuestions: number;
    pendingQuestions: number;
    draftQuestions: number;
    rejectedQuestions: number;
    liveExams: number;
    scheduledExams: number;
    pausedExams: number;
    completedExamsToday: number;
  };
  initialGrowth: Array<{
    name: string;
    Experts: number;
    Aspirants: number;
  }>;
}

interface ProgressCircleProps {
  percent: number;
  colorClass: string;
  label: string;
  valueText: string;
}

function ProgressCircle({ percent, colorClass, label, valueText }: ProgressCircleProps) {
  const [animatedPercent, setAnimatedPercent] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAnimatedPercent(percent);
    }, 100);
    return () => clearTimeout(timer);
  }, [percent]);

  const r = 20;
  const strokeWidth = 3.5;
  const circ = 2 * Math.PI * r; // ~125.66
  const strokeDashoffset = circ - (Math.min(100, Math.max(0, animatedPercent)) / 100) * circ;

  let displayPercent = `${Math.round(percent)}%`;
  if (percent > 0 && percent < 1) {
    displayPercent = `${percent.toFixed(1)}%`;
  }

  return (
    <div className="flex flex-col items-center justify-center p-2 rounded-xl border border-transparent hover:border-slate-200/50 dark:hover:border-border/20 hover:bg-slate-50 dark:hover:bg-slate-900/10 hover:-translate-y-0.5 transition-all duration-200 group/circle cursor-default select-none">
      <div className="relative w-12 h-12 flex items-center justify-center">
        <svg className="w-full h-full -rotate-90 overflow-visible" viewBox="0 0 48 48">
          <circle
            cx="24"
            cy="24"
            r={r}
            fill="none"
            stroke="currentColor"
            className="text-slate-200/80 dark:text-slate-800/25"
            strokeWidth={strokeWidth}
          />
          <circle
            cx="24"
            cy="24"
            r={r}
            fill="none"
            stroke="currentColor"
            className={`${colorClass} transition-all duration-[1000ms] ease-out`}
            strokeWidth={strokeWidth}
            strokeDasharray={circ}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute text-[9px] font-black text-slate-800 dark:text-slate-200 leading-none">
          {displayPercent}
        </div>
      </div>

      <span className="text-[8px] font-bold text-slate-500 uppercase tracking-widest mt-1.5 group-hover/circle:text-slate-800 dark:group-hover/circle:text-slate-350 transition-colors text-center truncate w-full">
        {label}
      </span>
      <span className="text-[10px] font-medium text-slate-400 dark:text-slate-550 mt-0.5 text-center truncate w-full">
        {valueText}
      </span>
    </div>
  );
}

export default function AdminDashboardClient({
  initialStats,
  initialGrowth,
}: AdminDashboardClientProps) {
  const [stats, setStats] = useState(initialStats);
  const [growthData, setGrowthData] = useState(initialGrowth);
  const [isSyncActive, setIsSyncActive] = useState<"active" | "connecting" | "offline">("connecting");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);

  // Targets for progress calculations
  const TARGET_USERS = 500;
  const TARGET_QUESTIONS = 1000;
  const TARGET_EXAMS = 100;

  // Refresh statistics
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const summary = await getAdminDashboardSummary();
      if (summary.success && summary.stats) {
        setStats(summary.stats);
        if (summary.growthData) setGrowthData(summary.growthData);
      }
    } catch (err) {
      console.error("Error refreshing dashboard stats:", err);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Set up Realtime Sync Subscription
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      setIsSyncActive("offline");
      return;
    }

    setIsSyncActive("connecting");

    const channel = supabase
      .channel("admin-dashboard-realtime-channel")
      .on("postgres_changes", { event: "*", schema: "public", table: "users" }, () => {
        handleRefresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "questions" }, () => {
        handleRefresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "mocks" }, () => {
        handleRefresh();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setIsSyncActive("active");
        } else {
          setIsSyncActive("connecting");
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [handleRefresh]);



  // SVG Chart Layout Math helpers
  const svgW = 580;
  const svgH = 200;
  const padL = 40;
  const padR = 15;
  const padT = 20;
  const padB = 30;

  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  // Maximum value for SVG chart scale (min 10)
  const maxVal = Math.max(
    10,
    ...growthData.map((d) => Math.max(d.Experts, d.Aspirants))
  );

  // Generate SVG points
  const pointsExperts = growthData.map((d, i) => {
    const x = padL + (i / (growthData.length - 1)) * chartW;
    const y = padT + chartH - (d.Experts / maxVal) * chartH;
    return { x, y, value: d.Experts, name: d.name };
  });

  const pointsAspirants = growthData.map((d, i) => {
    const x = padL + (i / (growthData.length - 1)) * chartW;
    const y = padT + chartH - (d.Aspirants / maxVal) * chartH;
    return { x, y, value: d.Aspirants, name: d.name };
  });

  const pathExpr = pointsExperts.length > 0
    ? `M ${pointsExperts[0].x} ${pointsExperts[0].y} ` + pointsExperts.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
    : "";

  const pathAsp = pointsAspirants.length > 0
    ? `M ${pointsAspirants[0].x} ${pointsAspirants[0].y} ` + pointsAspirants.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
    : "";

  const areaExpr = pointsExperts.length > 0
    ? `${pathExpr} L ${pointsExperts[pointsExperts.length - 1].x} ${padT + chartH} L ${pointsExperts[0].x} ${padT + chartH} Z`
    : "";

  const areaAsp = pointsAspirants.length > 0
    ? `${pathAsp} L ${pointsAspirants[pointsAspirants.length - 1].x} ${padT + chartH} L ${pointsAspirants[0].x} ${padT + chartH} Z`
    : "";

  // Progress ratios
  const userProgress = Math.min(100, Math.round((stats.totalUsers / TARGET_USERS) * 100));
  const questionProgress = Math.min(100, Math.round((stats.totalQuestions / TARGET_QUESTIONS) * 100));
  const examProgress = Math.min(100, Math.round((stats.activeExams / TARGET_EXAMS) * 100));

  return (
    <div className="space-y-4 md:space-y-5">
      {/* ── Realtime Sync Indicator Bar ───────────────────────────────── */}
      <div className="pb-2 space-y-1">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white tracking-tight">
            Dashboard Overview
          </h1>
          <div className="flex items-center gap-2 select-none shrink-0">
            {isSyncActive === "active" ? (
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/5 px-2.5 py-1 rounded-full border border-emerald-500/20">
                <span className="h-1.5 w-1.5 bg-emerald-500 rounded-full animate-pulse" />
                LIVE SYNC ACTIVE
              </span>
            ) : isSyncActive === "connecting" ? (
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-amber-500 bg-amber-500/10 dark:bg-amber-500/5 px-2.5 py-1 rounded-full border border-amber-500/20">
                <span className="h-1.5 w-1.5 bg-amber-500 rounded-full animate-ping" />
                LIVE SYNC CONNECTING...
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-rose-500 bg-rose-500/10 dark:bg-rose-500/5 px-2.5 py-1 rounded-full border border-rose-500/20">
                <span className="h-1.5 w-1.5 bg-rose-500 rounded-full" />
                LIVE SYNC OFFLINE
              </span>
            )}
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Welcome back! Here's what's happening today.
        </p>
      </div>

      {/* ── KPI Grid (Row 1) ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        
        {/* KPI Card 1: Total Users (Split) */}
        <div className="p-4 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[125px] hover:scale-[1.02] hover:border-sky-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Total Users
            </span>
            <span className="text-xl font-extrabold text-slate-800 dark:text-white leading-none">
              {stats.totalUsers}
            </span>
          </div>
          
          <div className="pt-2 border-t border-slate-200/40 dark:border-slate-800/30 grid grid-cols-2 gap-2 mt-auto">
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-slate-450 dark:text-slate-500 flex items-center gap-1.5 truncate">
                <GraduationCap size={11} className="text-sky-500 shrink-0 animate-kpi-float" />
                Experts
              </span>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                {stats.expertsCount}
              </p>
              <span className="text-[9px] font-bold text-emerald-500 flex items-center gap-0.5 leading-none">
                <TrendingUp size={8} /> ~4%
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-slate-450 dark:text-slate-500 flex items-center gap-1.5 truncate">
                <User size={11} className="text-violet-500 shrink-0 animate-kpi-pulse" />
                Aspirants
              </span>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                {stats.aspirantsCount}
              </p>
              <span className="text-[9px] font-bold text-emerald-500 flex items-center gap-0.5 leading-none">
                <TrendingUp size={8} /> ~14%
              </span>
            </div>
          </div>
        </div>

        {/* KPI Card 2: Total Questions (Split) */}
        <div className="p-4 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[125px] hover:scale-[1.02] hover:border-indigo-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Total Questions
            </span>
            <span className="text-xl font-extrabold text-slate-800 dark:text-white leading-none">
              {stats.totalQuestions}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-200/40 dark:border-slate-800/30 grid grid-cols-2 gap-2 mt-auto">
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-slate-450 dark:text-slate-500 flex items-center gap-1.5 truncate">
                <CheckCircle2 size={11} className="text-emerald-500 shrink-0" />
                Approved
              </span>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                {stats.approvedQuestions}
              </p>
              <span className="text-[9px] font-bold text-emerald-500 flex items-center gap-0.5 leading-none">
                <Clock size={9} /> 0 Today
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-slate-450 dark:text-slate-500 flex items-center gap-1.5 truncate">
                <Clock size={11} className="text-amber-500 shrink-0 animate-kpi-pulse" />
                Pending
              </span>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                {stats.pendingQuestions}
              </p>
              <span className="text-[8px] font-semibold text-slate-400 dark:text-slate-500 leading-none block truncate">
                Draft: {stats.draftQuestions} | Rej: {stats.rejectedQuestions}
              </span>
            </div>
          </div>
        </div>

        {/* KPI Card 3: Pending Approvals (Split) */}
        <div className="p-4 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[125px] hover:scale-[1.02] hover:border-amber-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Pending Approvals
            </span>
            <span className="text-xl font-extrabold text-slate-800 dark:text-white leading-none">
              {stats.pendingApprovals}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-200/40 dark:border-slate-800/30 grid grid-cols-2 gap-2 mt-auto">
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-slate-450 dark:text-slate-500 flex items-center gap-1.5 truncate">
                <GraduationCap size={11} className="text-amber-500 shrink-0" />
                Experts
              </span>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                {stats.pendingExperts}
              </p>
              <span className="text-[9px] font-bold text-amber-500 flex items-center gap-0.5 leading-none">
                <TrendingUp size={8} /> ~12%
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-slate-450 dark:text-slate-500 flex items-center gap-1.5 truncate">
                <User size={11} className="text-amber-500 shrink-0" />
                Aspirants
              </span>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                {stats.pendingAspirants}
              </p>
              <span className="text-[9px] font-bold text-amber-500 flex items-center gap-0.5 leading-none">
                <TrendingUp size={8} /> ~2%
              </span>
            </div>
          </div>
        </div>

        {/* KPI Card 4: Active Exams (Split) */}
        <div className="p-4 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[125px] hover:scale-[1.02] hover:border-emerald-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Active Exams
            </span>
            <span className="text-xl font-extrabold text-slate-800 dark:text-white leading-none">
              {stats.activeExams}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-200/40 dark:border-slate-800/30 grid grid-cols-2 gap-2 mt-auto">
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-slate-450 dark:text-slate-500 flex items-center gap-1.5 truncate">
                <Radio size={11} className="text-emerald-500 shrink-0" />
                Live Now
              </span>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                {stats.liveExams}
              </p>
              <span className="text-[9px] font-bold text-amber-500 leading-none block truncate">
                Paused: {stats.pausedExams}
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-slate-450 dark:text-slate-500 flex items-center gap-1.5 truncate">
                <Calendar size={11} className="text-sky-500 shrink-0 animate-kpi-heartbeat" />
                Scheduled
              </span>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                {stats.scheduledExams}
              </p>
              <span className="text-[9px] font-bold text-emerald-500 leading-none block truncate">
                Done Today: {stats.completedExamsToday}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Analytics Grid (Row 2: Chart & Status) ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Platform Growth Chart Card */}
        <div className="lg:col-span-2 p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[280px] sm:h-[300px] lg:h-[320px]">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">
                  Platform Growth
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  User engagement / registration velocity
                </p>
              </div>
              <div className="flex items-center gap-4 text-[10px] font-bold">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-indigo-500 block" />
                  <span className="text-slate-500 dark:text-slate-400 uppercase tracking-wider">Experts</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-sky-500 dark:bg-sky-400 block" />
                  <span className="text-slate-500 dark:text-slate-400 uppercase tracking-wider">Aspirants</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 mt-6 relative w-full min-h-0">
            {growthData.length === 0 ? (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-500">
                No historical data available yet.
              </div>
            ) : (
              <>
                <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${svgW} ${svgH}`}>
                  <defs>
                    <linearGradient id="expGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-gradient-exp)" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="var(--chart-gradient-exp)" stopOpacity="0.00" />
                    </linearGradient>
                    <linearGradient id="aspGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-gradient-asp)" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="var(--chart-gradient-asp)" stopOpacity="0.00" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid lines */}
                  {Array.from({ length: 5 }).map((_, idx) => {
                    const y = padT + (idx / 4) * chartH;
                    const val = Math.round(maxVal - (idx / 4) * maxVal);
                    return (
                      <g key={idx} className="opacity-40">
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke="currentColor"
                          className="text-slate-200/80 dark:text-slate-800/25"
                          strokeDasharray="4 4"
                        />
                        <text
                          x={padL - 10}
                          y={y + 4}
                          className="text-[9px] font-bold text-slate-500 dark:text-slate-400 text-right fill-slate-500 dark:fill-slate-400"
                          textAnchor="end"
                        >
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  {/* Shading area below Expert/Aspirant lines */}
                  <path d={areaExpr} fill="url(#expGradient)" />
                  <path d={areaAsp} fill="url(#aspGradient)" />

                  {/* Plot Lines */}
                  <path
                    d={pathExpr}
                    fill="none"
                    stroke="#6366F1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={pathAsp}
                    fill="none"
                    stroke="currentColor"
                    className="text-sky-500 dark:text-sky-400"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Interactive/Hover tracking line */}
                  {hoveredMonth !== null && (
                    <line
                      x1={pointsExperts[hoveredMonth].x}
                      y1={padT}
                      x2={pointsExperts[hoveredMonth].x}
                      y2={padT + chartH}
                      stroke="currentColor"
                      className="text-slate-300 dark:text-slate-700"
                      strokeWidth="1"
                    />
                  )}

                  {/* Plot Dots and Hover Areas */}
                  {pointsExperts.map((p, idx) => (
                    <g key={idx}>
                      {/* Interactive hover column zone */}
                      <rect
                        x={p.x - 15}
                        y={padT}
                        width={30}
                        height={chartH}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredMonth(idx)}
                        onMouseLeave={() => setHoveredMonth(null)}
                      />

                      {/* Expert data point circle */}
                      {hoveredMonth === idx && (
                        <circle cx={p.x} cy={p.y} r="4" fill="#6366F1" stroke="currentColor" className="text-white dark:text-slate-900" strokeWidth="1" />
                      )}

                      {/* Aspirant data point circle */}
                      {hoveredMonth === idx && (
                        <circle cx={pointsAspirants[idx].x} cy={pointsAspirants[idx].y} r="4" fill="currentColor" className="text-sky-500 dark:text-sky-400 stroke-white dark:stroke-slate-900" strokeWidth="1" />
                      )}

                      {/* X axis labels (Months) */}
                      <text
                        x={p.x}
                        y={padT + chartH + 16}
                        className="text-[9px] font-bold text-slate-500 dark:text-slate-400 fill-slate-500 dark:fill-slate-400"
                        textAnchor="middle"
                      >
                        {p.name}
                      </text>
                    </g>
                  ))}
                </svg>

                {/* Floating dynamic tooltip */}
                {hoveredMonth !== null && (
                  <div
                    className="absolute bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800/80 p-2.5 rounded-xl text-[10px] text-slate-800 dark:text-white space-y-1 shadow-2xl z-20 pointer-events-none backdrop-blur-md"
                    style={{
                      left: `${((pointsExperts[hoveredMonth].x - padL) / chartW) * 80 + 5}%`,
                      top: "20px"
                    }}
                  >
                    <p className="font-bold border-b border-slate-100 dark:border-slate-800 pb-1 text-slate-500 dark:text-slate-450">
                      {pointsExperts[hoveredMonth].name}
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                      Experts Added: <strong>{pointsExperts[hoveredMonth].value}</strong>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 dark:bg-sky-400" />
                      Aspirants Added: <strong>{pointsAspirants[hoveredMonth].value}</strong>
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Content Status & Progress Card */}
        <div className="p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl space-y-4 h-[280px] sm:h-[300px] lg:h-[320px] flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">
            Content Status
          </h3>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <ProgressCircle
              percent={(stats.totalUsers / TARGET_USERS) * 100}
              colorClass="text-sky-500 dark:text-sky-400"
              label="Total Users"
              valueText={`${stats.totalUsers} / ${TARGET_USERS}`}
            />
            <ProgressCircle
              percent={(stats.totalQuestions / TARGET_QUESTIONS) * 100}
              colorClass="text-indigo-500 dark:text-indigo-400"
              label="Question Bank"
              valueText={`${stats.totalQuestions} / ${TARGET_QUESTIONS}`}
            />
            <ProgressCircle
              percent={stats.pendingApprovals > 0 ? Math.min(100, (stats.pendingApprovals / 100) * 100) : 0}
              colorClass="text-amber-500"
              label="Pending Approvals"
              valueText={`${stats.pendingApprovals} pending`}
            />
            <ProgressCircle
              percent={(stats.activeExams / TARGET_EXAMS) * 100}
              colorClass="text-emerald-500 dark:text-emerald-400"
              label="Active Exams"
              valueText={`${stats.activeExams} / ${TARGET_EXAMS}`}
            />
          </div>
        </div>

      </div>

    </div>
  );
}
