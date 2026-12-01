"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import toast from "react-hot-toast";
import {
  X,
  Check,
  AlertTriangle,
  Layers,
  User,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Eye,
  FileText,
  ImageIcon,
  Search,
  Maximize2,
  Minimize2,
  Hourglass,
  Pencil,
  XCircle,
  MessageSquare,
  CheckSquare,
  Square,
  Upload,
  SlidersHorizontal,
  BookOpen,
  LayoutList,
  Crosshair,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import { ExpertQueueStats, Question, QuestionStatus } from "@/types/question";
import {
  getQuestionsList,
  getQuestionStats,
  updateQuestionStatus,
  updateMultipleQuestionsStatus,
} from "@/lib/actions/question";
import QuestionRichText from "../QuestionRichText";
import QuestionImage from "../QuestionImage";
import UserAvatar from "@/components/shared/profile/UserAvatar";
import { resolveQuestionSlotMedia, resolveOptionSlotMedia } from "@/lib/utils/questionMedia";
import { resolveQuestionAuthor } from "@/lib/utils/questionAuthor";
import { formatQuestionDate, parseQuestionContent } from "../questionBankHelpers";

interface ExpertQueueReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onQuestionUpdated?: (details?: { questionIds: string[]; newStatus: QuestionStatus }) => void;
  metadata?: {
    languages?: Array<{ id: string; name: string }>;
    difficulties?: Array<{ id: string; name: string }>;
    subjects?: Array<{ id: string; name: string }>;
  };
}

type QueueStatusTab =
  | "pending_review"
  | "all"
  | "revision_requested"
  | "approved"
  | "rejected";

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

const REVISION_PRESETS = [
  "Clarify ambiguous question wording",
  "Fix mathematical notation or formula syntax",
  "Upload a higher-resolution diagram",
  "Add a clear step-by-step explanation",
];

const REJECT_PRESETS = [
  "Incorrect answer key marked",
  "Broken or unreadable image diagram",
  "Incomplete question or missing options",
  "Duplicate or off-syllabus submission",
];

function parseContentWithFormat(val: string | null) {
  const parsed = parseQuestionContent(val);
  const format =
    parsed.image && parsed.text
      ? ("mixed" as const)
      : parsed.image
        ? ("image" as const)
        : ("text" as const);
  return { text: parsed.text, image: parsed.image, format };
}

function getSubmissionSource(q: Question): string {
  const reviews = q.reviews || [];
  const submittedReview = reviews.find((r) => r.action === "submitted");
  if (submittedReview?.comment?.includes("Bulk Question Upload")) return "Bulk Upload";
  if (submittedReview?.comment?.includes("Bulk Question Entry")) return "Bulk Entry";
  if (submittedReview?.comment?.includes("Single Question Entry")) return "Single Entry";
  return "Expert Entry";
}

function getStatusPillProps(status: QuestionStatus) {
  switch (status) {
    case "approved":
      return {
        label: "Approved",
        className:
          "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/12 dark:text-emerald-300 dark:border-emerald-500/25",
      };
    case "pending_review":
      return {
        label: "Pending Review",
        className:
          "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25",
      };
    case "revision_requested":
      return {
        label: "Needs Revision",
        className:
          "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/12 dark:text-violet-300 dark:border-violet-500/25",
      };
    default:
      return {
        label: status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        className:
          "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25",
      };
  }
}

function getDifficultyBadgeClasses(difficulty?: string) {
  const normalized = (difficulty || "").toLowerCase();
  if (normalized === "hard") {
    return {
      pill: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/25",
      dot: "bg-rose-500",
    };
  }
  if (normalized === "medium") {
    return {
      pill: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25",
      dot: "bg-amber-500",
    };
  }
  return {
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/25",
    dot: "bg-emerald-500",
  };
}

function DiagramPreview({
  src,
  mediaId,
  alt,
  compact = false,
  onZoom,
}: {
  src: string | null | undefined;
  mediaId?: string | null;
  alt: string;
  compact?: boolean;
  onZoom?: (url: string) => void;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(src || null);

  useEffect(() => {
    setResolvedUrl(src || null);
  }, [src]);

  if (!resolvedUrl && !mediaId) {
    return null;
  }

  return (
    <div
      className={`relative group inline-block rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#090f1d] p-1.5 overflow-hidden ${compact ? "max-w-[160px]" : "max-w-sm"
        }`}
    >
      <QuestionImage
        src={resolvedUrl}
        mediaId={mediaId}
        alt={alt}
        compact={compact}
        onResolvedUrl={(freshUrl) => setResolvedUrl(freshUrl)}
        onClick={() => resolvedUrl && onZoom?.(resolvedUrl)}
        className={`${compact ? "max-h-14" : "max-h-36"
          } w-auto object-contain rounded-lg ${onZoom ? "cursor-zoom-in" : ""}`}
      />
      {onZoom && !compact && resolvedUrl && (
        <button
          type="button"
          onClick={() => onZoom(resolvedUrl)}
          className="absolute bottom-2.5 right-2.5 px-2 py-1 rounded-md bg-slate-900/80 hover:bg-slate-900 text-white text-[11px] font-medium flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
          <span>Enlarge</span>
        </button>
      )}
    </div>
  );
}

function QueueCardSkeleton() {
  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0c1324] space-y-3.5 animate-pulse motion-reduce:animate-none">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-4 h-4 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="w-8 h-5 rounded-md bg-slate-200 dark:bg-slate-800" />
          <div className="w-36 h-5 rounded-md bg-slate-200 dark:bg-slate-800" />
          <div className="w-24 h-5 rounded-md bg-slate-100 dark:bg-slate-800/70" />
          <div className="w-20 h-5 rounded-md bg-slate-100 dark:bg-slate-800/70" />
        </div>
        <div className="flex items-center gap-3">
          <div className="w-24 h-4 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="w-20 h-4 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-2">
          <div className="h-4 w-5/6 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-4 w-2/3 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
        <div className="lg:col-span-5 grid grid-cols-2 gap-2">
          <div className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
          <div className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
          <div className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
          <div className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
        </div>
      </div>

      <div className="flex items-center justify-between pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <div className="w-32 h-8 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
          <div className="w-28 h-8 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
        </div>
        <div className="flex items-center gap-2">
          <div className="w-24 h-8 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="w-32 h-8 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="w-20 h-8 rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    </div>
  );
}

export default function ExpertQueueReviewModal({
  isOpen,
  onClose,
  onQuestionUpdated,
  metadata,
}: ExpertQueueReviewModalProps) {
  const prefersReducedMotion = useReducedMotion();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [expertStats, setExpertStats] = useState<ExpertQueueStats | null>(null);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  const [statusTab, setStatusTab] = useState<QueueStatusTab>("pending_review");
  const [viewMode, setViewMode] = useState<"list" | "focus">("list");
  const [focusIndex, setFocusIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showBulkBar, setShowBulkBar] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sessionFilter, setSessionFilter] = useState<string>("all");
  const [formatFilter, setFormatFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [feedbackDialog, setFeedbackDialog] = useState<{
    open: boolean;
    mode: "rejected" | "revision_requested";
    questionId: string | null;
    questionCode?: string;
    isBatch?: boolean;
  }>({ open: false, mode: "revision_requested", questionId: null });
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const [inspectQuestion, setInspectQuestion] = useState<Question | null>(null);
  const [contextQuestion, setContextQuestion] = useState<Question | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const queueSeqRef = useRef(0);
  const statsSeqRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchQueueStats = useCallback(async () => {
    const seq = ++statsSeqRef.current;
    setIsStatsLoading(true);
    try {
      const res = await getQuestionStats();
      if (seq !== statsSeqRef.current) return;
      if (res.success && res.expert_stats) {
        setExpertStats(res.expert_stats);
      } else if (res.success && res.stats) {
        setExpertStats({
          total: res.stats.total || 0,
          pending_review: res.stats.expert_pending ?? res.stats.pending ?? 0,
          approved: res.stats.approved || 0,
          revision_requested: res.stats.revision_requested || 0,
          rejected: res.stats.rejected || 0,
        });
      }
    } catch {
      // Keep previous stats gracefully on transient failure
    } finally {
      if (seq === statsSeqRef.current) {
        setIsStatsLoading(false);
      }
    }
  }, []);

  const fetchQueueQuestions = useCallback(async () => {
    const seq = ++queueSeqRef.current;
    setIsLoading(true);
    setFetchError(null);
    try {
      const filters: any = {
        expert_only: true,
      };
      if (statusTab !== "all") {
        filters.availability = statusTab;
      }
      if (debouncedSearch.trim()) {
        filters.search = debouncedSearch.trim();
      }
      if (sessionFilter !== "all") {
        filters.session_type = sessionFilter;
      }
      if (formatFilter !== "all") {
        filters.format = formatFilter;
      }
      if (subjectFilter !== "all") {
        filters.subject_id = subjectFilter;
      }
      if (difficultyFilter !== "all") {
        filters.difficulty_id = difficultyFilter;
      }

      const res = await getQuestionsList({
        page: currentPage,
        limit: pageSize,
        filters,
      });

      if (seq !== queueSeqRef.current) {
        return;
      }

      if (res.success && Array.isArray(res.questions)) {
        const list: Question[] = res.questions;
        setQuestions(list);
        setTotalCount(typeof res.totalCount === "number" ? res.totalCount : list.length);
        setFocusIndex((prev) => (list.length === 0 ? 0 : Math.min(prev, list.length - 1)));
      } else {
        const errMsg = res.error || "Failed to load review queue questions.";
        setFetchError(errMsg);
        toast.error(errMsg);
      }
    } catch {
      if (seq === queueSeqRef.current) {
        const errMsg = "Unable to retrieve question review queue.";
        setFetchError(errMsg);
        toast.error(errMsg);
      }
    } finally {
      if (seq === queueSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    statusTab,
    debouncedSearch,
    sessionFilter,
    formatFilter,
    subjectFilter,
    difficultyFilter,
    currentPage,
  ]);

  useEffect(() => {
    if (isOpen) {
      fetchQueueQuestions();
    }
  }, [isOpen, fetchQueueQuestions]);

  useEffect(() => {
    if (isOpen) {
      fetchQueueStats();
    }
  }, [isOpen, fetchQueueStats]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [statusTab, currentPage]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomImage) {
          setZoomImage(null);
        } else if (feedbackDialog.open) {
          setFeedbackDialog({ open: false, mode: "revision_requested", questionId: null });
          setFeedbackError(null);
        } else if (contextQuestion) {
          setContextQuestion(null);
        } else if (inspectQuestion) {
          setInspectQuestion(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, zoomImage, feedbackDialog.open, contextQuestion, inspectQuestion, onClose]);

  const hasActiveFilters = useMemo(
    () =>
      searchQuery.trim().length > 0 ||
      sessionFilter !== "all" ||
      formatFilter !== "all" ||
      subjectFilter !== "all" ||
      difficultyFilter !== "all",
    [searchQuery, sessionFilter, formatFilter, subjectFilter, difficultyFilter]
  );

  const resetAllFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setSessionFilter("all");
    setFormatFilter("all");
    setSubjectFilter("all");
    setDifficultyFilter("all");
    setCurrentPage(1);
  };

  if (!isOpen) return null;

  const openFeedbackDialog = (opts: {
    mode: "rejected" | "revision_requested";
    questionId: string | null;
    questionCode?: string;
    isBatch?: boolean;
  }) => {
    setFeedbackDialog({ open: true, ...opts });
    setFeedbackComment("");
    setFeedbackError(null);
  };

  const handleSingleAction = async (
    questionId: string,
    status: QuestionStatus,
    comment: string = ""
  ) => {
    setIsActionLoading(true);
    try {
      const res = await updateQuestionStatus(questionId, status, comment);
      if (res.success) {
        toast.success(
          status === "approved"
            ? "Question approved and published"
            : status === "revision_requested"
              ? "Revision requested from author"
              : "Question rejected"
        );
        await Promise.all([fetchQueueQuestions(), fetchQueueStats()]);
        onQuestionUpdated?.({ questionIds: [questionId], newStatus: status });
      } else {
        toast.error(res.error || "Action failed.");
      }
    } catch {
      toast.error("Network error executing question review.");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleBatchAction = async (status: QuestionStatus, comment: string = "") => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setIsActionLoading(true);
    try {
      const res = await updateMultipleQuestionsStatus(ids, status, comment);
      if (res.success) {
        toast.success(
          `Updated ${ids.length} question${ids.length === 1 ? "" : "s"} to ${status.replace(/_/g, " ")}`
        );
        setSelectedIds(new Set());
        await Promise.all([fetchQueueQuestions(), fetchQueueStats()]);
        onQuestionUpdated?.({ questionIds: ids, newStatus: status });
      } else {
        toast.error(res.error || "Batch action failed.");
      }
    } catch {
      toast.error("Network error executing batch review.");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.size === questions.length && questions.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(questions.map((q) => q.id)));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const kpiCards: Array<{
    key: QueueStatusTab;
    label: string;
    value: number;
    icon: React.ComponentType<{ className?: string }>;
    tone: "violet" | "neutral" | "amber" | "emerald" | "rose";
  }> = [
      {
        key: "pending_review",
        label: "Pending Review",
        value: expertStats?.pending_review ?? 0,
        icon: Hourglass,
        tone: "violet",
      },
      {
        key: "all",
        label: "All Questions",
        value: expertStats?.total ?? 0,
        icon: Layers,
        tone: "neutral",
      },
      {
        key: "revision_requested",
        label: "Needs Revision",
        value: expertStats?.revision_requested ?? 0,
        icon: Pencil,
        tone: "amber",
      },
      {
        key: "approved",
        label: "Approved",
        value: expertStats?.approved ?? 0,
        icon: CheckCircle2,
        tone: "emerald",
      },
      {
        key: "rejected",
        label: "Rejected",
        value: expertStats?.rejected ?? 0,
        icon: XCircle,
        tone: "rose",
      },
    ];

  const statusTabs: Array<{
    key: QueueStatusTab;
    label: string;
    count: number;
  }> = [
      {
        key: "pending_review",
        label: "Pending Review",
        count: expertStats?.pending_review ?? 0,
      },
      {
        key: "all",
        label: "All",
        count: expertStats?.total ?? 0,
      },
      {
        key: "revision_requested",
        label: "Needs Revision",
        count: expertStats?.revision_requested ?? 0,
      },
      {
        key: "approved",
        label: "Approved",
        count: expertStats?.approved ?? 0,
      },
      {
        key: "rejected",
        label: "Rejected",
        count: expertStats?.rejected ?? 0,
      },
    ];

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const pageNumbers = (() => {
    const pages: number[] = [];
    const start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, currentPage + 2);
    for (let i = start; i <= end; i += 1) {
      pages.push(i);
    }
    return pages;
  })();

  const focusedQuestion = questions[focusIndex] || questions[0] || null;

  const renderQuestionCard = (q: Question, idx: number, isFocused = false) => {
    const serialNumber = `Q${(currentPage - 1) * pageSize + idx + 1}`;
    const isSelected = selectedIds.has(q.id);
    const stmtSlot = resolveQuestionSlotMedia(q, "statement");
    const authorInfo = resolveQuestionAuthor(q);
    const content = {
      text: stmtSlot.text,
      image: stmtSlot.url || "",
      mediaId: stmtSlot.mediaId,
      format:
        (stmtSlot.url || stmtSlot.mediaId) && stmtSlot.text
          ? ("mixed" as const)
          : stmtSlot.url || stmtSlot.mediaId
            ? ("image" as const)
            : ("text" as const),
    };
    const isPending = q.status === "pending_review";
    const isApproved = q.status === "approved";
    const isRejected = q.status === "rejected";
    const hasOptions = Array.isArray(q.options) && q.options.length > 0;
    const statusPill = getStatusPillProps(q.status);
    const diffStyle = getDifficultyBadgeClasses(q.difficulty_name);
    const isFirstActiveHighlight = !isFocused && statusTab === "pending_review" && idx === 0 && currentPage === 1;

    return (
      <article
        key={q.id}
        className={`p-4 sm:p-5 rounded-xl border transition-[border-color,background-color] duration-150 bg-white dark:bg-[#0c1324] space-y-3.5 ${isSelected
          ? "border-violet-500 dark:border-violet-400 ring-1 ring-violet-500/25"
          : isFirstActiveHighlight || isFocused
            ? "border-violet-400/70 dark:border-violet-500/50"
            : "border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700"
          }`}
      >
        {/* Top Metadata Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <button
              type="button"
              onClick={() => handleToggleSelectOne(q.id)}
              aria-label={`Select question ${q.question_code || serialNumber}`}
              className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              {isSelected ? (
                <CheckSquare className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              ) : (
                <Square className="w-4 h-4 text-slate-400 dark:text-slate-600" />
              )}
            </button>

            <span className="px-2 py-0.5 rounded-md font-mono text-xs font-semibold bg-violet-600 text-white tabular-nums">
              {serialNumber}
            </span>

            <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80">
              {q.question_code}
            </span>

            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${statusPill.className}`}
            >
              {statusPill.label}
            </span>

            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80 inline-flex items-center gap-1">
              {content.format === "text" && <FileText className="w-3 h-3" />}
              {content.format === "image" && <ImageIcon className="w-3 h-3" />}
              {content.format === "mixed" && <Layers className="w-3 h-3" />}
              <span>
                {content.format === "text"
                  ? "Text Only"
                  : content.format === "image"
                    ? "Image Only"
                    : "Text + Image"}
              </span>
            </span>

            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80 inline-flex items-center gap-1">
              <Upload className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>{getSubmissionSource(q)}</span>
            </span>

            {q.session_type && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80">
                {q.session_type === "mock" ? "Mock Session" : "Quiz Session"}
              </span>
            )}

            {q.subject_name && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80">
                {q.subject_name}
              </span>
            )}

            {q.difficulty_name && (
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium border inline-flex items-center gap-1.5 ${diffStyle.pill}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${diffStyle.dot}`} />
                <span>{q.difficulty_name}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 shrink-0 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <UserAvatar name={authorInfo.name} avatarUrl={authorInfo.avatarUrl} size="xs" />
              <span
                title={authorInfo.name}
                className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[140px]"
              >
                {authorInfo.name}
              </span>
              {authorInfo.roleLabel && (
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium border border-amber-200 dark:border-amber-500/30 shrink-0">
                  {authorInfo.roleLabel}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 text-xs tabular-nums">
              <Calendar className="w-3.5 h-3.5" />
              <span>{formatQuestionDate(q.created_at)}</span>
            </div>
          </div>
        </div>

        {/* 2-Column Statement & Answer Options Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className={`${hasOptions ? "lg:col-span-7" : "lg:col-span-12"} space-y-2.5 min-w-0`}>
            {content.text && (
              <div
                className={`${isFocused ? "text-sm sm:text-base" : "text-sm"
                  } text-slate-900 dark:text-slate-100 font-medium leading-relaxed break-words`}
              >
                <QuestionRichText text={content.text} />
              </div>
            )}

            {(content.image || content.mediaId) && (
              <DiagramPreview
                src={content.image}
                mediaId={content.mediaId}
                alt="Question diagram"
                onZoom={(url) => setZoomImage(url)}
              />
            )}

            {!content.text && !content.image && !content.mediaId && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No statement text or diagram provided.
              </p>
            )}
          </div>

          {hasOptions && (
            <div className="lg:col-span-5 space-y-1.5 min-w-0">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Answer Options
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(q.options || []).slice(0, 6).map((opt) => {
                  const isCorrect = opt.is_correct;
                  const resolvedOpt = resolveOptionSlotMedia(opt, q.media);
                  return (
                    <div
                      key={opt.option_key}
                      className={`px-2.5 py-2 rounded-lg border text-xs flex items-start gap-2 ${isCorrect
                        ? "border-emerald-300 dark:border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/10 text-slate-900 dark:text-white"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#11192e]/70 text-slate-700 dark:text-slate-300"
                        }`}
                    >
                      <span
                        className={`w-5 h-5 rounded font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 border ${isCorrect
                          ? "bg-emerald-600 text-white border-emerald-500"
                          : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                          }`}
                      >
                        {opt.option_key}
                      </span>

                      <div className="flex-1 min-w-0">
                        {opt.option_text && (
                          <div className="text-xs font-medium leading-snug line-clamp-2 break-words">
                            <QuestionRichText text={opt.option_text} />
                          </div>
                        )}
                        {(resolvedOpt.url || resolvedOpt.mediaId) && (
                          <div className="mt-1">
                            <DiagramPreview
                              src={resolvedOpt.url}
                              mediaId={resolvedOpt.mediaId}
                              alt={`Option ${opt.option_key}`}
                              compact
                              onZoom={(url) => setZoomImage(url)}
                            />
                          </div>
                        )}
                      </div>

                      {isCorrect && (
                        <Check
                          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                          aria-label="Correct option"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Active Moderation Feedback Banner */}
        {q.rejection_reason && (
          <div className="px-3 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-semibold">Moderation Feedback: </span>
              <span>{q.rejection_reason}</span>
            </div>
          </div>
        )}

        {/* Focus Mode Inline Context Summary */}
        {isFocused && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                <span>Explanation &amp; Scoring</span>
              </div>
              <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {q.explanation ? (
                  <QuestionRichText text={parseQuestionContent(q.explanation).text || q.explanation} />
                ) : (
                  <span className="text-slate-400">No explanation provided by author.</span>
                )}
              </div>
              <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Marks: +{q.marks} / -{q.negative_marks} &middot; Language: {q.language_name || "English"}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                Review History ({q.reviews?.length || 0})
              </div>
              {q.reviews && q.reviews.length > 0 ? (
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {q.reviews.slice(0, 3).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-start justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      <span className="truncate">
                        <span className="font-medium capitalize">{r.action.replace("_", " ")}</span>
                        {r.comment ? ` — ${r.comment}` : ""}
                      </span>
                      <span className="text-slate-400 shrink-0 tabular-nums">
                        {formatQuestionDate(r.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">No moderation history entries yet.</p>
              )}
            </div>
          </div>
        )}

        {/* Footer Actions Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setInspectQuestion(q)}
              className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-[#141d34] hover:bg-slate-200 dark:hover:bg-[#1a2542] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Inspect Full Details</span>
            </button>

            <button
              type="button"
              onClick={() => setContextQuestion(q)}
              className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-[#141d34] hover:bg-slate-200 dark:hover:bg-[#1a2542] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>View Context</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPending ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSingleAction(q.id, "approved")}
                  disabled={isActionLoading}
                  className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openFeedbackDialog({
                      mode: "revision_requested",
                      questionId: q.id,
                      questionCode: q.question_code,
                    })
                  }
                  disabled={isActionLoading}
                  className="h-9 px-3.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Request Revision</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openFeedbackDialog({
                      mode: "rejected",
                      questionId: q.id,
                      questionCode: q.question_code,
                    })
                  }
                  disabled={isActionLoading}
                  className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleSingleAction(q.id, "approved")}
                  disabled={isActionLoading || isApproved}
                  className="h-9 px-3 rounded-lg bg-emerald-50 dark:bg-emerald-500/12 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isApproved ? "Approved" : "Approve"}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openFeedbackDialog({
                      mode: "revision_requested",
                      questionId: q.id,
                      questionCode: q.question_code,
                    })
                  }
                  disabled={isActionLoading}
                  className="h-9 px-3 rounded-lg bg-violet-50 dark:bg-violet-500/12 hover:bg-violet-100 dark:hover:bg-violet-500/20 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/30 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Request Revision</span>
                </button>

                {!isRejected && (
                  <button
                    type="button"
                    onClick={() =>
                      openFeedbackDialog({
                        mode: "rejected",
                        questionId: q.id,
                        questionCode: q.question_code,
                      })
                    }
                    disabled={isActionLoading}
                    className="h-9 px-3 rounded-lg bg-rose-50 dark:bg-rose-500/12 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-slate-950/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center overflow-hidden select-text ${isFullscreen ? "p-0" : "p-2 sm:p-4 md:p-6"
        }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="expert-queue-modal-title"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.985, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.985, y: 6 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        className={`w-full bg-slate-50 dark:bg-[#070b14] border border-slate-200 dark:border-slate-800/90 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 relative ${isFullscreen
          ? "h-[100dvh] rounded-none border-0"
          : "max-w-[1380px] h-[96dvh] sm:h-[92dvh] rounded-2xl"
          }`}
      >
        {/* 1. Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a101e] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-violet-100 dark:bg-violet-500/20 border border-violet-200 dark:border-violet-500/35 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="expert-queue-modal-title"
                  className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white"
                >
                  Expert Question Review Queue
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/30">
                  Admin Moderation
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Review, verify, and moderate expert-submitted questions across all workflows
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              aria-label={isFullscreen ? "Exit fullscreen view" : "Expand modal to fullscreen"}
              title={isFullscreen ? "Exit fullscreen" : "Expand view"}
              className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700/80 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close review queue modal"
              className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700/80 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. KPI Summary Cards Row (5 Authoritative Expert Queue Counts) */}
        <div className="px-4 sm:px-6 pt-3 sm:pt-4 pb-2.5 sm:pb-3 bg-slate-50/70 dark:bg-[#070b14] border-b border-slate-200/70 dark:border-slate-800/60 shrink-0">
          <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1 sm:pb-0 sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:gap-3">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              const isActive = statusTab === card.key;
              const toneStyles = {
                violet: {
                  card: isActive
                    ? "border-violet-500 bg-violet-50/80 dark:bg-violet-500/[0.1] dark:border-violet-500/70"
                    : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0c1324] hover:border-violet-300 dark:hover:border-violet-500/40",
                  icon: "bg-violet-600/12 dark:bg-violet-500/20 border-violet-200 dark:border-violet-500/35 text-violet-700 dark:text-violet-300",
                  label: isActive
                    ? "text-violet-700 dark:text-violet-300"
                    : "text-slate-500 dark:text-slate-400",
                },
                neutral: {
                  card: isActive
                    ? "border-violet-500 bg-slate-100/80 dark:bg-slate-800/50 dark:border-violet-500/70"
                    : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0c1324] hover:border-slate-300 dark:hover:border-slate-700",
                  icon: "bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400",
                  label: "text-slate-500 dark:text-slate-400",
                },
                amber: {
                  card: isActive
                    ? "border-amber-500 bg-amber-50/70 dark:bg-amber-500/[0.08] dark:border-amber-500/70"
                    : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0c1324] hover:border-amber-300 dark:hover:border-amber-500/40",
                  icon: "bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400",
                  label: "text-slate-500 dark:text-slate-400",
                },
                emerald: {
                  card: isActive
                    ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/[0.08] dark:border-emerald-500/70"
                    : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0c1324] hover:border-emerald-300 dark:hover:border-emerald-500/40",
                  icon: "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400",
                  label: "text-slate-500 dark:text-slate-400",
                },
                rose: {
                  card: isActive
                    ? "border-rose-500 bg-rose-50/70 dark:bg-rose-500/[0.08] dark:border-rose-500/70"
                    : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0c1324] hover:border-rose-300 dark:hover:border-rose-500/40",
                  icon: "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400",
                  label: "text-slate-500 dark:text-slate-400",
                },
              }[card.tone];

              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => {
                    setStatusTab(card.key);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-2.5 sm:px-3.5 sm:py-3 rounded-xl border text-left flex items-center gap-2.5 sm:gap-3 transition-colors cursor-pointer shrink-0 min-w-[154px] sm:min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${toneStyles.card}`}
                >
                  <div
                    className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full border flex items-center justify-center shrink-0 ${toneStyles.icon}`}
                  >
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className={`text-xs font-medium whitespace-nowrap ${toneStyles.label}`}>
                      {card.label}
                    </div>
                    {isStatsLoading && !expertStats ? (
                      <div className="h-5 sm:h-6 w-10 mt-1 rounded bg-slate-200 dark:bg-slate-800 animate-pulse motion-reduce:animate-none" />
                    ) : (
                      <div className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums leading-tight mt-0.5">
                        {card.value}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 3. Status Filter Pills + List / Focus Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 sm:mt-3">
            <div
              role="tablist"
              aria-label="Queue status tabs"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 max-w-full"
            >
              {statusTabs.map((tab) => {
                const isSelected = statusTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setStatusTab(tab.key);
                      setCurrentPage(1);
                    }}
                    className={`h-8 px-3 sm:px-3.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${isSelected
                      ? "bg-violet-600 text-white border-violet-600"
                      : "bg-white dark:bg-[#0c1324] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:inline-flex items-center p-0.5 rounded-lg bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${viewMode === "list"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("focus")}
                aria-pressed={viewMode === "focus"}
                className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${viewMode === "focus"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Focus</span>
              </button>
            </div>
          </div>

          {/* 4. Search & Filter Dropdown Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-2 mt-2.5 sm:mt-3">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by question code, text, or keyword"
                  aria-label="Search expert review queue"
                  className="w-full h-9 pl-9 pr-8 bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowMobileFilters((prev) => !prev)}
                aria-expanded={showMobileFilters}
                aria-label="Toggle filter dropdowns"
                className={`sm:hidden h-9 w-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${showMobileFilters || hasActiveFilters
                  ? "bg-violet-600 text-white border-violet-600"
                  : "bg-white dark:bg-[#0c1324] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`${showMobileFilters ? "grid" : "hidden"
                } grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0`}
            >
              <select
                aria-label="Filter by Session"
                value={sessionFilter}
                onChange={(e) => {
                  setSessionFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 px-2.5 bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
              >
                <option value="all">All Sessions</option>
                <option value="quiz">Quiz Session</option>
                <option value="mock">Mock Session</option>
              </select>

              <select
                aria-label="Filter by Format"
                value={formatFilter}
                onChange={(e) => {
                  setFormatFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 px-2.5 bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
              >
                <option value="all">All Formats</option>
                <option value="text">Text Only</option>
                <option value="image">Image Only</option>
                <option value="mixed">Text + Image</option>
              </select>

              <select
                aria-label="Filter by Subject"
                value={subjectFilter}
                onChange={(e) => {
                  setSubjectFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 px-2.5 bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
              >
                <option value="all">All Subjects</option>
                {(metadata?.subjects || []).map((subj) => (
                  <option key={subj.id} value={subj.id}>
                    {subj.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by Difficulty"
                value={difficultyFilter}
                onChange={(e) => {
                  setDifficultyFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 px-2.5 bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
              >
                <option value="all">All Difficulties</option>
                {(metadata?.difficulties || []).map((diff) => (
                  <option key={diff.id} value={diff.id}>
                    {diff.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowBulkBar((prev) => !prev)}
                aria-expanded={showBulkBar || selectedIds.size > 0}
                aria-label="Toggle bulk moderation tools"
                title="Bulk selection & moderation tools"
                className={`hidden sm:flex h-9 w-9 rounded-lg border items-center justify-center transition-colors cursor-pointer shrink-0 ${showBulkBar || selectedIds.size > 0
                  ? "bg-violet-600 text-white border-violet-600"
                  : "bg-white dark:bg-[#0c1324] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Contextual Selection & Reset Bar */}
          {(showBulkBar || selectedIds.size > 0 || hasActiveFilters) && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/70 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  {selectedIds.size > 0 && selectedIds.size === questions.length ? (
                    <CheckSquare className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                  )}
                  <span>Select All Visible</span>
                </button>

                {selectedIds.size > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pl-2.5 border-l border-slate-200 dark:border-slate-700">
                    <span className="font-mono text-xs text-violet-700 dark:text-violet-300 font-semibold tabular-nums">
                      {selectedIds.size} selected
                    </span>

                    <button
                      type="button"
                      onClick={() => handleBatchAction("approved")}
                      disabled={isActionLoading}
                      className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>Batch Approve</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openFeedbackDialog({
                          mode: "revision_requested",
                          questionId: null,
                          isBatch: true,
                        })
                      }
                      disabled={isActionLoading}
                      className="h-7 px-2.5 rounded-md bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Batch Revision</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openFeedbackDialog({
                          mode: "rejected",
                          questionId: null,
                          isBatch: true,
                        })
                      }
                      disabled={isActionLoading}
                      className="h-7 px-2.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <ThumbsDown className="w-3 h-3" />
                      <span>Batch Reject</span>
                    </button>
                  </div>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="h-7 px-2.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 5. Main Queue Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 bg-slate-50 dark:bg-[#070b14]">
          {fetchError && !isLoading ? (
            <div className="p-6 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Could not load expert queue
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {fetchError}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={fetchQueueQuestions}
                className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : isLoading ? (
            <div className="space-y-3.5">
              <QueueCardSkeleton />
              <QueueCardSkeleton />
              <QueueCardSkeleton />
            </div>
          ) : questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0c1324]">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {hasActiveFilters
                    ? "No matching expert questions"
                    : statusTab === "pending_review"
                      ? "Review queue is clear"
                      : "No questions in this view"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  {hasActiveFilters
                    ? "Try clearing or adjusting your active search and taxonomy filters."
                    : statusTab === "pending_review"
                      ? "No expert submissions are currently awaiting moderation."
                      : "No expert-submitted questions currently hold this status."}
                </p>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="h-9 px-3.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          ) : viewMode === "focus" && focusedQuestion ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800/80 text-xs">
                <div className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                  Focused Question{" "}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {focusIndex + 1}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {questions.length}
                  </span>{" "}
                  on this page
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusIndex((prev) => Math.max(0, prev - 1))}
                    disabled={focusIndex <= 0}
                    className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFocusIndex((prev) => Math.min(questions.length - 1, prev + 1))
                    }
                    disabled={focusIndex >= questions.length - 1}
                    className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {renderQuestionCard(focusedQuestion, focusIndex, true)}
            </div>
          ) : (
            <div className="space-y-3.5">
              {questions.map((q, idx) => renderQuestionCard(q, idx, false))}
            </div>
          )}
        </div>

        {/* 6. Sticky Bottom Pagination Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a101e] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
          <div>
            Showing{" "}
            <span className="font-semibold text-slate-900 dark:text-white">
              {questions.length}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-slate-900 dark:text-white">
              {totalCount}
            </span>{" "}
            questions
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={currentPage <= 1 || isLoading}
              className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              Previous
            </button>

            {pageNumbers.map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                disabled={isLoading}
                className={`w-8 h-8 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${currentPage === pageNum
                  ? "bg-violet-600 text-white border-violet-600"
                  : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700/80 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
              >
                {pageNum}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={currentPage >= totalPages || isLoading}
              className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </motion.div>

      {/* Moderation Feedback / Reject Confirmation Dialog */}
      <AnimatePresence>
        {feedbackDialog.open && (
          <div className="fixed inset-0 z-[60] bg-slate-950/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="moderation-feedback-title"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
              className="w-full max-w-lg bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl text-slate-900 dark:text-slate-100"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {feedbackDialog.mode === "revision_requested" ? (
                    <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-500/30 text-violet-700 dark:text-violet-300 flex items-center justify-center">
                      <MessageSquare className="w-4 h-4" />
                    </div>
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center justify-center">
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                  )}
                  <div>
                    <h3
                      id="moderation-feedback-title"
                      className="text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      {feedbackDialog.mode === "revision_requested"
                        ? feedbackDialog.isBatch
                          ? `Request Revision (${selectedIds.size} selected)`
                          : "Request Revision from Expert"
                        : feedbackDialog.isBatch
                          ? `Confirm Batch Rejection (${selectedIds.size} selected)`
                          : "Confirm Question Rejection"}
                    </h3>
                    {feedbackDialog.questionCode && (
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {feedbackDialog.questionCode}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFeedbackDialog({
                      open: false,
                      mode: "revision_requested",
                      questionId: null,
                    });
                    setFeedbackError(null);
                  }}
                  aria-label="Close moderation dialog"
                  className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {feedbackDialog.mode === "rejected"
                  ? "Rejecting removes this submission from active review. Enter a clear reason so the author understands why it was declined."
                  : "Describe what must be updated before re-submission (wording, answer options, formula syntax, or diagram clarity)."}
              </p>

              {/* Quick Reason Chips */}
              <div className="flex flex-wrap gap-1.5">
                {(feedbackDialog.mode === "rejected" ? REJECT_PRESETS : REVISION_PRESETS).map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setFeedbackComment(preset);
                        setFeedbackError(null);
                      }}
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80 cursor-pointer transition-colors"
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>

              <div className="space-y-1.5">
                <textarea
                  value={feedbackComment}
                  onChange={(e) => {
                    setFeedbackComment(e.target.value);
                    if (feedbackError) setFeedbackError(null);
                  }}
                  placeholder={
                    feedbackDialog.mode === "rejected"
                      ? "Enter mandatory rejection reason"
                      : "Enter actionable revision notes"
                  }
                  rows={4}
                  className="w-full resize-none px-3.5 py-2.5 bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
                />
                {feedbackError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {feedbackError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFeedbackDialog({
                      open: false,
                      mode: "revision_requested",
                      questionId: null,
                    });
                    setFeedbackError(null);
                  }}
                  className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={() => {
                    const trimmed = feedbackComment.trim();
                    if (!trimmed) {
                      setFeedbackError(
                        feedbackDialog.mode === "rejected"
                          ? "Please provide a clear rejection reason before confirming."
                          : "Please provide revision notes for the author."
                      );
                      return;
                    }
                    if (feedbackDialog.isBatch) {
                      handleBatchAction(feedbackDialog.mode, trimmed);
                    } else if (feedbackDialog.questionId) {
                      handleSingleAction(feedbackDialog.questionId, feedbackDialog.mode, trimmed);
                    }
                    setFeedbackDialog({
                      open: false,
                      mode: "revision_requested",
                      questionId: null,
                    });
                    setFeedbackError(null);
                  }}
                  className={`h-9 px-4 rounded-xl text-white text-xs font-medium cursor-pointer transition-colors disabled:opacity-50 ${feedbackDialog.mode === "revision_requested"
                    ? "bg-violet-600 hover:bg-violet-500"
                    : "bg-rose-600 hover:bg-rose-500"
                    }`}
                >
                  {feedbackDialog.mode === "rejected"
                    ? "Confirm Reject"
                    : "Send Revision Request"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* View Context Modal (Taxonomy, Submission Origin, Explanation & Review Timeline) */}
      <AnimatePresence>
        {contextQuestion &&
          (() => {
            const expContent = parseContentWithFormat(contextQuestion.explanation);
            const statusPill = getStatusPillProps(contextQuestion.status);
            return (
              <div className="fixed inset-0 z-[60] bg-slate-950/65 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="view-context-title"
                  initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 6 }}
                  transition={{ duration: 0.15, ease: EASE_OUT }}
                  className="w-full max-w-2xl max-h-[88dvh] bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100"
                >
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0a101e] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <BookOpen className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                      <h3
                        id="view-context-title"
                        className="text-sm font-semibold text-slate-900 dark:text-white"
                      >
                        Submission Context &amp; Audit Trail
                      </h3>
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {contextQuestion.question_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${statusPill.className}`}
                      >
                        {statusPill.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setContextQuestion(null)}
                      aria-label="Close context modal"
                      className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                    {/* Taxonomy Matrix */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800">
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Subject
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {contextQuestion.subject_name || "General"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Topic
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {contextQuestion.topic_name || "Unassigned"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Class / Target
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {contextQuestion.class_name || contextQuestion.question_target || "All"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Exam / Category
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {contextQuestion.exam_name ||
                            contextQuestion.exam_category_name ||
                            "General"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Scoring
                        </span>
                        <span className="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{contextQuestion.marks} / -{contextQuestion.negative_marks}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Submission Bucket
                        </span>
                        <span className="font-medium font-mono text-slate-900 dark:text-slate-100">
                          {contextQuestion.bucket_code || getSubmissionSource(contextQuestion)}
                        </span>
                      </div>
                    </div>

                    {/* Explanation */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Author Explanation
                      </h4>
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 leading-relaxed">
                        {expContent.text || expContent.image ? (
                          <div className="space-y-2.5">
                            {expContent.text && <QuestionRichText text={expContent.text} />}
                            {expContent.image && (
                              <DiagramPreview
                                src={expContent.image}
                                alt="Explanation diagram"
                                onZoom={(url) => setZoomImage(url)}
                              />
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">
                            No explanation supplied by the submitting expert.
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Review Audit Log */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Moderation History
                      </h4>
                      {contextQuestion.reviews && contextQuestion.reviews.length > 0 ? (
                        <div className="space-y-2">
                          {contextQuestion.reviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090f1d] flex items-start justify-between gap-3"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="font-medium text-slate-900 dark:text-white capitalize">
                                  {rev.action.replace(/_/g, " ")}{" "}
                                  <span className="font-normal text-slate-500 dark:text-slate-400">
                                    by {rev.reviewer_name || "Moderator"}
                                  </span>
                                </div>
                                {rev.comment && (
                                  <p className="text-slate-600 dark:text-slate-300 break-words">
                                    {rev.comment}
                                  </p>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                                {formatQuestionDate(rev.created_at)}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-slate-500 dark:text-slate-400">
                          No historical review events recorded for this submission.
                        </p>
                      )}
                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })()}
      </AnimatePresence>

      {/* Granular Question Inspection Modal */}
      <AnimatePresence>
        {inspectQuestion &&
          (() => {
            const stmtSlot = resolveQuestionSlotMedia(inspectQuestion, "statement");
            const expSlot = resolveQuestionSlotMedia(inspectQuestion, "explanation");
            const inspectAuthor = resolveQuestionAuthor(inspectQuestion);
            const content = {
              text: stmtSlot.text,
              image: stmtSlot.url || "",
              mediaId: stmtSlot.mediaId,
              format:
                (stmtSlot.url || stmtSlot.mediaId) && stmtSlot.text
                  ? ("mixed" as const)
                  : stmtSlot.url || stmtSlot.mediaId
                    ? ("image" as const)
                    : ("text" as const),
            };
            const expContent = {
              text: expSlot.text,
              image: expSlot.url || "",
              mediaId: expSlot.mediaId,
            };
            const isPending = inspectQuestion.status === "pending_review";
            const isApproved = inspectQuestion.status === "approved";
            const statusPill = getStatusPillProps(inspectQuestion.status);
            const submissionSrc = getSubmissionSource(inspectQuestion);

            return (
              <div className="fixed inset-0 z-[60] bg-slate-950/70 dark:bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="inspect-question-title"
                  initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                  className="w-full max-w-4xl max-h-[92dvh] bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100"
                >
                  <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0a101e] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        id="inspect-question-title"
                        className="font-mono text-xs font-semibold text-violet-700 dark:text-violet-300 px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/25"
                      >
                        {inspectQuestion.question_code}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${statusPill.className}`}
                      >
                        {statusPill.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        <span>{submissionSrc}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {inspectQuestion.session_type === "mock"
                          ? "Mock Session"
                          : "Quiz Session"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setInspectQuestion(null)}
                      aria-label="Close question inspection modal"
                      className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 text-xs">
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Subject
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {inspectQuestion.subject_name || "General"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Academic Class
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {inspectQuestion.class_name || "All Classes"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Difficulty
                        </span>
                        <span className="font-medium text-amber-600 dark:text-amber-300">
                          {inspectQuestion.difficulty_name || "Medium"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Language
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {inspectQuestion.language_name || "English"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Scoring
                        </span>
                        <span className="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{inspectQuestion.marks} / -{inspectQuestion.negative_marks}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                          Author
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                          <UserAvatar
                            name={inspectAuthor.name}
                            avatarUrl={inspectAuthor.avatarUrl}
                            size="xs"
                          />
                          <span
                            title={inspectAuthor.name}
                            className="font-medium text-violet-700 dark:text-violet-300 truncate block"
                          >
                            {inspectAuthor.name}
                          </span>
                          {inspectAuthor.roleLabel && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                              {inspectAuthor.roleLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                          <span>Question Statement</span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                          {content.format === "text"
                            ? "Text Only"
                            : content.format === "image"
                              ? "Image Only"
                              : "Text + Image"}
                        </span>
                      </div>

                      {content.text && (
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 font-medium leading-relaxed break-words">
                          <QuestionRichText text={content.text} />
                        </div>
                      )}

                      {(content.image || content.mediaId) && (
                        <DiagramPreview
                          src={content.image}
                          mediaId={content.mediaId}
                          alt="Question statement diagram"
                          onZoom={(url) => setZoomImage(url)}
                        />
                      )}
                    </div>

                    {(inspectQuestion.options || []).length > 0 && (
                      <div className="space-y-2.5">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Answer Options</span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {(inspectQuestion.options || []).map((opt) => {
                            const isCorrect = opt.is_correct;
                            const resolvedOpt = resolveOptionSlotMedia(opt, inspectQuestion.media);
                            return (
                              <div
                                key={opt.option_key}
                                className={`p-3.5 rounded-xl border flex items-start gap-3 transition-colors ${isCorrect
                                  ? "border-emerald-300 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/10 text-slate-900 dark:text-white"
                                  : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090f1d] text-slate-700 dark:text-slate-300"
                                  }`}
                              >
                                <span
                                  className={`w-7 h-7 rounded-lg font-mono text-xs font-semibold flex items-center justify-center shrink-0 border mt-0.5 ${isCorrect
                                    ? "bg-emerald-600 text-white border-emerald-500"
                                    : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                    }`}
                                >
                                  {opt.option_key}
                                </span>

                                <div className="flex-1 min-w-0 space-y-1.5">
                                  {opt.option_text && (
                                    <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
                                      <QuestionRichText text={opt.option_text} />
                                    </div>
                                  )}
                                  {(resolvedOpt.url || resolvedOpt.mediaId) && (
                                    <DiagramPreview
                                      src={resolvedOpt.url}
                                      mediaId={resolvedOpt.mediaId}
                                      alt={`Option ${opt.option_key} diagram`}
                                      compact
                                      onZoom={(url) => setZoomImage(url)}
                                    />
                                  )}
                                </div>

                                {isCorrect && (
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-medium shrink-0">
                                    Correct
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {(expContent.text || expContent.image || expContent.mediaId) && (
                      <div className="space-y-2 p-4 rounded-xl bg-violet-50/70 dark:bg-violet-500/[0.06] border border-violet-200 dark:border-violet-500/25 text-xs">
                        <div className="text-xs font-semibold text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Step-by-Step Explanation</span>
                        </div>
                        {expContent.text && (
                          <div className="text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                            <QuestionRichText text={expContent.text} />
                          </div>
                        )}
                        {(expContent.image || expContent.mediaId) && (
                          <DiagramPreview
                            src={expContent.image}
                            mediaId={expContent.mediaId}
                            alt="Explanation diagram"
                            onZoom={(url) => setZoomImage(url)}
                          />
                        )}
                      </div>
                    )}

                    {inspectQuestion.rejection_reason && (
                      <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">Active Moderation Feedback: </span>
                          <span>{inspectQuestion.rejection_reason}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0a101e] flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Submitted on {formatQuestionDate(inspectQuestion.created_at)}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              handleSingleAction(inspectQuestion.id, "approved");
                              setInspectQuestion(null);
                            }}
                            disabled={isActionLoading}
                            className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve &amp; Publish</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              openFeedbackDialog({
                                mode: "revision_requested",
                                questionId: inspectQuestion.id,
                                questionCode: inspectQuestion.question_code,
                              });
                              setInspectQuestion(null);
                            }}
                            disabled={isActionLoading}
                            className="h-9 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Request Revision</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              openFeedbackDialog({
                                mode: "rejected",
                                questionId: inspectQuestion.id,
                                questionCode: inspectQuestion.question_code,
                              });
                              setInspectQuestion(null);
                            }}
                            disabled={isActionLoading}
                            className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject Question</span>
                          </button>
                        </>
                      ) : (
                        <>
                          {!isApproved && (
                            <button
                              type="button"
                              onClick={() => {
                                handleSingleAction(inspectQuestion.id, "approved");
                                setInspectQuestion(null);
                              }}
                              disabled={isActionLoading}
                              className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              openFeedbackDialog({
                                mode: "revision_requested",
                                questionId: inspectQuestion.id,
                                questionCode: inspectQuestion.question_code,
                              });
                              setInspectQuestion(null);
                            }}
                            disabled={isActionLoading}
                            className="h-9 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
                          >
                            Re-open for Review
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })()}
      </AnimatePresence>

      {/* Image Zoom Lightbox */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged diagram preview"
          className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90dvh] bg-slate-950 p-3 rounded-2xl border border-white/15"
          >
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              aria-label="Close diagram preview"
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={zoomImage}
              alt="Enlarged question diagram"
              className="max-h-[82dvh] max-w-full object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
