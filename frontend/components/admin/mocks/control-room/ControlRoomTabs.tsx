"use client";

import React from "react";
import {
  BarChart3,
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
    { key: "overview" as const, label: "Overview", icon: BarChart3 },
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
    <div className="relative z-10 flex items-center justify-start overflow-x-auto no-scrollbar py-1">
      <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#0B1020]/80 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.37)]">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer select-none ${
                isActive
                  ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 text-white shadow-[0_0_20px_rgba(37,99,235,0.45)] border border-blue-400/40"
                  : "bg-white/[0.02] hover:bg-white/[0.06] text-slate-400 hover:text-white border border-transparent"
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 ${
                  isActive ? "text-cyan-200" : "text-slate-400"
                }`}
              />
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
                    isActive
                      ? "bg-blue-500/40 text-blue-100"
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
    </div>
  );
}

