"use client";

import React, { useState } from "react";
import {
  Laptop,
  Smartphone,
  ShieldCheck,
  Monitor,
  Clock,
  Globe,
  RefreshCw,
  AlertCircle,
  History,
  CheckCircle2,
  LogOut,
  ShieldAlert,
} from "lucide-react";

export interface SessionRecord {
  id: string;
  device: string;
  browser: string;
  os: string;
  ip_address: string;
  created_at: string;
  last_seen_at: string;
  is_current: boolean;
  is_last_used?: boolean;
  status: "ACTIVE" | "EXPIRED" | "REVOKED" | string;
  is_revoked?: boolean;
  revoked_at?: string | null;
  revocation_reason?: string | null;
  [key: string]: any;
}

export interface DeviceLoginHistoryViewProps {
  sessions: SessionRecord[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onRevokeSession?: (sessionId: string) => Promise<void>;
  onLogoutOtherDevices?: () => Promise<void>;
  mode?: "all" | "devices" | "history";
  title?: string;
  description?: string;
  className?: string;
}

export default function DeviceLoginHistoryView({
  sessions,
  isLoading,
  error,
  onRetry,
  onRevokeSession,
  onLogoutOtherDevices,
  mode = "all",
  title,
  description,
  className = "",
}: DeviceLoginHistoryViewProps) {
  const [activeTab, setActiveTab] = useState<"devices" | "history">(
    mode === "history" ? "history" : "devices"
  );
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [isRevokingOthers, setIsRevokingOthers] = useState(false);

  // Filter active devices
  const activeSessions = sessions.filter(
    (s) => s.status === "ACTIVE" && !s.is_revoked && !s.revoked_at
  );
  const otherSessionsCount = activeSessions.filter((s) => !s.is_current).length;

  const handleRevoke = async (id: string) => {
    if (!onRevokeSession) return;
    setRevokingId(id);
    try {
      await onRevokeSession(id);
    } finally {
      setRevokingId(null);
    }
  };

  const handleLogoutOthers = async () => {
    if (!onLogoutOtherDevices) return;
    if (!window.confirm("Are you sure you want to log out of all other devices?")) {
      return;
    }
    setIsRevokingOthers(true);
    try {
      await onLogoutOtherDevices();
    } finally {
      setIsRevokingOthers(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "Recent activity";
    try {
      const d = new Date(dateStr);
      return d.toLocaleString("en-IN", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  const getDeviceIcon = (deviceStr: string = "") => {
    const lower = deviceStr.toLowerCase();
    if (lower.includes("android") || lower.includes("iphone") || lower.includes("phone")) {
      return <Smartphone size={18} className="text-indigo-500 dark:text-indigo-400" />;
    }
    if (lower.includes("mac") || lower.includes("windows") || lower.includes("pc") || lower.includes("laptop")) {
      return <Laptop size={18} className="text-indigo-500 dark:text-indigo-400" />;
    }
    return <Monitor size={18} className="text-indigo-500 dark:text-indigo-400" />;
  };

  const defaultTitle =
    activeTab === "devices" ? "Device Manager" : "Login History";
  const defaultDesc =
    activeTab === "devices"
      ? "Active sessions and registered browsers connected to your account."
      : "Chronological audit log of all logins and authentication events.";

  return (
    <div
      className={`rounded-2xl bg-white/70 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-md backdrop-blur-xl p-6 sm:p-7 transition-all h-fit ${className}`}
    >
      {/* Header & Subtitle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/60 dark:border-slate-800/60">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <ShieldCheck size={18} className="text-indigo-500" />
            <span>{title || defaultTitle}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {description || defaultDesc}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          {mode === "all" && (
            <div className="flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab("devices")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  activeTab === "devices"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Active Devices ({activeSessions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  activeTab === "history"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Login History ({sessions.length})
              </button>
            </div>
          )}

          {activeTab === "devices" && otherSessionsCount > 0 && onLogoutOtherDevices && (
            <button
              type="button"
              onClick={handleLogoutOthers}
              disabled={isRevokingOthers}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-all cursor-pointer self-start sm:self-auto disabled:opacity-50 flex items-center gap-1.5"
            >
              <LogOut size={13} />
              <span>{isRevokingOthers ? "Revoking..." : "Log Out All Other Devices"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="pt-6">
        {/* 1. Loading State */}
        {isLoading && (
          <div className="space-y-4 animate-pulse">
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/50" />
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/50" />
          </div>
        )}

        {/* 2. Error State */}
        {!isLoading && error && (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40">
            <AlertCircle size={28} className="text-rose-500 mb-2" />
            <h4 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
              Failed to load session records
            </h4>
            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 max-w-sm">
              {error}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 px-4 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {/* 3. Empty State (Active Devices) */}
        {!isLoading && !error && activeTab === "devices" && activeSessions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-10 px-4 text-center rounded-xl bg-slate-50/50 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800">
            <div className="p-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 mb-3">
              <Laptop size={24} />
            </div>
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No active devices registered
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              Active sessions will appear here when you sign in from supported browsers.
            </p>
          </div>
        )}

        {/* 4. Empty State (Login History) */}
        {!isLoading && !error && activeTab === "history" && sessions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-10 px-4 text-center rounded-xl bg-slate-50/50 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800">
            <div className="p-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 mb-3">
              <History size={24} />
            </div>
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No login history recorded yet
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              Historical logins will be chronologically preserved and displayed here.
            </p>
          </div>
        )}

        {/* 5. Data State: Active Devices Grid */}
        {!isLoading && !error && activeTab === "devices" && activeSessions.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeSessions.map((session) => (
              <div
                key={session.id}
                className={`relative p-4 sm:p-5 rounded-xl border transition-all ${
                  session.is_current
                    ? "bg-indigo-500/5 dark:bg-indigo-500/10 border-indigo-500/30 dark:border-indigo-500/30 shadow-md"
                    : "bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/50 dark:border-slate-800/50 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200/50 dark:border-slate-700/50 shrink-0">
                      {getDeviceIcon(session.device || session.device_label || session.device_os)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {session.device || session.device_label || "Desktop Device"}
                        </h4>
                        {session.is_current ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400 border border-emerald-500/20 shadow-sm shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                            THIS DEVICE
                          </span>
                        ) : session.is_last_used ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:bg-blue-400/10 dark:text-blue-400 border border-blue-500/20 shadow-sm shrink-0">
                            <Clock size={11} className="text-blue-500" />
                            LAST USED
                          </span>
                        ) : null}
                      </div>

                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-1 truncate">
                        {session.browser || session.browser_name || "Web Browser"} •{" "}
                        {session.os || session.device_os || "Operating System"}
                      </p>

                      <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap text-[11px] text-slate-400 dark:text-slate-500 mt-3 font-medium">
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <Clock size={12} />
                          {session.is_current ? "Active Now" : `Last seen: ${formatDate(session.last_seen_at || session.last_active_at)}`}
                        </span>
                        {session.ip_address && (
                          <span className="inline-flex items-center gap-1 break-all">
                            <Globe size={12} />
                            IP: {session.ip_address}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {!session.is_current && onRevokeSession && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(session.id)}
                      disabled={revokingId === session.id}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 border border-rose-500/20 transition-all shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {revokingId === session.id ? "Revoking..." : "Revoke"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 6. Data State: Login History List */}
        {!isLoading && !error && activeTab === "history" && sessions.length > 0 && (
          <div className="space-y-3">
            {sessions.map((session) => {
              const isRevoked = Boolean(session.is_revoked || session.status === "REVOKED");
              const isExpired = session.status === "EXPIRED";
              const isCurrent = Boolean(session.is_current);

              return (
                <div
                  key={session.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800/60 transition-all"
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 text-slate-500 shrink-0 mt-0.5 sm:mt-0">
                      {getDeviceIcon(session.device || session.device_label || session.device_os)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {session.device || session.device_label || "Desktop Device"} · {session.browser || session.browser_name || "Browser"}
                        </span>
                        <span className="text-xs text-slate-400">
                          ({session.os || session.device_os || "Unknown OS"})
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex-wrap">
                        <span className="flex items-center gap-1">
                          <Clock size={11} />
                          Logged in: {formatDate(session.created_at || session.createdAt)}
                        </span>
                        {session.ip_address && (
                          <span className="flex items-center gap-1">
                            <Globe size={11} />
                            IP: {session.ip_address}
                          </span>
                        )}
                        {session.revoked_at && (
                          <span className="text-slate-400">
                            Logged out: {formatDate(session.revoked_at)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Status Indicator */}
                  <div className="self-start sm:self-auto shrink-0">
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        CURRENT SESSION
                      </span>
                    ) : isRevoked ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        LOGGED OUT
                      </span>
                    ) : isExpired ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700">
                        EXPIRED
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                        ACTIVE
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

