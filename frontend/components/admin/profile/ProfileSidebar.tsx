"use client";

import React from "react";
import { User, ShieldCheck, KeyRound } from "lucide-react";

export type ProfileTab = "info" | "sessions" | "auth";

interface ProfileSidebarProps {
  activeTab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
  accountStatus?: string;
}

interface NavItem {
  id: ProfileTab;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const navItems: NavItem[] = [
  {
    id: "info",
    label: "My Info",
    subtitle: "Personal account info",
    icon: User,
  },
  {
    id: "sessions",
    label: "Device & Login History",
    subtitle: "Recent sessions",
    icon: ShieldCheck,
  },
  {
    id: "auth",
    label: "Authentication Method",
    subtitle: "Sign-in configuration",
    icon: KeyRound,
  },
];

export default function ProfileSidebar({
  activeTab,
  onTabChange,
  accountStatus = "ACTIVE",
}: ProfileSidebarProps) {
  return (
    <>
      {/* Mobile Horizontal Navigation Tabs */}
      <div className="lg:hidden w-full overflow-x-auto no-scrollbar touch-pan-x pb-1">
        <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-sm backdrop-blur-md min-w-max">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60"
                }`}
              >
                <Icon size={14} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop / Tablet Secondary Sidebar (240–264px width, content-driven height) */}
      <aside className="hidden lg:flex flex-col w-60 sm:w-64 shrink-0 rounded-2xl bg-white/70 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-md backdrop-blur-xl p-5 self-start h-fit transition-all">
        <div className="px-2 pt-1 pb-2">
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
            PROFILE
          </span>
        </div>

        <nav className="space-y-1.5" aria-label="Profile navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-start gap-3 p-3 rounded-xl transition-all duration-150 cursor-pointer text-left group relative ${
                  isActive
                    ? "bg-indigo-500/10 dark:bg-indigo-500/15 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/60 dark:hover:bg-slate-800/40 border border-transparent"
                }`}
              >
                {/* Subtle Left Active Indicator Bar */}
                {isActive && (
                  <span className="absolute left-0 top-3 bottom-3 w-1 bg-indigo-600 dark:bg-indigo-400 rounded-r-full" />
                )}

                <div
                  className={`p-2 rounded-lg shrink-0 transition-colors ${
                    isActive
                      ? "bg-indigo-600 text-white dark:bg-indigo-500"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300"
                  }`}
                >
                  <Icon size={15} />
                </div>

                <div className="min-w-0 pr-1 leading-none pt-0.5">
                  <span
                    className={`text-xs font-bold block truncate ${
                      isActive
                        ? "text-indigo-600 dark:text-indigo-400"
                        : "text-slate-800 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white"
                    }`}
                  >
                    {item.label}
                  </span>
                  <span className="text-[10px] text-slate-450 dark:text-slate-500 block truncate mt-1 font-medium">
                    {item.subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Compact Account Status Footer */}
        <div className="mt-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/60 px-2">
          <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
            ACCOUNT STATUS
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {accountStatus}
          </span>
        </div>
      </aside>
    </>
  );
}
