"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Megaphone, ArrowRight, Clock, AlertTriangle, AlertCircle, Info, Paperclip, CheckCircle2 } from "lucide-react";
import { AnnouncementItem } from "@/types/announcements";
import { getUserAnnouncements, markAnnouncementAsRead } from "@/lib/actions/announcements";
import UserAnnouncementDetailModal from "./UserAnnouncementDetailModal";

interface RecentAnnouncementsProps {
  role: "student" | "aspirant" | "expert";
}

export default function RecentAnnouncements({ role }: RecentAnnouncementsProps) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);

  const loadAnnouncements = async () => {
    setIsLoading(true);
    try {
      const result = await getUserAnnouncements({ tab: "all" });
      setAnnouncements(result.announcements.slice(0, 3));
    } catch (err) {
      console.error("Failed to load recent announcements:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAnnouncements();
  }, []);

  const handleCardClick = async (item: AnnouncementItem) => {
    setSelectedAnnouncement(item);
    if (!item.is_read) {
      await markAnnouncementAsRead(item.id);
      loadAnnouncements();
    }
  };

  const targetPath = `/${role}/announcements`;

  return (
    <div className="w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              Recent Announcements
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Latest notices & platform updates
            </p>
          </div>
        </div>

        <Link
          href={targetPath}
          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
        >
          <span>View All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Content Feed */}
      {isLoading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/40 animate-pulse border border-slate-200/40 dark:border-slate-800/40"
            />
          ))}
        </div>
      ) : announcements.length === 0 ? (
        <div className="py-6 text-center text-slate-400 text-xs">
          No active announcements. You're all caught up!
        </div>
      ) : (
        <div className="space-y-2.5">
          {announcements.map((item) => (
            <div
              key={item.id}
              onClick={() => handleCardClick(item)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer hover:border-indigo-500/40 ${
                !item.is_read
                  ? "bg-indigo-500/5 dark:bg-indigo-500/10 border-indigo-500/30"
                  : "bg-slate-50/50 dark:bg-slate-900/50 border-slate-200/60 dark:border-slate-800/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  {item.priority === "urgent" ? (
                    <span className="px-2 py-0.5 text-[10px] font-extrabold rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      <span>URGENT</span>
                    </span>
                  ) : item.priority === "important" ? (
                    <span className="px-2 py-0.5 text-[10px] font-extrabold rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      <span>IMPORTANT</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      Normal
                    </span>
                  )}
                </div>

                {!item.is_read ? (
                  <span className="w-2 h-2 rounded-full bg-indigo-600 shadow-xs" title="Unread" />
                ) : (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Read</span>
                  </span>
                )}
              </div>

              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors line-clamp-1">
                {item.title}
              </h4>

              <div className="flex items-center justify-between text-[10px] text-slate-400 mt-2">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{item.published_at ? new Date(item.published_at).toLocaleDateString() : ""}</span>
                </span>

                {item.attachments && item.attachments.length > 0 && (
                  <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold">
                    <Paperclip className="w-3 h-3" />
                    <span>{item.attachments.length} file(s)</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal Trigger */}
      <UserAnnouncementDetailModal
        item={selectedAnnouncement}
        onClose={() => setSelectedAnnouncement(null)}
        onStateUpdate={loadAnnouncements}
      />
    </div>
  );
}
