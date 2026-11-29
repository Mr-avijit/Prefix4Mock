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
  RotateCcw,
  AlertCircle,
  Sparkles,
  HelpCircle,
  Eye,
  FileText,
  ImageIcon,
  Search,
  Filter,
  ChevronDown,
  Maximize2,
  Clock,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  CheckSquare,
  Square,
  ArrowRight,
  Upload
} from "lucide-react";
import { Question, QuestionStatus } from "@/types/question";
import { getQuestionsList, updateQuestionStatus, updateMultipleQuestionsStatus } from "@/lib/actions/question";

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
  metadata
}: ExpertQueueReviewModalProps) {
  // Questions list & loading
  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Filters & Search
  const [statusTab, setStatusTab] = useState<string>("pending_review");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sessionFilter, setSessionFilter] = useState<string>("all");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [formatFilter, setFormatFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Debounce search input by 300ms to eliminate keystroke-by-keystroke API spam
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Batch Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Action Dialogs State
  const [feedbackDialog, setFeedbackDialog] = useState<{
    open: boolean;
    mode: "rejected" | "revision_requested";
    questionId: string | null;
    isBatch?: boolean;
  }>({ open: false, mode: "revision_requested", questionId: null });
  const [feedbackComment, setFeedbackComment] = useState("");

  // Inspect / Detail Modal
  const [inspectQuestion, setInspectQuestion] = useState<Question | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  // Status Metrics inside queue
  const [queueMetrics, setQueueMetrics] = useState({
    pending: 0,
    revision: 0,
    rejected: 0,
    approved: 0
  });

  // Sequence counter to prevent out-of-order responses during rapid tab switching
  const queueSeqRef = useRef(0);

  const fetchQueueQuestions = useCallback(async () => {
    const seq = ++queueSeqRef.current;
    setIsLoading(true);
    try {
      const filters: any = {
        expert_only: true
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
      if (difficultyFilter !== "all") {
        filters.difficulty_id = difficultyFilter;
      }

      const res = await getQuestionsList({
        page: currentPage,
        limit: pageSize,
        filters
      });

      // Discard stale responses if a newer tab or filter request was issued
      if (seq !== queueSeqRef.current) {
        return;
      }

      if (res.success && Array.isArray(res.questions)) {
        let list: Question[] = res.questions;

        // In-memory filter for format if specified
        if (formatFilter !== "all") {
          list = list.filter((q) => {
            const parsed = parseContent(q.statement);
            if (formatFilter === "text") return !parsed.image;
            if (formatFilter === "image") return parsed.image && !parsed.text;
            if (formatFilter === "mixed") return parsed.image && parsed.text;
            return true;
          });
        }

        setQuestions(list);
        setTotalCount(formatFilter !== "all" ? list.length : (res.totalCount || list.length));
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
  }, [statusTab, debouncedSearch, sessionFilter, difficultyFilter, formatFilter, currentPage]);

  useEffect(() => {
    if (isOpen) {
      fetchQueueQuestions();
    }
  }, [isOpen, fetchQueueQuestions]);

  if (!isOpen) return null;

  // Helper: parse content format from statement JSON/text
  function parseContent(val: string | null) {
    if (!val) return { text: "", image: "", format: "text" as const };
    const trimmed = val.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed);
        const text = parsed.text || "";
        const image = parsed.image || "";
        const format = image && text ? ("mixed" as const) : image ? ("image" as const) : ("text" as const);
        return { text, image, format };
      } catch {}
    }
    return { text: val, image: "", format: "text" as const };
  }

  function getSubmissionSource(q: Question): string {
    const reviews = (q as any).reviews || [];
    const submittedReview = reviews.find((r: any) => r.action === "submitted");
    if (submittedReview?.comment?.includes("Bulk Question Upload")) return "Bulk Upload";
    if (submittedReview?.comment?.includes("Bulk Question Entry")) return "Bulk Entry";
    if (submittedReview?.comment?.includes("Single Question Entry")) return "Single Entry";
    return "Expert Entry";
  }

  // Handle single question review action
  const handleSingleAction = async (questionId: string, status: QuestionStatus, comment: string = "") => {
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

  // Handle batch review action
  const handleBatchAction = async (status: QuestionStatus, comment: string = "") => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setIsActionLoading(true);
    try {
      const res = await updateMultipleQuestionsStatus(ids, status, comment);
      if (res.success) {
        toast.success(`Successfully updated ${ids.length} questions to ${status.replace("_", " ")}.`);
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

  // Select all visible toggle
  const handleToggleSelectAll = () => {
    if (selectedIds.size === questions.length && questions.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(questions.map(q => q.id)));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden select-text">
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 10 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-7xl h-[94vh] bg-[#0c1222] border border-white/[0.1] rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100 relative"
      >
        {/* ── Top Header ─────────────────────────────────────────────── */}
        <div className="px-6 py-4 border-b border-white/[0.08] bg-white/[0.02] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shadow-lg shadow-amber-500/10">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Expert Question Review Queue
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase tracking-wider">
                  Admin Moderation
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Centralized review workflow for all expert submissions across Single Entry, Bulk Entry, and Bulk Upload.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-400 hover:text-white border border-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* ── Status Tabs & Quick Filters Bar ────────────────────────── */}
        <div className="px-6 py-3 border-b border-white/[0.08] bg-black/20 flex flex-wrap items-center justify-between gap-3 shrink-0">
          
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {[
              { key: "pending_review", label: "Pending Review", icon: Clock, color: "text-amber-400" },
              { key: "all", label: "All Questions", icon: Layers, color: "text-slate-300" },
              { key: "revision_requested", label: "Needs Revision", icon: AlertCircle, color: "text-purple-400" },
              { key: "approved", label: "Approved", icon: CheckCircle2, color: "text-emerald-400" },
              { key: "rejected", label: "Rejected", icon: AlertTriangle, color: "text-rose-400" },
            ].map(tab => {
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
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    isSelected
                      ? "bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-500/20"
                      : "bg-white/[0.03] text-slate-400 hover:text-white border-white/[0.06] hover:bg-white/[0.06]"
                  }`}
                >
                  <Icon size={13} className={isSelected ? "text-white" : tab.color} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative min-w-[220px] max-w-sm flex-1 sm:flex-none">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search code, text, expert..."
              className="w-full pl-8 pr-3 py-1.5 bg-black/40 border border-white/[0.1] rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
            />
          </div>

        </div>

        {/* ── Secondary Filters & Batch Action Bar ──────────────────── */}
        <div className="px-6 py-2.5 border-b border-white/[0.06] bg-white/[0.01] flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          
          {/* Select all & Batch Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer select-none"
            >
              {selectedIds.size > 0 && selectedIds.size === questions.length ? (
                <CheckSquare size={14} className="text-indigo-400" />
              ) : (
                <Square size={14} className="text-slate-500" />
              )}
              <span>Select All Visible</span>
            </button>

            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2 pl-2 border-l border-white/[0.1]">
                <span className="text-[11px] font-mono text-indigo-300 font-bold">
                  {selectedIds.size} selected
                </span>

                <button
                  type="button"
                  onClick={() => handleBatchAction("approved")}
                  disabled={isActionLoading}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer"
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
                      isBatch: true
                    });
                    setFeedbackComment("");
                  }}
                  disabled={isActionLoading}
                  className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer"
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
                      isBatch: true
                    });
                    setFeedbackComment("");
                  }}
                  disabled={isActionLoading}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                >
                  <ThumbsDown size={11} /> Batch Reject
                </button>
              </div>
            )}
          </div>

          {/* Type & Format Dropdowns */}
          <div className="flex items-center gap-2">
            <select
              value={sessionFilter}
              onChange={e => {
                setSessionFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-7 px-2.5 bg-black/40 border border-white/[0.08] rounded-lg text-[11px] font-semibold text-slate-300 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Sessions (Quiz & Mock)</option>
              <option value="quiz">Quiz Session Only</option>
              <option value="mock">Mock Session Only</option>
            </select>

            <select
              value={formatFilter}
              onChange={e => {
                setFormatFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-7 px-2.5 bg-black/40 border border-white/[0.08] rounded-lg text-[11px] font-semibold text-slate-300 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Formats</option>
              <option value="text">Text Only</option>
              <option value="image">Image Only</option>
              <option value="mixed">Text + Image</option>
            </select>
          </div>

        </div>

        {/* ── Main Question Review List ──────────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.1) transparent" }}>
          {isLoading ? (
            <div className="flex flex-col items-center justify-center p-16 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-slate-400 font-medium">Loading review queue questions...</p>
            </div>
          ) : questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-16 text-center space-y-3 border border-dashed border-white/[0.08] rounded-2xl bg-white/[0.01]">
              <CheckCircle2 size={36} className="text-emerald-400 opacity-60" />
              <div>
                <h4 className="text-sm font-bold text-white">Queue is Clear</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  {statusTab === "pending_review"
                    ? "No expert submissions are currently awaiting review."
                    : "No questions match the current filter selection."}
                </p>
              </div>
            </div>
          ) : (
            questions.map((q) => {
              const isSelected = selectedIds.has(q.id);
              const content = parseContent(q.statement);
              const isPending = q.status === "pending_review";
              const isApproved = q.status === "approved";
              const isRejected = q.status === "rejected";
              const isRevision = q.status === "revision_requested";

              return (
                <div
                  key={q.id}
                  className={`p-4 rounded-2xl border transition-all duration-200 bg-white/[0.02] space-y-3 ${
                    isSelected
                      ? "border-indigo-500/60 ring-1 ring-indigo-500/30 bg-indigo-500/[0.02]"
                      : "border-white/[0.08] hover:border-white/[0.15]"
                  }`}
                >
                  {/* Card Top Row: Checkbox, Code, Badges, Author, Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-white/[0.06]">
                    
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleToggleSelectOne(q.id)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare size={16} className="text-indigo-400" />
                        ) : (
                          <Square size={16} className="text-slate-600" />
                        )}
                      </button>

                      {/* Question Code */}
                      <span className="font-mono text-xs font-bold text-indigo-300 px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/20">
                        {q.question_code}
                      </span>

                      {/* Status Badge */}
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                        isApproved
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : isPending
                          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                          : isRevision
                          ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                          : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                      }`}>
                        {q.status.replace("_", " ")}
                      </span>

                      {/* Format Badge */}
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/[0.04] text-slate-300 border border-white/[0.08] flex items-center gap-1">
                        {content.format === "text" && <FileText size={10} />}
                        {content.format === "image" && <ImageIcon size={10} />}
                        {content.format === "mixed" && <Sparkles size={10} />}
                        <span>{content.format === "text" ? "Text Only" : content.format === "image" ? "Image Only" : "Text + Image"}</span>
                      </span>

                      {/* Submission Source Badge */}
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-300 border border-indigo-500/25 flex items-center gap-1">
                        <Upload size={10} />
                        <span>{getSubmissionSource(q)}</span>
                      </span>

                      {/* Session Badge */}
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white/[0.03] text-slate-400 border border-white/[0.06] capitalize">
                        {q.session_type === "mock" ? "Mock Session" : "Quiz Session"}
                      </span>

                      {/* Subject & Difficulty */}
                      {q.subject_name && (
                        <span className="text-[10px] text-slate-400 font-semibold px-2 py-0.5 rounded bg-white/[0.03]">
                          {q.subject_name}
                        </span>
                      )}
                      {q.difficulty_name && (
                        <span className="text-[10px] text-slate-400 font-semibold px-2 py-0.5 rounded bg-white/[0.03]">
                          {q.difficulty_name}
                        </span>
                      )}
                    </div>

                    {/* Author & Submission Time */}
                    <div className="flex items-center gap-3 text-xs text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <User size={12} className="text-slate-400" />
                        <span className="font-semibold text-slate-200">
                          {q.author_name || "Expert Author"}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 font-bold border border-amber-500/25">
                          Expert
                        </span>
                      </div>

                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Calendar size={11} />
                        <span>{new Date(q.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>

                  </div>

                  {/* Card Body: Statement & Options */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    
                    {/* Statement Area (Col 7) */}
                    <div className="lg:col-span-7 space-y-2">
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 select-none">
                        Statement Content
                      </div>

                      {content.text && (
                        <p className="text-xs sm:text-sm text-slate-100 font-medium leading-relaxed break-words whitespace-pre-wrap">
                          {content.text}
                        </p>
                      )}

                      {content.image && (
                        <div className="relative max-w-sm border border-white/[0.08] rounded-xl overflow-hidden bg-black/40 p-1 group">
                          <img
                            src={content.image}
                            alt="Question diagram"
                            className="max-h-36 object-contain rounded-lg cursor-zoom-in"
                            onClick={() => setZoomImage(content.image)}
                          />
                          <button
                            type="button"
                            onClick={() => setZoomImage(content.image)}
                            className="absolute bottom-2 right-2 p-1 rounded bg-black/70 hover:bg-black text-white text-[9px] font-bold flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Maximize2 size={10} /> Enlarge
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Options Grid (Col 5) */}
                    <div className="lg:col-span-5 space-y-1.5">
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 select-none">
                        Answer Options
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {(q.options || []).slice(0, 4).map(opt => {
                          const isCorrect = opt.is_correct;
                          return (
                            <div
                              key={opt.option_key}
                              className={`p-2 rounded-xl border text-xs flex items-start gap-2 ${
                                isCorrect
                                  ? "border-emerald-500/60 bg-emerald-500/[0.08] text-white"
                                  : "border-white/[0.06] bg-black/20 text-slate-300"
                              }`}
                            >
                              <span className={`w-5 h-5 rounded-md font-mono text-[10px] font-bold flex items-center justify-center shrink-0 border ${
                                isCorrect
                                  ? "bg-emerald-500 text-white border-emerald-400"
                                  : "bg-white/[0.05] text-slate-400 border-white/[0.08]"
                              }`}>
                                {opt.option_key}
                              </span>

                              <div className="flex-1 min-w-0">
                                {opt.option_text && (
                                  <p className="text-[11px] font-medium truncate">
                                    {opt.option_text}
                                  </p>
                                )}
                                {opt.option_image_url && (
                                  <img
                                    src={opt.option_image_url}
                                    alt={`Option ${opt.option_key}`}
                                    className="max-h-12 object-contain rounded border border-white/10 mt-1 cursor-zoom-in"
                                    onClick={() => setZoomImage(opt.option_image_url || null)}
                                  />
                                )}
                              </div>

                              {isCorrect && (
                                <Check size={12} className="text-emerald-400 shrink-0 mt-0.5" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                  </div>

                  {/* Rejection / Revision Note Banner if exists */}
                  {q.rejection_reason && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-2">
                      <AlertCircle size={14} className="text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Moderation Feedback: </span>
                        <span>{q.rejection_reason}</span>
                      </div>
                    </div>
                  )}

                  {/* Card Bottom Row: Action Buttons */}
                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs">
                    
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectQuestion(q)}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white border border-white/[0.08] text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <Eye size={12} /> Inspect Full Details
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {isPending && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSingleAction(q.id, "approved")}
                            disabled={isActionLoading}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-emerald-500/20 transition-all cursor-pointer"
                          >
                            <Check size={13} /> Approve
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDialog({
                                open: true,
                                mode: "revision_requested",
                                questionId: q.id
                              });
                              setFeedbackComment("");
                            }}
                            disabled={isActionLoading}
                            className="px-3 py-1.5 rounded-xl bg-purple-600/80 hover:bg-purple-600 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <MessageSquare size={13} /> Request Revision
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDialog({
                                open: true,
                                mode: "rejected",
                                questionId: q.id
                              });
                              setFeedbackComment("");
                            }}
                            disabled={isActionLoading}
                            className="px-3 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <X size={13} /> Reject
                          </button>
                        </>
                      )}

                      {!isPending && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSingleAction(q.id, "approved")}
                            disabled={isActionLoading || isApproved}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/25 text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            Set Approved
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDialog({
                                open: true,
                                mode: "revision_requested",
                                questionId: q.id
                              });
                              setFeedbackComment("");
                            }}
                            disabled={isActionLoading}
                            className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border border-white/[0.08] text-[11px] font-semibold cursor-pointer"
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

        {/* ── Sticky Bottom Bar: Pagination & Metrics ────────────────── */}
        <div className="px-6 py-3 border-t border-white/[0.08] bg-black/30 flex items-center justify-between text-xs text-slate-400 shrink-0">
          <div>
            Showing <span className="font-bold text-white">{questions.length}</span> of{" "}
            <span className="font-bold text-white">{totalCount}</span> questions
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage <= 1 || isLoading}
              className="px-3 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Previous
            </button>
            <span className="px-2 font-mono font-bold text-slate-200">
              Page {currentPage}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage(prev => prev + 1)}
              disabled={questions.length < pageSize || isLoading}
              className="px-3 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>

      </motion.div>

      {/* ── Moderation Feedback Dialog (Reject / Revision) ─────────── */}
      <AnimatePresence>
        {feedbackDialog.open && (
          <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-[#0e1628] border border-white/[0.1] rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {feedbackDialog.mode === "revision_requested" ? (
                    <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-500/30 text-purple-300 flex items-center justify-center">
                      <MessageSquare size={16} />
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center justify-center">
                      <AlertTriangle size={16} />
                    </div>
                  )}
                  <h3 className="text-sm font-bold text-white">
                    {feedbackDialog.mode === "revision_requested" ? "Request Revision from Expert" : "Reject Question"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedbackDialog({ open: false, mode: "revision_requested", questionId: null })}
                  className="text-slate-400 hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Provide clear feedback for the author explaining what needs to be corrected (e.g. calculation error, incorrect formula, or unreadable diagram).
              </p>

              <textarea
                value={feedbackComment}
                onChange={e => setFeedbackComment(e.target.value)}
                placeholder="Enter feedback or revision requirements here..."
                rows={4}
                className="w-full resize-none px-3.5 py-2.5 bg-black/50 border border-white/[0.1] rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFeedbackDialog({ open: false, mode: "revision_requested", questionId: null })}
                  className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (feedbackDialog.isBatch) {
                      handleBatchAction(feedbackDialog.mode, feedbackComment);
                    } else if (feedbackDialog.questionId) {
                      handleSingleAction(feedbackDialog.questionId, feedbackDialog.mode, feedbackComment);
                    }
                    setFeedbackDialog({ open: false, mode: "revision_requested", questionId: null });
                  }}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-bold ${
                    feedbackDialog.mode === "revision_requested"
                      ? "bg-purple-600 hover:bg-purple-500 shadow-md shadow-purple-500/25"
                      : "bg-rose-600 hover:bg-rose-500 shadow-md shadow-rose-500/25"
                  }`}
                >
                  Submit Decision
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Granular Question Inspection Modal ──────────────────────── */}
      <AnimatePresence>
        {inspectQuestion && (() => {
          const content = parseContent(inspectQuestion.statement);
          const expContent = parseContent(inspectQuestion.explanation);
          const isPending = inspectQuestion.status === "pending_review";
          const isApproved = inspectQuestion.status === "approved";
          const isRevision = inspectQuestion.status === "revision_requested";
          const submissionSrc = getSubmissionSource(inspectQuestion);

          return (
            <div className="fixed inset-0 z-60 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                className="w-full max-w-4xl max-h-[92vh] bg-[#0c1324] border border-white/[0.12] rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
              >
                {/* Modal Header */}
                <div className="px-6 py-4 border-b border-white/[0.08] bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-mono text-xs font-bold text-indigo-300 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30">
                      {inspectQuestion.question_code}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                      isApproved
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        : isPending
                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        : isRevision
                        ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                        : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                    }`}>
                      {inspectQuestion.status.replace("_", " ")}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-300 border border-indigo-500/25 flex items-center gap-1">
                      <Upload size={10} />
                      <span>{submissionSrc}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white/[0.04] text-slate-300 border border-white/[0.08]">
                      {inspectQuestion.session_type === "mock" ? "Mock Session" : "Quiz Session"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectQuestion(null)}
                    className="p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Modal Scrollable Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.1) transparent" }}>
                  
                  {/* Taxonomy & Metadata Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Subject</span>
                      <span className="font-semibold text-slate-200">{inspectQuestion.subject_name || "General"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Academic Class</span>
                      <span className="font-semibold text-slate-200">{inspectQuestion.class_name || "All Classes"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Difficulty</span>
                      <span className="font-semibold text-amber-300">{inspectQuestion.difficulty_name || "Medium"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Language</span>
                      <span className="font-semibold text-slate-200">{inspectQuestion.language_name || "English"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Scoring Scheme</span>
                      <span className="font-semibold text-emerald-400">+{inspectQuestion.marks} / -{inspectQuestion.negative_marks}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Author</span>
                      <span className="font-semibold text-indigo-300 truncate block">{inspectQuestion.author_name || "Expert Author"}</span>
                    </div>
                  </div>

                  {/* Statement Content */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-[11px] font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <FileText size={13} className="text-indigo-400" />
                        <span>Question Statement</span>
                      </div>
                      <span className="text-[10px] font-bold text-slate-400 bg-white/[0.04] px-2 py-0.5 rounded border border-white/[0.08]">
                        Format: {content.format === "text" ? "Text Only" : content.format === "image" ? "Image Only" : "Text + Image"}
                      </span>
                    </div>

                    {content.text && (
                      <div className="p-4 rounded-2xl bg-black/30 border border-white/[0.08] text-sm text-slate-100 font-medium leading-relaxed break-words whitespace-pre-wrap">
                        {content.text}
                      </div>
                    )}

                    {content.image && (
                      <div className="relative inline-block border border-white/[0.1] rounded-2xl overflow-hidden bg-black/40 p-1.5 group">
                        <img
                          src={content.image}
                          alt="Question statement diagram"
                          className="max-h-64 object-contain rounded-xl cursor-zoom-in"
                          onClick={() => setZoomImage(content.image)}
                        />
                        <button
                          type="button"
                          onClick={() => setZoomImage(content.image)}
                          className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/80 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 shadow transition-all cursor-pointer"
                        >
                          <Maximize2 size={12} /> Click to Enlarge Diagram
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Answer Options Grid */}
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-emerald-400" />
                      <span>Answer Options (Single Choice MCQ)</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(inspectQuestion.options || []).slice(0, 4).map(opt => {
                        const isCorrect = opt.is_correct;
                        return (
                          <div
                            key={opt.option_key}
                            className={`p-3.5 rounded-2xl border flex items-start gap-3 transition-all ${
                              isCorrect
                                ? "border-emerald-500/70 bg-emerald-500/[0.08] ring-1 ring-emerald-500/30 text-white"
                                : "border-white/[0.08] bg-black/25 text-slate-300"
                            }`}
                          >
                            <span className={`w-7 h-7 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 border mt-0.5 ${
                              isCorrect
                                ? "bg-emerald-500 text-white border-emerald-400 shadow-md shadow-emerald-500/30"
                                : "bg-white/[0.05] text-slate-300 border-white/[0.1]"
                            }`}>
                              {opt.option_key}
                            </span>

                            <div className="flex-1 min-w-0 space-y-1.5">
                              {opt.option_text && (
                                <p className="text-xs sm:text-sm font-semibold text-slate-100 break-words">
                                  {opt.option_text}
                                </p>
                              )}
                              {opt.option_image_url && (
                                <div className="relative inline-block border border-white/10 rounded-xl overflow-hidden bg-black/40 p-1 group">
                                  <img
                                    src={opt.option_image_url}
                                    alt={`Option ${opt.option_key} diagram`}
                                    className="max-h-24 object-contain rounded-lg cursor-zoom-in"
                                    onClick={() => setZoomImage(opt.option_image_url || null)}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setZoomImage(opt.option_image_url || null)}
                                    className="absolute bottom-1 right-1 p-1 rounded bg-black/70 text-white text-[9px] font-bold opacity-0 group-hover:opacity-100 transition-opacity"
                                  >
                                    <Maximize2 size={10} />
                                  </button>
                                </div>
                              )}
                            </div>

                            {isCorrect && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold shrink-0">
                                Correct Answer
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step-by-Step Explanation */}
                  {(expContent.text || expContent.image) && (
                    <div className="space-y-2 p-4 rounded-2xl bg-indigo-500/[0.04] border border-indigo-500/20 text-xs">
                      <div className="text-[11px] font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                        <Sparkles size={13} className="text-indigo-400" />
                        <span>Step-by-Step Explanation</span>
                      </div>
                      {expContent.text && (
                        <p className="text-slate-200 leading-relaxed break-words whitespace-pre-wrap">
                          {expContent.text}
                        </p>
                      )}
                      {expContent.image && (
                        <img
                          src={expContent.image}
                          alt="Explanation diagram"
                          className="max-h-48 object-contain rounded-xl border border-white/10 cursor-zoom-in mt-2"
                          onClick={() => setZoomImage(expContent.image)}
                        />
                      )}
                    </div>
                  )}

                  {/* Prior Moderation Reason */}
                  {inspectQuestion.rejection_reason && (
                    <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-2.5">
                      <AlertCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Active Moderation Feedback: </span>
                        <span>{inspectQuestion.rejection_reason}</span>
                      </div>
                    </div>
                  )}

                </div>

                {/* Modal Footer with Immediate Moderation Actions */}
                <div className="px-6 py-4 border-t border-white/[0.08] bg-black/40 flex items-center justify-between gap-3 shrink-0">
                  <div className="text-xs text-slate-400">
                    Submitted on {new Date(inspectQuestion.created_at).toLocaleString()}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {isPending ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            handleSingleAction(inspectQuestion.id, "approved");
                            setInspectQuestion(null);
                          }}
                          disabled={isActionLoading}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/25 transition-all cursor-pointer"
                        >
                          <Check size={14} /> Approve & Publish
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFeedbackDialog({
                              open: true,
                              mode: "revision_requested",
                              questionId: inspectQuestion.id
                            });
                            setFeedbackComment("");
                            setInspectQuestion(null);
                          }}
                          disabled={isActionLoading}
                          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <MessageSquare size={14} /> Request Revision
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFeedbackDialog({
                              open: true,
                              mode: "rejected",
                              questionId: inspectQuestion.id
                            });
                            setFeedbackComment("");
                            setInspectQuestion(null);
                          }}
                          disabled={isActionLoading}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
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
                            questionId: inspectQuestion.id
                          });
                          setFeedbackComment("");
                          setInspectQuestion(null);
                        }}
                        disabled={isActionLoading}
                        className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-slate-200 border border-white/[0.1] text-xs font-semibold cursor-pointer"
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

      {/* ── Image Zoom Modal ───────────────────────────────────────── */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-70 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div className="relative max-w-4xl max-h-[90vh] bg-black/95 p-2 rounded-2xl border border-white/20">
            <button
              onClick={() => setZoomImage(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-black/60 hover:bg-black text-white"
            >
              <X size={18} />
            </button>
            <img src={zoomImage} alt="Diagram" className="max-h-[85vh] max-w-full object-contain rounded-xl" />
          </div>
        </div>
      )}

    </div>
  );
}
