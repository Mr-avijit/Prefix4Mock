"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
  Sparkles,
  Eye,
  FileText,
  ImageIcon,
  Search,
  Maximize2,
  Clock,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  CheckSquare,
  Square,
  Upload,
} from "lucide-react";
import { Question, QuestionStatus } from "@/types/question";
import {
  getQuestionsList,
  updateQuestionStatus,
  updateMultipleQuestionsStatus,
} from "@/lib/actions/question";
import QuestionRichText from "../QuestionRichText";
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

export default function ExpertQueueReviewModal({
  isOpen,
  onClose,
  onQuestionUpdated,
}: ExpertQueueReviewModalProps) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);

  const [statusTab, setStatusTab] = useState<string>("pending_review");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sessionFilter, setSessionFilter] = useState<string>("all");
  const [formatFilter, setFormatFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [feedbackDialog, setFeedbackDialog] = useState<{
    open: boolean;
    mode: "rejected" | "revision_requested";
    questionId: string | null;
    isBatch?: boolean;
  }>({ open: false, mode: "revision_requested", questionId: null });
  const [feedbackComment, setFeedbackComment] = useState("");

  const [inspectQuestion, setInspectQuestion] = useState<Question | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const queueSeqRef = useRef(0);

  const fetchQueueQuestions = useCallback(async () => {
    const seq = ++queueSeqRef.current;
    setIsLoading(true);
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

      const res = await getQuestionsList({
        page: currentPage,
        limit: pageSize,
        filters,
      });

      if (seq !== queueSeqRef.current) {
        return;
      }

      if (res.success && Array.isArray(res.questions)) {
        let list: Question[] = res.questions;

        if (formatFilter !== "all") {
          list = list.filter((q) => {
            const parsed = parseQuestionContent(q.statement);
            if (formatFilter === "text") return !parsed.image;
            if (formatFilter === "image") return parsed.image && !parsed.text;
            if (formatFilter === "mixed") return parsed.image && parsed.text;
            return true;
          });
        }

        setQuestions(list);
        setTotalCount(formatFilter !== "all" ? list.length : res.totalCount || list.length);
      } else {
        toast.error(res.error || "Failed to load review queue questions.");
      }
    } catch {
      if (seq === queueSeqRef.current) {
        toast.error("Error retrieving question review queue.");
      }
    } finally {
      if (seq === queueSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [statusTab, debouncedSearch, sessionFilter, formatFilter, currentPage]);

  useEffect(() => {
    if (isOpen) {
      fetchQueueQuestions();
    }
  }, [isOpen, fetchQueueQuestions]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomImage) {
          setZoomImage(null);
        } else if (feedbackDialog.open) {
          setFeedbackDialog({ open: false, mode: "revision_requested", questionId: null });
        } else if (inspectQuestion) {
          setInspectQuestion(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, zoomImage, feedbackDialog.open, inspectQuestion, onClose]);

  if (!isOpen) return null;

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
    const reviews = (q as any).reviews || [];
    const submittedReview = reviews.find((r: any) => r.action === "submitted");
    if (submittedReview?.comment?.includes("Bulk Question Upload")) return "Bulk Upload";
    if (submittedReview?.comment?.includes("Bulk Question Entry")) return "Bulk Entry";
    if (submittedReview?.comment?.includes("Single Question Entry")) return "Single Entry";
    return "Expert Entry";
  }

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
            ? "Question approved and published!"
            : status === "revision_requested"
            ? "Revision requested from author."
            : "Question rejected."
        );
        fetchQueueQuestions();
        if (onQuestionUpdated) onQuestionUpdated({ questionIds: [questionId], newStatus: status });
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
          `Successfully updated ${ids.length} questions to ${status.replace("_", " ")}.`
        );
        setSelectedIds(new Set());
        fetchQueueQuestions();
        if (onQuestionUpdated) onQuestionUpdated({ questionIds: ids, newStatus: status });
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

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden select-text"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expert-queue-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: 0.16 }}
        className="w-full max-w-7xl h-[94vh] bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 relative"
      >
        {/* Top Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="expert-queue-modal-title"
                  className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white"
                >
                  Expert Question Review Queue
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 uppercase tracking-wider">
                  Admin Moderation
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Centralized moderation workflow across Single Entry, Bulk Entry, and Bulk Upload submissions.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close review queue modal"
            className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Status Tabs & Search Bar */}
        <div className="px-5 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0a1020]/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {[
              {
                key: "pending_review",
                label: "Pending Review",
                icon: Clock,
                color: "text-amber-600 dark:text-amber-400",
              },
              {
                key: "all",
                label: "All Questions",
                icon: Layers,
                color: "text-slate-600 dark:text-slate-300",
              },
              {
                key: "revision_requested",
                label: "Needs Revision",
                icon: AlertCircle,
                color: "text-violet-600 dark:text-violet-400",
              },
              {
                key: "approved",
                label: "Approved",
                icon: CheckCircle2,
                color: "text-emerald-600 dark:text-emerald-400",
              },
              {
                key: "rejected",
                label: "Rejected",
                icon: AlertTriangle,
                color: "text-rose-600 dark:text-rose-400",
              },
            ].map((tab) => {
              const isSelected = statusTab === tab.key;
              const Icon = tab.icon;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusTab(tab.key);
                    setCurrentPage(1);
                  }}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border whitespace-nowrap ${
                    isSelected
                      ? "bg-violet-600 text-white border-violet-600"
                      : "bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon size={13} className={isSelected ? "text-white" : tab.color} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[220px] max-w-sm flex-1 sm:flex-none">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search code, text, expert..."
              className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>
        </div>

        {/* Secondary Filters & Batch Action Bar */}
        <div className="px-5 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1527] flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer select-none"
            >
              {selectedIds.size > 0 && selectedIds.size === questions.length ? (
                <CheckSquare size={14} className="text-violet-600 dark:text-violet-400" />
              ) : (
                <Square size={14} className="text-slate-400 dark:text-slate-500" />
              )}
              <span>Select All Visible</span>
            </button>

            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-700">
                <span className="text-[11px] font-mono text-violet-700 dark:text-violet-300 font-semibold tabular-nums">
                  {selectedIds.size} selected
                </span>

                <button
                  type="button"
                  onClick={() => handleBatchAction("approved")}
                  disabled={isActionLoading}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <ThumbsUp size={11} /> Batch Approve
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFeedbackDialog({
                      open: true,
                      mode: "revision_requested",
                      questionId: null,
                      isBatch: true,
                    });
                    setFeedbackComment("");
                  }}
                  disabled={isActionLoading}
                  className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <MessageSquare size={11} /> Batch Revision
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFeedbackDialog({
                      open: true,
                      mode: "rejected",
                      questionId: null,
                      isBatch: true,
                    });
                    setFeedbackComment("");
                  }}
                  disabled={isActionLoading}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <ThumbsDown size={11} /> Batch Reject
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sessionFilter}
              onChange={(e) => {
                setSessionFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-7 px-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-violet-500"
            >
              <option value="all">All Sessions (Quiz &amp; Mock)</option>
              <option value="quiz">Quiz Session Only</option>
              <option value="mock">Mock Session Only</option>
            </select>

            <select
              value={formatFilter}
              onChange={(e) => {
                setFormatFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-7 px-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-violet-500"
            >
              <option value="all">All Formats</option>
              <option value="text">Text Only</option>
              <option value="image">Image Only</option>
              <option value="mixed">Text + Image</option>
            </select>
          </div>
        </div>

        {/* Main Question Review List */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 bg-slate-50/40 dark:bg-[#080d1a]">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center p-16 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-violet-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Loading review queue questions...
              </p>
            </div>
          ) : questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-16 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900/30">
              <CheckCircle2 size={36} className="text-emerald-600 dark:text-emerald-400 opacity-70" />
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Queue is Clear</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                  {statusTab === "pending_review"
                    ? "No expert submissions are currently awaiting review."
                    : "No questions match the current filter selection."}
                </p>
              </div>
            </div>
          ) : (
            questions.map((q) => {
              const isSelected = selectedIds.has(q.id);
              const content = parseContentWithFormat(q.statement);
              const isPending = q.status === "pending_review";
              const isApproved = q.status === "approved";
              const isRevision = q.status === "revision_requested";

              return (
                <div
                  key={q.id}
                  className={`p-4 rounded-2xl border transition-colors bg-white dark:bg-[#0d1527] space-y-3 ${
                    isSelected
                      ? "border-violet-500 ring-1 ring-violet-500/30"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  {/* Card Top Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleToggleSelectOne(q.id)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                        aria-label={`Select question ${q.question_code || q.id}`}
                      >
                        {isSelected ? (
                          <CheckSquare size={16} className="text-violet-600 dark:text-violet-400" />
                        ) : (
                          <Square size={16} className="text-slate-400 dark:text-slate-600" />
                        )}
                      </button>

                      <span className="font-mono text-xs font-semibold text-violet-700 dark:text-violet-300 px-2 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/20">
                        {q.question_code}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border ${
                          isApproved
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                            : isPending
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                            : isRevision
                            ? "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25"
                            : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                        }`}
                      >
                        {q.status.replace("_", " ")}
                      </span>

                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                        {content.format === "text" && <FileText size={10} />}
                        {content.format === "image" && <ImageIcon size={10} />}
                        {content.format === "mixed" && <Sparkles size={10} />}
                        <span>
                          {content.format === "text"
                            ? "Text Only"
                            : content.format === "image"
                            ? "Image Only"
                            : "Text + Image"}
                        </span>
                      </span>

                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/25 flex items-center gap-1">
                        <Upload size={10} />
                        <span>{getSubmissionSource(q)}</span>
                      </span>

                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        {q.session_type === "mock" ? "Mock Session" : "Quiz Session"}
                      </span>

                      {q.subject_name && (
                        <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/60">
                          {q.subject_name}
                        </span>
                      )}
                      {q.difficulty_name && (
                        <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/60">
                          {q.difficulty_name}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <User size={12} />
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {q.author_name || "Expert Author"}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold border border-amber-500/25">
                          Expert
                        </span>
                      </div>

                      <div className="flex items-center gap-1 text-[11px]">
                        <Calendar size={11} />
                        <span>{formatQuestionDate(q.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-7 space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                        Statement Content
                      </div>

                      {content.text && (
                        <div className="text-xs sm:text-sm text-slate-900 dark:text-slate-100 font-medium leading-relaxed break-words">
                          <QuestionRichText text={content.text} />
                        </div>
                      )}

                      {content.image && (
                        <div className="relative max-w-sm border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-[#0a1020] p-1 group">
                          <img
                            src={content.image}
                            alt="Question diagram"
                            className="max-h-36 object-contain rounded-lg cursor-zoom-in"
                            onClick={() => setZoomImage(content.image)}
                          />
                          <button
                            type="button"
                            onClick={() => setZoomImage(content.image)}
                            className="absolute bottom-2 right-2 p-1 rounded bg-black/75 hover:bg-black text-white text-[10px] font-semibold flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Maximize2 size={10} /> Enlarge
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-5 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                        Answer Options
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {(q.options || []).slice(0, 4).map((opt) => {
                          const isCorrect = opt.is_correct;
                          return (
                            <div
                              key={opt.option_key}
                              className={`p-2 rounded-xl border text-xs flex items-start gap-2 ${
                                isCorrect
                                  ? "border-emerald-300 dark:border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/[0.08] text-slate-900 dark:text-white"
                                  : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300"
                              }`}
                            >
                              <span
                                className={`w-5 h-5 rounded-md font-mono text-[10px] font-bold flex items-center justify-center shrink-0 border ${
                                  isCorrect
                                    ? "bg-emerald-600 text-white border-emerald-500"
                                    : "bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                }`}
                              >
                                {opt.option_key}
                              </span>

                              <div className="flex-1 min-w-0">
                                {opt.option_text && (
                                  <div className="text-[11px] font-medium truncate">
                                    <QuestionRichText text={opt.option_text} />
                                  </div>
                                )}
                                {opt.option_image_url && (
                                  <img
                                    src={opt.option_image_url}
                                    alt={`Option ${opt.option_key}`}
                                    className="max-h-12 object-contain rounded border border-slate-200 dark:border-slate-700 mt-1 cursor-zoom-in"
                                    onClick={() => setZoomImage(opt.option_image_url || null)}
                                  />
                                )}
                              </div>

                              {isCorrect && (
                                <Check
                                  size={12}
                                  className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {q.rejection_reason && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                      <AlertCircle size={14} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Moderation Feedback: </span>
                        <span>{q.rejection_reason}</span>
                      </div>
                    </div>
                  )}

                  {/* Card Bottom Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setInspectQuestion(q)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Eye size={12} /> Inspect Full Details
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSingleAction(q.id, "approved")}
                            disabled={isActionLoading}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Check size={13} /> Approve
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDialog({
                                open: true,
                                mode: "revision_requested",
                                questionId: q.id,
                              });
                              setFeedbackComment("");
                            }}
                            disabled={isActionLoading}
                            className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <MessageSquare size={13} /> Request Revision
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDialog({
                                open: true,
                                mode: "rejected",
                                questionId: q.id,
                              });
                              setFeedbackComment("");
                            }}
                            disabled={isActionLoading}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <X size={13} /> Reject
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSingleAction(q.id, "approved")}
                            disabled={isActionLoading || isApproved}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            Set Approved
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDialog({
                                open: true,
                                mode: "revision_requested",
                                questionId: q.id,
                              });
                              setFeedbackComment("");
                            }}
                            disabled={isActionLoading}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Re-open Review
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Bottom Bar */}
        <div className="px-5 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
          <div>
            Showing{" "}
            <span className="font-bold text-slate-900 dark:text-white">{questions.length}</span> of{" "}
            <span className="font-bold text-slate-900 dark:text-white">{totalCount}</span> questions
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={currentPage <= 1 || isLoading}
              className="px-3 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Previous
            </button>
            <span className="px-2 font-mono font-semibold text-slate-700 dark:text-slate-200">
              Page {currentPage}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => prev + 1)}
              disabled={questions.length < pageSize || isLoading}
              className="px-3 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </motion.div>

      {/* Moderation Feedback Dialog */}
      <AnimatePresence>
        {feedbackDialog.open && (
          <div className="fixed inset-0 z-[60] bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-lg bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl text-slate-900 dark:text-slate-100"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {feedbackDialog.mode === "revision_requested" ? (
                    <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-500/25 text-violet-600 dark:text-violet-300 flex items-center justify-center">
                      <MessageSquare size={16} />
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-600 dark:text-rose-300 flex items-center justify-center">
                      <AlertTriangle size={16} />
                    </div>
                  )}
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {feedbackDialog.mode === "revision_requested"
                      ? "Request Revision from Expert"
                      : "Reject Question"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFeedbackDialog({
                      open: false,
                      mode: "revision_requested",
                      questionId: null,
                    })
                  }
                  className="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Provide clear feedback for the author explaining what needs to be corrected (e.g., calculation error, formula syntax, or diagram legibility).
              </p>

              <textarea
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                placeholder="Enter feedback or revision requirements here..."
                rows={4}
                className="w-full resize-none px-3.5 py-2.5 bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setFeedbackDialog({
                      open: false,
                      mode: "revision_requested",
                      questionId: null,
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (feedbackDialog.isBatch) {
                      handleBatchAction(feedbackDialog.mode, feedbackComment);
                    } else if (feedbackDialog.questionId) {
                      handleSingleAction(
                        feedbackDialog.questionId,
                        feedbackDialog.mode,
                        feedbackComment
                      );
                    }
                    setFeedbackDialog({
                      open: false,
                      mode: "revision_requested",
                      questionId: null,
                    });
                  }}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer ${
                    feedbackDialog.mode === "revision_requested"
                      ? "bg-violet-600 hover:bg-violet-500"
                      : "bg-rose-600 hover:bg-rose-500"
                  }`}
                >
                  Submit Decision
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Granular Question Inspection Modal */}
      <AnimatePresence>
        {inspectQuestion &&
          (() => {
            const content = parseContentWithFormat(inspectQuestion.statement);
            const expContent = parseContentWithFormat(inspectQuestion.explanation);
            const isPending = inspectQuestion.status === "pending_review";
            const isApproved = inspectQuestion.status === "approved";
            const isRevision = inspectQuestion.status === "revision_requested";
            const submissionSrc = getSubmissionSource(inspectQuestion);

            return (
              <div className="fixed inset-0 z-[60] bg-slate-950/70 dark:bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
                <motion.div
                  initial={{ opacity: 0, scale: 0.97, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: 8 }}
                  className="w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100"
                >
                  {/* Modal Header */}
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-violet-700 dark:text-violet-300 px-2.5 py-1 rounded-lg bg-violet-500/10 border border-violet-500/25">
                        {inspectQuestion.question_code}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border ${
                          isApproved
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                            : isPending
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                            : isRevision
                            ? "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25"
                            : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                        }`}
                      >
                        {inspectQuestion.status.replace("_", " ")}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/25 flex items-center gap-1">
                        <Upload size={10} />
                        <span>{submissionSrc}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {inspectQuestion.session_type === "mock" ? "Mock Session" : "Quiz Session"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setInspectQuestion(null)}
                      className="p-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Modal Body */}
                  <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                          Subject
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-200">
                          {inspectQuestion.subject_name || "General"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                          Academic Class
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-200">
                          {inspectQuestion.class_name || "All Classes"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                          Difficulty
                        </span>
                        <span className="font-semibold text-amber-600 dark:text-amber-300">
                          {inspectQuestion.difficulty_name || "Medium"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                          Language
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-200">
                          {inspectQuestion.language_name || "English"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                          Scoring
                        </span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{inspectQuestion.marks} / -{inspectQuestion.negative_marks}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                          Author
                        </span>
                        <span className="font-semibold text-violet-700 dark:text-violet-300 truncate block">
                          {inspectQuestion.author_name || "Expert Author"}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                          <FileText size={13} className="text-violet-600 dark:text-violet-400" />
                          <span>Question Statement</span>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                          Format:{" "}
                          {content.format === "text"
                            ? "Text Only"
                            : content.format === "image"
                            ? "Image Only"
                            : "Text + Image"}
                        </span>
                      </div>

                      {content.text && (
                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 font-medium leading-relaxed break-words">
                          <QuestionRichText text={content.text} />
                        </div>
                      )}

                      {content.image && (
                        <div className="relative inline-block border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-slate-50 dark:bg-[#0a1020] p-1.5 group">
                          <img
                            src={content.image}
                            alt="Question statement diagram"
                            className="max-h-64 object-contain rounded-xl cursor-zoom-in"
                            onClick={() => setZoomImage(content.image)}
                          />
                          <button
                            type="button"
                            onClick={() => setZoomImage(content.image)}
                            className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/80 hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 transition-opacity cursor-pointer"
                          >
                            <Maximize2 size={12} /> Enlarge Diagram
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                        <span>Answer Options</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(inspectQuestion.options || []).slice(0, 4).map((opt) => {
                          const isCorrect = opt.is_correct;
                          return (
                            <div
                              key={opt.option_key}
                              className={`p-3.5 rounded-2xl border flex items-start gap-3 transition-colors ${
                                isCorrect
                                  ? "border-emerald-300 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/[0.08] text-slate-900 dark:text-white"
                                  : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300"
                              }`}
                            >
                              <span
                                className={`w-7 h-7 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 border mt-0.5 ${
                                  isCorrect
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
                                {opt.option_image_url && (
                                  <img
                                    src={opt.option_image_url}
                                    alt={`Option ${opt.option_key} diagram`}
                                    className="max-h-24 object-contain rounded-lg cursor-zoom-in border border-slate-200 dark:border-slate-700"
                                    onClick={() => setZoomImage(opt.option_image_url || null)}
                                  />
                                )}
                              </div>

                              {isCorrect && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold shrink-0">
                                  Correct
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {(expContent.text || expContent.image) && (
                      <div className="space-y-2 p-4 rounded-2xl bg-violet-50/70 dark:bg-violet-500/[0.05] border border-violet-200 dark:border-violet-500/20 text-xs">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                          <Sparkles size={13} />
                          <span>Step-by-Step Explanation</span>
                        </div>
                        {expContent.text && (
                          <div className="text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                            <QuestionRichText text={expContent.text} />
                          </div>
                        )}
                        {expContent.image && (
                          <img
                            src={expContent.image}
                            alt="Explanation diagram"
                            className="max-h-48 object-contain rounded-xl border border-slate-200 dark:border-slate-700 cursor-zoom-in mt-2"
                            onClick={() => setZoomImage(expContent.image)}
                          />
                        )}
                      </div>
                    )}

                    {inspectQuestion.rejection_reason && (
                      <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
                        <AlertCircle size={16} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold">Active Moderation Feedback: </span>
                          <span>{inspectQuestion.rejection_reason}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Submitted on {new Date(inspectQuestion.created_at).toLocaleString()}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              handleSingleAction(inspectQuestion.id, "approved");
                              setInspectQuestion(null);
                            }}
                            disabled={isActionLoading}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Check size={14} /> Approve &amp; Publish
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDialog({
                                open: true,
                                mode: "revision_requested",
                                questionId: inspectQuestion.id,
                              });
                              setFeedbackComment("");
                              setInspectQuestion(null);
                            }}
                            disabled={isActionLoading}
                            className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <MessageSquare size={14} /> Request Revision
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDialog({
                                open: true,
                                mode: "rejected",
                                questionId: inspectQuestion.id,
                              });
                              setFeedbackComment("");
                              setInspectQuestion(null);
                            }}
                            disabled={isActionLoading}
                            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <X size={14} /> Reject Question
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setFeedbackDialog({
                              open: true,
                              mode: "revision_requested",
                              questionId: inspectQuestion.id,
                            });
                            setFeedbackComment("");
                            setInspectQuestion(null);
                          }}
                          disabled={isActionLoading}
                          className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Re-open for Review
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })()}
      </AnimatePresence>

      {/* Image Zoom Modal */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div className="relative max-w-4xl max-h-[90vh] bg-black/95 p-2 rounded-2xl border border-white/15">
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              aria-label="Close diagram preview"
              className="absolute top-4 right-4 p-2 rounded-full bg-black/65 hover:bg-black text-white cursor-pointer"
            >
              <X size={18} />
            </button>
            <img
              src={zoomImage}
              alt="Diagram"
              className="max-h-[85vh] max-w-full object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
