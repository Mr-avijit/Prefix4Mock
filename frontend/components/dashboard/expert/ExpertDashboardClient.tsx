"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FileEdit,
  Layers,
  Star,
  ArrowRight,
  TrendingUp,
  MessageSquare,
  Sparkles,
  Users2,
  ListTodo,
  Loader2,
  RefreshCw,
  AlertCircle,
  Handshake,
} from "lucide-react";
import { logger } from "@/lib/logger";
import { ExpertDashboardSkeleton } from "@/components/dashboard/shared/DashboardSkeletons";
import { useAuth } from "@/components/shared/AuthProvider";

export default function ExpertDashboardClient() {
  const {
    isPartner,
    partnerStatus,
    partnerDashboardEligible,
    availableDashboards,
  } = useAuth();

  const isEligiblePartner =
    partnerDashboardEligible === true ||
    availableDashboards?.includes("partner") ||
    (isPartner && partnerStatus === "active");

  const [selectedInsightsTab, setSelectedInsightsTab] = useState<"participation" | "earnings">("participation");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stats, setStats] = useState({
    totalQuestions: 0,
    approvedQuestions: 0,
    pendingQuestions: 0,
    draftQuestions: 0,
    testsPublished: 0,
    totalMocks: 0,
    avgRating: 4.85,
    totalSubscribers: 0,
  });

  const [chartData, setChartData] = useState<Array<{ week: string; count: number }>>([
    { week: "Week 1", count: 0 },
    { week: "Week 2", count: 0 },
    { week: "Week 3", count: 0 },
    { week: "Week 4", count: 0 },
    { week: "Week 5", count: 0 },
    { week: "Week 6", count: 0 },
  ]);

  const fetchSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/expert/dashboard/summary");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || json.error || "Failed to load expert dashboard");
      }
      const payload = json.data || json;
      if (payload.stats) {
        setStats(payload.stats);
      }
      if (payload.chartData && payload.chartData.length > 0) {
        setChartData(payload.chartData);
      }
    } catch (err: any) {
      logger.error("[ExpertDashboardClient] fetchSummary error:", err.message);
      setError("Unable to load live dashboard statistics. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  // SVG Chart Layout Math helpers
  const svgW = 580;
  const svgH = 180;
  const padL = 40;
  const padR = 20;
  const padT = 20;
  const padB = 30;

  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const maxVal = Math.max(10, ...chartData.map((d) => d.count));
  const minVal = 0;

  // Calculate coordinates
  const points = chartData.map((d, idx) => {
    const x = padL + (idx / Math.max(1, chartData.length - 1)) * chartW;
    const ratio = (d.count - minVal) / Math.max(1, maxVal - minVal);
    const y = padT + chartH - ratio * chartH;
    return { x, y, count: d.count, label: d.week };
  });

  const pathD = points.length > 0
    ? `M ${points[0].x} ${points[0].y} ` + points.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
    : "";

  const areaD = points.length > 0
    ? `${pathD} L ${points[points.length - 1].x} ${padT + chartH} L ${points[0].x} ${padT + chartH} Z`
    : "";

  if (loading) {
    return <ExpertDashboardSkeleton />;
  }

  if (error) {
    return (
      <div className="p-6 rounded-2xl border border-destructive/20 bg-destructive/5 backdrop-blur-md flex flex-col items-center text-center space-y-3 my-4">
        <AlertCircle className="w-8 h-8 text-destructive" />
        <p className="text-sm font-semibold text-foreground">{error}</p>
        <button
          type="button"
          onClick={fetchSummary}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 transition-colors cursor-pointer shadow-sm"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-5">
      {/* ── Header Overview Bar ───────────────────────────────── */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 tracking-wider">
          EXPERT CREATOR WORKSPACE
        </span>
        <div className="flex items-center gap-2 select-none">
          <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/5 px-2.5 py-1 rounded-full border border-emerald-500/20">
            <Sparkles size={11} className="animate-pulse" />
            TOP EDUCATOR LEVEL 2
          </span>
        </div>
      </div>

      {/* ── Conditional Auxiliary Partner Workspace Card (Zero-Trace for non-partners) ── */}
      {isEligiblePartner && (
        <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-400">
              <Handshake className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-foreground flex items-center gap-2">
                <span>Partner Revenue Workspace Available</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Active Partner
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                You have an active partner designation. View assigned referral coupons and program configuration in your auxiliary workspace.
              </p>
            </div>
          </div>
          <Link
            href="/expert/partner"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-all shadow-xs cursor-pointer shrink-0"
          >
            <span>Enter Partner Workspace</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* ── KPI Grid (Row 1) ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">

        {/* KPI Card 1: Total Questions Created */}
        <div className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px] hover:scale-[1.02] hover:border-emerald-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-650 dark:bg-emerald-500/15 dark:text-emerald-400 group-hover:bg-emerald-500/20 transition-all duration-200">
              <FileEdit size={15} />
            </div>
            <span className="text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none">
              {stats.totalQuestions}
            </span>
          </div>
          <div className="space-y-1 mt-auto">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none block">
              Total Questions
            </span>
            <span className="text-[8px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase">
              4 items in draft review
            </span>
          </div>
        </div>

        {/* KPI Card 2: Tests Published */}
        <div className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px] hover:scale-[1.02] hover:border-indigo-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-650 dark:bg-indigo-500/15 dark:text-indigo-400 group-hover:bg-indigo-500/20 transition-all duration-200">
              <Layers size={15} />
            </div>
            <span className="text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none">
              {stats.testsPublished}
            </span>
          </div>
          <div className="space-y-1 mt-auto">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none block">
              Tests Published
            </span>
            <span className="text-[8px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase">
              1 scheduled for next week
            </span>
          </div>
        </div>

        {/* KPI Card 3: Average rating */}
        <div className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px] hover:scale-[1.02] hover:border-amber-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400 group-hover:bg-amber-500/20 transition-all duration-200">
              <Star size={15} />
            </div>
            <span className="text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none">
              {stats.avgRating}
            </span>
          </div>
          <div className="space-y-1 mt-auto">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none block">
              Average Rating
            </span>
            <span className="text-[8px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase">
              Out of 5 (120 reviews)
            </span>
          </div>
        </div>

        {/* KPI Card 4: Total Subscribers */}
        <div className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px] hover:scale-[1.02] hover:border-sky-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-650 dark:bg-sky-500/15 dark:text-sky-400 group-hover:bg-sky-500/20 transition-all duration-200">
              <Users2 size={15} />
            </div>
            <span className="text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none">
              {stats.totalSubscribers}
            </span>
          </div>
          <div className="space-y-1 mt-auto">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none block">
              Enrolled Students
            </span>
            <span className="text-[8px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase">
              +15% growth this week
            </span>
          </div>
        </div>
      </div>

      {/* ── Analytics Grid (Row 2: Chart & Side Cards) ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Student Enrollment/Participation Chart Card */}
        <div className="lg:col-span-2 p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[280px] sm:h-[300px] lg:h-[320px]">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">
                  Student Engagement
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Participation rate in your tests (weekly counts)
                </p>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900/60 p-0.5 rounded-lg border border-slate-200/50 dark:border-slate-800/40">
                {(["participation", "earnings"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setSelectedInsightsTab(tab)}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-md uppercase tracking-wider transition-all cursor-pointer ${selectedInsightsTab === tab
                        ? "bg-white dark:bg-slate-800 text-emerald-500 dark:text-white shadow-sm"
                        : "text-slate-450 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-350"
                      }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 mt-6 relative w-full min-h-0">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-full text-slate-300 dark:text-slate-700 overflow-visible"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="expertScoreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgb(16, 185, 129)" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="rgb(16, 185, 129)" stopOpacity="0.00" />
                </linearGradient>
              </defs>

              {/* Y Axis Guidelines */}
              {[150, 300, 450, 600].map((val) => {
                const ratio = val / maxVal;
                const y = padT + chartH - ratio * chartH;
                return (
                  <g key={val} className="opacity-40 dark:opacity-25">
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
                      className="fill-slate-400 dark:fill-slate-550 font-bold text-[9px]"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Gradient Area */}
              {areaD && <path d={areaD} fill="url(#expertScoreGrad)" />}

              {/* Score Line */}
              {pathD && (
                <path
                  d={pathD}
                  fill="none"
                  stroke="rgb(16, 185, 129)"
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
                    fill="rgb(16, 185, 129)"
                    className="stroke-white dark:stroke-slate-900 stroke-2 transition-all duration-150 group-hover/dot:r-5.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 10}
                    textAnchor="middle"
                    className="fill-slate-700 dark:fill-slate-200 font-extrabold text-[9px] opacity-0 group-hover/dot:opacity-100 transition-opacity"
                  >
                    {pt.count}
                  </text>
                  <text
                    x={pt.x}
                    y={svgH - 5}
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-550 font-bold text-[9px]"
                  >
                    {pt.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Action / Todo items Panel */}
        <div className="p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl space-y-4 h-[280px] sm:h-[300px] lg:h-[320px] flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide flex items-center gap-2">
            <ListTodo size={15} className="text-emerald-500" />
            Educator Tasks
          </h3>

          <div className="flex-1 space-y-3 pt-2 overflow-y-auto no-scrollbar">
            <div className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-500/5 border border-slate-200/40 dark:border-slate-800/30">
              <MessageSquare size={13} className="text-indigo-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">Reply to Student queries (Algebra)</p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">3 new responses pending</p>
              </div>
              <ArrowRight size={12} className="text-slate-450" />
            </div>

            <div className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-500/5 border border-slate-200/40 dark:border-slate-800/30">
              <FileEdit size={13} className="text-amber-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">Complete GS mock question draft</p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">Draft due by Friday</p>
              </div>
              <ArrowRight size={12} className="text-slate-450" />
            </div>

            <div className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-500/5 border border-slate-200/40 dark:border-slate-800/30 opacity-75">
              <TrendingUp size={13} className="text-emerald-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">Review Polity syllabus update</p>
                <p className="text-[10px] text-emerald-500 dark:text-emerald-400 font-bold">Recommended</p>
              </div>
              <ArrowRight size={12} className="text-slate-450" />
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
