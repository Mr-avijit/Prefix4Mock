"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  BarChart3,
  TrendingUp,
  Eye,
  Users,
  ThumbsUp,
  MessageSquare,
  Bookmark,
  Bell,
  CheckCircle2,
  RefreshCw,
  Clock,
  Sparkles,
  Layers,
  ShieldCheck,
  Award,
} from "lucide-react";
import { AdminAnnouncementAnalyticsSummary } from "@/types/announcements";
import { getAdminOverviewAnalytics } from "@/lib/actions/announcements";
import toast from "react-hot-toast";

export default function AdminAnnouncementAnalyticsOverview() {
  const [data, setData] = useState<AdminAnnouncementAnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    try {
      const summary = await getAdminOverviewAnalytics();
      setData(summary);
    } catch (err: any) {
      toast.error(err.message || "Failed to load announcement analytics.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-500" />
        <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
          Aggregating platform announcement engagement metrics...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-8 text-center text-slate-500 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        Unable to display analytics at this time.
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600" />
            <span>Platform Announcement Analytics</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time engagement, audience reach, read rates, and notification metrics across all platform notices
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Announcements */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Total Notices</span>
            <Layers className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {data.overview.total_announcements}
          </p>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span className="text-emerald-600 font-bold">{data.overview.published_count} Published</span>
            <span>•</span>
            <span className="text-amber-500 font-bold">{data.overview.pending_review_count} In Review</span>
          </div>
        </div>

        {/* Total Views & Unique Viewers */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Total Views</span>
            <Eye className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {data.engagement.total_views}
          </p>
          <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
            <Users className="w-3.5 h-3.5" />
            <span>{data.engagement.unique_viewers} unique users reached</span>
          </p>
        </div>

        {/* User Interactions (Reactions + Comments) */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Interactions</span>
            <ThumbsUp className="w-4 h-4 text-purple-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {data.engagement.total_reactions + data.engagement.total_comments}
          </p>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span>{data.engagement.total_reactions} Reactions</span>
            <span>•</span>
            <span>{data.engagement.total_comments} Comments</span>
          </div>
        </div>

        {/* Notifications & Read Rate */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Notification Read Rate</span>
            <Bell className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {data.engagement.notification_read_rate}%
          </p>
          <p className="text-[11px] font-semibold text-slate-500">
            {data.engagement.notifications_read} of {data.engagement.notifications_sent} in-app alerts read
          </p>
        </div>
      </div>

      {/* Middle Section: Category Breakdown & Audience Distribution */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Category Breakdown */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-500" />
            <span>Notices by Category</span>
          </h3>

          <div className="space-y-3">
            {Object.entries(data.by_category).length > 0 ? (
              Object.entries(data.by_category).map(([cat, count]) => {
                const total = Math.max(1, data.overview.total_announcements);
                const percent = Math.round((count / total) * 100);
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="capitalize text-slate-700 dark:text-slate-300">{cat.replace("_", " ")}</span>
                      <span className="text-slate-500">{count} ({percent}%)</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">No categories recorded yet.</p>
            )}
          </div>
        </div>

        {/* Audience Targeting Distribution */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-500" />
            <span>Audience Targeting Distribution</span>
          </h3>

          <div className="space-y-3">
            {Object.entries(data.by_audience).length > 0 ? (
              Object.entries(data.by_audience).map(([aud, count]) => {
                const total = Object.values(data.by_audience).reduce((a, b) => a + b, 0) || 1;
                const percent = Math.round((count / total) * 100);
                return (
                  <div key={aud} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="capitalize text-slate-700 dark:text-slate-300">
                        {aud === "all" ? "All Platform Users" : aud}
                      </span>
                      <span className="text-slate-500">{count} targets ({percent}%)</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">No target distribution data recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Section: Top Performing Announcements */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-500" />
          <span>Top Performing Announcements</span>
        </h3>

        {data.top_announcements.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="pb-3 px-2">Announcement Title</th>
                  <th className="pb-3 px-2">Category</th>
                  <th className="pb-3 px-2 text-center">Views</th>
                  <th className="pb-3 px-2 text-center">Reactions</th>
                  <th className="pb-3 px-2 text-center">Comments</th>
                  <th className="pb-3 px-2">Published</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {data.top_announcements.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-2 font-bold text-slate-900 dark:text-slate-100 max-w-xs truncate">
                      {item.title}
                    </td>
                    <td className="py-3 px-2 capitalize text-slate-500">{item.category}</td>
                    <td className="py-3 px-2 text-center font-bold text-emerald-600">{item.views}</td>
                    <td className="py-3 px-2 text-center font-bold text-indigo-600">{item.reactions}</td>
                    <td className="py-3 px-2 text-center font-bold text-purple-600">{item.comments}</td>
                    <td className="py-3 px-2 text-slate-400">
                      {item.published_at ? new Date(item.published_at).toLocaleDateString() : "--"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-slate-400 py-6 text-center">
            No published announcements have accumulated engagement yet.
          </p>
        )}
      </div>
    </div>
  );
}
