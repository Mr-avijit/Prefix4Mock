"use client";

import React, { useState, useEffect } from "react";
import { X, BarChart2, Users, CheckCircle2, Eye, AlertCircle, Paperclip, RefreshCw } from "lucide-react";
import { getAnnouncementAnalytics } from "@/lib/actions/announcements";
import { AnnouncementAnalytics } from "@/types/announcements";

interface AnnouncementAnalyticsModalProps {
  announcementId: string | null;
  onClose: () => void;
}

export default function AnnouncementAnalyticsModal({
  announcementId,
  onClose,
}: AnnouncementAnalyticsModalProps) {
  const [data, setData] = useState<AnnouncementAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!announcementId) return;

    let isMounted = true;
    async function loadData() {
      setIsLoading(true);
      setError(null);
      try {
        const result = await getAnnouncementAnalytics(announcementId!);
        if (isMounted) setData(result);
      } catch (err: any) {
        if (isMounted) setError(err.message || "Failed to load analytics data.");
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [announcementId]);

  if (!announcementId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100 line-clamp-1">
                Announcement Performance
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time delivery & engagement stats
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
              <span className="text-xs font-semibold">Calculating delivery metrics...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs">
              {error}
            </div>
          ) : data ? (
            <>
              {/* Title Header */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800/80">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                  Announcement Title
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {data.title}
                </h4>
              </div>

              {/* KPI Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Recipients */}
                <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/15">
                  <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 mb-1">
                    <Users className="w-4 h-4" />
                    <span className="text-[10px] font-extrabold uppercase">Targeted</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-slate-100">
                    {data.total_recipients}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Recipients</div>
                </div>

                {/* Read Count */}
                <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/15">
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-1">
                    <Eye className="w-4 h-4" />
                    <span className="text-[10px] font-extrabold uppercase">Reads</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-slate-100">
                    {data.read_count}
                  </div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-bold">
                    {data.read_rate}% Rate
                  </div>
                </div>

                {/* Unread Count */}
                <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/15">
                  <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-1">
                    <AlertCircle className="w-4 h-4" />
                    <span className="text-[10px] font-extrabold uppercase">Unread</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-slate-100">
                    {data.unread_count}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Pending</div>
                </div>

                {/* Acknowledged Count */}
                <div className="p-3 rounded-xl bg-purple-500/5 border border-purple-500/15">
                  <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 mb-1">
                    <CheckCircle2 className="w-4 h-4" />
                    <span className="text-[10px] font-extrabold uppercase">Ack</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-slate-100">
                    {data.acknowledged_count}
                  </div>
                  <div className="text-[10px] text-purple-600 dark:text-purple-400 mt-0.5 font-bold">
                    {data.acknowledgement_rate}% Rate
                  </div>
                </div>
              </div>

              {/* Progress Meters */}
              <div className="space-y-4 pt-2">
                {/* Read Rate Meter */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700 dark:text-slate-300">Read Engagement</span>
                    <span className="text-emerald-600 dark:text-emerald-400">{data.read_rate}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${data.read_rate}%` }}
                    />
                  </div>
                </div>

                {/* Ack Rate Meter */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700 dark:text-slate-300">Acknowledgement Compliance</span>
                    <span className="text-purple-600 dark:text-purple-400">{data.acknowledgement_rate}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-600 transition-all duration-500"
                      style={{ width: `${data.acknowledgement_rate}%` }}
                    />
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-right">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
