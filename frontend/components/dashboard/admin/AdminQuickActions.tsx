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
} from "lucide-react";

export default function AdminQuickActions() {
  const actions = [
    {
      title: "Add User",
      description: "Provision new student, aspirant, or faculty account",
      href: "/admin/users",
      icon: UserPlus,
    },
    {
      title: "Review Applications",
      description: "Approve or reject pending expert verification requests",
      href: "/admin/users?role=expert",
      icon: UserCheck,
    },
    {
      title: "Question Bank",
      description: "Review, edit, and publish assessment question items",
      href: "/admin/questions",
      icon: BookOpen,
    },
    {
      title: "Announcements",
      description: "Publish enterprise notices and updates to all portals",
      href: "/admin/announcements",
      icon: Megaphone,
    },
    {
      title: "Live Mocks & Analytics",
      description: "Control room telemetry and real-time proctoring metrics",
      href: "/admin/mocks",
      icon: Radio,
    },
    {
      title: "System Taxonomy",
      description: "Configure competitive exam streams, subjects, and standards",
      href: "/admin/taxonomy",
      icon: SlidersHorizontal,
    },
  ];

  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] shadow-xs flex flex-col justify-between min-h-[340px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Command Shortcuts
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-[#10192e] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              Workflows
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Rapid access to core administrative operational modules
          </p>
        </div>

        <span className="text-xs font-mono text-slate-400">6 Modules</span>
      </div>

      {/* 2x3 Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 py-2">
        {actions.map((act) => {
          const Icon = act.icon;
          return (
            <Link
              key={act.title}
              href={act.href}
              className="group p-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#10192e] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/80 dark:hover:bg-[#16213a] transition-all flex flex-col justify-between text-left cursor-pointer min-h-[88px]"
            >
              <div className="flex items-center justify-between">
                <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all" />
              </div>

              <div className="mt-2 min-w-0">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {act.title}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                  {act.description}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Footer */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Verified operational destinations</span>
        <span className="font-medium text-slate-700 dark:text-slate-300">
          Fast Navigation
        </span>
      </div>
    </div>
  );
}
