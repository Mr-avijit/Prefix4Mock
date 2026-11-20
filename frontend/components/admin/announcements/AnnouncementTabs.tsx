"use client";

import React from "react";
import { ShieldAlert, Clock, BarChart3 } from "lucide-react";

export type AnnouncementTabType =
  | "all"
  | "published"
  | "scheduled"
  | "drafts"
  | "pending_review"
  | "expired"
  | "archived"
  | "moderation"
  | "analytics";

interface AnnouncementTabsProps {
  activeTab: AnnouncementTabType;
  onTabChange: (tab: AnnouncementTabType) => void;
  counts?: Partial<Record<AnnouncementTabType, number>>;
}

export default function AnnouncementTabs({
  activeTab,
  onTabChange,
  counts,
}: AnnouncementTabsProps) {
  const tabs: { id: AnnouncementTabType; label: string; icon?: React.ComponentType<{ className?: string }> }[] = [
    { id: "all", label: "All" },
    { id: "published", label: "Published" },
    { id: "scheduled", label: "Scheduled" },
    { id: "pending_review", label: "Pending Review", icon: Clock },
    { id: "drafts", label: "Drafts" },
    { id: "expired", label: "Expired" },
    { id: "archived", label: "Archived" },
    { id: "moderation", label: "Moderation Queue", icon: ShieldAlert },
    { id: "analytics", label: "Analytics Overview", icon: BarChart3 },
  ];

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar border-b border-border/40 dark:border-slate-800/60">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const count = counts?.[tab.id];
        const Icon = tab.icon;

        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all duration-200 whitespace-nowrap cursor-pointer ${
              isActive
                ? "bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50 border border-transparent"
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5" />}
            <span>{tab.label}</span>
            {typeof count === "number" && (
              <span
                className={`px-1.5 py-0.5 text-[10px] font-black rounded-full transition-colors ${
                  isActive
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
