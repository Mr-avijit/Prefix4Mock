"use client";

import React, { useState, useRef, useEffect } from "react";
import { Bell, Check, Trash2, ShieldCheck, Calendar, RefreshCw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  read: boolean;
  type: "system" | "mock" | "schedule";
}

export default function Notifications() {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Seed mock notifications
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: "1",
      title: "Welcome to Prefix4Mock",
      description: "Your registration is complete. Welcome to the smart exam prep portal!",
      time: "2 hours ago",
      read: false,
      type: "system",
    },
    {
      id: "2",
      title: "WBCS Live Mock Scheduled",
      description: "Expert Avijit scheduled WBCS prelims mock test for next Sunday.",
      time: "1 day ago",
      read: false,
      type: "schedule",
    },
    {
      id: "3",
      title: "New Questions Added",
      description: "15 new History chapter questions have been added to the Q-Bank.",
      time: "2 days ago",
      read: true,
      type: "mock",
    },
  ]);

  // Click outside listener
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = () => {
    setNotifications(notifications.map((n) => ({ ...n, read: true })));
    toast.success("All notifications marked as read");
  };

  const handleClearAll = () => {
    setNotifications([]);
    toast.success("Cleared all notifications");
  };

  const toggleRead = (id: string) => {
    setNotifications(
      notifications.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
    );
  };

  const refreshNotifications = () => {
    setIsLoading(true);
    setIsError(false);
    setTimeout(() => {
      setIsLoading(false);
      toast.success("Notifications updated");
    }, 800);
  };

  const getIcon = (type: string) => {
    switch (type) {
      case "system":
        return <ShieldCheck className="w-4 h-4 text-emerald-500" />;
      case "schedule":
        return <Calendar className="w-4 h-4 text-indigo-500" />;
      default:
        return <Bell className="w-4 h-4 text-amber-500" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <motion.button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ rotate: [0, -8, 8, -4, 0] }}
        transition={{ duration: 0.35, ease: "easeInOut" }}
        className="relative w-9 h-9 flex items-center justify-center rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-900/90 border border-border/60 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer shadow-sm"
        aria-label="Toggle notifications dropdown"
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
            className="fixed top-[72px] left-1/2 -translate-x-1/2 w-[calc(100vw-2rem)] max-w-sm sm:absolute sm:top-auto sm:left-auto sm:right-0 sm:translate-x-0 sm:w-80 mt-2.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800/85 shadow-2xl p-1.5 z-50 backdrop-blur-2xl"
          >
            {/* Header */}
            <div className="px-3 py-2 border-b border-border/60 flex items-center justify-between">
              <span className="text-xs font-bold text-text-primary">Notifications</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={refreshNotifications}
                  disabled={isLoading}
                  className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                  title="Refresh notifications"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                </button>
                {notifications.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      title="Mark all as read"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="p-1 rounded text-rose-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      title="Clear all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* List */}
            <div className="max-h-64 overflow-y-auto no-scrollbar py-1">
              {isLoading ? (
                <div className="py-8 text-center text-xs text-text-secondary">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                  Loading notifications...
                </div>
              ) : isError ? (
                <div className="py-8 text-center px-4">
                  <p className="text-xs text-rose-500 font-semibold mb-2">Failed to load</p>
                  <button
                    type="button"
                    onClick={refreshNotifications}
                    className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold underline"
                  >
                    Try again
                  </button>
                </div>
              ) : notifications.length === 0 ? (
                <div className="py-10 text-center text-xs text-text-secondary select-none">
                  <Bell className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                  All caught up!
                </div>
              ) : (
                <div className="divide-y divide-border/30">
                  {notifications.map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => toggleRead(notif.id)}
                      className={`p-3 text-left transition-colors cursor-pointer flex gap-3 ${
                        notif.read
                          ? "bg-transparent text-slate-500 dark:text-slate-400"
                          : "bg-slate-50/50 dark:bg-slate-950/20 text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">{getIcon(notif.type)}</div>
                      <div className="flex-1 space-y-0.5">
                        <div className="text-xs font-bold leading-normal truncate">{notif.title}</div>
                        <div className="text-[10px] leading-relaxed text-slate-400 dark:text-slate-500 line-clamp-2">
                          {notif.description}
                        </div>
                        <div className="text-[9px] text-slate-400 dark:text-slate-600 mt-1">
                          {notif.time}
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
  );
}
