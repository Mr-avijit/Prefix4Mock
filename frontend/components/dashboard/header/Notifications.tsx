"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Bell,
  Check,
  ShieldCheck,
  RefreshCw,
  Settings,
  BookOpen,
  GraduationCap,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { AnnouncementNotificationItem } from "@/types/announcements";
import {
  getUserNotificationInbox,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "@/lib/actions/announcements";
import AnnouncementNotificationPreferencesModal from "@/components/announcements/AnnouncementNotificationPreferencesModal";
import toast from "react-hot-toast";
import { useRouter, usePathname } from "next/navigation";

export default function Notifications() {
  const [isOpen, setIsOpen] = useState(false);
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const [notifications, setNotifications] = useState<AnnouncementNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  // Load real notifications from backend
  const loadNotifications = useCallback(async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const data = await getUserNotificationInbox(1, 15);
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Click outside listener & keyboard Escape listener
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      toast.success("All notifications marked as read");
    } catch {
      toast.error("Failed to mark all as read");
    }
  };

  const handleNotificationClick = async (notif: AnnouncementNotificationItem) => {
    if (!notif.is_read) {
      // Optimistic update
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      markNotificationAsRead(notif.id).catch(() => {});
    }

    setIsOpen(false);
    if (notif.url) {
      router.push(notif.url);
    } else {
      let announcementsRoute = "/student/announcements";
      if (pathname?.startsWith("/aspirant")) {
        announcementsRoute = "/aspirant/announcements";
      } else if (pathname?.startsWith("/expert")) {
        announcementsRoute = "/expert/announcements";
      } else if (pathname?.startsWith("/admin")) {
        announcementsRoute = "/admin/announcements";
      }
      router.push(announcementsRoute);
    }
  };

  const getCategoryIcon = (category?: string) => {
    switch (category) {
      case "academic":
        return <BookOpen className="w-4 h-4 text-emerald-500" />;
      case "exam_syllabus":
      case "exam_strategy":
        return <GraduationCap className="w-4 h-4 text-rose-500" />;
      case "system":
      case "maintenance":
        return <ShieldCheck className="w-4 h-4 text-blue-500" />;
      case "feature":
      case "learning_resources":
        return <Sparkles className="w-4 h-4 text-purple-500" />;
      default:
        return <Bell className="w-4 h-4 text-indigo-500" />;
    }
  };

  const formatTimestamp = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - d.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;
      return d.toLocaleDateString();
    } catch {
      return "Recently";
    }
  };

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        <motion.button
          type="button"
          onClick={() => {
            setIsOpen(!isOpen);
            if (!isOpen) loadNotifications();
          }}
          whileHover={{ rotate: [0, -8, 8, -4, 0] }}
          transition={{ duration: 0.35, ease: "easeInOut" }}
          className="relative w-9 h-9 flex items-center justify-center rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-900/90 border border-border/60 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer shadow-sm"
          aria-label="Toggle notifications dropdown"
          aria-expanded={isOpen}
          aria-haspopup="true"
        >
          <Bell className="w-4.5 h-4.5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-600 dark:bg-indigo-500"></span>
            </span>
          )}
        </motion.button>

        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              role="region"
              aria-label="Notifications popover"
              className="fixed top-[72px] left-1/2 -translate-x-1/2 w-[calc(100vw-2rem)] max-w-sm sm:absolute sm:top-auto sm:left-auto sm:right-0 sm:translate-x-0 sm:w-84 mt-2.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800/85 shadow-2xl p-1.5 z-50 backdrop-blur-2xl"
            >
              {/* Header */}
              <div className="px-3.5 py-2.5 border-b border-border/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                      {unreadCount}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={loadNotifications}
                    disabled={isLoading}
                    className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                    title="Refresh notifications"
                    aria-label="Refresh notifications"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                  </button>

                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      title="Mark all as read"
                      aria-label="Mark all as read"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      setIsPreferencesOpen(true);
                    }}
                    className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Notification preferences"
                    aria-label="Open notification preferences"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* List */}
              <div className="max-h-72 overflow-y-auto no-scrollbar py-1">
                {isLoading && notifications.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                    Loading notifications...
                  </div>
                ) : isError ? (
                  <div className="py-8 text-center px-4">
                    <p className="text-xs text-rose-500 font-semibold mb-2">Failed to load</p>
                    <button
                      type="button"
                      onClick={loadNotifications}
                      className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold underline"
                    >
                      Try again
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 select-none">
                    <Bell className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2 opacity-50" />
                    All caught up! No notifications.
                  </div>
                ) : (
                  <div className="divide-y divide-border/30" role="list">
                    {notifications.map((notif) => (
                      <div
                        key={notif.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Notification: ${notif.title}`}
                        onClick={() => handleNotificationClick(notif)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleNotificationClick(notif);
                          }
                        }}
                        className={`p-3 text-left transition-colors cursor-pointer flex gap-3 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${
                          notif.is_read
                            ? "bg-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-50/50 dark:hover:bg-slate-800/40"
                            : "bg-indigo-50/40 dark:bg-indigo-950/20 text-slate-900 dark:text-slate-100 hover:bg-indigo-50/70"
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">{getCategoryIcon(notif.category)}</div>
                        <div className="flex-1 space-y-0.5 overflow-hidden">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold leading-normal truncate">{notif.title}</span>
                            {!notif.is_read && (
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2">
                            {notif.message}
                          </div>
                          <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                            {formatTimestamp(notif.created_at)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Preferences Modal */}
      <AnnouncementNotificationPreferencesModal
        isOpen={isPreferencesOpen}
        onClose={() => setIsPreferencesOpen(false)}
      />
    </>
  );
}
