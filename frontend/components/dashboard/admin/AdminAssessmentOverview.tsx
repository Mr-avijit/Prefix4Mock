"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  Radio,
  Calendar,
  CheckCircle2,
  Clock,
  BookOpen,
  Layers,
  FileQuestion,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import AnimatedNumber from "@/components/admin/mocks/analytics/AnimatedNumber";

interface AdminAssessmentOverviewProps {
  stats: {
    activeExams: number;
    liveExams: number;
    scheduledExams: number;
    pausedExams: number;
    completedExamsToday: number;
    totalQuestions: number;
    approvedQuestions: number;
    pendingQuestions: number;
    draftQuestions: number;
    rejectedQuestions: number;
  };
}

export default function AdminAssessmentOverview({ stats }: AdminAssessmentOverviewProps) {
  const approvalRate =
    stats.totalQuestions > 0
      ? Math.round((stats.approvedQuestions / stats.totalQuestions) * 100)
      : 0;

  return (
    <div className="p-4 rounded-xl border border-border bg-card/90 dark:bg-card/60 shadow-xs flex flex-col justify-between h-[280px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">
              Assessment & Content Health
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              Exam Hub
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Mock examination lifecycle & question bank quality metrics
          </p>
        </div>

        <Link
          href="/admin/mocks"
          className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
        >
          Control Room <ChevronRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Dual Mini Sections */}
      <div className="grid grid-cols-2 gap-3 py-1">
        {/* Mock Exam Lifecycle */}
        <div className="p-2.5 rounded-lg border border-border/70 bg-slate-50/50 dark:bg-slate-900/30 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              Mock Tests
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              {stats.activeExams} Active
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <Radio className="w-3 h-3 text-emerald-500" />
                Live Now:
              </span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                <AnimatedNumber value={stats.liveExams} />
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3 text-sky-500" />
                Scheduled:
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={stats.scheduledExams} />
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-indigo-500" />
                Completed Today:
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={stats.completedExamsToday} />
              </span>
            </div>
          </div>
        </div>

        {/* Question Bank Moderation */}
        <div className="p-2.5 rounded-lg border border-border/70 bg-slate-50/50 dark:bg-slate-900/30 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
              Question Bank
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              {approvalRate}% Approved
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                Approved:
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={stats.approvedQuestions} />
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-amber-500" />
                Pending Review:
              </span>
              <span className="font-bold text-amber-500">
                <AnimatedNumber value={stats.pendingQuestions} />
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <Layers className="w-3 h-3 text-slate-400" />
                Drafts / Rejected:
              </span>
              <span className="font-bold text-slate-600 dark:text-slate-400">
                {stats.draftQuestions} / {stats.rejectedQuestions}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer link to builders */}
      <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>Session collision guards: Active</span>
        <Link
          href="/admin/question-bank"
          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
        >
          Manage Question Bank <ChevronRight className="w-3 h-3" />
        </Link>
      </div>
    </div>
  );
}
