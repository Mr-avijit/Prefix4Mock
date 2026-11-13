"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  FileText,
  MoreHorizontal,
  Radio,
  Sparkles,
  BarChart3,
  ShieldAlert,
  AlertCircle,
  Copy,
  Check,
  Archive,
  Trash2,
  Plus,
  RefreshCw,
  SearchX,
  Layers,
} from "lucide-react";
import { LiveMock } from "@/types/mock";
import QuizEntryKeyBadge from "@/components/shared/QuizEntryKeyBadge";
import ApprovalReviewModal from "@/components/admin/mocks/ApprovalReviewModal";

interface SessionTableProps {
  sessions: LiveMock[];
  loading: boolean;
  error?: string | null;
  sessionTypeTab?: "all" | "mock" | "quiz";
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  hasActiveFilters?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onResetFilters: () => void;
  onRetry?: () => void;
  onSessionActionComplete?: () => Promise<void> | void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  tableHeight?: number | null;
}

const AUDIENCE_LABELS: Record<string, string> = {
  all: "All Audiences",
  student: "Students",
  aspirant: "Aspirants",
  expert: "Experts",
};

function formatAudience(targetRole?: string): string {
  if (!targetRole) return "All Audiences";
  return (
    AUDIENCE_LABELS[targetRole.toLowerCase()] ||
    targetRole.charAt(0).toUpperCase() + targetRole.slice(1)
  );
}

function getCreatorName(session: LiveMock): string {
  return (
    session.creator_name ||
    session.creator?.display_name ||
    session.creator?.name ||
    session.creator?.email ||
    "Platform Admin"
  );
}

function getTaxonomyLabel(session: LiveMock): string {
  const parts = [
    session.class_info?.name,
    session.subject_info?.name,
    session.category_info?.name || session.exam_info?.name,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" • ") : "General";
}

function getDurationMinutes(session: LiveMock): number {
  if (typeof session.est_duration_mins === "number" && session.est_duration_mins > 0) {
    return session.est_duration_mins;
  }
  if (typeof session.duration_seconds === "number" && session.duration_seconds > 0) {
    return Math.round(session.duration_seconds / 60);
  }
  return 0;
}

function formatScheduledTooltip(session: LiveMock): string | undefined {
  if (!session.scheduled_at) return undefined;
  const dt = new Date(session.scheduled_at);
  if (Number.isNaN(dt.getTime())) return undefined;
  return `Scheduled: ${dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function renderStatusBadge(status: string) {
  switch (status) {
    case "live":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/90 dark:text-emerald-300 dark:border-emerald-500/40 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
          Live
        </span>
      );
    case "scheduled":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-[#0D3877]/90 dark:text-blue-200 dark:border-blue-500/40 whitespace-nowrap">
          <Calendar className="w-3 h-3 shrink-0" />
          Scheduled
        </span>
      );
    case "approved":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/80 dark:text-sky-300 dark:border-sky-500/35 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Approved
        </span>
      );
    case "pending_review":
    case "ready_for_review":
    case "resubmitted":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-500/35 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" />
          Under Review
        </span>
      );
    case "completed":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-500/30 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-500 dark:text-emerald-400" />
          Completed
        </span>
      );
    case "rejected":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-500/35 whitespace-nowrap">
          <AlertCircle className="w-3 h-3 shrink-0" />
          Rejected
        </span>
      );
    case "cancelled":
    case "archived":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-slate-500" />
          {status === "cancelled" ? "Cancelled" : "Archived"}
        </span>
      );
    case "draft":
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 dark:bg-[#131C31] dark:text-slate-300 dark:border-slate-700/80 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-400" />
          Draft
        </span>
      );
  }
}

function getVisiblePageNumbers(currentPage: number, totalPages: number): (number | "ellipsis")[] {
  const safeTotal = Math.max(1, totalPages);
  if (safeTotal <= 5) {
    return Array.from({ length: safeTotal }, (_, idx) => idx + 1);
  }

  const pages: (number | "ellipsis")[] = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(safeTotal - 1, currentPage + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < safeTotal - 1) pages.push("ellipsis");
  pages.push(safeTotal);
  return pages;
}

interface MenuAnchorState {
  session: LiveMock;
  top: number;
  left: number;
  openUpward: boolean;
}

export default function SessionTable({
  sessions,
  loading,
  error = null,
  sessionTypeTab,
  currentPage,
  totalPages,
  totalCount,
  pageSize,
  hasActiveFilters = false,
  onPageChange,
  onPageSizeChange,
  onResetFilters,
  onRetry,
  onSessionActionComplete,
  containerRef,
}: SessionTableProps) {
  const safeTotalPages = Math.max(1, totalPages || 1);
  const safeCurrentPage = Math.min(Math.max(1, currentPage), safeTotalPages);
  const startIndex = totalCount === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endIndex = totalCount === 0 ? 0 : Math.min(safeCurrentPage * pageSize, totalCount);

  const [menuAnchor, setMenuAnchor] = useState<MenuAnchorState | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [reviewMock, setReviewMock] = useState<LiveMock | null>(null);
  const [loadingReviewId, setLoadingReviewId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const handleOpenReviewModal = async (session: LiveMock) => {
    setMenuAnchor(null);
    setLoadingReviewId(session.id);
    try {
      const res = await fetch(`/api/admin/mocks/${encodeURIComponent(session.id)}`);
      if (res.ok) {
        const json = await res.json();
        const fullMock = json?.data?.mock || json?.mock || session;
        setReviewMock(fullMock);
        return;
      }
      setReviewMock(session);
    } catch {
      setReviewMock(session);
    } finally {
      setLoadingReviewId(null);
    }
  };

  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuAnchor) return;

    const closeMenu = () => {
      setMenuAnchor(null);
      setConfirmDeleteId(null);
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", closeMenu);
    window.addEventListener("scroll", closeMenu, { passive: true });

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", closeMenu);
      window.removeEventListener("scroll", closeMenu);
    };
  }, [menuAnchor]);

  useEffect(() => {
    if (!actionFeedback) return;
    const timer = setTimeout(() => setActionFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [actionFeedback]);

  const handleOpenMenu = (e: React.MouseEvent<HTMLButtonElement>, session: LiveMock) => {
    e.stopPropagation();
    if (menuAnchor?.session.id === session.id) {
      setMenuAnchor(null);
      setConfirmDeleteId(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 212;
    const estimatedMenuHeight = 270;
    const openUpward = window.innerHeight - rect.bottom < estimatedMenuHeight;
    const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
    const top = openUpward ? rect.top - 6 : rect.bottom + 6;

    setConfirmDeleteId(null);
    setMenuAnchor({ session, top, left, openUpward });
  };

  const handleCopyCode = async (session: LiveMock) => {
    try {
      await navigator.clipboard.writeText(session.mock_code || session.id);
      setCopiedId(session.id);
      setActionFeedback({
        type: "success",
        message: `Copied #${session.mock_code} to clipboard.`,
      });
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setActionFeedback({
        type: "error",
        message: "Clipboard access failed.",
      });
    }
  };

  const handleArchiveSession = async (session: LiveMock) => {
    if (session.status === "live" || session.status === "archived") return;
    setMutatingId(session.id);
    setActionFeedback(null);
    try {
      const res = await fetch(`/api/admin/mocks/${session.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "archived" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || json.message || "Failed to archive session.");
      }
      setMenuAnchor(null);
      setActionFeedback({
        type: "success",
        message: `Archived "${session.title}".`,
      });
      await onSessionActionComplete?.();
    } catch (err: any) {
      setActionFeedback({
        type: "error",
        message: err?.message || "Could not archive session.",
      });
    } finally {
      setMutatingId(null);
    }
  };

  const handleDeleteSession = async (session: LiveMock) => {
    if (session.status === "live") return;
    setMutatingId(session.id);
    setActionFeedback(null);
    try {
      const res = await fetch(`/api/admin/mocks/${session.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || json.message || "Failed to delete session.");
      }
      setMenuAnchor(null);
      setConfirmDeleteId(null);
      setActionFeedback({
        type: "success",
        message: `Deleted "${session.title}".`,
      });
      await onSessionActionComplete?.();
    } catch (err: any) {
      setActionFeedback({
        type: "error",
        message: err?.message || "Could not delete session.",
      });
    } finally {
      setMutatingId(null);
    }
  };

  const renderPrimaryActionButton = (session: LiveMock) => {
    if (session.status === "live") {
      return (
        <Link
          href={`/admin/mocks/${session.id}/control-room`}
          className="h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/80 dark:hover:bg-emerald-900/80 dark:text-emerald-300 dark:border-emerald-500/40 transition-colors whitespace-nowrap"
        >
          <Radio className="w-3.5 h-3.5 shrink-0" />
          <span>Control Center</span>
        </Link>
      );
    }

    if (["pending_review", "ready_for_review", "resubmitted"].includes(session.status)) {
      return (
        <button
          type="button"
          data-testid={`session-review-btn-${session.id}`}
          disabled={loadingReviewId === session.id}
          onClick={() => handleOpenReviewModal(session)}
          className="h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-950/80 dark:hover:bg-amber-900/80 dark:text-amber-300 dark:border-amber-500/40 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>{loadingReviewId === session.id ? "Loading..." : "Review"}</span>
        </button>
      );
    }

    if (session.status === "completed") {
      return (
        <Link
          href={`/admin/mocks/${session.id}/analytics`}
          data-testid={`session-analytics-btn-${session.id}`}
          aria-label={`View analytics for ${session.title}`}
          className="h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:hover:bg-indigo-900/70 dark:text-indigo-200 dark:border-indigo-500/35 transition-colors whitespace-nowrap"
        >
          <BarChart3 className="w-3.5 h-3.5 shrink-0" />
          <span>Analytics</span>
        </Link>
      );
    }

    return (
      <Link
        href={`/admin/mocks/${session.id}/control-room`}
        className="h-8 px-3.5 rounded-full text-xs font-semibold inline-flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 dark:bg-[#17223B] dark:hover:bg-[#1E2C4C] dark:text-slate-100 dark:border-slate-700/80 transition-colors whitespace-nowrap"
      >
        Manage
      </Link>
    );
  };

  const visiblePages = getVisiblePageNumbers(safeCurrentPage, safeTotalPages);

  return (
    <div
      ref={containerRef}
      data-testid="session-table-container"
      className="bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl shadow-sm flex flex-col"
    >
      {/* Inline Action Feedback Banner */}
      {actionFeedback && (
        <div
          role="status"
          className={`px-4 py-2 text-xs font-medium flex items-center justify-between border-b rounded-t-2xl ${
            actionFeedback.type === "error"
              ? "bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 border-rose-200 dark:border-rose-500/30"
              : "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-200 border-emerald-200 dark:border-emerald-500/30"
          }`}
        >
          <span>{actionFeedback.message}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="underline text-[11px] font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Desktop Column Header */}
      <div
        className={`hidden lg:grid lg:grid-cols-[minmax(0,1fr)_124px_124px_148px_254px] gap-3 px-5 py-3 bg-slate-50/90 dark:bg-[#101A31] border-b border-slate-200 dark:border-slate-800/80 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 items-center ${
          actionFeedback ? "" : "rounded-t-2xl"
        }`}
      >
        <div>Session Details</div>
        <div className="text-center whitespace-nowrap">Audience &amp; Taxonomy</div>
        <div className="text-center whitespace-nowrap">Status</div>
        <div className="text-center whitespace-nowrap">Participants &amp; Attempts</div>
        <div className="text-right whitespace-nowrap">Schedule &amp; Actions</div>
      </div>

      {/* Normal-Flow Table Body (No internal scrollbars, natural row height) */}
      <div
        data-testid="session-table-body"
        className="divide-y divide-slate-100 dark:divide-slate-800/60"
      >
        {loading ? (
          <div data-testid="session-table-skeleton" className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {Array.from({ length: Math.min(pageSize, 6) }).map((_, idx) => (
              <div
                key={idx}
                className="px-4 sm:px-5 py-3.5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_124px_124px_148px_254px] gap-3 items-center animate-pulse"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="h-4 w-12 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-3.5 w-20 rounded bg-slate-200/80 dark:bg-slate-800/80" />
                    </div>
                    <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-2/3 rounded bg-slate-200/70 dark:bg-slate-800/70" />
                  </div>
                </div>
                <div className="hidden lg:flex flex-col items-center gap-1.5">
                  <div className="h-5 w-24 rounded-md bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-16 rounded bg-slate-200/70 dark:bg-slate-800/70" />
                </div>
                <div className="hidden lg:flex justify-center">
                  <div className="h-6 w-20 rounded-full bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="hidden lg:flex flex-col items-center gap-1.5">
                  <div className="h-4 w-12 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-20 rounded bg-slate-200/70 dark:bg-slate-800/70" />
                </div>
                <div className="hidden lg:flex items-center justify-end gap-2">
                  <div className="h-4 w-10 rounded bg-slate-200/80 dark:bg-slate-800/80" />
                  <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="h-8 w-20 rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="w-7 h-7 rounded-full bg-slate-200/80 dark:bg-slate-800/80" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            data-testid="session-table-error"
            className="flex flex-col items-center justify-center text-center px-6 py-16 min-h-[260px]"
          >
            <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Unable to Load Sessions
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Request</span>
              </button>
            )}
          </div>
        ) : sessions.length === 0 ? (
          <div
            data-testid="session-table-empty"
            className="flex flex-col items-center justify-center text-center px-6 py-16 min-h-[260px]"
          >
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-[#111B33] border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mb-3">
              {hasActiveFilters ? (
                <SearchX className="w-5 h-5" />
              ) : sessionTypeTab === "quiz" ? (
                <Sparkles className="w-5 h-5 text-purple-500" />
              ) : sessionTypeTab === "mock" ? (
                <FileText className="w-5 h-5 text-blue-500" />
              ) : (
                <Layers className="w-5 h-5 text-indigo-500" />
              )}
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {hasActiveFilters
                ? "No Matching Sessions Found"
                : sessionTypeTab === "quiz"
                ? "No Quiz Sessions Found"
                : sessionTypeTab === "mock"
                ? "No Mock Sessions Found"
                : "No Sessions Found"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
              {hasActiveFilters
                ? "No sessions match your current search or filter criteria. Reset filters to view all available sessions."
                : sessionTypeTab === "quiz"
                ? "Create your first quiz session to begin tracking participants and live telemetry."
                : sessionTypeTab === "mock"
                ? "Create your first mock session to begin tracking participants and live telemetry."
                : "Create your first mock or quiz session to begin tracking participants and live telemetry."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="h-9 px-4 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-[#17223B] dark:hover:bg-[#1E2C4C] text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
              <Link
                href={sessionTypeTab && sessionTypeTab !== "all" ? `/admin/mocks/create?type=${sessionTypeTab}` : `/admin/mocks/create`}
                className="h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 bg-[#0066FF] hover:bg-blue-500 text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  Create {sessionTypeTab === "quiz" ? "Quiz" : sessionTypeTab === "mock" ? "Mock" : "Universal"} Session
                </span>
              </Link>
            </div>
          </div>
        ) : (
          sessions.map((session) => {
            const isQuiz = session.session_type === "quiz";
            const creatorName = getCreatorName(session);
            const questionsCount = session.questionsCount ?? 0;
            const totalMarks = session.total_marks ?? 0;
            const durationMins = getDurationMinutes(session);
            const taxonomyLabel = getTaxonomyLabel(session);
            const audienceLabel = formatAudience(session.target_role);
            const scheduledTooltip = formatScheduledTooltip(session);

            return (
              <div
                key={session.id}
                data-testid={`session-row-${session.id}`}
                className="px-4 sm:px-5 py-3 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_124px_124px_148px_254px] gap-3 items-center hover:bg-slate-50/90 dark:hover:bg-[#101A31]/75 transition-colors"
              >
                {/* Column 1: Session Details */}
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                      isQuiz
                        ? "bg-purple-50 border-purple-200 text-purple-600 dark:bg-purple-500/10 dark:border-purple-500/30 dark:text-purple-400"
                        : "bg-slate-100 border-slate-200 text-slate-500 dark:bg-[#131E36] dark:border-slate-700/80 dark:text-slate-400"
                    }`}
                  >
                    {isQuiz ? <Sparkles className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider border ${
                          isQuiz
                            ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30"
                            : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-[#12336B] dark:text-sky-300 dark:border-blue-500/30"
                        }`}
                      >
                        {isQuiz ? "Quiz" : "Mock"}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        #{session.mock_code}
                      </span>
                      {isQuiz && ["scheduled", "live"].includes(session.status) && (
                        <QuizEntryKeyBadge
                          mockId={session.id}
                          role="admin"
                          status={session.status}
                        />
                      )}
                    </div>

                    <Link
                      href={`/admin/mocks/${session.id}/control-room`}
                      title={session.title}
                      className="mt-0.5 block text-[13px] font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 truncate transition-colors"
                    >
                      {session.title}
                    </Link>

                    <p
                      title={`By ${creatorName} • ${questionsCount} Questions • ${totalMarks} Marks`}
                      className="text-[11px] text-slate-500 dark:text-slate-400 truncate"
                    >
                      By <span className="text-slate-700 dark:text-slate-300">{creatorName}</span> •{" "}
                      <span className="tabular-nums">{questionsCount}</span> Questions •{" "}
                      <span className="tabular-nums">{totalMarks}</span> Marks
                    </p>
                  </div>
                </div>

                {/* Column 2: Audience & Taxonomy */}
                <div className="flex lg:flex-col items-center lg:justify-center gap-2 lg:gap-1 min-w-0">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-[#141F38] dark:text-slate-200 dark:border-slate-700/80 whitespace-nowrap">
                    {audienceLabel}
                  </span>
                  <span
                    title={taxonomyLabel}
                    className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-full lg:text-center"
                  >
                    {taxonomyLabel}
                  </span>
                </div>

                {/* Column 3: Status */}
                <div className="flex items-center lg:justify-center">
                  {renderStatusBadge(session.status)}
                </div>

                {/* Column 4: Participants & Attempts */}
                <div className="flex lg:flex-col items-center lg:justify-center gap-2 lg:gap-0.5 text-center">
                  <div className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                    <span>{session.registeredCount ?? 0}</span>
                    <span className="mx-1 text-slate-400 dark:text-slate-500">/</span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {session.joinedCount ?? 0}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {session.completedCount ?? 0} Completed
                  </div>
                </div>

                {/* Column 5: Schedule & Actions */}
                <div className="flex items-center justify-between lg:justify-end gap-2 pt-1 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800/60">
                  <span
                    title={scheduledTooltip || `Duration: ${durationMins} minutes`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-300 tabular-nums shrink-0"
                  >
                    <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    {durationMins}m
                  </span>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href={`/admin/mocks/${session.id}/edit`}
                      title="Edit Session"
                      aria-label={`Edit ${session.title}`}
                      className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white hover:bg-slate-100 dark:bg-[#111A2E] dark:hover:bg-[#182542] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Link>

                    {renderPrimaryActionButton(session)}

                    <button
                      type="button"
                      onClick={(e) => handleOpenMenu(e, session)}
                      title="Additional Actions"
                      aria-label={`More actions for ${session.title}`}
                      aria-expanded={menuAnchor?.session.id === session.id}
                      aria-haspopup="menu"
                      className="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-[#17223B] transition-colors cursor-pointer"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Always-Visible Pagination Footer */}
      <div
        data-testid="session-table-pagination"
        className="shrink-0 border-t border-slate-200 dark:border-slate-800/80 px-4 sm:px-5 py-2.5 bg-slate-50/70 dark:bg-[#0D1528] flex flex-wrap items-center justify-between gap-3"
      >
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {totalCount > 0 ? (
            <>
              Showing{" "}
              <span className="font-semibold text-slate-800 dark:text-white">{startIndex}</span> to{" "}
              <span className="font-semibold text-slate-800 dark:text-white">{endIndex}</span> of{" "}
              <span className="font-semibold text-slate-800 dark:text-white">{totalCount}</span>{" "}
              sessions
            </>
          ) : (
            <>
              Showing <span className="font-semibold text-slate-800 dark:text-white">0</span> of{" "}
              <span className="font-semibold text-slate-800 dark:text-white">0</span> sessions
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Rows Per Page Selector */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="rows-per-page-select"
              className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              Rows per page:
            </label>
            <select
              id="rows-per-page-select"
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
              }}
              aria-label="Rows per page"
              className="h-8 px-2.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
            >
              {[5, 8, 10, 12, 15, 20].map((sizeOption) => (
                <option key={sizeOption} value={sizeOption}>
                  {sizeOption}
                </option>
              ))}
            </select>
          </div>

          {/* Page Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeCurrentPage <= 1 || loading}
              onClick={() => onPageChange(safeCurrentPage - 1)}
              aria-label="Previous page"
              title="Previous page"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A2642] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1">
              {visiblePages.map((pageItem, idx) =>
                pageItem === "ellipsis" ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="w-6 text-center text-xs text-slate-400 dark:text-slate-500 select-none"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={pageItem}
                    type="button"
                    disabled={loading}
                    onClick={() => onPageChange(pageItem)}
                    aria-label={`Page ${pageItem}`}
                    aria-current={pageItem === safeCurrentPage ? "page" : undefined}
                    className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      pageItem === safeCurrentPage
                        ? "bg-[#0066FF] text-white border border-blue-500 shadow-xs"
                        : "bg-white dark:bg-[#131C31] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-[#1A2642]"
                    }`}
                  >
                    {pageItem}
                  </button>
                )
              )}
            </div>

            <span className="hidden sm:inline text-[11px] font-medium text-slate-400 dark:text-slate-500 px-1 tabular-nums whitespace-nowrap">
              / {safeTotalPages}
            </span>

            <button
              type="button"
              disabled={safeCurrentPage >= safeTotalPages || loading}
              onClick={() => onPageChange(safeCurrentPage + 1)}
              aria-label="Next page"
              title="Next page"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A2642] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Portal Action Popover Menu (Never clipped by overflow-y-auto) */}
      {menuAnchor &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Actions for ${menuAnchor.session.title}`}
            style={{
              position: "fixed",
              left: `${menuAnchor.left}px`,
              top: menuAnchor.openUpward ? undefined : `${menuAnchor.top}px`,
              bottom: menuAnchor.openUpward
                ? `${window.innerHeight - menuAnchor.top}px`
                : undefined,
              width: "212px",
            }}
            className="z-50 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700/80 shadow-xl py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800/80 mb-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                #{menuAnchor.session.mock_code}
              </div>
              <div className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                {menuAnchor.session.title}
              </div>
            </div>

            <Link
              role="menuitem"
              href={`/admin/mocks/${menuAnchor.session.id}/edit`}
              onClick={() => setMenuAnchor(null)}
              className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5 text-slate-400" />
              <span>Edit Session</span>
            </Link>

            <Link
              role="menuitem"
              href={`/admin/mocks/${menuAnchor.session.id}/control-room`}
              onClick={() => setMenuAnchor(null)}
              className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
            >
              <Radio className="w-3.5 h-3.5 text-emerald-500" />
              <span>Open Control Center</span>
            </Link>

            <Link
              role="menuitem"
              href={`/admin/mocks/${menuAnchor.session.id}/analytics`}
              data-testid={`session-menu-analytics-${menuAnchor.session.id}`}
              onClick={() => setMenuAnchor(null)}
              className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
            >
              <BarChart3 className="w-3.5 h-3.5 text-blue-500" />
              <span>View Analytics</span>
            </Link>

            {["pending_review", "ready_for_review", "resubmitted"].includes(
              menuAnchor.session.status
            ) && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleOpenReviewModal(menuAnchor.session)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Review Submission</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => handleCopyCode(menuAnchor.session)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              {copiedId === menuAnchor.session.id ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>
                {copiedId === menuAnchor.session.id ? "Copied Session Code!" : "Copy Session Code"}
              </span>
            </button>

            <div className="my-1 border-t border-slate-100 dark:border-slate-800/80" />

            <button
              type="button"
              role="menuitem"
              disabled={
                menuAnchor.session.status === "live" ||
                menuAnchor.session.status === "archived" ||
                mutatingId === menuAnchor.session.id
              }
              title={
                menuAnchor.session.status === "live"
                  ? "Live sessions cannot be archived directly"
                  : menuAnchor.session.status === "archived"
                  ? "Session is already archived"
                  : "Archive this session"
              }
              onClick={() => handleArchiveSession(menuAnchor.session)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {menuAnchor.session.status === "archived" ? "Already Archived" : "Archive Session"}
              </span>
            </button>

            {confirmDeleteId === menuAnchor.session.id ? (
              <div className="px-3 py-2 space-y-1.5 bg-rose-50/80 dark:bg-rose-950/40 border-t border-rose-200 dark:border-rose-500/30 mt-1">
                <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  Delete permanently?
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={mutatingId === menuAnchor.session.id}
                    onClick={() => handleDeleteSession(menuAnchor.session)}
                    className="flex-1 h-7 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {mutatingId === menuAnchor.session.id ? "Deleting..." : "Confirm"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                role="menuitem"
                disabled={
                  menuAnchor.session.status === "live" || mutatingId === menuAnchor.session.id
                }
                title={
                  menuAnchor.session.status === "live"
                    ? "Cannot delete an ongoing live session"
                    : "Delete session permanently"
                }
                onClick={() => setConfirmDeleteId(menuAnchor.session.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Session</span>
              </button>
            )}
          </div>,
          document.body
        )}

      {reviewMock && (
        <ApprovalReviewModal
          mock={reviewMock}
          isOpen={Boolean(reviewMock)}
          onClose={() => setReviewMock(null)}
          onSuccess={() => {
            setReviewMock(null);
            onSessionActionComplete?.();
          }}
        />
      )}
    </div>
  );
}
