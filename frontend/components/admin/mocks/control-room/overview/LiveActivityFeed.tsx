'use client';

import React from 'react';
import {
  UserPlus,
  CheckCircle2,
  WifiOff,
  Wifi,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Clock,
  Lock,
  Unlock,
  Flag,
  Activity,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { ControlRoomLiveLog } from '@/types/mock';

interface LiveActivityFeedProps {
  logs: ControlRoomLiveLog[];
  loading?: boolean;
  error?: string | null;
  onViewLogs: () => void;
}

function getEventVisuals(eventType: string) {
  const key = String(eventType || '').toLowerCase();
  if (key.includes('join')) {
    return {
      title: 'Candidate joined',
      icon: UserPlus,
      badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      titleColor: 'text-emerald-300',
    };
  }
  if (key.includes('submit') || key.includes('exam_ended') || key.includes('complete')) {
    return {
      title: key.includes('force')
        ? 'Force submitted'
        : key.includes('exam_ended')
        ? 'Session ended'
        : 'Answer submitted',
      icon: CheckCircle2,
      badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      titleColor: 'text-emerald-300',
    };
  }
  if (key.includes('disconnect') || key.includes('lost')) {
    return {
      title: 'Candidate disconnected',
      icon: WifiOff,
      badge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      titleColor: 'text-rose-300',
    };
  }
  if (key.includes('reconnect') || key.includes('reentry')) {
    return {
      title: 'Candidate reconnected',
      icon: Wifi,
      badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      titleColor: 'text-cyan-300',
    };
  }
  if (key.includes('broadcast')) {
    return {
      title: 'Broadcast sent',
      icon: Megaphone,
      badge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      titleColor: 'text-purple-300',
    };
  }
  if (key.includes('pause')) {
    return {
      title: 'Session paused',
      icon: PauseCircle,
      badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      titleColor: 'text-amber-300',
    };
  }
  if (key.includes('resume')) {
    return {
      title: 'Session resumed',
      icon: PlayCircle,
      badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      titleColor: 'text-emerald-300',
    };
  }
  if (key.includes('time') || key.includes('extend')) {
    return {
      title: 'Duration extended',
      icon: Clock,
      badge: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
      titleColor: 'text-blue-300',
    };
  }
  if (key.includes('unlock')) {
    return {
      title: 'Session unlocked',
      icon: Unlock,
      badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      titleColor: 'text-cyan-300',
    };
  }
  if (key.includes('lock')) {
    return {
      title: 'Session locked',
      icon: Lock,
      badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      titleColor: 'text-amber-300',
    };
  }
  if (key.includes('flag') || key.includes('incident')) {
    return {
      title: 'Attention flagged',
      icon: Flag,
      badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      titleColor: 'text-amber-300',
    };
  }

  return {
    title: eventType ? eventType.replace(/_/g, ' ') : 'Session event',
    icon: Activity,
    badge: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    titleColor: 'text-slate-200',
  };
}

export default function LiveActivityFeed({
  logs,
  loading = false,
  error = null,
  onViewLogs,
}: LiveActivityFeedProps) {
  const recentLogs = Array.isArray(logs) ? logs.slice(0, 6) : [];

  return (
    <div
      data-testid="cr-live-activity-feed"
      className="rounded-2xl bg-[#0B1222]/90 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-[0_6px_24px_rgba(0,0,0,0.3)]"
    >
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
        <h3 className="text-sm font-bold text-white tracking-tight">
          Live Activity Feed
        </h3>
        <button
          type="button"
          onClick={onViewLogs}
          className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <span>View Logs</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {loading && recentLogs.length === 0 ? (
        <div className="space-y-2.5 my-auto">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-12 rounded-xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : error && recentLogs.length === 0 ? (
        <div className="flex-1 min-h-[180px] flex flex-col items-center justify-center gap-2 text-center text-rose-300 text-xs">
          <AlertCircle className="w-5 h-5 text-rose-400" />
          <span>Unable to load activity feed</span>
        </div>
      ) : recentLogs.length === 0 ? (
        <div className="flex-1 min-h-[180px] flex flex-col items-center justify-center gap-2 text-center text-slate-400 px-3">
          <Activity className="w-5 h-5 text-slate-500" />
          <p className="text-xs font-medium text-slate-300">
            No activity events recorded yet.
          </p>
          <p className="text-[11px] text-slate-500">
            Real candidate joins, submissions, broadcasts, and control actions will appear here live.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 flex-1">
          {recentLogs.map((log, idx) => {
            const visual = getEventVisuals(log.event_type);
            const Icon = visual.icon;
            const description = log.message || 'Session event logged';
            const timeStr = log.created_at
              ? new Date(log.created_at).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: false,
                })
              : '—';

            return (
              <div
                key={log.id || idx}
                className="p-2.5 rounded-xl bg-[#090F1E]/90 border border-white/[0.05] hover:border-white/[0.1] transition-colors flex items-start gap-2.5"
              >
                <span
                  className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${visual.badge}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold truncate ${visual.titleColor}`}>
                      {visual.title}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                      {timeStr}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug line-clamp-2 mt-0.5">
                    {description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
