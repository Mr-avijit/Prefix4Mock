"use client";

import React from "react";
import Link from "next/link";
import {
  UserPlus,
  UserCheck,
  BookOpen,
  Megaphone,
  Radio,
  SlidersHorizontal,
  ChevronRight,
  Sparkles,
} from "lucide-react";

export default function AdminQuickActions() {
  const actions = [
    {
      title: "Add User",
      description: "Provision new student, aspirant, or faculty account",
      href: "/admin/users",
      icon: UserPlus,
      colorClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 group-hover:bg-sky-500 group-hover:text-white",
    },
    {
      title: "Review Applications",
      description: "Approve or reject pending expert verification requests",
      href: "/admin/users?role=expert",
      icon: UserCheck,
      colorClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 group-hover:bg-amber-500 group-hover:text-white",
    },
    {
      title: "Question Bank",
      description: "Review, edit, and publish assessment question items",
      href: "/admin/questions",
      icon: BookOpen,
      colorClass: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-500 group-hover:text-white",
    },
    {
      title: "Create Announcement",
      description: "Publish enterprise notices and updates to all portals",
      href: "/admin/announcements",
      icon: Megaphone,
      colorClass: "bg-violet-500/10 text-violet-600 dark:text-violet-400 group-hover:bg-violet-500 group-hover:text-white",
    },
    {
      title: "Live Mocks & Analytics",
      description: "Control room telemetry and real-time proctoring metrics",
      href: "/admin/mocks",
      icon: Radio,
      colorClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-500 group-hover:text-white",
    },
    {
      title: "System Taxonomy",
      description: "Configure competitive exam streams, subjects, and standards",
      href: "/admin/taxonomy",
      icon: SlidersHorizontal,
      colorClass: "bg-slate-500/10 text-slate-600 dark:text-slate-400 group-hover:bg-slate-700 group-hover:text-white",
    },
  ];

  return (
    <div className="p-4 rounded-xl border border-border bg-card/90 dark:bg-card/60 shadow-xs flex flex-col justify-between h-[280px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">
              Command Shortcuts
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              Quick Actions
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Rapid access to core administrative operational modules
          </p>
        </div>

        <span className="text-[10px] text-slate-400">6 workflows</span>
      </div>

      {/* 2x3 Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 py-1">
        {actions.map((act) => {
          const Icon = act.icon;
          return (
            <Link
              key={act.title}
              href={act.href}
              className="group p-2.5 rounded-lg border border-border/70 bg-slate-50/50 dark:bg-slate-900/30 hover:border-indigo-500/40 hover:bg-card hover:shadow-xs transition-all duration-150 flex flex-col justify-between text-left cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${act.colorClass}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <ChevronRight className="w-3 h-3 text-slate-400 group-hover:translate-x-0.5 group-hover:text-indigo-500 transition-all" />
              </div>

              <div className="mt-2 min-w-0">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  {act.title}
                </span>
                <span className="text-[9px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                  {act.description}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Footer */}
      <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>Verified operational destinations</span>
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          Fast Navigation
        </span>
      </div>
    </div>
  );
}
