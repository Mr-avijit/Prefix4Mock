"use client";

import React from "react";
import {
  LayoutGrid,
  FileText,
  Users,
  TrendingUp,
  ScrollText,
  Send,
  Server,
  AlertTriangle,
} from "lucide-react";

export type ControlRoomTabKey =
  | "overview"
  | "questions"
  | "candidates"
  | "analytics"
  | "logs"
  | "broadcast"
  | "health"
  | "incidents";

interface ControlRoomTabsProps {
  activeTab: ControlRoomTabKey;
  onTabChange: (tab: ControlRoomTabKey) => void;
  candidateCount?: number;
  questionCount?: number;
  role?: "admin" | "expert";
}

export default function ControlRoomTabs({
  activeTab,
  onTabChange,
  candidateCount,
  questionCount,
  role = "admin",
}: ControlRoomTabsProps) {
  const tabs = [
    { key: "overview" as const, label: "Overview", icon: LayoutGrid },
    { key: "questions" as const, label: "Questions", icon: FileText, count: questionCount },
    { key: "candidates" as const, label: "Candidates", icon: Users, count: candidateCount },
    { key: "analytics" as const, label: "Live Analytics", icon: TrendingUp },
    { key: "logs" as const, label: "Activity Logs", icon: ScrollText },
    { key: "broadcast" as const, label: "Broadcast", icon: Send },
    { key: "health" as const, label: "System Health", icon: Server },
    { key: "incidents" as const, label: "Incidents", icon: AlertTriangle },
  ];

  // System Health contains low-level server/infrastructure internals, strictly Admin-only
  const visibleTabs = tabs.filter((t) => role === "admin" || t.key !== "health");

  return (
    <nav
      aria-label="Control Room Navigation"
      className="relative z-10 w-full overflow-x-auto no-scrollbar"
    >
      <div className="inline-flex sm:flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#0A1020]/90 border border-white/[0.08] shadow-[0_6px_24px_rgba(0,0,0,0.3)] min-w-max sm:min-w-0 sm:w-full">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`cr-tab-${tab.key}`}
              onClick={() => onTabChange(tab.key)}
              className={`flex-1 justify-center px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer select-none ${
                isActive
                  ? "bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_2px_16px_rgba(37,99,235,0.42)] border border-blue-400/40"
                  : "bg-white/[0.02] hover:bg-white/[0.06] text-slate-300 hover:text-white border border-white/[0.05]"
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  isActive ? "text-white" : "text-slate-400"
                }`}
              />
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono leading-none ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-white/[0.08] text-slate-300"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
