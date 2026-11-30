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
  ChevronRight,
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
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] shadow-xs flex flex-col justify-between min-h-[320px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Assessment Health
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-[#10192e] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              Exam Hub
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mock examination lifecycle & question bank status
          </p>
        </div>

        <Link
          href="/admin/mocks"
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5"
        >
          Control Room <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Dual Mini Sections */}
      <div className="grid grid-cols-2 gap-3 py-2">
        {/* Mock Exam Lifecycle */}
        <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-[#10192e] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              Mock Tests
            </span>
            <span className="text-[11px] font-mono font-medium text-emerald-600 dark:text-emerald-400">
              {stats.activeExams} Active
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-emerald-500" />
                Live Now:
              </span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                <AnimatedNumber value={stats.liveExams} />
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Scheduled:
              </span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={stats.scheduledExams} />
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
                Completed Today:
              </span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={stats.completedExamsToday} />
              </span>
            </div>
          </div>
        </div>

        {/* Question Bank Moderation */}
        <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-[#10192e] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-blue-500" />
              Question Bank
            </span>
            <span className="text-[11px] font-mono font-medium text-blue-600 dark:text-blue-400">
              {approvalRate}% Approved
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Approved:
              </span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={stats.approvedQuestions} />
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                Pending Review:
              </span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                <AnimatedNumber value={stats.pendingQuestions} />
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                Draft State:
              </span>
              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                <AnimatedNumber value={stats.draftQuestions} />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Repository Telemetry</span>
        <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
          <AnimatedNumber value={stats.totalQuestions} /> Total Question Items
        </span>
      </div>
    </div>
  );
}
