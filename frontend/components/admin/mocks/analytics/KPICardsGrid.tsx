"use client";

import React from "react";
import Link from "next/link";
import {
  Layers,
  Calendar,
  Radio,
  CheckCircle2,
  Users,
  Percent,
  Shield,
} from "lucide-react";
import { SessionSummary } from "@/types/mock";

interface KPICardsGridProps {
  summary: SessionSummary | null;
  loading: boolean;
}

export default function KPICardsGrid({ summary, loading }: KPICardsGridProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
      {/* ── CARD 1: TOTAL SESSIONS ── */}
      <div className="rounded-xl p-3 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between h-[96px] transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
            Total Sessions
          </span>
          <div className="w-6 h-6 rounded-md bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/20 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
            <Layers className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="my-0.5">
          {loading ? (
            <div className="h-7 w-14 bg-slate-200/60 dark:bg-white/[0.05] animate-pulse rounded" />
          ) : (
            <div className="text-[22px] font-extrabold text-slate-900 dark:text-white tracking-tight font-sans leading-none">
              {summary?.totalSessions ?? 0}
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
          <span className="text-blue-600 dark:text-blue-400 font-semibold font-mono">
            {summary?.breakdown?.mockCount ?? 0}
          </span>{" "}
          Mocks •{" "}
          <span className="text-purple-600 dark:text-purple-400 font-semibold font-mono">
            {summary?.breakdown?.quizCount ?? 0}
          </span>{" "}
          Quizzes
        </div>
      </div>

      {/* ── CARD 2: SCHEDULED ── */}
      <div className="rounded-xl p-3 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between h-[96px] transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
            Scheduled
          </span>
          <div className="w-6 h-6 rounded-md bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/20 flex items-center justify-center text-purple-600 dark:text-purple-400">
            <Calendar className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="my-0.5">
          {loading ? (
            <div className="h-7 w-14 bg-slate-200/60 dark:bg-white/[0.05] animate-pulse rounded" />
          ) : (
            <div className="text-[22px] font-extrabold text-slate-900 dark:text-white tracking-tight font-sans leading-none">
              {summary?.scheduledSessions ?? 0}
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
          Upcoming exam slots
        </div>
      </div>

      {/* ── CARD 3: CURRENTLY LIVE ── */}
      <div className="rounded-xl p-3 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between h-[96px] transition-colors">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Currently Live
          </span>
          <div className="w-6 h-6 rounded-md bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <Radio className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="my-0.5">
          {loading ? (
            <div className="h-7 w-14 bg-slate-200/60 dark:bg-white/[0.05] animate-pulse rounded" />
          ) : (
            <div className="text-[22px] font-extrabold text-slate-900 dark:text-white tracking-tight font-sans leading-none">
              {summary?.liveSessions ?? 0}
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Active test streams
        </div>
      </div>

      {/* ── CARD 4: COMPLETED ── */}
      <div className="rounded-xl p-3 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between h-[96px] transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
            Completed
          </span>
          <div className="w-6 h-6 rounded-md bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/20 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="my-0.5">
          {loading ? (
            <div className="h-7 w-14 bg-slate-200/60 dark:bg-white/[0.05] animate-pulse rounded" />
          ) : (
            <div className="text-[22px] font-extrabold text-slate-900 dark:text-white tracking-tight font-sans leading-none">
              {summary?.completedSessions ?? 0}
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
          Evaluated assessments
        </div>
      </div>

      {/* ── CARD 5: PARTICIPANTS ── */}
      <div className="rounded-xl p-3 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between h-[96px] transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
            Participants
          </span>
          <div className="w-6 h-6 rounded-md bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
            <Users className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="my-0.5">
          {loading ? (
            <div className="h-7 w-14 bg-slate-200/60 dark:bg-white/[0.05] animate-pulse rounded" />
          ) : (
            <div className="text-[22px] font-extrabold text-slate-900 dark:text-white tracking-tight font-sans leading-none">
              {summary?.totalParticipants ?? 0}
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
          <span className="text-blue-600 dark:text-blue-400 font-mono font-semibold">
            {summary?.totalStartedAttempts ?? 0}
          </span>{" "}
          attempts launched
        </div>
      </div>

      {/* ── CARD 6: COMPLETION RATE ── */}
      <div className="rounded-xl p-3 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between h-[96px] transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
            Completion Rate
          </span>
          <div className="w-6 h-6 rounded-md bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/20 flex items-center justify-center text-orange-600 dark:text-orange-400">
            <Percent className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="my-0.5">
          {loading ? (
            <div className="h-7 w-14 bg-slate-200/60 dark:bg-white/[0.05] animate-pulse rounded" />
          ) : (
            <div className="text-[22px] font-extrabold text-slate-900 dark:text-white tracking-tight font-sans leading-none">
              {summary?.avgCompletionRate ?? 0}%
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
          <span className="text-orange-600 dark:text-orange-400 font-mono font-semibold">
            {summary?.totalCompletedAttempts ?? 0}
          </span>{" "}
          submissions
        </div>
      </div>

      {/* ── CARD 7: PENDING APPROVALS ── */}
      <div className="rounded-xl p-3 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between h-[96px] transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 tracking-wide">
            Pending Approvals
          </span>
          <div className="w-6 h-6 rounded-md bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Shield className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="my-0.5">
          {loading ? (
            <div className="h-7 w-14 bg-slate-200/60 dark:bg-white/[0.05] animate-pulse rounded" />
          ) : (
            <div className="text-[22px] font-extrabold text-slate-900 dark:text-white tracking-tight font-sans leading-none">
              {summary?.pendingApprovals ?? 0}
            </div>
          )}
        </div>

        <Link
          href="/admin/mocks/approval"
          className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-medium hover:underline transition truncate"
        >
          <span>Review expert mocks →</span>
        </Link>
      </div>
    </div>
  );
}
