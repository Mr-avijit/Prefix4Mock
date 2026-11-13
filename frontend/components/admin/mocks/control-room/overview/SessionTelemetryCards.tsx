'use client';

import React from 'react';
import {
  Users,
  UserCheck,
  Radio,
  CheckCircle2,
  WifiOff,
  Clock,
  AlertTriangle,
  Send,
  TrendingUp,
  TrendingDown,
  AlertCircle,
} from 'lucide-react';
import AnimatedNumber from '@/components/admin/mocks/analytics/AnimatedNumber';
import { ControlRoomStats, ControlRoomSystemHealth } from '@/types/mock';

interface SessionTelemetryCardsProps {
  stats: ControlRoomStats | null;
  systemHealth: ControlRoomSystemHealth | null;
  sessionType?: string;
  loading?: boolean;
  error?: string | null;
}

export default function SessionTelemetryCards({
  stats,
  systemHealth,
  sessionType = 'mock',
  loading = false,
  error = null,
}: SessionTelemetryCardsProps) {
  const isUnavailable = !stats || Boolean(error);
  const isQuiz = sessionType === 'quiz';

  // Derive top-right operational pill strictly from real verified health probes
  const overallHealth = systemHealth?.overallStatus ?? 'UNKNOWN';
  const healthBadge =
    overallHealth === 'OPERATIONAL'
      ? {
          label: 'All Systems Operational',
          classes: 'bg-[#092926] text-emerald-400 border-emerald-500/35',
          dot: 'bg-emerald-400 animate-pulse',
        }
      : overallHealth === 'DEGRADED'
      ? {
          label: 'Telemetry Degraded',
          classes: 'bg-rose-950/60 text-rose-300 border-rose-500/35',
          dot: 'bg-rose-400',
        }
      : overallHealth === 'PARTIAL'
      ? {
          label: 'Partial Telemetry (Checks Unverified)',
          classes: 'bg-amber-950/50 text-amber-300 border-amber-500/35',
          dot: 'bg-amber-400',
        }
      : {
          label: 'Health Unverified',
          classes: 'bg-slate-800/80 text-slate-300 border-slate-600/40',
          dot: 'bg-slate-400',
        };

  const renderTrendBadge = (pctStr?: string, negativeTone = false, forceNeutral = false) => {
    if (isUnavailable || !pctStr) return null;
    const num = Number(pctStr);
    if (!Number.isFinite(num)) return null;

    if (forceNeutral) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold font-mono text-amber-400">
          <TrendingUp className="w-3 h-3" />
          {pctStr}%
        </span>
      );
    }

    if (negativeTone) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold font-mono text-rose-400">
          <TrendingDown className="w-3 h-3" />
          {pctStr}%
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold font-mono text-emerald-400">
        <TrendingUp className="w-3 h-3" />
        {pctStr}%
      </span>
    );
  };

  const cards = [
    {
      key: 'registered',
      label: 'Registered',
      value: stats?.totalRegistered ?? 0,
      pct: null as React.ReactNode,
      description: 'Total eligible candidates',
      icon: Users,
      iconBox: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
      valueColor: 'text-white',
      cardSurface: 'from-[#0E1832] to-[#0A1020] border-blue-500/20',
    },
    {
      key: 'joined',
      label: 'Joined',
      value: stats?.totalJoined ?? 0,
      pct: renderTrendBadge(stats?.joinedPct),
      description: 'Entered the session',
      icon: UserCheck,
      iconBox: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20',
      valueColor: 'text-white',
      cardSurface: 'from-[#0D1E34] to-[#0A1020] border-cyan-500/20',
    },
    {
      key: 'active',
      label: 'Active',
      value: stats?.active ?? 0,
      pct: renderTrendBadge(stats?.activePct),
      description: isQuiz ? 'Currently taking the quiz' : 'Currently taking the mock',
      icon: Radio,
      iconBox: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
      valueColor: 'text-white',
      cardSurface: 'from-[#092425] to-[#0A1020] border-emerald-500/25',
    },
    {
      key: 'completed',
      label: 'Completed',
      value: stats?.completed ?? 0,
      pct: renderTrendBadge(stats?.completedPct),
      description: 'Submitted answers',
      icon: CheckCircle2,
      iconBox: 'bg-purple-500/15 text-purple-400 border-purple-500/25',
      valueColor: 'text-white',
      cardSurface: 'from-[#171330] to-[#0A1020] border-purple-500/20',
    },
    {
      key: 'disconnected',
      label: 'Disconnected',
      value: stats?.disconnected ?? 0,
      pct: renderTrendBadge(stats?.disconnectedPct, true),
      description: 'Connection lost',
      icon: WifiOff,
      iconBox: 'bg-rose-500/15 text-rose-400 border-rose-500/25',
      valueColor: 'text-white',
      cardSurface: 'from-[#23101B] to-[#0A1020] border-rose-500/20',
    },
    {
      key: 'notStarted',
      label: 'Not Started',
      value: stats?.notStarted ?? 0,
      pct:
        !isUnavailable && stats && stats.totalRegistered > 0
          ? renderTrendBadge(
              ((stats.notStarted / stats.totalRegistered) * 100).toFixed(1),
              true
            )
          : null,
      description: 'Yet to join the session',
      icon: Clock,
      iconBox: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
      valueColor: 'text-white',
      cardSurface: 'from-[#1F1714] to-[#0A1020] border-amber-500/20',
    },
    {
      key: 'attention',
      label: 'Attention',
      value: stats?.attention ?? 0,
      pct: renderTrendBadge(stats?.attentionPct, false, true),
      description: 'Needs your review',
      icon: AlertTriangle,
      iconBox: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/25',
      valueColor: 'text-white',
      cardSurface: 'from-[#1E1A12] to-[#0A1020] border-yellow-500/20',
    },
    {
      key: 'submitted',
      label: 'Submitted',
      value: stats?.submitted ?? 0,
      pct: renderTrendBadge(stats?.submittedPct),
      description: 'Answer submission',
      icon: Send,
      iconBox: 'bg-sky-500/15 text-sky-400 border-sky-500/25',
      valueColor: 'text-white',
      cardSurface: 'from-[#0D1A32] to-[#0A1020] border-sky-500/20',
    },
  ];

  return (
    <section className="space-y-2.5" aria-label="Session Live Telemetry">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-slate-300">
          Session Live Telemetry
        </h2>

        <div className="flex items-center gap-2">
          {error && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-950/60 text-rose-300 border border-rose-500/35">
              <AlertCircle className="w-3 h-3" />
              Telemetry refresh unavailable
            </span>
          )}
          <span
            data-testid="telemetry-health-pill"
            className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-semibold border ${healthBadge.classes}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${healthBadge.dot}`} />
            <span>{healthBadge.label}</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.key}
              data-testid={`cr-kpi-${card.key}`}
              className={`rounded-xl bg-gradient-to-b ${card.cardSurface} border p-3 flex flex-col justify-between gap-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.28)] transition-colors hover:border-white/[0.16]`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-medium text-slate-300 truncate">
                  {card.label}
                </span>
                <span
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${card.iconBox}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="flex items-baseline gap-1.5 min-h-[30px]">
                {loading && !stats ? (
                  <span className="h-7 w-10 rounded bg-white/[0.08] animate-pulse inline-block" />
                ) : isUnavailable ? (
                  <span className="text-2xl font-bold text-slate-500 font-mono">--</span>
                ) : (
                  <>
                    <span className={`text-2xl font-bold tracking-tight font-sans tabular-nums ${card.valueColor}`}>
                      <AnimatedNumber value={card.value} />
                    </span>
                    {card.pct}
                  </>
                )}
              </div>

              <p className="text-[10px] text-slate-400 leading-tight truncate">
                {card.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
