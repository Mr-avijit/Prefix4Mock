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
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
      />

      {/* Main Shell */}
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 15 }}
        transition={{ type: "spring", stiffness: 320, damping: 26 }}
        className="relative w-full max-w-[1240px] h-[92vh] max-h-[880px] bg-[#0c1424] border border-white/[0.08] rounded-2xl shadow-[0_32px_64px_rgba(0,0,0,0.7)] flex flex-col overflow-hidden z-10"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-slate-900/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Layers size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-white tracking-tight">
                  {role === "admin" ? "Expert Mock Question Bucket Review" : "Mock Submission Bucket Inspector"}
                </h3>
                {activeBucket && getStatusBadge(activeBucket.status)}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {role === "admin"
                  ? "Sequential moderator queue for reviewing Expert-submitted Mock sessions."
                  : "Inspect, verify, and submit your Mock session questions for Admin review."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Admin Bulk Approve Entire Bucket Action */}
            {role === "admin" && activeBucket && activeBucket.status !== "approved" && (
              <button
                type="button"
                onClick={() => setBulkApproveConfirmOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 size={14} />
                Approve Entire Bucket
              </button>
            )}

            {/* Expert Submit Bucket for Approval Action */}
            {role === "expert" && activeBucket && activeBucket.status !== "pending_review" && activeBucket.status !== "approved" && (
              <button
                type="button"
                onClick={() => setSubmitBucketConfirmOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-lg shadow-indigo-500/25 border border-indigo-400/30"
              >
                <Send size={13} />
                Submit Bucket for Approval
              </button>
            )}

            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-400 hover:text-white transition-all cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body: Left sidebar (Buckets list) + Right workspace (Sequential question reviewer) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[320px_1fr] overflow-hidden">
          {/* Left Column: Buckets List */}
          <div className="border-r border-white/[0.08] bg-slate-900/20 flex flex-col overflow-hidden">
            {/* Search & Filter Bar */}
            <div className="p-3 border-b border-white/[0.06] space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search bucket code or session..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#111928] border border-white/[0.1] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Status Filter Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
                {["all", "pending_review", "draft", "approved", "rejected"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold whitespace-nowrap capitalize transition-all cursor-pointer ${
                      statusFilter === st
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
                    }`}
                  >
                    {st === "pending_review" ? "Pending" : st}
                  </button>
                ))}
              </div>
            </div>

            {/* Buckets List Scrollable */}
            <div className="flex-1 overflow-y-auto p-2 space-y-2" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.08) transparent" }}>
              {isLoadingBuckets ? (
                <div className="p-6 text-center text-xs text-slate-500">Loading buckets...</div>
              ) : buckets.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">No submission buckets found.</div>
              ) : (
                buckets.map((b) => {
                  const isSelected = selectedBucketId === b.id;
                  return (
                    <div
                      key={b.id}
                      onClick={() => setSelectedBucketId(b.id)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer text-left ${
                        isSelected
                          ? "bg-indigo-600/15 border-indigo-500/40 shadow-md shadow-indigo-500/10"
                          : "bg-white/[0.02] border-white/[0.05] hover:bg-white/[0.04] hover:border-white/[0.1]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="font-mono text-[10px] font-black text-indigo-400">
                          {b.bucket_code}
                        </span>
                        {getStatusBadge(b.status)}
                      </div>

                      <h4 className="text-xs font-bold text-white line-clamp-1 mb-1">
                        {b.session_name}
                      </h4>

                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mb-2">
                        <User size={11} />
                        <span className="truncate max-w-[120px] font-medium">{b.expert_name}</span>
                        <span>•</span>
                        <span>{b.stats.totalCount} Qs</span>
                      </div>

                      {/* Difficulty breakdown pill bar */}
                      <div className="grid grid-cols-3 gap-1 text-[9px] font-mono text-center pt-1 border-t border-white/[0.04]">
                        <span className="text-emerald-400 bg-emerald-500/10 rounded py-0.5">
                          E: {b.stats.easyCount}
                        </span>
                        <span className="text-amber-400 bg-amber-500/10 rounded py-0.5">
                          M: {b.stats.mediumCount}
                        </span>
                        <span className="text-rose-400 bg-rose-500/10 rounded py-0.5">
                          H: {b.stats.hardCount}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Question Sequential Reviewer Workspace */}
          <div className="flex flex-col overflow-hidden bg-slate-950/40">
            {isLoadingDetails ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                Loading bucket questions...
              </div>
            ) : !activeBucket || currentQuestions.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-14 h-14 rounded-2xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-center text-slate-500 mb-3">
                  <HelpCircle size={28} />
                </div>
                <h4 className="text-sm font-bold text-white">No Questions in This Bucket</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  This bucket does not contain any questions yet. Add questions with Session Type "Mock" to populate this bucket.
                </p>
              </div>
            ) : (
              <>
                {/* Bucket Sub-Header & Sequential Question Progress Bar */}
                <div className="px-6 py-3 border-b border-white/[0.06] bg-slate-900/40 shrink-0 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-black text-white">
                      Question {activeQuestionIndex + 1} of {currentQuestions.length}
                    </span>
                    <span className="font-mono text-[10.5px] text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                      {currentQuestion.question_code}
                    </span>
                    {getDifficultyBadge(currentQuestion.difficulty_code, currentQuestion.difficulty_name)}
                    {getStatusBadge(currentQuestion.status)}
                  </div>

                  {/* Navigation controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activeQuestionIndex === 0}
                      onClick={() => setActiveQuestionIndex((prev) => Math.max(0, prev - 1))}
                      className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed text-white transition-all cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="text-xs font-mono text-slate-400 px-1">
                      {activeQuestionIndex + 1} / {currentQuestions.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeQuestionIndex >= currentQuestions.length - 1}
                      onClick={() => setActiveQuestionIndex((prev) => Math.min(currentQuestions.length - 1, prev + 1))}
                      className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed text-white transition-all cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>

                {/* Question Details Content Viewport */}
                <div className="flex-1 overflow-y-auto p-6 space-y-5" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.08) transparent" }}>
                  {/* Rejection Alert if rejected */}
                  {currentQuestion.status === "rejected" && (
                    <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-3 text-rose-200">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-400 block mb-0.5">
                          Admin Rejection Feedback
                        </span>
                        <p className="text-xs font-medium leading-relaxed">
                          "{currentQuestion.rejection_reason || "Revisions required."}"
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Statement Section */}
                  <div className="space-y-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                      Question Statement
                    </span>
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] text-white text-sm leading-relaxed space-y-3">
                      {stmtParsed.text && <p className="whitespace-pre-wrap">{stmtParsed.text}</p>}
                      {stmtParsed.image && (
                        <div className="pt-2">
                          <img
                            src={stmtParsed.image}
                            alt="Question Diagram"
                            className="max-h-60 rounded-lg border border-white/[0.1] object-contain bg-black/40"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Options List */}
                  <div className="space-y-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                      Options &amp; Correct Answer
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {currentQuestion.options.map((opt) => (
                        <div
                          key={opt.id || opt.option_key}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            opt.is_correct
                              ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-200 shadow-sm shadow-emerald-500/10"
                              : "bg-white/[0.02] border-white/[0.06] text-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-lg font-mono text-xs font-black flex items-center justify-center shrink-0 ${
                                opt.is_correct
                                  ? "bg-emerald-500 text-slate-950"
                                  : "bg-white/[0.06] text-slate-400"
                              }`}
                            >
                              {opt.option_key}
                            </span>
                            <span className="text-xs truncate font-medium">{opt.option_text || "(Option text)"}</span>
                          </div>
                          {opt.is_correct && (
                            <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-emerald-400 shrink-0">
                              <Check size={12} className="stroke-[3]" /> Correct
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Explanation Section */}
                  {(expParsed.text || expParsed.image) && (
                    <div className="space-y-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                        Detailed Explanation
                      </span>
                      <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] text-slate-300 text-xs leading-relaxed space-y-2">
                        {expParsed.text && <p className="whitespace-pre-wrap">{expParsed.text}</p>}
                        {expParsed.image && (
                          <img
                            src={expParsed.image}
                            alt="Explanation Diagram"
                            className="max-h-52 rounded-lg border border-white/[0.1] object-contain bg-black/40"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Metadata & Marks */}
                  <div className="flex items-center gap-4 text-xs font-mono text-slate-400 pt-2 border-t border-white/[0.04]">
                    <span>Marks: <strong className="text-emerald-400">+{currentQuestion.marks}</strong></span>
                    <span>Negative: <strong className="text-rose-400">-{currentQuestion.negative_marks}</strong></span>
                    <span>Language: <strong className="text-white">{currentQuestion.language_name}</strong></span>
                  </div>
                </div>

                {/* Footer Action Bar */}
                <div className="px-6 py-4 border-t border-white/[0.08] bg-slate-900/60 shrink-0 flex items-center justify-between gap-4">
                  {/* Left: Edit Question Button (Available for Expert when in draft/rejected state) */}
                  <div>
                    {role === "expert" && (activeBucket.status === "draft" || activeBucket.status === "rejected" || activeBucket.status === "partially_rejected") && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onEditQuestion) {
                            onClose();
                            onEditQuestion(currentQuestion.id);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-indigo-300 hover:text-white border border-white/[0.08] text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit2 size={13} />
                        Edit Question
                      </button>
                    )}
                  </div>

                  {/* Right: Admin Moderation Controls or Expert Status */}
                  <div className="flex items-center gap-2.5">
                    {role === "admin" ? (
                      <>
                        <button
                          type="button"
                          disabled={isActionLoading || currentQuestion.status === "rejected"}
                          onClick={handleOpenRejectDialog}
                          className="px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                        >
                          <ThumbsDown size={14} />
                          Reject Question
                        </button>
                        <button
                          type="button"
                          disabled={isActionLoading || currentQuestion.status === "approved"}
                          onClick={handleApproveCurrentQuestion}
                          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20 disabled:opacity-40"
                        >
                          <ThumbsUp size={14} />
                          Approve Question
                        </button>
                      </>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        {activeBucket.status === "pending_review" ? (
                          <span className="flex items-center gap-1.5 text-amber-400 font-semibold">
                            <Lock size={12} /> Under Admin review (Locked)
                          </span>
                        ) : activeBucket.status === "approved" ? (
                          <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                            <CheckCircle2 size={12} /> Approved by Admin
                          </span>
                        ) : (
                          <span className="text-slate-400 font-medium">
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

      {/* ── REJECTION REASON MODAL (ADMIN MANDATORY FEEDBACK) ───────── */}
      <AnimatePresence>
        {rejectDialogOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRejectDialogOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-[#0c1424] border border-rose-500/30 rounded-2xl p-6 shadow-2xl z-10 space-y-4"
            >
              <div className="flex items-center gap-2.5 text-rose-400">
                <AlertTriangle size={20} />
                <h4 className="text-sm font-black text-white uppercase tracking-wider">
                  Reject Question #{currentQuestion?.questionNumber}
                </h4>
              </div>

              <p className="text-xs text-slate-300">
                Please provide specific feedback and reasons for rejecting this question. The author will see this feedback when revising.
              </p>

              <textarea
                rows={4}
                value={rejectFeedback}
                onChange={(e) => setRejectFeedback(e.target.value)}
                placeholder="Explain the required revisions (e.g. incorrect option key, ambiguous wording, diagram quality issue)..."
                className="w-full p-3 text-xs bg-[#111928] border border-white/[0.1] focus:border-rose-500 rounded-xl text-white placeholder:text-slate-500 focus:outline-none"
              />

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectDialogOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-white/[0.04] text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isActionLoading || !rejectFeedback.trim()}
                  onClick={handleConfirmRejectQuestion}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-bold transition-all cursor-pointer"
                >
                  Confirm Rejection
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── BULK APPROVE CONFIRMATION MODAL ───────────────────────── */}
      <AnimatePresence>
        {bulkApproveConfirmOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setBulkApproveConfirmOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-[#0c1424] border border-emerald-500/30 rounded-2xl p-6 shadow-2xl z-10 space-y-4"
            >
              <div className="flex items-center gap-2.5 text-emerald-400">
                <CheckCircle2 size={20} />
                <h4 className="text-sm font-black text-white uppercase tracking-wider">
                  Bulk Approve Entire Bucket
                </h4>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to approve all remaining pending questions in bucket{" "}
                <strong className="text-white font-mono">{activeBucket?.bucket_code}</strong>? All questions will be published as active.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setBulkApproveConfirmOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-white/[0.04] text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={handleApproveEntireBucket}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
                >
                  Approve All Questions
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── SUBMIT BUCKET CONFIRMATION MODAL (EXPERT) ─────────────────── */}
      <AnimatePresence>
        {submitBucketConfirmOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSubmitBucketConfirmOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-[#0c1424] border border-indigo-500/30 rounded-2xl p-6 shadow-2xl z-10 space-y-4"
            >
              <div className="flex items-center gap-2.5 text-indigo-400">
                <Send size={20} />
                <h4 className="text-sm font-black text-white uppercase tracking-wider">
                  Submit Bucket for Admin Review
                </h4>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                You are submitting bucket <strong className="text-white font-mono">{activeBucket?.bucket_code}</strong> ({currentQuestions.length} questions) for Administrator approval. While under review, these questions will be locked from editing.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitBucketConfirmOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-white/[0.04] text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={handleSubmitBucketForApproval}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold transition-all cursor-pointer shadow-lg shadow-indigo-500/25"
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

