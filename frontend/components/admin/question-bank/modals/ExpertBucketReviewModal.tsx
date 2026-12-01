"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import {
  X,
  Check,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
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
  Edit2,
  Clock,
  ThumbsUp,
  ThumbsDown,
  Lock,
  Send,
  Search,
  Filter
} from "lucide-react";

import {
  getMockBuckets,
  getMockBucketDetails,
  submitMockBucket,
  reviewBucketQuestion,
  approveEntireMockBucket,
} from "@/lib/actions/question";
import QuestionRichText from "../QuestionRichText";
import UserAvatar from "@/components/shared/profile/UserAvatar";
import { resolveQuestionAuthor } from "@/lib/utils/questionAuthor";
import { QuestionAuthor } from "@/types/question";

interface BucketStats {
  totalCount: number;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
  draftCount: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
}

interface BucketQuestion {
  questionNumber: number;
  id: string;
  question_code: string;
  created_by?: string | null;
  author?: QuestionAuthor;
  author_name?: string;
  author_avatar?: string | null;
  author_role?: string;
  statement: string | null;
  explanation: string | null;
  question_type: string;
  difficulty_id: string;
  difficulty_name: string;
  difficulty_code: string;
  language_name: string;
  marks: number;
  negative_marks: number;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  options: Array<{
    id: string;
    option_key: string;
    option_text: string | null;
    is_correct: boolean;
    sort_order: number;
  }>;
  media: Array<{
    id: string;
    storage_key: string;
    public_url: string | null;
    media_type: string;
  }>;
  latest_review?: {
    action: string;
    comment: string | null;
    created_at: string;
  } | null;
}

interface BucketItem {
  id: string;
  bucket_code: string;
  expert_id: string;
  expert_name: string;
  expert_avatar?: string | null;
  mock_id?: string | null;
  mock_code?: string | null;
  session_name: string;
  session_datetime?: string | null;
  status: string;
  submitted_at?: string | null;
  reviewer_id?: string | null;
  reviewed_at?: string | null;
  admin_notes?: string | null;
  created_at: string;
  updated_at: string;
  stats: BucketStats;
  questions?: BucketQuestion[];
}

interface ExpertBucketReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  role: "admin" | "expert";
  initialBucketId?: string;
  onEditQuestion?: (questionId: string) => void;
}

export default function ExpertBucketReviewModal({
  isOpen,
  onClose,
  role,
  initialBucketId,
  onEditQuestion,
}: ExpertBucketReviewModalProps) {
  const [buckets, setBuckets] = useState<BucketItem[]>([]);
  const [selectedBucketId, setSelectedBucketId] = useState<string | null>(initialBucketId || null);
  const [activeBucket, setActiveBucket] = useState<BucketItem | null>(null);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);

  const [isLoadingBuckets, setIsLoadingBuckets] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Status Filter for Buckets Sidebar
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Reject Dialog State
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectFeedback, setRejectFeedback] = useState("");

  // Bulk Approve Confirmation Dialog
  const [bulkApproveConfirmOpen, setBulkApproveConfirmOpen] = useState(false);

  // Submit Bucket Confirmation Dialog (Expert)
  const [submitBucketConfirmOpen, setSubmitBucketConfirmOpen] = useState(false);

  // Load Buckets List
  const fetchBuckets = async () => {
    setIsLoadingBuckets(true);
    try {
      const res = await getMockBuckets({
        status: statusFilter !== "all" ? statusFilter : undefined,
        search: searchQuery.trim() || undefined,
      });

      if (res.success && Array.isArray(res.buckets)) {
        setBuckets(res.buckets);
        if (!selectedBucketId && res.buckets.length > 0) {
          setSelectedBucketId(res.buckets[0].id);
        } else if (selectedBucketId) {
          const found = res.buckets.find((b: BucketItem) => b.id === selectedBucketId);
          if (!found && res.buckets.length > 0) {
            setSelectedBucketId(res.buckets[0].id);
          }
        }
      }
    } catch {
      toast.error("Failed to load submission buckets");
    } finally {
      setIsLoadingBuckets(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchBuckets();
    }
  }, [isOpen, statusFilter, searchQuery]);

  // Load Bucket Details when selectedBucketId changes
  const fetchBucketDetails = async (bucketId: string) => {
    setIsLoadingDetails(true);
    try {
      const res = await getMockBucketDetails(bucketId);
      if (res.success && res.bucket) {
        setActiveBucket(res.bucket);
        setActiveQuestionIndex(0);
      } else {
        toast.error(res.error || "Failed to load bucket details");
      }
    } catch {
      toast.error("Error retrieving bucket questions");
    } finally {
      setIsLoadingDetails(false);
    }
  };

  useEffect(() => {
    if (selectedBucketId && isOpen) {
      fetchBucketDetails(selectedBucketId);
    }
  }, [selectedBucketId, isOpen]);

  if (!isOpen) return null;

  const currentQuestions = activeBucket?.questions || [];
  const currentQuestion = currentQuestions[activeQuestionIndex];

  // Helper to parse Statement or Explanation text/image
  const parseJsonContent = (content: string | null) => {
    if (!content) return { text: "", image: "" };
    const trimmed = content.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed);
        return {
          text: parsed.text || "",
          image: parsed.image || "",
        };
      } catch {}
    }
    return { text: content, image: "" };
  };

  // Status Badge Helper
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
            <CheckCircle2 size={11} /> Approved
          </span>
        );
      case "rejected":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center gap-1">
            <AlertCircle size={11} /> Rejected
          </span>
        );
      case "pending_review":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center gap-1">
            <Clock size={11} /> Pending Review
          </span>
        );
      case "partially_reviewed":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center gap-1">
            <Clock size={11} /> In Progress
          </span>
        );
      case "partially_rejected":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-500/15 text-orange-400 border border-orange-500/30 flex items-center gap-1">
            <AlertCircle size={11} /> Fix Required
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-500/15 text-slate-400 border border-slate-500/30 flex items-center gap-1">
            <Clock size={11} /> Draft
          </span>
        );
    }
  };

  // Difficulty Badge Helper
  const getDifficultyBadge = (code: string, name: string) => {
    const isEasy = code?.toLowerCase() === "easy";
    const isHard = code?.toLowerCase() === "hard";
    return (
      <span
        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
          isEasy
            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
            : isHard
            ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
            : "bg-amber-500/15 text-amber-300 border-amber-500/30"
        }`}
      >
        {name || "Medium"}
      </span>
    );
  };

  // Handlers
  const handleApproveCurrentQuestion = async () => {
    if (!activeBucket || !currentQuestion) return;
    setIsActionLoading(true);
    try {
      const res = await reviewBucketQuestion(activeBucket.id, currentQuestion.id, "approved");
      if (res.success) {
        toast.success(`Question #${currentQuestion.questionNumber} approved.`);
        await fetchBucketDetails(activeBucket.id);
        await fetchBuckets();
        if (activeQuestionIndex < currentQuestions.length - 1) {
          setActiveQuestionIndex(prev => prev + 1);
        }
      } else {
        toast.error(res.error || "Failed to approve question");
      }
    } catch {
      toast.error("Error approving question");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleOpenRejectDialog = () => {
    setRejectFeedback("");
    setRejectDialogOpen(true);
  };

  const handleConfirmRejectQuestion = async () => {
    if (!activeBucket || !currentQuestion) return;
    if (!rejectFeedback.trim()) {
      toast.error("Rejection feedback is mandatory.");
      return;
    }

    setIsActionLoading(true);
    try {
      const res = await reviewBucketQuestion(
        activeBucket.id,
        currentQuestion.id,
        "rejected",
        rejectFeedback.trim()
      );
      if (res.success) {
        toast.success(`Question #${currentQuestion.questionNumber} marked as rejected.`);
        setRejectDialogOpen(false);
        await fetchBucketDetails(activeBucket.id);
        await fetchBuckets();
        if (activeQuestionIndex < currentQuestions.length - 1) {
          setActiveQuestionIndex(prev => prev + 1);
        }
      } else {
        toast.error(res.error || "Failed to reject question");
      }
    } catch {
      toast.error("Error rejecting question");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleApproveEntireBucket = async () => {
    if (!activeBucket) return;
    setIsActionLoading(true);
    try {
      const res = await approveEntireMockBucket(activeBucket.id);
      if (res.success) {
        toast.success(`Entire bucket ${activeBucket.bucket_code} approved!`);
        setBulkApproveConfirmOpen(false);
        await fetchBucketDetails(activeBucket.id);
        await fetchBuckets();
      } else {
        toast.error(res.error || "Failed to bulk approve bucket");
      }
    } catch {
      toast.error("Error approving bucket");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSubmitBucketForApproval = async () => {
    if (!activeBucket) return;
    setIsActionLoading(true);
    try {
      const res = await submitMockBucket(activeBucket.id);
      if (res.success) {
        toast.success(res.message || "Bucket submitted to Admin for approval.");
        setSubmitBucketConfirmOpen(false);
        await fetchBucketDetails(activeBucket.id);
        await fetchBuckets();
      } else {
        toast.error(res.error || "Failed to submit bucket");
      }
    } catch {
      toast.error("Error submitting bucket");
    } finally {
      setIsActionLoading(false);
    }
  };

  const stmtParsed = currentQuestion ? parseJsonContent(currentQuestion.statement) : { text: "", image: "" };
  const expParsed = currentQuestion ? parseJsonContent(currentQuestion.explanation) : { text: "", image: "" };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-text">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm"
      />

      {/* Main Shell */}
      <motion.div
        initial={{ scale: 0.98, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.98, opacity: 0, y: 10 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-[1240px] h-[92vh] max-h-[880px] bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden z-10 text-slate-900 dark:text-slate-100"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/25 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
              <Layers size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                  {role === "admin"
                    ? "Expert Mock Question Bucket Review"
                    : "Mock Submission Bucket Inspector"}
                </h3>
                {activeBucket && getStatusBadge(activeBucket.status)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {role === "admin"
                  ? "Sequential moderator queue for reviewing Expert-submitted Mock sessions."
                  : "Inspect, verify, and submit your Mock session questions for Admin review."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {role === "admin" && activeBucket && activeBucket.status !== "approved" && (
              <button
                type="button"
                onClick={() => setBulkApproveConfirmOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 size={14} />
                Approve Entire Bucket
              </button>
            )}

            {role === "expert" &&
              activeBucket &&
              activeBucket.status !== "pending_review" &&
              activeBucket.status !== "approved" && (
                <button
                  type="button"
                  onClick={() => setSubmitBucketConfirmOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Send size={13} />
                  Submit Bucket for Approval
                </button>
              )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close bucket review modal"
              className="p-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[320px_1fr] overflow-hidden">
          {/* Left Column: Buckets List */}
          <div className="border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0a1020] flex flex-col overflow-hidden">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search bucket code or session..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {["all", "pending_review", "draft", "approved", "rejected"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold whitespace-nowrap capitalize transition-colors cursor-pointer ${
                      statusFilter === st
                        ? "bg-violet-600 text-white"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
                    }`}
                  >
                    {st === "pending_review" ? "Pending" : st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {isLoadingBuckets ? (
                <div className="p-6 text-center text-xs text-slate-500">Loading buckets...</div>
              ) : buckets.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No submission buckets found.
                </div>
              ) : (
                buckets.map((b) => {
                  const isSelected = selectedBucketId === b.id;
                  return (
                    <div
                      key={b.id}
                      onClick={() => setSelectedBucketId(b.id)}
                      className={`p-3 rounded-xl border transition-colors cursor-pointer text-left ${
                        isSelected
                          ? "bg-violet-50 dark:bg-violet-500/15 border-violet-300 dark:border-violet-500/40"
                          : "bg-white dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="font-mono text-[10px] font-bold text-violet-700 dark:text-violet-400">
                          {b.bucket_code}
                        </span>
                        {getStatusBadge(b.status)}
                      </div>

                      <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1 mb-1">
                        {b.session_name}
                      </h4>

                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mb-2 tabular-nums min-w-0">
                        <UserAvatar
                          name={b.expert_name || "Unknown Author"}
                          avatarUrl={b.expert_avatar}
                          size="xs"
                        />
                        <span
                          title={b.expert_name || "Unknown Author"}
                          className="truncate max-w-[140px] font-medium text-slate-700 dark:text-slate-300"
                        >
                          {b.expert_name || "Unknown Author"}
                        </span>
                        <span>•</span>
                        <span className="shrink-0">{b.stats.totalCount} Qs</span>
                      </div>

                      <div className="grid grid-cols-3 gap-1 text-[10px] font-mono text-center pt-1.5 border-t border-slate-200/80 dark:border-slate-800 tabular-nums">
                        <span className="text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 rounded py-0.5">
                          E: {b.stats.easyCount}
                        </span>
                        <span className="text-amber-700 dark:text-amber-400 bg-amber-500/10 rounded py-0.5">
                          M: {b.stats.mediumCount}
                        </span>
                        <span className="text-rose-700 dark:text-rose-400 bg-rose-500/10 rounded py-0.5">
                          H: {b.stats.hardCount}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="flex flex-col overflow-hidden bg-white dark:bg-[#0d1527]">
            {isLoadingDetails ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                Loading bucket questions...
              </div>
            ) : !activeBucket || currentQuestions.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 mb-3">
                  <HelpCircle size={28} />
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  No Questions in This Bucket
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                  This bucket does not contain any questions yet. Add questions with Session Type &ldquo;Mock&rdquo; to populate it.
                </p>
              </div>
            ) : (
              <>
                <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0a1020] shrink-0 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 flex-wrap min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      Question {activeQuestionIndex + 1} of {currentQuestions.length}
                    </span>
                    <span className="font-mono text-[11px] text-violet-700 dark:text-violet-300 bg-violet-500/10 px-2 py-0.5 rounded border border-violet-500/20">
                      {currentQuestion.question_code}
                    </span>
                    {getDifficultyBadge(
                      currentQuestion.difficulty_code,
                      currentQuestion.difficulty_name
                    )}
                    {getStatusBadge(currentQuestion.status)}
                    {(() => {
                      const qAuthor = resolveQuestionAuthor(currentQuestion);
                      return (
                        <span
                          title={qAuthor.name}
                          className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 min-w-0"
                        >
                          <UserAvatar
                            name={qAuthor.name}
                            avatarUrl={qAuthor.avatarUrl}
                            size="xs"
                          />
                          <span className="truncate max-w-[130px] font-medium">{qAuthor.name}</span>
                          {qAuthor.roleLabel && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium border border-slate-200 dark:border-slate-700 shrink-0">
                              {qAuthor.roleLabel}
                            </span>
                          )}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-1.5 tabular-nums">
                    <button
                      type="button"
                      disabled={activeQuestionIndex === 0}
                      onClick={() => setActiveQuestionIndex((prev) => Math.max(0, prev - 1))}
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-slate-700 dark:text-white transition-colors cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 px-1">
                      {activeQuestionIndex + 1} / {currentQuestions.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeQuestionIndex >= currentQuestions.length - 1}
                      onClick={() =>
                        setActiveQuestionIndex((prev) =>
                          Math.min(currentQuestions.length - 1, prev + 1)
                        )
                      }
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-slate-700 dark:text-white transition-colors cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  {currentQuestion.status === "rejected" && (
                    <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 flex items-start gap-3 text-rose-800 dark:text-rose-200">
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 block mb-0.5">
                          Admin Rejection Feedback
                        </span>
                        <p className="text-xs font-medium leading-relaxed">
                          &ldquo;{currentQuestion.rejection_reason || "Revisions required."}&rdquo;
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Question Statement
                    </span>
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-sm leading-relaxed space-y-3">
                      {stmtParsed.text && (
                        <div>
                          <QuestionRichText text={stmtParsed.text} />
                        </div>
                      )}
                      {stmtParsed.image && (
                        <div className="pt-2">
                          <img
                            src={stmtParsed.image}
                            alt="Question Diagram"
                            className="max-h-60 rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-white dark:bg-[#0a1020]"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Options &amp; Correct Answer
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {currentQuestion.options.map((opt) => (
                        <div
                          key={opt.id || opt.option_key}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            opt.is_correct
                              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200"
                              : "bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                                opt.is_correct
                                  ? "bg-emerald-600 text-white"
                                  : "bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              {opt.option_key}
                            </span>
                            <span className="text-xs truncate font-medium">
                              <QuestionRichText text={opt.option_text || "(Option text)"} />
                            </span>
                          </div>
                          {opt.is_correct && (
                            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 shrink-0">
                              <Check size={12} className="stroke-[3]" /> Correct
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {(expParsed.text || expParsed.image) && (
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Detailed Explanation
                      </span>
                      <div className="p-4 rounded-xl bg-violet-50/70 dark:bg-violet-500/[0.05] border border-violet-200 dark:border-violet-500/20 text-slate-800 dark:text-slate-300 text-xs leading-relaxed space-y-2">
                        {expParsed.text && (
                          <div>
                            <QuestionRichText text={expParsed.text} />
                          </div>
                        )}
                        {expParsed.image && (
                          <img
                            src={expParsed.image}
                            alt="Explanation Diagram"
                            className="max-h-52 rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-white dark:bg-[#0a1020]"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-4 text-xs font-mono text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800 tabular-nums">
                    <span>
                      Marks:{" "}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        +{currentQuestion.marks}
                      </strong>
                    </span>
                    <span>
                      Negative:{" "}
                      <strong className="text-rose-600 dark:text-rose-400">
                        -{currentQuestion.negative_marks}
                      </strong>
                    </span>
                    <span>
                      Language:{" "}
                      <strong className="text-slate-900 dark:text-white">
                        {currentQuestion.language_name}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Footer Action Bar */}
                <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] shrink-0 flex items-center justify-between gap-4">
                  <div>
                    {role === "expert" &&
                      (activeBucket.status === "draft" ||
                        activeBucket.status === "rejected" ||
                        activeBucket.status === "partially_rejected") && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onEditQuestion) {
                              onClose();
                              onEditQuestion(currentQuestion.id);
                            }
                          }}
                          className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-violet-700 dark:text-violet-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit2 size={13} />
                          Edit Question
                        </button>
                      )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {role === "admin" ? (
                      <>
                        <button
                          type="button"
                          disabled={isActionLoading || currentQuestion.status === "rejected"}
                          onClick={handleOpenRejectDialog}
                          className="px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                        >
                          <ThumbsDown size={14} />
                          Reject Question
                        </button>
                        <button
                          type="button"
                          disabled={isActionLoading || currentQuestion.status === "approved"}
                          onClick={handleApproveCurrentQuestion}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                        >
                          <ThumbsUp size={14} />
                          Approve Question
                        </button>
                      </>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        {activeBucket.status === "pending_review" ? (
                          <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
                            <Lock size={12} /> Under Admin review (Locked)
                          </span>
                        ) : activeBucket.status === "approved" ? (
                          <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 size={12} /> Approved by Admin
                          </span>
                        ) : (
                          <span className="font-medium">
                            Draft mode. Ready to submit when all questions are complete.
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </motion.div>

      {/* REJECTION REASON MODAL */}
      <AnimatePresence>
        {rejectDialogOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRejectDialogOpen(false)}
              className="absolute inset-0 bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="relative w-full max-w-md bg-white dark:bg-[#0d1527] border border-rose-300 dark:border-rose-500/30 rounded-2xl p-6 shadow-2xl z-10 space-y-4 text-slate-900 dark:text-white"
            >
              <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
                <AlertTriangle size={20} />
                <h4 className="text-sm font-bold uppercase tracking-wider">
                  Reject Question #{currentQuestion?.questionNumber}
                </h4>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300">
                Please provide specific feedback and reasons for rejecting this question.
              </p>

              <textarea
                rows={4}
                value={rejectFeedback}
                onChange={(e) => setRejectFeedback(e.target.value)}
                placeholder="Explain required revisions..."
                className="w-full p-3 text-xs bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-700 focus:border-rose-500 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectDialogOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isActionLoading || !rejectFeedback.trim()}
                  onClick={handleConfirmRejectQuestion}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Rejection
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* BULK APPROVE CONFIRMATION MODAL */}
      <AnimatePresence>
        {bulkApproveConfirmOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setBulkApproveConfirmOpen(false)}
              className="absolute inset-0 bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="relative w-full max-w-md bg-white dark:bg-[#0d1527] border border-emerald-300 dark:border-emerald-500/30 rounded-2xl p-6 shadow-2xl z-10 space-y-4 text-slate-900 dark:text-white"
            >
              <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={20} />
                <h4 className="text-sm font-bold uppercase tracking-wider">
                  Bulk Approve Entire Bucket
                </h4>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Are you sure you want to approve all remaining pending questions in bucket{" "}
                <strong className="text-slate-900 dark:text-white font-mono">
                  {activeBucket?.bucket_code}
                </strong>
                ? All questions will be published as active.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setBulkApproveConfirmOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={handleApproveEntireBucket}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                >
                  Approve All Questions
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SUBMIT BUCKET CONFIRMATION MODAL */}
      <AnimatePresence>
        {submitBucketConfirmOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSubmitBucketConfirmOpen(false)}
              className="absolute inset-0 bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="relative w-full max-w-md bg-white dark:bg-[#0d1527] border border-violet-300 dark:border-violet-500/30 rounded-2xl p-6 shadow-2xl z-10 space-y-4 text-slate-900 dark:text-white"
            >
              <div className="flex items-center gap-2.5 text-violet-600 dark:text-violet-400">
                <Send size={20} />
                <h4 className="text-sm font-bold uppercase tracking-wider">
                  Submit Bucket for Admin Review
                </h4>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                You are submitting bucket{" "}
                <strong className="text-slate-900 dark:text-white font-mono">
                  {activeBucket?.bucket_code}
                </strong>{" "}
                ({currentQuestions.length} questions) for Administrator approval. While under
                review, these questions will be locked from editing.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitBucketConfirmOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={handleSubmitBucketForApproval}
                  className="px-4 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                >
                  Submit Bucket
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

