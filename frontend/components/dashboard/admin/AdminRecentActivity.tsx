"use client";

import React from "react";
import Link from "next/link";
import { History, GraduationCap, User, ChevronRight } from "lucide-react";
import { AdminActivityItem } from "@/lib/actions/adminDashboard";

interface AdminRecentActivityProps {
  activities: AdminActivityItem[];
}

export default function AdminRecentActivity({ activities }: AdminRecentActivityProps) {
  const formatTimeAgo = (dateStr: string) => {
    try {
      const diffMs = Date.now() - new Date(dateStr).getTime();
      const diffSecs = Math.floor(diffMs / 1000);
      if (diffSecs < 60) return "Just now";
      const diffMins = Math.floor(diffSecs / 60);
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays}d ago`;
      return new Date(dateStr).toLocaleDateString([], { month: "short", day: "numeric" });
    } catch (_) {
      return dateStr;
    }
  };

  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] shadow-xs flex flex-col justify-between min-h-[340px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Platform Activity
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-[#10192e] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              Audit Stream
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Chronological audit log of cohort registrations & actions
          </p>
        </div>

        <Link
          href="/admin/users"
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5"
        >
          User Log <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Activity Timeline or Empty State */}
      <div className="flex-1 overflow-y-auto space-y-2 py-3 pr-0.5">
        {activities.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
            <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
              <History className="w-4 h-4" />
            </div>
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              No Recent Activity Recorded
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
              Live user registrations and administrative approvals will appear chronologically here.
            </p>
          </div>
        ) : (
          activities.map((act) => {
            const isExpert = act.type === "expert_application" || act.role === "expert";
            const isAspirant = act.type === "aspirant_registration" || act.role === "aspirant";
            const isPending = act.status === "pending";

            return (
              <div
                key={act.id}
                className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#10192e] flex items-center justify-between gap-3 text-xs transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                      isExpert
                        ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                        : isAspirant
                        ? "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {isExpert ? (
                      <GraduationCap className="w-3.5 h-3.5" />
                    ) : (
                      <User className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {act.name || act.title}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-medium px-1.5 py-0.2 rounded ${
                          isPending
                            ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400"
                            : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {act.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {act.description}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[11px] font-mono text-slate-400">
                    {formatTimeAgo(act.timestamp)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Authoritative Event Stream</span>
        <span className="font-mono text-slate-600 dark:text-slate-400">
          {activities.length} Recorded Events
        </span>
      </div>
    </div>
  );
}
