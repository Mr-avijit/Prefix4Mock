"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  GraduationCap,
  UserCheck,
  BookOpen,
  FileEdit,
  ShieldAlert,
  ChevronRight,
  ShieldCheck,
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
  severity: "high" | "medium" | "low" | "neutral";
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
      severity: stats.pendingExperts > 0 ? "high" : "neutral",
      description: "Qualified educators requiring credential & bio verification before staging access",
      destination: "/admin/users?role=expert",
      actionLabel: "Review Experts",
      icon: GraduationCap,
    },
    {
      id: "pending-aspirants",
      category: "Aspirant Onboarding",
      title: "Pending Aspirant Approvals",
      count: stats.pendingAspirants,
      severity: stats.pendingAspirants > 0 ? "medium" : "neutral",
      description: "Candidate onboarding submissions requiring manual administrative activation",
      destination: "/admin/users?role=aspirant",
      actionLabel: "Verify Aspirants",
      icon: UserCheck,
    },
    {
      id: "pending-questions",
      category: "Editorial Moderation",
      title: "Question Review Queue",
      count: stats.pendingQuestions,
      severity: stats.pendingQuestions > 0 ? "medium" : "neutral",
      description: "Questions submitted by faculty waiting for editorial sign-off into live mock bank",
      destination: "/admin/questions",
      actionLabel: "Moderate Bank",
      icon: BookOpen,
    },
    {
      id: "draft-questions",
      category: "Authoring Pipeline",
      title: "Draft Questions in Authoring",
      count: stats.draftQuestions,
      severity: "low",
      description: "Unpublished questions saved in draft state by content contributors",
      destination: "/admin/questions",
      actionLabel: "Inspect Drafts",
      icon: FileEdit,
    },
  ];

  const totalPendingAction = stats.pendingApprovals + stats.pendingQuestions;

  return (
    <div className="p-5 rounded-xl border border-border bg-card/90 dark:bg-card/60 shadow-xs flex flex-col justify-between h-[360px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">
              Action Required
            </h2>
            {totalPendingAction > 0 ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                {totalPendingAction} Needs Review
              </span>
            ) : (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                All Cleared
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Administrative items requiring manual attention
          </p>
        </div>

        <Link
          href="/admin/users"
          className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
        >
          View All <ChevronRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Queue Items or Empty State */}
      <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-1 custom-scrollbar">
        {totalPendingAction === 0 && stats.draftQuestions === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4">
            <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-2">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              You&apos;re All Caught Up
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs">
              Zero pending applicant submissions or question approvals require administrative attention.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const Icon = item.icon;
            const isCritical = item.severity === "high" && item.count > 0;
            const isMedium = item.severity === "medium" && item.count > 0;

            return (
              <div
                key={item.id}
                className={`p-2.5 rounded-lg border transition-all duration-150 flex items-center justify-between gap-3 ${
                  isCritical
                    ? "bg-rose-500/5 dark:bg-rose-500/10 border-rose-500/30 hover:border-rose-500/50"
                    : isMedium
                    ? "bg-amber-500/5 dark:bg-amber-500/10 border-amber-500/30 hover:border-amber-500/50"
                    : "bg-slate-50/70 dark:bg-slate-900/30 border-slate-200/60 dark:border-slate-800/60 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                      isCritical
                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                        : isMedium
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        : "bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {item.title}
                      </span>
                      {item.count > 0 ? (
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded ${
                            isCritical
                              ? "bg-rose-500 text-white"
                              : isMedium
                              ? "bg-amber-500 text-white"
                              : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {item.count}
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400">0</span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {item.description}
                    </p>
                  </div>
                </div>

                <Link
                  href={item.destination}
                  className={`px-2.5 py-1 rounded text-[10px] font-bold shrink-0 transition-all flex items-center gap-1 ${
                    item.count > 0
                      ? "bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  {item.actionLabel}
                  <ArrowRight className="w-2.5 h-2.5" />
                </Link>
              </div>
            );
          })
        )}
      </div>

      {/* Footer queue status summary */}
      <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>Moderation SLAs: 24h turn-around</span>
        <span className="font-semibold text-indigo-500">
          {totalPendingAction} total items in queue
        </span>
      </div>
    </div>
  );
}
