"use client";

import React from "react";
import Link from "next/link";
import {
  FileText,
  Calendar,
  Radio,
  CheckCircle2,
  Clock,
  AlertCircle,
  Edit2,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Layers,
  ShieldAlert,
  BarChart3,
} from "lucide-react";
import { LiveMock } from "@/types/mock";
import QuizEntryKeyBadge from "@/components/shared/QuizEntryKeyBadge";

interface SessionTableProps {
  sessions: LiveMock[];
  sessionTypeTab: "mock" | "quiz";
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  tableHeight?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  onResetFilters: () => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

export default function SessionTable({
  sessions,
  sessionTypeTab,
  loading,
  error,
  onRetry,
  currentPage,
  totalPages,
  totalCount,
  pageSize,
  tableHeight,
  onPageChange,
  onPageSizeChange,
  onResetFilters,
  containerRef,
}: SessionTableProps) {
  // Render Status Badge
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "live":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-500/40">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
            <span>Live</span>
          </span>
        );
      case "scheduled":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-500/40">
            <Calendar className="w-3 h-3 text-blue-600 dark:text-blue-400" />
            <span>Scheduled</span>
          </span>
        );
      case "pending_review":
      case "ready_for_review":
      case "resubmitted":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-500/40">
            <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            <span>Pending Review</span>
          </span>
        );
      case "completed":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-400 dark:border-cyan-500/40">
            <CheckCircle2 className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
            <span>Completed</span>
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-500/40">
            <AlertCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
            <span>Rejected</span>
          </span>
        );
      case "draft":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800/60 dark:text-slate-400 dark:border-slate-700/50">
            Draft
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
            {status}
          </span>
        );
    }
  };

  const startIdx = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(currentPage * pageSize, totalCount);

  return (
    <div
      ref={containerRef}
      data-responsive-table="true"
      style={tableHeight ? { maxHeight: `${tableHeight}px` } : undefined}
      className="rounded-xl bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs overflow-hidden flex flex-col transition-colors duration-200"
    >
      {/* ── DESKTOP TABLE HEADER ROW ── */}
      <div className="hidden md:grid grid-cols-12 gap-3 px-5 py-2.5 border-b border-slate-200 dark:border-slate-800/80 text-[10px] font-bold tracking-wider text-slate-500 dark:text-slate-400 uppercase bg-slate-50 dark:bg-[#0A1020] select-none">
        <div className="col-span-4">SESSION DETAILS</div>
        <div className="col-span-2 text-center">AUDIENCE & TAXONOMY</div>
        <div className="col-span-2 text-center">STATUS</div>
        <div className="col-span-2 text-center">PARTICIPANTS & ATTEMPTS</div>
        <div className="col-span-2 text-right">SCHEDULE & ACTIONS</div>
      </div>

      {/* ── TABLE BODY CONTENT ── */}
      <div className="flex-1 flex flex-col justify-between">
        {loading ? (
          <div className="py-12 px-6 text-center space-y-3 my-auto">
            <div className="w-7 h-7 border-2 border-blue-600 dark:border-blue-400 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Loading {sessionTypeTab === "mock" ? "Mock" : "Quiz"} sessions...
            </p>
          </div>
        ) : error ? (
          <div className="py-10 px-6 text-center space-y-3 my-auto">
            <AlertCircle className="w-7 h-7 text-rose-500 dark:text-rose-400 mx-auto" />
            <p className="text-xs text-rose-600 dark:text-rose-300 font-medium">{error}</p>
            <button
              onClick={onRetry}
              className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 rounded-lg text-xs font-semibold transition cursor-pointer"
            >
              Retry Loading
            </button>
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2.5 my-auto">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto border border-slate-200 dark:border-slate-700/60">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              No {sessionTypeTab === "mock" ? "Mock" : "Quiz"} Sessions Found
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              No sessions match your search criteria. Try modifying your filter options or create a new session.
            </p>
            <button
              onClick={onResetFilters}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition border border-slate-200 dark:border-slate-700/60 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 px-5 py-2 items-center hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors duration-150 group"
              >
                {/* Col 1: SESSION DETAILS */}
                <div className="col-span-1 md:col-span-4 flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#131B30] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex-shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>

                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase bg-blue-500/15 text-blue-600 dark:bg-blue-600/25 dark:text-blue-400 border border-blue-500/20">
                        {session.session_type === "quiz" ? "QUIZ" : "MOCK"}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                        #{session.mock_code}
                      </span>
                      {session.session_type === "quiz" && (
                        <QuizEntryKeyBadge
                          mockId={session.id}
                          role="admin"
                          status={session.status}
                        />
                      )}
                    </div>

                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate leading-tight">
                      {session.title}
                    </h4>

                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                      <span>
                        By {session.creator_name || session.creator?.email || "Rahul Sen"}
                      </span>
                      <span>•</span>
                      <span>{session.questionsCount || 10} Questions</span>
                      <span>•</span>
                      <span>{session.total_marks || 100} Marks</span>
                    </div>
                  </div>
                </div>

                {/* Col 2: AUDIENCE & TAXONOMY */}
                <div className="col-span-1 md:col-span-2 text-left md:text-center space-y-0.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 inline-block uppercase">
                    {session.target_role === "student"
                      ? "STUDENT"
                      : session.target_role === "aspirant"
                      ? "ASPIRANT"
                      : "ALL AUDIENCES"}
                  </span>

                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[150px] md:mx-auto">
                    {session.class_info?.name ||
                      session.exam_info?.name ||
                      session.subject_info?.name ||
                      "General"}
                  </div>
                </div>

                {/* Col 3: STATUS BADGE */}
                <div className="col-span-1 md:col-span-2 text-left md:text-center">
                  {renderStatusBadge(session.status)}
                </div>

                {/* Col 4: PARTICIPANTS & ATTEMPTS */}
                <div className="col-span-1 md:col-span-2 text-left md:text-center space-y-0.5">
                  <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                    <span>{session.registeredCount || 0}</span>{" "}
                    <span className="text-slate-400 dark:text-slate-500 font-normal">/</span>{" "}
                    <span className="text-slate-900 dark:text-white">{session.joinedCount || 0}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {session.completedCount || 0} Completed
                  </div>
                </div>

                {/* Col 5: SCHEDULE & ACTIONS */}
                <div className="col-span-1 md:col-span-2 flex items-center justify-end gap-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1 mr-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{session.est_duration_mins || 60}m</span>
                  </div>

                  <Link
                    href={`/admin/mocks/${session.id}/edit`}
                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md transition"
                    title="Edit Session"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </Link>

                  {session.status === "live" ? (
                    <Link
                      href={`/admin/mocks/${session.id}/control-room`}
                      className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 dark:border-emerald-500/40 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                    >
                      <Radio className="w-3 h-3 animate-pulse text-emerald-600 dark:text-emerald-400" />
                      <span>Control Center</span>
                    </Link>
                  ) : session.status === "completed" ? (
                    <Link
                      href={`/admin/mocks/${session.id}/analytics`}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60 rounded-lg text-xs font-medium transition flex items-center gap-1.5 shadow-xs"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Analytics</span>
                    </Link>
                  ) : session.status === "ready_for_review" ||
                    session.status === "pending_review" ? (
                    <Link
                      href="/admin/mocks/approval"
                      className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-400 border border-amber-500/30 dark:border-amber-500/40 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Review</span>
                    </Link>
                  ) : (
                    <Link
                      href={`/admin/mocks/${session.id}/control-room`}
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60 rounded-lg text-xs font-medium transition shadow-xs"
                    >
                      Manage
                    </Link>
                  )}

                  <button
                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md transition cursor-pointer"
                    title="More Options"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── PAGINATION FOOTER ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A1020] text-xs text-slate-500 dark:text-slate-400 select-none">
        <div>
          Showing <span className="font-semibold text-slate-900 dark:text-white">{startIdx}</span> to{" "}
          <span className="font-semibold text-slate-900 dark:text-white">{endIdx}</span> of{" "}
          <span className="font-semibold text-slate-900 dark:text-white">{totalCount}</span> sessions
        </div>

        <div className="flex items-center gap-3">
          {/* Page Size Selector */}
          <div className="relative">
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
              className="appearance-none bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800 rounded-lg pl-2.5 pr-6 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer shadow-xs"
            >
              <option value={5}>5 per page</option>
              <option value={8}>8 per page</option>
              <option value={10}>10 per page</option>
              <option value={12}>12 per page</option>
              <option value={15}>15 per page</option>
            </select>
            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-2 pointer-events-none" />
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => onPageChange(Math.max(1, currentPage - 1))}
              disabled={currentPage <= 1 || loading}
              className="p-1 rounded-lg bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition text-slate-700 dark:text-slate-300 shadow-xs cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {/* Dynamic Page Numbers */}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
              .map((page, index, arr) => {
                const prev = arr[index - 1];
                return (
                  <React.Fragment key={page}>
                    {prev && page - prev > 1 && (
                      <span className="px-1 text-slate-400 dark:text-slate-500">...</span>
                    )}
                    <button
                      onClick={() => onPageChange(page)}
                      disabled={loading}
                      className={`w-6 h-6 rounded-md text-xs font-semibold transition cursor-pointer flex items-center justify-center ${
                        currentPage === page
                          ? "bg-[#0066FF] text-white shadow-xs"
                          : "bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs"
                      }`}
                    >
                      {page}
                    </button>
                  </React.Fragment>
                );
              })}

            <button
              onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage >= totalPages || loading}
              className="p-1 rounded-lg bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition text-slate-700 dark:text-slate-300 shadow-xs cursor-pointer"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}