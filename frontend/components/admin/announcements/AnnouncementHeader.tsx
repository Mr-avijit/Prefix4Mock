"use client";

import React from "react";
import { Plus, Download, Megaphone } from "lucide-react";

interface AnnouncementHeaderProps {
  onNewAnnouncement: () => void;
  onExport: () => void;
  isExporting?: boolean;
}

export default function AnnouncementHeader({
  onNewAnnouncement,
  onExport,
  isExporting = false,
}: AnnouncementHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border/60 dark:border-slate-800/80">
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-sm shrink-0">
          <Megaphone className="w-6 h-6 animate-pulse" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary dark:text-slate-100 tracking-tight">
            Announcements
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary dark:text-slate-400 mt-0.5">
            Create, schedule and manage platform-wide and targeted announcements.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          onClick={onExport}
          disabled={isExporting}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60 transition-all duration-200 active:scale-95 disabled:opacity-50 shadow-xs"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isExporting ? "Exporting..." : "Export"}</span>
        </button>

        <button
          onClick={onNewAnnouncement}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white shadow-md shadow-indigo-600/20 hover:shadow-indigo-600/30 transition-all duration-200 active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New Announcement</span>
        </button>
      </div>
    </div>
  );
}
