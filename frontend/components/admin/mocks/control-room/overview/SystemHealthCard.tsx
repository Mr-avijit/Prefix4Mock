'use client';

import React from 'react';
import { Server, ArrowRight } from 'lucide-react';
import {
  ControlRoomSystemHealth,
  ControlRoomSystemHealthItem,
  HealthComponentStatus,
} from '@/types/mock';

interface SystemHealthCardProps {
  systemHealth: ControlRoomSystemHealth | null;
  role?: 'admin' | 'expert';
  loading?: boolean;
  error?: string | null;
  onInspectHealth?: () => void;
}

function getStatusBadgeClasses(status: HealthComponentStatus): string {
  switch (status) {
    case 'HEALTHY':
    case 'ONLINE':
    case 'ACTIVE':
      return 'bg-[#092C27] text-emerald-400 border-emerald-500/35';
    case 'READY':
      return 'bg-[#0B2638] text-cyan-300 border-cyan-500/35';
    case 'STANDBY':
      return 'bg-blue-950/60 text-blue-300 border-blue-500/30';
    case 'DEGRADED':
    case 'OFFLINE':
      return 'bg-rose-950/60 text-rose-300 border-rose-500/35';
    case 'UNKNOWN':
    default:
      return 'bg-amber-950/50 text-amber-300 border-amber-500/35';
  }
}

export default function SystemHealthCard({
  systemHealth,
  role = 'admin',
  loading = false,
  error = null,
  onInspectHealth,
}: SystemHealthCardProps) {
  const unavailableFallback: ControlRoomSystemHealthItem = {
    status: error ? 'DEGRADED' : 'UNKNOWN',
    latencyMs: null,
    message: error
      ? 'Health telemetry check failed'
      : 'Status not yet verified by health probe',
  };

  const rows: { key: keyof ControlRoomSystemHealth; label: string; item: ControlRoomSystemHealthItem }[] = [
    {
      key: 'serverEngine',
      label: 'Server Engine',
      item: systemHealth?.serverEngine ?? unavailableFallback,
    },
    {
      key: 'databaseInstance',
      label: 'Database Instance',
      item: systemHealth?.databaseInstance ?? unavailableFallback,
    },
    {
      key: 'restApiStatus',
      label: 'REST API Status',
      item: systemHealth?.restApiStatus ?? unavailableFallback,
    },
    {
      key: 'websocketSignal',
      label: 'WebSocket Signal',
      item: systemHealth?.websocketSignal ?? unavailableFallback,
    },
    {
      key: 'storageEngine',
      label: 'Storage Engine',
      item: systemHealth?.storageEngine ?? unavailableFallback,
    },
    {
      key: 'autosaveService',
      label: 'Autosave Service',
      item: systemHealth?.autosaveService ?? unavailableFallback,
    },
  ];

  return (
    <div
      data-testid="cr-system-health-card"
      className="rounded-2xl bg-[#0B1222]/90 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between shadow-[0_6px_24px_rgba(0,0,0,0.3)] min-h-[258px]"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-white tracking-tight">System Health</h3>
        </div>

        {role === 'admin' && onInspectHealth && (
          <button
            type="button"
            onClick={onInspectHealth}
            className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>Inspect</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
      </div>

      <div className="divide-y divide-white/[0.05] my-auto">
        {rows.map(({ key, label, item }) => (
          <div
            key={key}
            title={
              item.latencyMs !== null
                ? `${item.message} (${item.latencyMs}ms)`
                : item.message
            }
            className="flex items-center justify-between gap-2 py-2 text-xs"
          >
            <span className="text-slate-300 font-medium truncate">{label}</span>
            {loading && !systemHealth ? (
              <span className="h-5 w-16 rounded bg-white/[0.06] animate-pulse" />
            ) : (
              <span
                data-testid={`health-status-${key}`}
                className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase border shrink-0 ${getStatusBadgeClasses(
                  item.status
                )}`}
              >
                {item.status}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
