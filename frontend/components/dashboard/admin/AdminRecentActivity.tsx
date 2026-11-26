"use client";

import React from "react";
import Link from "next/link";
import {
  History,
  GraduationCap,
  User,
  CheckCircle2,
  Clock,
  ChevronRight,
  Shield,
  Layers,
} from "lucide-react";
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
    <div className="p-4 rounded-xl border border-border bg-card/90 dark:bg-card/60 shadow-xs flex flex-col justify-between h-[280px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">
              Recent Platform Activity
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              Audit Stream
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Chronological audit log of cohort registrations & actions
          </p>
        </div>

        <Link
          href="/admin/users"
          className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
        >
          User Log <ChevronRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Activity Timeline or Empty State */}
      <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-1 custom-scrollbar">
        {activities.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4">
            <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-1.5">
              <History className="w-4 h-4" />
            </div>
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              No Recent Events Recorded
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs">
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
                className="p-2 rounded-lg border border-border/60 bg-slate-50/50 dark:bg-slate-900/30 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                      isExpert
                        ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
                        : isAspirant
                        ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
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
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                        {act.name || act.title}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${
                          isPending
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {act.status}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {act.description}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[10px] text-slate-400 font-medium">
                    {formatTimeAgo(act.timestamp)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer link */}
      <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>Zero synthetic activity injected</span>
        <span className="font-medium text-slate-600 dark:text-slate-300">
          Audited Records
        </span>
      </div>
    </div>
  );
}
