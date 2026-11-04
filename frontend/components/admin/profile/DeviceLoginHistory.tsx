"use client";

import React from "react";
import { Laptop, Smartphone, ShieldCheck, Monitor, Clock, Globe } from "lucide-react";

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
  status: string;
}

interface DeviceLoginHistoryProps {
  sessions: SessionRecord[];
  isLoading: boolean;
  onRevokeSession?: (sessionId: string) => Promise<void>;
  onLogoutOtherDevices?: () => Promise<void>;
}

export default function DeviceLoginHistory({
  sessions,
  isLoading,
  onRevokeSession,
  onLogoutOtherDevices,
}: DeviceLoginHistoryProps) {
  const [revokingId, setRevokingId] = React.useState<string | null>(null);
  const [isRevokingOthers, setIsRevokingOthers] = React.useState(false);

  const otherSessionsCount = sessions.filter((s) => !s.is_current).length;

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
    if (!window.confirm("Are you sure you want to log out of all other devices?")) return;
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
      return d.toLocaleString("en-US", {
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

  const getDeviceIcon = (device: string) => {
    if (device.toLowerCase().includes("android") || device.toLowerCase().includes("iphone")) {
      return <Smartphone size={18} className="text-indigo-500 dark:text-indigo-400" />;
    }
    if (device.toLowerCase().includes("mac") || device.toLowerCase().includes("windows") || device.toLowerCase().includes("pc")) {
      return <Laptop size={18} className="text-indigo-500 dark:text-indigo-400" />;
    }
    return <Monitor size={18} className="text-indigo-500 dark:text-indigo-400" />;
  };

  return (
    <div className="rounded-2xl bg-white/70 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-md backdrop-blur-xl p-6 sm:p-7 lg:p-8 transition-all h-fit">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/60 dark:border-slate-800/60">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <ShieldCheck size={18} className="text-indigo-500" />
            <span>Device & Login History</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Active and historical sessions logged for your account.
          </p>
        </div>
        {otherSessionsCount > 0 && onLogoutOtherDevices && (
          <button
            type="button"
            onClick={handleLogoutOthers}
            disabled={isRevokingOthers}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-all cursor-pointer self-start sm:self-auto disabled:opacity-50"
          >
            {isRevokingOthers ? "Revoking..." : "Log Out All Other Devices"}
          </button>
        )}
      </div>

      <div className="pt-6">
        {isLoading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/50" />
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/50" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 px-4 text-center rounded-xl bg-slate-50/50 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800">
            <div className="p-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 mb-3">
              <Clock size={24} />
            </div>
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No login activity recorded yet
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              Login history will appear here when session activity is recorded on your account.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sessions.map((session) => (
              <div
                key={session.id}
                className={`relative p-4 sm:p-5 rounded-xl border transition-all ${
                  session.is_current
                    ? "bg-indigo-500/5 dark:bg-indigo-500/10 border-indigo-500/30 dark:border-indigo-500/30 shadow-md"
                    : "bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/50 dark:border-slate-800/50 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200/50 dark:border-slate-700/50 shrink-0">
                      {getDeviceIcon(session.device)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {session.device}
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

                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-1">
                        {session.browser} • {session.os}
                      </p>

                      <div className="flex items-center gap-3 text-[11px] text-slate-400 dark:text-slate-500 mt-3 font-medium">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} />
                          {session.is_current ? "Current Session" : formatDate(session.last_seen_at)}
                        </span>
                        {session.ip_address && (
                          <span className="inline-flex items-center gap-1">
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
      </div>
    </div>
  );
}
