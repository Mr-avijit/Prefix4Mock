"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Search,
  Megaphone,
  Pin,
  AlertTriangle,
  AlertCircle,
  Paperclip,
  Clock,
  CheckCircle2,
  Bookmark,
  MessageSquare,
  ThumbsUp,
  Sparkles,
  Layers,
  Wrench,
  BookOpen,
  GraduationCap,
  Users,
  ShieldCheck,
  Award,
  Briefcase,
} from "lucide-react";
import { AnnouncementItem, AnnouncementCategory } from "@/types/announcements";
import {
  getUserAnnouncements,
  markAnnouncementAsRead,
  toggleAnnouncementBookmark,
  trackAnnouncementEngagement,
} from "@/lib/actions/announcements";
import UserAnnouncementDetailModal from "./UserAnnouncementDetailModal";
import toast from "react-hot-toast";

interface UserAnnouncementCenterProps {
  role: "student" | "aspirant" | "expert";
}

const CATEGORY_FILTERS: { id: string; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "all", label: "All Categories", icon: Layers },
  { id: "system", label: "System", icon: ShieldCheck },
  { id: "feature", label: "New Features", icon: Sparkles },
  { id: "update", label: "Updates", icon: Layers },
  { id: "maintenance", label: "Maintenance", icon: Wrench },
  { id: "academic", label: "Academic", icon: BookOpen },
  { id: "exam", label: "Exams", icon: GraduationCap },
  { id: "expert", label: "Expert Notices", icon: Award },
  { id: "community", label: "Community", icon: Users },
  { id: "urgent", label: "Urgent Alerts", icon: AlertTriangle },
];

export default function UserAnnouncementCenter({ role }: UserAnnouncementCenterProps) {
  const [activeTab, setActiveTab] = useState<"all" | "unread" | "important" | "pinned" | "bookmarks">("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);

  const loadAnnouncements = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await getUserAnnouncements({
        tab: activeTab,
        category: selectedCategory !== "all" ? selectedCategory : undefined,
        search: searchQuery,
      });
      setAnnouncements(result.announcements || []);
    } catch {
      toast.error("Unable to load announcements.");
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, selectedCategory, searchQuery]);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const handleCardClick = async (item: AnnouncementItem) => {
    setSelectedAnnouncement(item);
    trackAnnouncementEngagement(item.id, "open").catch(() => {});
    if (!item.is_read) {
      await markAnnouncementAsRead(item.id);
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, is_read: true } : a))
      );
    }
  };

  const handleBookmarkToggle = async (e: React.MouseEvent, item: AnnouncementItem) => {
    e.stopPropagation();
    const nextState = !item.is_bookmarked;
    // Optimistic update
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, is_bookmarked: nextState } : a))
    );

    try {
      await toggleAnnouncementBookmark(item.id);
      toast.success(nextState ? "Saved to bookmarks" : "Removed from bookmarks");
      if (activeTab === "bookmarks" && !nextState) {
        setAnnouncements((prev) => prev.filter((a) => a.id !== item.id));
      }
    } catch {
      // Revert on error
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, is_bookmarked: !nextState } : a))
      );
      toast.error("Failed to update bookmark.");
    }
  };

  const tabs: { id: "all" | "unread" | "important" | "pinned" | "bookmarks"; label: string; icon?: React.ComponentType<{ className?: string }> }[] = [
    { id: "all", label: "All Feed" },
    { id: "unread", label: "Unread" },
    { id: "important", label: "Important" },
    { id: "pinned", label: "Pinned" },
    { id: "bookmarks", label: "Saved Notices", icon: Bookmark },
  ];

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case "system":
        return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
      case "feature":
        return "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
      case "update":
        return "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20";
      case "maintenance":
        return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
      case "academic":
        return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
      case "exam":
        return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
      case "expert":
        return "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20";
      case "urgent":
        return "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30";
      default:
        return "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700";
    }
  };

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
              {role === "expert" ? "Platform Announcements" : "Announcement Center"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Official platform updates, exam schedules, academic notifications, and important alerts
            </p>
          </div>
        </div>

        {/* Search & Actions */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          {(role === "student" || role === "aspirant") && (
            <Link
              href={`/${role}/opportunities`}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all shrink-0"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Opportunities Hub</span>
            </Link>
          )}

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search announcements..."
              aria-label="Search announcements"
              className="w-full pl-9 pr-4 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
            />
          </div>
        </div>
      </div>

      {/* Main Tabs */}
      <div
        role="tablist"
        aria-label="Announcement Feed Views"
        className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-1 overflow-x-auto no-scrollbar"
      >
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${isActive
                  ? "bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/40"
                }`}
            >
              {Icon && <Icon className="w-3.5 h-3.5" />}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Category Filter Pills */}
      <div
        role="group"
        aria-label="Filter by category"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-0.5"
      >
        {CATEGORY_FILTERS.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          const Icon = cat.icon;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedCategory(cat.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${isSelected
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent shadow-xs"
                  : "bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                }`}
            >
              <Icon className="w-3 h-3" />
              <span>{cat.label}</span>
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
              className="h-44 rounded-2xl bg-slate-100 dark:bg-slate-800/40 animate-pulse border border-slate-200/50 dark:border-slate-800/50"
            />
          ))}
        </div>
      ) : announcements.length === 0 ? (
        <div className="py-16 text-center bg-slate-50/50 dark:bg-slate-900/30 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <Megaphone className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Announcements Found</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {activeTab === "bookmarks"
              ? "You haven't bookmarked any announcements yet."
              : "You are all caught up! No announcements match the current filters."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {announcements.map((item) => (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              aria-label={`Announcement: ${item.title}`}
              onClick={() => handleCardClick(item)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleCardClick(item);
                }
              }}
              className={`relative p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer group hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 flex flex-col justify-between ${!item.is_read
                  ? "bg-indigo-500/5 dark:bg-indigo-500/10 border-indigo-500/30 shadow-xs"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
            >
              <div>
                {/* Top Row: Category, Priority, Pin & Bookmark */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center flex-wrap gap-1.5">
                    {/* Category pill */}
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-md border uppercase tracking-wide ${getCategoryBadge(
                        item.type
                      )}`}
                    >
                      {item.type}
                    </span>

                    {/* Priority badge */}
                    {item.priority === "urgent" ? (
                      <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 motion-safe:animate-bounce" />
                        <span>URGENT</span>
                      </span>
                    ) : item.priority === "important" ? (
                      <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>IMPORTANT</span>
                      </span>
                    ) : null}

                    {/* Pinned badge */}
                    {item.is_pinned && (
                      <span className="p-1 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400" title="Pinned Announcement">
                        <Pin className="w-3 h-3 fill-current" />
                      </span>
                    )}

                    {/* Author tag */}
                    {item.author_role === "expert" && (
                      <span className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                        Expert Contributor
                      </span>
                    )}
                  </div>

                  {/* Actions: Bookmark & Read Dot */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={item.is_bookmarked ? "Remove Bookmark" : "Save Bookmark"}
                      onClick={(e) => handleBookmarkToggle(e, item)}
                      className={`p-1.5 rounded-lg border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${item.is_bookmarked
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                          : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      title={item.is_bookmarked ? "Remove Bookmark" : "Save Bookmark"}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${item.is_bookmarked ? "fill-current" : ""}`} />
                    </button>

                    {!item.is_read ? (
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-indigo-600 shadow-xs shadow-indigo-600/50 motion-safe:animate-pulse inline-block"
                        title="Unread Announcement"
                        aria-label="Unread"
                      >
                        <span className="sr-only">Unread</span>
                      </span>
                    ) : (
                      <span
                        className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5"
                        title="Read"
                        aria-label="Read"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span className="sr-only">Read</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Title */}
                <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                  {item.title}
                </h3>

                {/* Short Preview */}
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                  {stripHtml(item.content)}
                </p>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-100 dark:border-slate-800/60 text-[11px] text-slate-400">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {item.published_at ? (
                      <time dateTime={item.published_at}>
                        {new Date(item.published_at).toLocaleDateString()}
                      </time>
                    ) : null}
                  </span>

                  {item.creator_name && (
                    <span className="hidden sm:inline-block truncate max-w-[120px]">
                      by {item.creator_name}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {/* Reaction Summary */}
                  {item.reactions_enabled !== false && (item.reaction_summary?.total || 0) > 0 && (
                    <span className="flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                      <ThumbsUp className="w-3 h-3 text-indigo-500" />
                      <span>{item.reaction_summary?.total}</span>
                    </span>
                  )}

                  {/* Comment Count */}
                  {item.comments_enabled !== false && (item.comments_count || 0) > 0 && (
                    <span className="flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                      <MessageSquare className="w-3 h-3 text-cyan-500" />
                      <span>{item.comments_count}</span>
                    </span>
                  )}

                  {/* Attachment indicator */}
                  {item.attachments && item.attachments.length > 0 && (
                    <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
                      <Paperclip className="w-3 h-3" />
                      <span>{item.attachments.length}</span>
                    </span>
                  )}
                </div>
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
