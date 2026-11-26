"use client";

import React from "react";
import Link from "next/link";
import { Users, GraduationCap, User, Shield, ChevronRight } from "lucide-react";
import AnimatedNumber from "@/components/admin/mocks/analytics/AnimatedNumber";

interface AdminUserDistributionProps {
  stats: {
    totalUsers: number;
    expertsCount: number;
    aspirantsCount: number;
  };
  userDistribution?: {
    student: number;
    aspirant: number;
    expert: number;
    admin: number;
    total: number;
  };
}

export default function AdminUserDistribution({
  stats,
  userDistribution,
}: AdminUserDistributionProps) {
  const studentsCount = userDistribution?.student ?? Math.max(0, stats.totalUsers - stats.expertsCount - stats.aspirantsCount);
  const aspirantsCount = stats.aspirantsCount;
  const expertsCount = stats.expertsCount;
  const adminsCount = userDistribution?.admin ?? 1;

  const total = Math.max(1, studentsCount + aspirantsCount + expertsCount + adminsCount);

  const categories = [
    {
      label: "Students",
      count: studentsCount,
      percentage: Math.round((studentsCount / total) * 100),
      color: "bg-emerald-500",
      textColor: "text-emerald-500",
      badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
      roleFilter: "student",
    },
    {
      label: "Aspirants",
      count: aspirantsCount,
      percentage: Math.round((aspirantsCount / total) * 100),
      color: "bg-indigo-500",
      textColor: "text-indigo-500",
      badgeClass: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
      roleFilter: "aspirant",
    },
    {
      label: "Experts",
      count: expertsCount,
      percentage: Math.round((expertsCount / total) * 100),
      color: "bg-sky-500",
      textColor: "text-sky-500",
      badgeClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
      roleFilter: "expert",
    },
    {
      label: "Admins",
      count: adminsCount,
      percentage: Math.max(1, Math.round((adminsCount / total) * 100)),
      color: "bg-amber-500",
      textColor: "text-amber-500",
      badgeClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
      roleFilter: "admin",
    },
  ];

  return (
    <div className="p-4 rounded-xl border border-border bg-card/90 dark:bg-card/60 shadow-xs flex flex-col justify-between h-[280px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">
              User Distribution
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              Role Segments
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Cross-sectional breakdown of total registered accounts
          </p>
        </div>

        <Link
          href="/admin/users"
          className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
        >
          Directory <ChevronRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Horizontal Bar Visualizer */}
      <div className="space-y-3 py-1">
        {categories.map((cat) => (
          <div key={cat.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${cat.color}`} />
                {cat.label}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-900 dark:text-white">
                  <AnimatedNumber value={cat.count} />
                </span>
                <span className="text-[10px] font-bold text-slate-400 w-8 text-right">
                  {cat.percentage}%
                </span>
              </div>
            </div>

            {/* Track and fill bar */}
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800/80 overflow-hidden relative">
              <div
                className={`h-full rounded-full ${cat.color} transition-all duration-700 ease-out`}
                style={{ width: `${Math.min(100, Math.max(2, cat.percentage))}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Footer Summary */}
      <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>Active Platform Population</span>
        <span className="font-bold text-slate-800 dark:text-slate-200">
          <AnimatedNumber value={stats.totalUsers} /> Total Accounts
        </span>
      </div>
    </div>
  );
}
