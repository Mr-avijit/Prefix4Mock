"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  CalendarX2,
  CheckCircle2,
  Layers,
  Percent,
  Radio,
  RotateCcw,
  Shield,
  Users,
} from "lucide-react";
import { SessionSummary } from "@/types/mock";
import AnimatedNumber from "./AnimatedNumber";

interface KPICardsGridProps {
  summary: SessionSummary | null;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  rangeLabel?: string;
  onResetToAllTime?: () => void;
  onNavigateToExpertBucket?: () => void;
}

interface KpiCardDescriptor {
  id: string;
  label: string;
  numericValue: number;
  suffix?: string;
  icon: React.ComponentType<{ className?: string }>;
  cardSurfaceClass: string;
  iconContainerClass: string;
  labelClass: string;
  footer: React.ReactNode;
}

export default function KPICardsGrid({
  summary,
  loading,
  error = null,
  onRetry,
  rangeLabel,
  onResetToAllTime,
  onNavigateToExpertBucket,
}: KPICardsGridProps) {
  const mockCount = summary?.breakdown?.mockCount ?? 0;
  const quizCount = summary?.breakdown?.quizCount ?? 0;
  const totalStartedAttempts = summary?.totalStartedAttempts ?? 0;
  const totalCompletedAttempts = summary?.totalCompletedAttempts ?? 0;
  const globalPendingApprovals = summary?.globalPendingApprovals;
  const pendingInRange = summary?.pendingApprovals ?? 0;
  const isReady = Boolean(summary) && !loading && !error;
  const isErrorState = Boolean(error) && !loading;
  const isSkeleton = loading && !summary && !error;

  const cards: KpiCardDescriptor[] = [
    {
      id: "total-sessions",
      label: "Total Sessions",
      numericValue: summary?.totalSessions ?? 0,
      icon: Layers,
      cardSurfaceClass:
        "bg-gradient-to-br from-white to-blue-50/70 border-blue-200/80 dark:from-[#0E172C] dark:via-[#0F1B36] dark:to-[#11264D] dark:border-blue-500/20",
      iconContainerClass:
        "bg-blue-100/90 text-blue-600 border-blue-200/90 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25",
      labelClass: "text-slate-600 dark:text-slate-200",
      footer: isSkeleton ? (
        <div className="h-3.5 w-24 bg-slate-200/80 dark:bg-slate-800/80 animate-pulse rounded" />
      ) : isErrorState ? (
        <span className="text-[10.5px] 2xl:text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight block">
          Data unavailable
        </span>
      ) : (
        <span className="text-[10.5px] 2xl:text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight block">
          <span className="text-blue-600 dark:text-sky-400 font-semibold tabular-nums">
            <AnimatedNumber value={mockCount} enabled={isReady} />
          </span>{" "}
          Mocks <span className="text-slate-400 dark:text-slate-500">•</span>{" "}
          <span className="text-slate-700 dark:text-slate-200 font-semibold tabular-nums">
            <AnimatedNumber value={quizCount} enabled={isReady} />
          </span>{" "}
          Quizzes
        </span>
      ),
    },
    {
      id: "scheduled",
      label: "Scheduled",
      numericValue: summary?.scheduledSessions ?? 0,
      icon: Calendar,
      cardSurfaceClass:
        "bg-gradient-to-br from-white to-purple-50/70 border-purple-200/80 dark:from-[#121329] dark:via-[#161533] dark:to-[#221647] dark:border-purple-500/20",
      iconContainerClass:
        "bg-purple-100/90 text-purple-600 border-purple-200/90 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/25",
      labelClass: "text-slate-600 dark:text-slate-200",
      footer: (
        <span className="text-[10.5px] 2xl:text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight block">
          Upcoming exam slots
        </span>
      ),
    },
    {
      id: "currently-live",
      label: "Currently Live",
      numericValue: summary?.liveSessions ?? 0,
      icon: Radio,
      cardSurfaceClass:
        "bg-gradient-to-br from-white to-emerald-50/70 border-emerald-200/80 dark:from-[#0B1C1B] dark:via-[#0B231F] dark:to-[#0A3026] dark:border-emerald-500/20",
      iconContainerClass:
        "bg-emerald-100/90 text-emerald-600 border-emerald-200/90 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/25",
      labelClass: "text-emerald-700 dark:text-emerald-300",
      footer: (
        <span className="inline-flex items-center gap-1.5 text-[10.5px] 2xl:text-[11px] font-medium text-emerald-600 dark:text-emerald-400 leading-tight">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span>Active test streams</span>
        </span>
      ),
    },
    {
      id: "completed",
      label: "Completed",
      numericValue: summary?.completedSessions ?? 0,
      icon: CheckCircle2,
      cardSurfaceClass:
        "bg-gradient-to-br from-white to-cyan-50/70 border-cyan-200/80 dark:from-[#0C1928] dark:via-[#0C1E30] dark:to-[#0B2A3C] dark:border-cyan-500/20",
      iconContainerClass:
        "bg-cyan-100/90 text-cyan-600 border-cyan-200/90 dark:bg-cyan-500/15 dark:text-cyan-400 dark:border-cyan-500/25",
      labelClass: "text-slate-600 dark:text-slate-200",
      footer: (
        <span className="text-[10.5px] 2xl:text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight block">
          Evaluated assessments
        </span>
      ),
    },
    {
      id: "participants",
      label: "Participants",
      numericValue: summary?.totalParticipants ?? 0,
      icon: Users,
      cardSurfaceClass:
        "bg-gradient-to-br from-white to-sky-50/70 border-sky-200/80 dark:from-[#0C182B] dark:via-[#0D1E37] dark:to-[#0C2748] dark:border-sky-500/20",
      iconContainerClass:
        "bg-sky-100/90 text-sky-600 border-sky-200/90 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/25",
      labelClass: "text-slate-600 dark:text-slate-200",
      footer: isSkeleton ? (
        <div className="h-3.5 w-24 bg-slate-200/80 dark:bg-slate-800/80 animate-pulse rounded" />
      ) : isErrorState ? (
        <span className="text-[10.5px] 2xl:text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight block">
          Data unavailable
        </span>
      ) : (
        <span className="text-[10.5px] 2xl:text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight block">
          <span className="text-blue-600 dark:text-sky-400 font-semibold tabular-nums">
            <AnimatedNumber value={totalStartedAttempts} enabled={isReady} />
          </span>{" "}
          attempts launched
        </span>
      ),
    },
    {
      id: "completion-rate",
      label: "Completion Rate",
      numericValue: summary?.avgCompletionRate ?? 0,
      suffix: "%",
      icon: Percent,
      cardSurfaceClass:
        "bg-gradient-to-br from-white to-amber-50/70 border-amber-200/80 dark:from-[#1A1513] dark:via-[#211A14] dark:to-[#2F2011] dark:border-amber-500/20",
      iconContainerClass:
        "bg-amber-100/90 text-amber-600 border-amber-200/90 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/25",
      labelClass: "text-slate-600 dark:text-slate-200",
      footer: isSkeleton ? (
        <div className="h-3.5 w-24 bg-slate-200/80 dark:bg-slate-800/80 animate-pulse rounded" />
      ) : isErrorState ? (
        <span className="text-[10.5px] 2xl:text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight block">
          Data unavailable
        </span>
      ) : (
        <span className="text-[10.5px] 2xl:text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight block">
          <span className="text-slate-800 dark:text-slate-200 font-semibold tabular-nums">
            <AnimatedNumber value={totalCompletedAttempts} enabled={isReady} />
          </span>{" "}
          submissions
        </span>
      ),
    },
    {
      id: "pending-approvals",
      label: "Pending Approvals",
      numericValue: pendingInRange,
      icon: Shield,
      cardSurfaceClass:
        "bg-gradient-to-br from-white to-yellow-50/75 border-amber-300/80 dark:from-[#1B1712] dark:via-[#221C13] dark:to-[#312510] dark:border-yellow-500/25",
      iconContainerClass:
        "bg-amber-100/90 text-amber-600 border-amber-200/90 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/25",
      labelClass: "text-slate-600 dark:text-slate-200",
      footer: onNavigateToExpertBucket ? (
        <button
          type="button"
          onClick={onNavigateToExpertBucket}
          className="inline-flex items-center gap-1 text-[10px] 2xl:text-[11px] text-amber-600 dark:text-amber-400 font-medium underline underline-offset-2 hover:text-amber-700 dark:hover:text-amber-300 transition-colors leading-tight whitespace-nowrap cursor-pointer"
        >
          <span>
            {typeof globalPendingApprovals === "number" &&
            globalPendingApprovals > pendingInRange
              ? `Review queue (${globalPendingApprovals}) →`
              : "Review expert mocks →"}
          </span>
        </button>
      ) : (
        <Link
          href="/admin/mocks/approval"
          className="inline-flex items-center gap-1 text-[10px] 2xl:text-[11px] text-amber-600 dark:text-amber-400 font-medium underline underline-offset-2 hover:text-amber-700 dark:hover:text-amber-300 transition-colors leading-tight whitespace-nowrap"
        >
          <span>
            {typeof globalPendingApprovals === "number" &&
            globalPendingApprovals > pendingInRange
              ? `Review queue (${globalPendingApprovals}) →`
              : "Review expert mocks →"}
          </span>
        </Link>
      ),
    },
  ];

  const isEmptyRange =
    !isSkeleton && !isErrorState && Boolean(summary) && (summary?.totalSessions ?? 0) === 0;

  return (
    <div className="space-y-2.5">
      {isErrorState && (
        <div
          data-testid="analytics-error-banner"
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/90 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="font-medium truncate">
              Failed to load session analytics: {error}
            </span>
          </div>
          {onRetry && (
            <button
              type="button"
              data-testid="analytics-retry-btn"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition-colors shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              Retry
            </button>
          )}
        </div>
      )}

      {isEmptyRange && (
        <div
          data-testid="analytics-empty-banner"
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0D1527] text-slate-700 dark:text-slate-300 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CalendarX2 className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
            <span className="truncate">
              No live sessions found in{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {rangeLabel || "selected range"}
              </span>
              .
            </span>
          </div>
          {onResetToAllTime && (
            <button
              type="button"
              data-testid="analytics-reset-all-btn"
              onClick={onResetToAllTime}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 text-[11px] font-semibold transition-colors shrink-0"
            >
              View All Time
            </button>
          )}
        </div>
      )}

      <div
        data-testid="kpi-cards-grid"
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2 2xl:gap-2.5"
      >
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              data-kpi-card={card.id}
              className={`rounded-xl px-2.5 py-2.5 2xl:p-3 border shadow-xs flex flex-col justify-between min-h-[104px] transition-colors ${card.cardSurfaceClass}`}
            >
              {/* Top row: small contextual icon on left + label */}
              <div className="flex items-center gap-1.5 min-w-0">
                <div
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${card.iconContainerClass}`}
                >
                  <Icon className="w-3 h-3" />
                </div>
                <span
                  className={`text-[10.5px] xl:text-[11px] 2xl:text-xs font-medium tracking-tight leading-tight ${card.labelClass}`}
                >
                  {card.label}
                </span>
              </div>

              {/* Middle: animated metric value, skeleton while loading, or "--" on API error */}
              <div className="my-1.5">
                {isSkeleton ? (
                  <div className="h-7 w-14 bg-slate-200/80 dark:bg-slate-800/80 animate-pulse rounded-md" />
                ) : isErrorState ? (
                  <div
                    data-testid={`kpi-error-value-${card.id}`}
                    className="text-[26px] 2xl:text-[28px] font-bold text-slate-400 dark:text-slate-500 tracking-tight leading-none tabular-nums"
                  >
                    --
                  </div>
                ) : (
                  <div className="text-[26px] 2xl:text-[28px] font-bold text-slate-900 dark:text-white tracking-tight leading-none tabular-nums">
                    <AnimatedNumber
                      value={card.numericValue}
                      suffix={card.suffix}
                      enabled={isReady}
                    />
                  </div>
                )}
              </div>

              {/* Bottom: concise descriptor */}
              <div className="min-w-0">{card.footer}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
