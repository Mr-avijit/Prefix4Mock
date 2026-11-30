"use client";

import React from "react";
import Link from "next/link";
import {
  Users,
  Activity,
  BookOpen,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  ShieldAlert,
} from "lucide-react";
import AnimatedNumber from "@/components/admin/mocks/analytics/AnimatedNumber";

interface AdminKpiGridProps {
  stats: {
    totalUsers: number;
    studentsCount?: number;
    expertsCount: number;
    aspirantsCount: number;
    adminsCount?: number;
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

  // Authoritative role counts
  const adminsCount = stats.adminsCount ?? userDistribution?.admin ?? 1;
  const expertsCount = stats.expertsCount ?? userDistribution?.expert ?? 0;
  const aspirantsCount = stats.aspirantsCount ?? userDistribution?.aspirant ?? 0;
  const studentsCount =
    stats.studentsCount ??
    userDistribution?.student ??
    Math.max(0, stats.totalUsers - expertsCount - aspirantsCount - adminsCount);

  const questionApprovalRate =
    stats.totalQuestions > 0
      ? Math.round((stats.approvedQuestions / stats.totalQuestions) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* ── CARD 1: Total Users & Role Distribution ── */}
      <Link
        href="/admin/users"
        className="group flex flex-col justify-between p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:border-slate-300 dark:hover:border-slate-700 shadow-xs transition-colors cursor-pointer min-h-[268px]"
      >
        <div className="space-y-2.5">
          {/* Header Row */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Users
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Hero Metric & Subtitle */}
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums font-mono">
              <AnimatedNumber value={stats.totalUsers} />
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Total Registered
            </span>
          </div>

          {/* Prominent Structured Role Breakdown Grid */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 gap-2">
            {/* Students */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Students
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={studentsCount} />
              </span>
            </div>

            {/* Aspirants */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-slate-500 dark:bg-slate-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Aspirants
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={aspirantsCount} />
              </span>
            </div>

            {/* Experts */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Experts
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={expertsCount} />
              </span>
            </div>

            {/* Admins */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Admins
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={adminsCount} />
              </span>
            </div>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium">User Directory</span>
          <span className="flex items-center text-blue-600 dark:text-blue-400 font-semibold group-hover:translate-x-0.5 transition-transform">
            Manage Cohort <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
          </span>
        </div>
      </Link>

      {/* ── CARD 2: Active Mock Exams & Proctoring ── */}
      <Link
        href="/admin/mocks"
        className="group flex flex-col justify-between p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:border-slate-300 dark:hover:border-slate-700 shadow-xs transition-colors cursor-pointer min-h-[268px]"
      >
        <div className="space-y-2.5">
          {/* Header Row */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Active Mock Exams
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Activity className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Hero Metric & Subtitle */}
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums font-mono">
              <AnimatedNumber value={stats.activeExams} />
            </span>
            {stats.liveExams > 0 ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {stats.liveExams} Live Now
              </span>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Live & Scheduled
              </span>
            )}
          </div>

          {/* Structured Lifecycle Metrics Grid */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 gap-2">
            {/* Live Now */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Live Now
                </span>
              </div>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.liveExams} />
              </span>
            </div>

            {/* Scheduled */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Scheduled
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.scheduledExams} />
              </span>
            </div>

            {/* Done Today */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Done Today
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.completedExamsToday} />
              </span>
            </div>

            {/* Total Managed */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Total Tests
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.activeExams} />
              </span>
            </div>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium">Control Room</span>
          <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-semibold group-hover:translate-x-0.5 transition-transform">
            Live Proctoring <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
          </span>
        </div>
      </Link>

      {/* ── CARD 3: Question Bank Repository ── */}
      <Link
        href="/admin/questions"
        className="group flex flex-col justify-between p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:border-slate-300 dark:hover:border-slate-700 shadow-xs transition-colors cursor-pointer min-h-[268px]"
      >
        <div className="space-y-2.5">
          {/* Header Row */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Question Bank
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <BookOpen className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Hero Metric & Subtitle */}
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums font-mono">
              <AnimatedNumber value={stats.totalQuestions} />
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {questionApprovalRate}% Approved Rate
            </span>
          </div>

          {/* Structured Question Metrics Grid */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 gap-2">
            {/* Approved */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Approved
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.approvedQuestions} />
              </span>
            </div>

            {/* Pending Review */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Pending
                </span>
              </div>
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.pendingQuestions} />
              </span>
            </div>

            {/* Drafts */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Drafts
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.draftQuestions} />
              </span>
            </div>

            {/* Rejected */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Rejected
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.rejectedQuestions} />
              </span>
            </div>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium">Repository</span>
          <span className="flex items-center text-blue-600 dark:text-blue-400 font-semibold group-hover:translate-x-0.5 transition-transform">
            Moderate Bank <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
          </span>
        </div>
      </Link>

      {/* ── CARD 4: Action Queue / Attention Required ── */}
      <Link
        href={stats.pendingExperts > 0 ? "/admin/users?role=expert" : "/admin/questions"}
        className={`group flex flex-col justify-between p-5 rounded-xl border shadow-xs transition-colors cursor-pointer min-h-[268px] ${
          totalPendingAction > 0
            ? "border-amber-300/80 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/5 hover:border-amber-400 dark:hover:border-amber-500/50"
            : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:border-slate-300 dark:hover:border-slate-700"
        }`}
      >
        <div className="space-y-2.5">
          {/* Header Row */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Action Required
            </span>
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                totalPendingAction > 0
                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {totalPendingAction > 0 ? (
                <AlertCircle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
            </div>
          </div>

          {/* Hero Metric & Subtitle */}
          <div className="flex items-baseline gap-2">
            <span
              className={`text-3xl font-extrabold tracking-tight tabular-nums font-mono ${
                totalPendingAction > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-900 dark:text-slate-100"
              }`}
            >
              <AnimatedNumber value={totalPendingAction} />
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {totalPendingAction === 1 ? "Item Needs Attention" : "Items Need Attention"}
            </span>
          </div>

          {/* Structured Triage Queue Grid */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 gap-2">
            {/* Experts Queue */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    stats.pendingExperts > 0 ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Experts
                </span>
              </div>
              <span
                className={`text-sm font-bold tabular-nums font-mono ml-1.5 ${
                  stats.pendingExperts > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                <AnimatedNumber value={stats.pendingExperts} />
              </span>
            </div>

            {/* Questions Queue */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    stats.pendingQuestions > 0 ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Questions
                </span>
              </div>
              <span
                className={`text-sm font-bold tabular-nums font-mono ml-1.5 ${
                  stats.pendingQuestions > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                <AnimatedNumber value={stats.pendingQuestions} />
              </span>
            </div>

            {/* Aspirants Queue */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    stats.pendingAspirants > 0 ? "bg-amber-500" : "bg-slate-400"
                  }`}
                />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Aspirants
                </span>
              </div>
              <span
                className={`text-sm font-bold tabular-nums font-mono ml-1.5 ${
                  stats.pendingAspirants > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                <AnimatedNumber value={stats.pendingAspirants} />
              </span>
            </div>

            {/* Draft Questions */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                  Drafts
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono ml-1.5">
                <AnimatedNumber value={stats.draftQuestions} />
              </span>
            </div>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium">
            {totalPendingAction > 0 ? "Moderation Required" : "All Queues Clear"}
          </span>
          <span
            className={`flex items-center font-semibold group-hover:translate-x-0.5 transition-transform ${
              totalPendingAction > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {totalPendingAction > 0 ? "Review Items" : "View Queues"}{" "}
            <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
          </span>
        </div>
      </Link>
    </div>
  );
}
