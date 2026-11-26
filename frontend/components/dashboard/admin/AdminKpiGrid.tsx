"use client";

import React from "react";
import Link from "next/link";
import {
  Users,
  GraduationCap,
  User,
  Activity,
  Radio,
  Calendar,
  CheckCircle2,
  Clock,
  BookOpen,
  Layers,
  AlertCircle,
  ShieldCheck,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import AnimatedNumber from "@/components/admin/mocks/analytics/AnimatedNumber";

interface AdminKpiGridProps {
  stats: {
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
  userDistribution?: {
    student: number;
    aspirant: number;
    expert: number;
    admin: number;
    total: number;
  };
}

export default function AdminKpiGrid({ stats, userDistribution }: AdminKpiGridProps) {
  const totalPendingAction = stats.pendingApprovals + stats.pendingQuestions;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* ── CARD 1: Total Users ── */}
      <Link
        href="/admin/users"
        className="group relative flex flex-col justify-between p-4 rounded-xl border border-border bg-card/90 dark:bg-card/60 hover:bg-card hover:border-sky-500/40 hover:shadow-md transition-all duration-200 cursor-pointer overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Total Users
            </span>
          </div>
          <span className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            <AnimatedNumber value={stats.totalUsers} />
          </span>
        </div>

        <div className="pt-3 mt-3 border-t border-border/60 grid grid-cols-3 gap-1.5 text-center">
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Experts</span>
            <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
              <AnimatedNumber value={stats.expertsCount} />
            </span>
          </div>
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Aspirants</span>
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
              <AnimatedNumber value={stats.aspirantsCount} />
            </span>
          </div>
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Students</span>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              <AnimatedNumber value={userDistribution?.student || 0} />
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-2 mt-auto">
          <span>Registered platform cohort</span>
          <span className="flex items-center text-sky-500 font-semibold group-hover:translate-x-0.5 transition-transform">
            Manage <ChevronRight className="w-3 h-3 ml-0.5" />
          </span>
        </div>
      </Link>

      {/* ── CARD 2: Assessment Activity ── */}
      <Link
        href="/admin/mocks"
        className="group relative flex flex-col justify-between p-4 rounded-xl border border-border bg-card/90 dark:bg-card/60 hover:bg-card hover:border-emerald-500/40 hover:shadow-md transition-all duration-200 cursor-pointer overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Active Mocks
            </span>
          </div>
          <span className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            <AnimatedNumber value={stats.activeExams} />
          </span>
        </div>

        <div className="pt-3 mt-3 border-t border-border/60 grid grid-cols-3 gap-1.5 text-center">
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Live Now</span>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1">
              {stats.liveExams > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
              <AnimatedNumber value={stats.liveExams} />
            </span>
          </div>
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Scheduled</span>
            <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
              <AnimatedNumber value={stats.scheduledExams} />
            </span>
          </div>
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Done Today</span>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              <AnimatedNumber value={stats.completedExamsToday} />
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-2 mt-auto">
          <span>Proctored test sessions</span>
          <span className="flex items-center text-emerald-500 font-semibold group-hover:translate-x-0.5 transition-transform">
            Analytics <ChevronRight className="w-3 h-3 ml-0.5" />
          </span>
        </div>
      </Link>

      {/* ── CARD 3: Question Bank Repository ── */}
      <Link
        href="/admin/questions"
        className="group relative flex flex-col justify-between p-4 rounded-xl border border-border bg-card/90 dark:bg-card/60 hover:bg-card hover:border-indigo-500/40 hover:shadow-md transition-all duration-200 cursor-pointer overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Question Bank
            </span>
          </div>
          <span className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            <AnimatedNumber value={stats.totalQuestions} />
          </span>
        </div>

        <div className="pt-3 mt-3 border-t border-border/60 grid grid-cols-3 gap-1.5 text-center">
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Approved</span>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <AnimatedNumber value={stats.approvedQuestions} />
            </span>
          </div>
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Pending</span>
            <span className="text-xs font-bold text-amber-500">
              <AnimatedNumber value={stats.pendingQuestions} />
            </span>
          </div>
          <div className="p-1 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40">
            <span className="text-[9px] font-bold text-slate-500 block truncate">Drafts</span>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
              <AnimatedNumber value={stats.draftQuestions} />
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-2 mt-auto">
          <span>Editorial moderation</span>
          <span className="flex items-center text-indigo-500 font-semibold group-hover:translate-x-0.5 transition-transform">
            Review <ChevronRight className="w-3 h-3 ml-0.5" />
          </span>
        </div>
      </Link>

      {/* ── CARD 4: Action Queue / Attention Required ── */}
      <Link
        href={stats.pendingExperts > 0 ? "/admin/users?role=expert" : "/admin/questions"}
        className={`group relative flex flex-col justify-between p-4 rounded-xl border transition-all duration-200 cursor-pointer overflow-hidden shadow-xs hover:shadow-md ${
          totalPendingAction > 0
            ? "border-amber-500/40 bg-amber-500/5 dark:bg-amber-500/10 hover:border-amber-500/70"
            : "border-border bg-card/90 dark:bg-card/60 hover:border-emerald-500/40"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                totalPendingAction > 0
                  ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {totalPendingAction > 0 ? (
                <AlertCircle className="w-4 h-4 animate-pulse" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Action Queue
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`text-2xl font-extrabold tracking-tight ${
                totalPendingAction > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              <AnimatedNumber value={totalPendingAction} />
            </span>
          </div>
        </div>

        {totalPendingAction > 0 ? (
          <div className="pt-3 mt-3 border-t border-border/60 grid grid-cols-3 gap-1.5 text-center">
            <div className="p-1 rounded bg-amber-500/10 border border-amber-500/20">
              <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400 block truncate">
                Experts
              </span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-300">
                <AnimatedNumber value={stats.pendingExperts} />
              </span>
            </div>
            <div className="p-1 rounded bg-amber-500/10 border border-amber-500/20">
              <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400 block truncate">
                Aspirants
              </span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-300">
                <AnimatedNumber value={stats.pendingAspirants} />
              </span>
            </div>
            <div className="p-1 rounded bg-amber-500/10 border border-amber-500/20">
              <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400 block truncate">
                Questions
              </span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-300">
                <AnimatedNumber value={stats.pendingQuestions} />
              </span>
            </div>
          </div>
        ) : (
          <div className="pt-3 mt-3 border-t border-border/60 flex items-center justify-center gap-2 py-1 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>All Queues Clear</span>
          </div>
        )}

        <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-2 mt-auto">
          <span>{totalPendingAction > 0 ? "Items require attention" : "Zero pending moderation"}</span>
          <span className="flex items-center text-amber-500 font-semibold group-hover:translate-x-0.5 transition-transform">
            {totalPendingAction > 0 ? "Review" : "View"} <ChevronRight className="w-3 h-3 ml-0.5" />
          </span>
        </div>
      </Link>
    </div>
  );
}
