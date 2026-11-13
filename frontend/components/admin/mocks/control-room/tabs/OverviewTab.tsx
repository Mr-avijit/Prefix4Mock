"use client";

import React from "react";
import SessionTelemetryCards from "../overview/SessionTelemetryCards";
import LiveParticipationChart from "../overview/LiveParticipationChart";
import ExamProgressDistribution from "../overview/ExamProgressDistribution";
import SystemHealthCard from "../overview/SystemHealthCard";
import LiveCandidatesTable from "../overview/LiveCandidatesTable";
import LiveActivityFeed from "../overview/LiveActivityFeed";
import { ControlRoomTabKey } from "../ControlRoomTabs";
import {
  ControlRoomCandidate,
  ControlRoomLiveLog,
  ControlRoomProgressDistribution,
  ControlRoomStats,
  ControlRoomSystemHealth,
  ControlRoomTrendPoint,
} from "@/types/mock";

interface OverviewTabProps {
  stats: ControlRoomStats | null;
  candidates: ControlRoomCandidate[];
  participationTrend: ControlRoomTrendPoint[];
  progressDistribution: ControlRoomProgressDistribution | null;
  systemHealth: ControlRoomSystemHealth | null;
  logs: ControlRoomLiveLog[];
  sessionCode?: string;
  sessionType?: string;
  role?: "admin" | "expert";
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectCandidate: (candidate: ControlRoomCandidate) => void;
  onAction: (action: string, payload: Record<string, unknown>) => Promise<void>;
  onSendMessage: (candidateId: string) => void;
  onNavigateToTab: (tabKey: ControlRoomTabKey) => void;
}

export default function OverviewTab({
  stats,
  candidates,
  participationTrend,
  progressDistribution,
  systemHealth,
  logs,
  sessionCode,
  sessionType = "mock",
  role = "admin",
  loading = false,
  error = null,
  onRetry,
  onSelectCandidate,
  onAction,
  onSendMessage,
  onNavigateToTab,
}: OverviewTabProps) {
  return (
    <div className="space-y-4">
      {/* ── 1. 8 COMPACT LIVE TELEMETRY KPI CARDS ── */}
      <SessionTelemetryCards
        stats={stats}
        systemHealth={systemHealth}
        sessionType={sessionType}
        loading={loading}
        error={error}
      />

      {/* ── 2. MIDDLE ROW: PARTICIPATION TREND (5) | PROGRESS DONUT (4) | SYSTEM HEALTH (3) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 flex flex-col">
          <div className="flex-1 flex flex-col [&>*]:flex-1">
            <LiveParticipationChart
              trend={participationTrend}
              loading={loading}
              error={error}
              onRetry={onRetry}
            />
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col">
          <div className="flex-1 flex flex-col [&>*]:flex-1">
            <ExamProgressDistribution
              distribution={progressDistribution}
              totalJoined={stats?.totalJoined ?? 0}
              loading={loading}
              error={error}
              onRetry={onRetry}
            />
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col">
          <div className="flex-1 flex flex-col [&>*]:flex-1">
            <SystemHealthCard
              systemHealth={systemHealth}
              role={role}
              loading={loading}
              error={error}
              onInspectHealth={role === "admin" ? () => onNavigateToTab("health") : undefined}
            />
          </div>
        </div>
      </div>

      {/* ── 3. LOWER ROW: LIVE CANDIDATES TABLE (8) | LIVE ACTIVITY FEED (4) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8">
          <LiveCandidatesTable
            candidates={candidates}
            sessionCode={sessionCode}
            role={role}
            loading={loading}
            onSelectCandidate={onSelectCandidate}
            onAction={onAction}
            onSendMessage={onSendMessage}
          />
        </div>

        <div className="lg:col-span-4">
          <LiveActivityFeed
            logs={logs}
            loading={loading}
            error={error}
            onViewLogs={() => onNavigateToTab("logs")}
          />
        </div>
      </div>
    </div>
  );
}
