"use client";

import React from "react";
import Link from "next/link";
import {
  GraduationCap,
  UserCheck,
  BookOpen,
  FileEdit,
  ShieldCheck,
  ChevronRight,
  ArrowRight,
} from "lucide-react";

interface AdminAttentionCenterProps {
  stats: {
    pendingApprovals: number;
    pendingExperts: number;
    pendingAspirants: number;
    pendingQuestions: number;
    draftQuestions: number;
  };
}

interface ActionQueueItem {
  id: string;
  category: string;
  title: string;
  count: number;
  severity: "high" | "medium" | "low";
  description: string;
  destination: string;
  actionLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export default function AdminAttentionCenter({ stats }: AdminAttentionCenterProps) {
  const items: ActionQueueItem[] = [
    {
      id: "pending-experts",
      category: "Educator Verification",
      title: "Pending Expert Applications",
      count: stats.pendingExperts,
      severity: stats.pendingExperts > 0 ? "high" : "low",
      description: "Qualified educators requiring credential & bio verification before staging",
      destination: "/admin/users?role=expert",
      actionLabel: "Review Experts",
      icon: GraduationCap,
    },
    {
      id: "pending-questions",
      category: "Editorial Moderation",
      title: "Question Review Queue",
      count: stats.pendingQuestions,
      severity: stats.pendingQuestions > 0 ? "high" : "low",
      description: "Questions submitted by faculty waiting for editorial sign-off",
      destination: "/admin/questions",
      actionLabel: "Moderate Bank",
      icon: BookOpen,
    },
    {
      id: "pending-aspirants",
      category: "Aspirant Onboarding",
      title: "Pending Aspirant Approvals",
      count: stats.pendingAspirants,
      severity: stats.pendingAspirants > 0 ? "medium" : "low",
      description: "Candidate onboarding submissions requiring manual account activation",
      destination: "/admin/users?role=aspirant",
      actionLabel: "Verify Aspirants",
      icon: UserCheck,
    },
    {
      id: "draft-questions",
      category: "Authoring Pipeline",
      title: "Draft Questions in Authoring",
      count: stats.draftQuestions,
      severity: "low",
      description: "Unpublished questions saved in draft state by content authors",
      destination: "/admin/questions",
      actionLabel: "Inspect Drafts",
      icon: FileEdit,
    },
  ];

  const totalPendingAction = stats.pendingApprovals + stats.pendingQuestions;

  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] shadow-xs flex flex-col justify-between min-h-[380px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Action Required
            </h2>
            {totalPendingAction > 0 ? (
              <span className="text-[11px] font-medium font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                {totalPendingAction} Needs Review
              </span>
            ) : (
              <span className="text-[11px] font-medium font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Clear
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Administrative items requiring manual attention
          </p>
        </div>

        <Link
          href="/admin/users"
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5"
        >
          View All <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Queue Items or Empty State */}
      <div className="flex-1 overflow-y-auto space-y-2.5 py-3 pr-0.5">
        {totalPendingAction === 0 && stats.draftQuestions === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
            <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              All Moderation Queues Clear
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
              Zero pending applicant submissions or question approvals require administrative attention.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const Icon = item.icon;
            const hasPending = item.count > 0;

            return (
              <div
                key={item.id}
                className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#10192e] flex items-center justify-between gap-3 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                      hasPending
                        ? item.severity === "high"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                        : "bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </span>
                      <span
                        className={`text-[11px] font-mono px-1.5 py-0.2 rounded font-semibold ${
                          hasPending
                            ? item.severity === "high"
                              ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                              : "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                            : "bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {item.count}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.description}
                    </p>
                  </div>
                </div>

                <Link
                  href={item.destination}
                  className={`px-2.5 py-1.5 rounded text-[11px] font-medium shrink-0 transition-colors flex items-center gap-1 ${
                    hasPending
                      ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            );
          })
        )}
      </div>

      {/* Footer queue status summary */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Moderation SLAs: 24h turnaround</span>
        <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
          {totalPendingAction} pending
        </span>
      </div>
    </div>
  );
}
