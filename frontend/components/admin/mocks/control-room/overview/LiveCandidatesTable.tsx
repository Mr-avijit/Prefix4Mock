'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Download,
  MoreHorizontal,
  Wifi,
  WifiOff,
  ChevronLeft,
  ChevronRight,
  Eye,
  Send,
  RotateCcw,
  Ban,
  Flag,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { ControlRoomCandidate } from '@/types/mock';

interface LiveCandidatesTableProps {
  candidates: ControlRoomCandidate[];
  sessionCode?: string;
  role?: 'admin' | 'expert';
  loading?: boolean;
  onSelectCandidate: (candidate: ControlRoomCandidate) => void;
  onAction: (action: string, payload: Record<string, unknown>) => Promise<void>;
  onSendMessage: (candidateId: string) => void;
}

const AVATAR_TONES = [
  'bg-blue-600/25 text-blue-300 border-blue-500/35',
  'bg-purple-600/25 text-purple-300 border-purple-500/35',
  'bg-emerald-600/25 text-emerald-300 border-emerald-500/35',
  'bg-cyan-600/25 text-cyan-300 border-cyan-500/35',
  'bg-amber-600/25 text-amber-300 border-amber-500/35',
];

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function LiveCandidatesTable({
  candidates,
  sessionCode = 'session',
  role = 'admin',
  loading = false,
  onSelectCandidate,
  onAction,
  onSendMessage,
}: LiveCandidatesTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    candidate: ControlRoomCandidate;
    action: 'force_submit' | 'flag_candidate';
    title: string;
    description: string;
  } | null>(null);

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const filteredCandidates = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      const name = String(c.name || '').toLowerCase();
      const email = String(c.email || '').toLowerCase();
      const code = String(c.studentCode || '').toLowerCase();
      const userId = String(c.userId || '').toLowerCase();

      const matchesSearch =
        term === '' ||
        name.includes(term) ||
        email.includes(term) ||
        code.includes(term) ||
        userId.includes(term);

      const matchesStatus =
        statusFilter === 'all' ||
        String(c.status || '').toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesStatus;
    });
  }, [candidates, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const displayedCandidates = useMemo(
    () =>
      filteredCandidates.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage),
    [filteredCandidates, safePage, rowsPerPage]
  );

  const handleExportCsv = () => {
    const headers = [
      'Serial',
      'Candidate Name',
      'Candidate ID',
      'Email',
      'Status',
      'Progress (%)',
      'Answered',
      'Total Questions',
      'Current Question',
      'Time Left',
      'Connection',
    ];
    const rows = filteredCandidates.map((c, idx) => [
      idx + 1,
      c.name,
      `#${c.studentCode}`,
      c.email,
      c.status,
      c.progressPct,
      c.answeredCount,
      c.totalQuestions,
      c.currentQ || '—',
      c.timeRemaining || '—',
      c.connection === 'Online' ? 'Stable' : 'Offline',
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map(escapeCsvCell).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sessionCode}-candidates-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const runCandidateAction = async (
    candidate: ControlRoomCandidate,
    action: string,
    extra: Record<string, unknown> = {}
  ) => {
    try {
      setBusyId(candidate.userId);
      setOpenMenuId(null);
      await onAction(action, {
        target_user_id: candidate.userId,
        ...extra,
      });
    } finally {
      setBusyId(null);
    }
  };

  // Generate compact numbered page buttons
  const pageNumbers = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const items: (number | 'ellipsis')[] = [1];
    if (safePage > 3) items.push('ellipsis');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) items.push(p);
    if (safePage < totalPages - 2) items.push('ellipsis');
    items.push(totalPages);
    return items;
  }, [totalPages, safePage]);

  const startIdx = filteredCandidates.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1;
  const endIdx = Math.min(safePage * rowsPerPage, filteredCandidates.length);

  return (
    <div
      ref={menuContainerRef}
      data-testid="cr-live-candidates-card"
      className="rounded-2xl bg-[#0B1222]/90 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-[0_6px_24px_rgba(0,0,0,0.3)]"
    >
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="shrink-0">
          <h3 className="text-sm font-bold text-white tracking-tight">
            Live Candidates ({filteredCandidates.length})
          </h3>
          <p className="text-[11px] text-slate-400">
            Real-time participant monitoring and management
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 sm:w-44 xl:w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID or email"
              aria-label="Search candidates by name, ID or email"
              className="w-full h-8 bg-[#101A30] border border-white/[0.08] rounded-xl pl-8 pr-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500/50 transition-colors"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter candidates by status"
            className="h-8 bg-[#101A30] border border-white/[0.08] rounded-xl px-2 text-xs text-slate-200 font-medium focus:outline-none focus:border-blue-500/50 cursor-pointer shrink-0"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="disconnected">Disconnected</option>
            <option value="not started">Not Started</option>
            <option value="attention">Attention</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredCandidates.length === 0}
            className="h-8 px-2.5 bg-[#101A30] hover:bg-[#162340] disabled:opacity-45 border border-white/[0.08] text-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Table Wrapper (horizontal scroll only on small screens; NO vertical scrollbar) */}
      <div className="rounded-xl border border-white/[0.07] bg-[#080E1C]/80 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/[0.06] bg-[#0D1528]/90 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <th className="py-2.5 px-1.5 w-6">#</th>
              <th className="py-2.5 px-1.5">Candidate</th>
              <th className="py-2.5 px-1.5">Status</th>
              <th className="py-2.5 px-1.5 w-16 xl:w-20">Progress</th>
              <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Current Q.</th>
              <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Time Left</th>
              <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Connection</th>
              <th className="py-2.5 px-1.5 text-right w-9">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-white/[0.05] text-xs">
            {loading && candidates.length === 0 ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={`skeleton-${i}`}>
                  <td colSpan={8} className="px-4 py-3">
                    <div className="h-6 rounded bg-white/[0.04] animate-pulse" />
                  </td>
                </tr>
              ))
            ) : displayedCandidates.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center">
                  <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                    <Users className="w-5 h-5 text-slate-500" />
                    <p className="text-xs font-medium text-slate-300">
                      {candidates.length === 0
                        ? 'No candidates registered or joined for this session yet.'
                        : 'No candidates match the selected search or status filter.'}
                    </p>
                    {(searchQuery || statusFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setStatusFilter('all');
                          setPage(1);
                        }}
                        className="px-3 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-slate-200 text-[11px] font-semibold cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              displayedCandidates.map((c, idx) => {
                const serial = (safePage - 1) * rowsPerPage + idx + 1;
                const toneClass = AVATAR_TONES[(serial - 1) % AVATAR_TONES.length];
                const isMenuOpen = openMenuId === c.id;
                const qDisplay =
                  c.totalQuestions > 0
                    ? `${c.answeredCount ?? 0} / ${c.totalQuestions}`
                    : c.currentQ || '—';

                return (
                  <tr
                    key={c.id || c.userId || idx}
                    onClick={() => onSelectCandidate(c)}
                    className="hover:bg-white/[0.03] transition-colors cursor-pointer group"
                  >
                    <td className="py-2.5 px-1.5 font-mono text-slate-400 tabular-nums">
                      {serial}
                    </td>

                    <td className="py-2.5 px-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full border flex items-center justify-center font-bold text-[10px] shrink-0 ${toneClass}`}
                        >
                          {c.avatarInitials || 'ST'}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-white group-hover:text-cyan-300 transition-colors truncate max-w-[84px] xl:max-w-[115px]">
                            {c.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 truncate">
                            #{c.studentCode}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-1.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                          c.status === 'Active'
                            ? 'bg-[#092C27] text-emerald-400 border-emerald-500/35'
                            : c.status === 'Completed'
                            ? 'bg-[#1D1538] text-purple-300 border-purple-500/35'
                            : c.status === 'Disconnected'
                            ? 'bg-rose-950/60 text-rose-300 border-rose-500/35'
                            : c.status === 'Attention'
                            ? 'bg-amber-950/60 text-amber-300 border-amber-500/35'
                            : 'bg-slate-800/80 text-slate-300 border-slate-600/40'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            c.status === 'Active'
                              ? 'bg-emerald-400'
                              : c.status === 'Completed'
                              ? 'bg-purple-400'
                              : c.status === 'Disconnected'
                              ? 'bg-rose-400'
                              : c.status === 'Attention'
                              ? 'bg-amber-400'
                              : 'bg-slate-400'
                          }`}
                        />
                        {c.status}
                      </span>
                    </td>

                    <td className="py-2.5 px-1.5">
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-200 font-mono tabular-nums">
                          {c.progressPct ?? 0}%
                        </div>
                        <div className="w-12 xl:w-16 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              c.progressPct >= 95
                                ? 'bg-gradient-to-r from-blue-500 to-cyan-400'
                                : 'bg-gradient-to-r from-sky-500 to-blue-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, c.progressPct ?? 0))}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-1.5 text-center font-mono text-slate-200 font-semibold whitespace-nowrap tabular-nums">
                      {qDisplay}
                    </td>

                    <td className="py-2.5 px-1.5 text-center font-mono text-slate-300 whitespace-nowrap tabular-nums">
                      {c.timeRemaining || '—'}
                    </td>

                    <td className="py-2.5 px-1.5 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          c.connection === 'Online' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {c.connection === 'Online' ? (
                          <Wifi className="w-3 h-3" />
                        ) : (
                          <WifiOff className="w-3 h-3" />
                        )}
                        <span>{c.connection === 'Online' ? 'Stable' : 'Offline'}</span>
                      </span>
                    </td>

                    <td
                      className="py-2.5 px-1.5 text-right relative"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={busyId === c.userId}
                        aria-label={`Actions for ${c.name}`}
                        aria-expanded={isMenuOpen}
                        onClick={() => setOpenMenuId(isMenuOpen ? null : c.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {isMenuOpen && (
                        <div className="absolute right-3 top-9 z-40 w-48 rounded-xl bg-[#0D152A] border border-white/[0.12] shadow-2xl py-1 text-left">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onSelectCandidate(c);
                            }}
                            className="w-full px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06] flex items-center gap-2 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-cyan-400" />
                            <span>View Candidate Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onSendMessage(c.userId);
                            }}
                            className="w-full px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06] flex items-center gap-2 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5 text-blue-400" />
                            <span>Send Direct Broadcast</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              runCandidateAction(
                                c,
                                c.isReentryAllowed ? 'disable_reentry' : 'allow_reentry'
                              )
                            }
                            className="w-full px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06] flex items-center gap-2 cursor-pointer"
                          >
                            {c.isReentryAllowed ? (
                              <>
                                <Ban className="w-3.5 h-3.5 text-amber-400" />
                                <span>Disable Re-entry</span>
                              </>
                            ) : (
                              <>
                                <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Allow Re-entry</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setConfirmAction({
                                candidate: c,
                                action: 'flag_candidate',
                                title: 'Flag Candidate for Review?',
                                description: `This will pause ${c.name} (#${c.studentCode}) and mark their telemetry status as Attention.`,
                              });
                            }}
                            className="w-full px-3 py-1.5 text-xs text-amber-300 hover:bg-white/[0.06] flex items-center gap-2 cursor-pointer"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            <span>Flag Candidate</span>
                          </button>

                          {role === 'admin' && c.status !== 'Completed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmAction({
                                  candidate: c,
                                  action: 'force_submit',
                                  title: 'Force Submit Candidate Attempt?',
                                  description: `Immediately submits ${c.name} (#${c.studentCode})'s active answers. This cannot be undone.`,
                                });
                              }}
                              className="w-full px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10 flex items-center gap-2 border-t border-white/[0.06] mt-1 pt-1.5 cursor-pointer"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>Force Submit Attempt</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination & Rows Per Page Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div>
          Showing <span className="font-semibold text-slate-200">{startIdx}</span> to{' '}
          <span className="font-semibold text-slate-200">{endIdx}</span> of{' '}
          <span className="font-semibold text-slate-200">{filteredCandidates.length}</span> candidates
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400">Rows per page:</span>
            <select
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value) || 10);
                setPage(1);
              }}
              aria-label="Rows per page"
              className="h-7 bg-[#101A30] border border-white/[0.08] rounded-lg px-2 text-xs text-slate-200 font-mono focus:outline-none cursor-pointer"
            >
              {[5, 10, 25, 50].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              aria-label="Previous page"
              className="w-7 h-7 rounded-lg bg-[#101A30] border border-white/[0.08] text-slate-300 hover:bg-white/[0.06] disabled:opacity-40 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`el-${idx}`} className="px-1.5 text-slate-500 font-mono">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPage(item)}
                  aria-label={`Page ${item}`}
                  aria-current={item === safePage ? 'page' : undefined}
                  className={`w-7 h-7 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
                    item === safePage
                      ? 'bg-[#2563EB] text-white border border-blue-400/50 shadow-sm'
                      : 'bg-[#101A30] border border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              aria-label="Next page"
              className="w-7 h-7 rounded-lg bg-[#101A30] border border-white/[0.08] text-slate-300 hover:bg-white/[0.06] disabled:opacity-40 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Dialog for Sensitive Candidate Actions */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="max-w-sm w-full rounded-2xl bg-[#0D152A] border border-white/[0.12] p-5 space-y-4 shadow-2xl">
            <h4 className="text-sm font-bold text-white">{confirmAction.title}</h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              {confirmAction.description}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmAction;
                  setConfirmAction(null);
                  await runCandidateAction(target.candidate, target.action);
                }}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer ${
                  confirmAction.action === 'force_submit'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
