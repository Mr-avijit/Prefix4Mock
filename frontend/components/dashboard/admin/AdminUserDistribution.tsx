"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import AnimatedNumber from "@/components/admin/mocks/analytics/AnimatedNumber";

interface AdminUserDistributionProps {
  stats: {
    totalUsers: number;
    studentsCount?: number;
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
  const studentsCount =
    stats.studentsCount ??
    userDistribution?.student ??
    Math.max(0, stats.totalUsers - stats.expertsCount - stats.aspirantsCount);
  const aspirantsCount = stats.aspirantsCount;
  const expertsCount = stats.expertsCount;
  const adminsCount = userDistribution?.admin ?? 1;

  const total = Math.max(1, studentsCount + aspirantsCount + expertsCount + adminsCount);

  const categories = [
    {
      label: "Students",
      count: studentsCount,
      percentage: Math.round((studentsCount / total) * 100),
      color: "bg-blue-600 dark:bg-blue-500",
      roleFilter: "student",
    },
    {
      label: "Aspirants",
      count: aspirantsCount,
      percentage: Math.round((aspirantsCount / total) * 100),
      color: "bg-slate-500 dark:bg-slate-400",
      roleFilter: "aspirant",
    },
    {
      label: "Experts",
      count: expertsCount,
      percentage: Math.round((expertsCount / total) * 100),
      color: "bg-emerald-600 dark:bg-emerald-500",
      roleFilter: "expert",
    },
    {
      label: "Admins",
      count: adminsCount,
      percentage: Math.max(1, Math.round((adminsCount / total) * 100)),
      color: "bg-amber-600 dark:bg-amber-500",
      roleFilter: "admin",
    },
  ];

  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] shadow-xs flex flex-col justify-between min-h-[320px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              User Distribution
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-[#10192e] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              Role Segments
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cross-sectional breakdown of total registered cohort
          </p>
        </div>

        <Link
          href="/admin/users"
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5"
        >
          Directory <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Segmented Stacked Ratio Bar */}
      <div className="py-2 space-y-3">
        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
          {categories.map((cat) => (
            <div
              key={cat.label}
              className={`h-full ${cat.color} transition-all duration-500`}
              style={{ width: `${Math.max(1, cat.percentage)}%` }}
              title={`${cat.label}: ${cat.count} (${cat.percentage}%)`}
            />
          ))}
        </div>

        {/* Detailed Breakdown Rows */}
        <div className="space-y-2">
          {categories.map((cat) => (
            <Link
              key={cat.label}
              href={`/admin/users?role=${cat.roleFilter}`}
              className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#10192e] transition-colors text-xs"
            >
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${cat.color}`} />
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {cat.label}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono">
                  <AnimatedNumber value={cat.count} />
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 w-8 text-right">
                  {cat.percentage}%
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Footer Summary */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Active Cohort Population</span>
        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
          <AnimatedNumber value={stats.totalUsers} /> Total Accounts
        </span>
      </div>
    </div>
  );
}
