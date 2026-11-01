"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  Megaphone,
  Pin,
  AlertTriangle,
  AlertCircle,
  Info,
  Paperclip,
  Clock,
  CheckCircle2,
  Filter,
} from "lucide-react";
import { AnnouncementItem, UserAnnouncementFilters } from "@/types/announcements";
import { getUserAnnouncements, markAnnouncementAsRead } from "@/lib/actions/announcements";
import UserAnnouncementDetailModal from "./UserAnnouncementDetailModal";
import toast from "react-hot-toast";

interface UserAnnouncementCenterProps {
  role: "student" | "aspirant" | "expert";
}

export default function UserAnnouncementCenter({ role }: UserAnnouncementCenterProps) {
  const [activeTab, setActiveTab] = useState<"all" | "unread" | "important" | "pinned">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);

  const loadAnnouncements = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await getUserAnnouncements({
        tab: activeTab,
        search: searchQuery,
      });
      setAnnouncements(result.announcements);
    } catch (err: any) {
      toast.error("Unable to load announcements.");
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, searchQuery]);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const handleCardClick = async (item: AnnouncementItem) => {
    setSelectedAnnouncement(item);
    if (!item.is_read) {
      await markAnnouncementAsRead(item.id);
      loadAnnouncements();
    }
  };

  const tabs: { id: "all" | "unread" | "important" | "pinned"; label: string }[] = [
    { id: "all", label: "All" },
    { id: "unread", label: "Unread" },
    { id: "important", label: "Important" },
    { id: "pinned", label: "Pinned" },
  ];

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-xs">
            <Megaphone className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">
              Announcement Center
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Official platform updates, exam schedules, and important notices
            </p>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search announcements..."
            className="w-full pl-9 pr-4 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-1">
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                isActive
                  ? "bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/40"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Announcements List Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-36 rounded-2xl bg-slate-100 dark:bg-slate-800/40 animate-pulse border border-slate-200/50 dark:border-slate-800/50"
            />
          ))}
        </div>
      ) : announcements.length === 0 ? (
        <div className="py-16 text-center bg-slate-50/50 dark:bg-slate-900/30 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <Megaphone className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Announcements</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            You are all caught up! No announcements found for this section.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {announcements.map((item) => (
            <div
              key={item.id}
              onClick={() => handleCardClick(item)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer group hover:shadow-lg ${
                !item.is_read
                  ? "bg-indigo-500/5 dark:bg-indigo-500/10 border-indigo-500/30"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  {/* Priority indicator */}
                  {item.priority === "urgent" ? (
                    <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 animate-bounce" />
                      <span>URGENT</span>
                    </span>
                  ) : item.priority === "important" ? (
                    <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      <span>IMPORTANT</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      Normal
                    </span>
                  )}

                  {item.is_pinned && (
                    <span className="p-1 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <Pin className="w-3 h-3 fill-current" />
                    </span>
                  )}
                </div>

                {/* Read / Unread Status Dot */}
                {!item.is_read ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 shadow-xs shadow-indigo-600/50 animate-pulse" title="Unread" />
                ) : (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Read</span>
                  </span>
                )}
              </div>

              {/* Title */}
              <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                {item.title}
              </h3>

              {/* Short Preview */}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                {stripHtml(item.content)}
              </p>

              {/* Footer */}
              <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/60 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{item.published_at ? new Date(item.published_at).toLocaleDateString() : ""}</span>
                </span>

                {item.attachments && item.attachments.length > 0 && (
                  <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
                    <Paperclip className="w-3 h-3" />
                    <span>{item.attachments.length} Attachment(s)</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      <UserAnnouncementDetailModal
        item={selectedAnnouncement}
        onClose={() => setSelectedAnnouncement(null)}
        onStateUpdate={loadAnnouncements}
      />
    </div>
  );
}

function stripHtml(html: string): string {
  if (!html) return "";
  return html.replace(/<[^>]*>?/gm, "").trim();
}
