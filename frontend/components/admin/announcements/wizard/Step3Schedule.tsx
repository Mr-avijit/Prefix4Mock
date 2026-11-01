"use client";

import React from "react";
import {
  AlertTriangle,
  AlertCircle,
  Info,
  Send,
  Calendar,
  Clock,
  Pin,
  CheckSquare,
} from "lucide-react";
import { AnnouncementPriority } from "@/types/announcements";

interface Step3ScheduleProps {
  priority: AnnouncementPriority;
  setPriority: (v: AnnouncementPriority) => void;
  requiresAck: boolean;
  setRequiresAck: (v: boolean) => void;
  publishMode: "now" | "schedule";
  setPublishMode: (v: "now" | "schedule") => void;
  scheduledFor: string;
  setScheduledFor: (v: string) => void;
  hasExpiry: boolean;
  setHasExpiry: (v: boolean) => void;
  expiresAt: string;
  setExpiresAt: (v: string) => void;
  isPinned: boolean;
  setIsPinned: (v: boolean) => void;
}

export default function Step3Schedule({
  priority,
  setPriority,
  requiresAck,
  setRequiresAck,
  publishMode,
  setPublishMode,
  scheduledFor,
  setScheduledFor,
  hasExpiry,
  setHasExpiry,
  expiresAt,
  setExpiresAt,
  isPinned,
  setIsPinned,
}: Step3ScheduleProps) {
  const priorities: { id: AnnouncementPriority; label: string; icon: any; color: string; border: string }[] = [
    {
      id: "normal",
      label: "Normal",
      icon: Info,
      color: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
      border: "border-slate-200 dark:border-slate-800",
    },
    {
      id: "important",
      label: "Important",
      icon: AlertCircle,
      color: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      border: "border-amber-500/30",
    },
    {
      id: "urgent",
      label: "Urgent",
      icon: AlertTriangle,
      color: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
      border: "border-rose-500/30",
    },
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* PRIORITY SELECTOR */}
      <div>
        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-2">
          Announcement Priority Level
        </label>
        <div className="grid grid-cols-3 gap-2.5">
          {priorities.map((p) => {
            const Icon = p.icon;
            const isSelected = priority === p.id;

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPriority(p.id)}
                className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  isSelected
                    ? `${p.color} ${p.border} ring-2 ring-indigo-500/30 font-extrabold shadow-xs`
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-xs">{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ACKNOWLEDGEMENT TOGGLE */}
      <div className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <CheckSquare className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Require Mandatory Acknowledgement
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Forces targeted users to click "I Understand" before dismissing
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          checked={requiresAck}
          onChange={(e) => setRequiresAck(e.target.checked)}
          className="w-4 h-4 text-indigo-600 rounded cursor-pointer focus:ring-indigo-500"
        />
      </div>

      {/* PUBLISHING MODE */}
      <div>
        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-2">
          Publishing Timeframe
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setPublishMode("now")}
            className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-extrabold transition-all cursor-pointer ${
              publishMode === "now"
                ? "bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400 shadow-xs"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
            }`}
          >
            <Send className="w-4 h-4" />
            <span>Publish Now</span>
          </button>

          <button
            type="button"
            onClick={() => setPublishMode("schedule")}
            className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-extrabold transition-all cursor-pointer ${
              publishMode === "schedule"
                ? "bg-sky-500/10 border-sky-500 text-sky-600 dark:text-sky-400 shadow-xs"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Schedule for Later</span>
          </button>
        </div>

        {publishMode === "schedule" && (
          <div className="mt-2.5 p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              Scheduled Date & Time
            </label>
            <input
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="w-full p-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            />
          </div>
        )}
      </div>

      {/* EXPIRY SETTING */}
      <div>
        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-2">
          Announcement Expiration
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setHasExpiry(false)}
            className={`p-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
              !hasExpiry
                ? "bg-indigo-500/10 border-indigo-500 text-indigo-600 dark:text-indigo-400 shadow-xs"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
            }`}
          >
            Never Expire
          </button>

          <button
            type="button"
            onClick={() => setHasExpiry(true)}
            className={`p-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
              hasExpiry
                ? "bg-amber-500/10 border-amber-500 text-amber-600 dark:text-amber-400 shadow-xs"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
            }`}
          >
            Set Expiration Date
          </button>
        </div>

        {hasExpiry && (
          <div className="mt-2.5 p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
              Expiration Date & Time
            </label>
            <input
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full p-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            />
          </div>
        )}
      </div>

      {/* PIN ANNOUNCEMENT */}
      <div className="flex items-center justify-between p-3.5 bg-amber-500/5 border border-amber-500/20 rounded-xl">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Pin className="w-4 h-4 fill-current" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Pin Announcement to Top
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Keep this notice prominently at the top of the user dashboard
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          checked={isPinned}
          onChange={(e) => setIsPinned(e.target.checked)}
          className="w-4 h-4 text-amber-600 rounded cursor-pointer focus:ring-amber-500"
        />
      </div>
    </div>
  );
}
