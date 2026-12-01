"use client";

import React, { useState, useEffect } from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import {
  Layers,
  Search,
  Filter,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Eye,
  Send,
  Lock,
  ArrowRight,
  Sparkles,
  HelpCircle,
  FileQuestion,
  RotateCcw
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

import {
  getMockBuckets,
  getQuestionMetadata,
  createQuestion,
  updateQuestion,
  getQuestionById,
  submitMockBucket
} from "@/lib/actions/question";
import ExpertBucketReviewModal from "@/components/admin/question-bank/modals/ExpertBucketReviewModal";
import QuestionModal from "@/components/admin/question-bank/modals/QuestionModal";
import { Question } from "@/types/question";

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
}

export default function ExpertMockBucketsPage() {
  const [buckets, setBuckets] = useState<BucketItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Inspect / Review Modal
  const [inspectBucketId, setInspectBucketId] = useState<string | null>(null);

  // Question Creation/Editing Modal
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [questionModalMode, setQuestionModalMode] = useState<"create" | "edit">("create");
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [isQuestionSubmitting, setIsQuestionSubmitting] = useState(false);

  // Metadata for Question Modal
  const [metadata, setMetadata] = useState<{
    languages: Array<{ id: string; name: string; code: string }>;
    difficulties: Array<{ id: string; name: string; code: string }>;
    boards: Array<{ id: string; name: string; code: string }>;
    classes: Array<{ id: string; name: string; code: string }>;
    exams: Array<{ id: string; name: string; code: string }>;
    examCategories: Array<{ id: string; name: string; code: string; exam_id: string }>;
    subjects: Array<{
      id: string;
      name: string;
      code: string;
      class_ids?: string[];
      exam_category_ids?: string[];
    }>;
    topics: Array<{ id: string; name: string; parent_id: string | null; subject_id: string }>;
    classSubjects?: Array<{ id?: string; class_id: string; subject_id: string; sort_order?: number }>;
    examCategorySubjects?: Array<{ id?: string; exam_category_id: string; subject_id: string; sort_order?: number }>;
    mocks?: Array<{ id: string; title: string; mock_code: string; scheduled_at?: string; starts_at?: string; status?: string }>;
  }>({
    languages: [],
    difficulties: [],
    boards: [],
    classes: [],
    exams: [],
    examCategories: [],
    subjects: [],
    topics: [],
    classSubjects: [],
    examCategorySubjects: [],
    mocks: []
  });

  const fetchBucketsData = async () => {
    setIsLoading(true);
    try {
      const res = await getMockBuckets({
        status: statusFilter !== "all" ? statusFilter : undefined,
        search: searchQuery.trim() || undefined,
      });
      if (res.success && Array.isArray(res.buckets)) {
        setBuckets(res.buckets);
      }
    } catch {
      toast.error("Failed to load your mock submission buckets");
    } finally {
      setIsLoading(false);
    }
  };

  const loadMetadata = async () => {
    try {
      const res = await getQuestionMetadata();
      if (res.success) {
        setMetadata({
          languages: res.languages || [],
          difficulties: res.difficulties || [],
          boards: res.boards || [],
          classes: res.classes || [],
          exams: res.exams || [],
          examCategories: res.examCategories || [],
          subjects: res.subjects || [],
          topics: res.topics || [],
          classSubjects: res.classSubjects || [],
          examCategorySubjects: res.examCategorySubjects || [],
          mocks: res.mocks || []
        });
      }
    } catch {}
  };

  useEffect(() => {
    fetchBucketsData();
    loadMetadata();
  }, [statusFilter, searchQuery]);

  // Handle Question Edit Triggered from Inspector
  const handleEditQuestionFromInspector = async (questionId: string) => {
    try {
      const res = await getQuestionById(questionId);
      if (res.success && res.question) {
        setEditingQuestion(res.question);
        setQuestionModalMode("edit");
        setQuestionModalOpen(true);
      } else {
        toast.error("Failed to load question details for editing");
      }
    } catch {
      toast.error("Error retrieving question details");
    }
  };

  // Submit Question Modal Form
  const handleQuestionSubmit = async (payload: any) => {
    setIsQuestionSubmitting(true);
    try {
      if (questionModalMode === "create") {
        const res = await createQuestion(payload);
        if (res.success) {
          toast.success("Question created and linked to your Mock bucket!");
          setQuestionModalOpen(false);
          await fetchBucketsData();
        } else {
          toast.error(res.error || "Failed to create question");
        }
      } else if (questionModalMode === "edit" && editingQuestion) {
        const res = await updateQuestion(editingQuestion.id, payload);
        if (res.success) {
          toast.success("Question updated successfully!");
          setQuestionModalOpen(false);
          await fetchBucketsData();
        } else {
          toast.error(res.error || "Failed to update question");
        }
      }
    } catch {
      toast.error("An error occurred while saving the question");
    } finally {
      setIsQuestionSubmitting(false);
    }
  };

  // Quick submit bucket
  const handleDirectSubmitBucket = async (bucketId: string) => {
    try {
      const res = await submitMockBucket(bucketId);
      if (res.success) {
        toast.success(res.message || "Bucket submitted to Admin for review!");
        await fetchBucketsData();
      } else {
        toast.error(res.error || "Failed to submit bucket");
      }
    } catch {
      toast.error("Error submitting bucket");
    }
  };

  // Status Badge
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
            <CheckCircle2 size={12} /> Approved
          </span>
        );
      case "rejected":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center gap-1.5">
            <AlertCircle size={12} /> Rejected
          </span>
        );
      case "pending_review":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center gap-1.5">
            <Clock size={12} /> Under Review
          </span>
        );
      case "partially_reviewed":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center gap-1.5">
            <Clock size={12} /> Partially Reviewed
          </span>
        );
      case "partially_rejected":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-500/15 text-orange-400 border border-orange-500/30 flex items-center gap-1.5">
            <AlertCircle size={12} /> Action Needed
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-500/15 text-slate-300 border border-slate-500/30 flex items-center gap-1.5">
            <Clock size={12} /> Draft
          </span>
        );
    }
  };

  // Aggregate KPI stats across loaded buckets
  const totalBuckets = buckets.length;
  const draftBuckets = buckets.filter((b) => b.status === "draft").length;
  const pendingBuckets = buckets.filter((b) => b.status === "pending_review").length;
  const approvedBuckets = buckets.filter((b) => b.status === "approved").length;
  const rejectedBuckets = buckets.filter((b) => b.status === "rejected" || b.status === "partially_rejected").length;

  return (
    <PageContainer>
      <div className="flex flex-col space-y-6 pb-12 select-none">
        {/* Header Block */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <Layers size={22} />
              </div>
              <div>
                <h1 className="text-2xl font-black text-white tracking-tight">
                  Mock Submission Buckets
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Questions created for Mock Exams are automatically grouped into submission buckets for Admin approval.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                setEditingQuestion(null);
                setQuestionModalMode("create");
                setQuestionModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-lg shadow-indigo-500/25 border border-indigo-400/30 flex items-center gap-2 cursor-pointer"
            >
              <Plus size={16} />
              New Mock Question
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Total Buckets
              </span>
              <span className="text-xl font-black text-white leading-tight block mt-1">
                {totalBuckets}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
              <Layers size={18} />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                In Progress (Draft)
              </span>
              <span className="text-xl font-black text-slate-300 leading-tight block mt-1">
                {draftBuckets}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-slate-500/10 text-slate-400">
              <Clock size={18} />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Under Review
              </span>
              <span className="text-xl font-black text-amber-400 leading-tight block mt-1">
                {pendingBuckets}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
              <Clock size={18} />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Approved
              </span>
              <span className="text-xl font-black text-emerald-400 leading-tight block mt-1">
                {approvedBuckets}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 size={18} />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between col-span-2 lg:col-span-1">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Needs Revision
              </span>
              <span className="text-xl font-black text-rose-400 leading-tight block mt-1">
                {rejectedBuckets}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400">
              <AlertCircle size={18} />
            </div>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.02] border border-white/[0.06]">
          <div className="relative flex-1 w-full sm:w-auto">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by bucket reference or mock session..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs bg-[#111928] border border-white/[0.1] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Status Tab Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0" style={{ scrollbarWidth: "none" }}>
            {[
              { id: "all", label: "All Buckets" },
              { id: "draft", label: "Draft" },
              { id: "pending_review", label: "Under Review" },
              { id: "approved", label: "Approved" },
              { id: "rejected", label: "Needs Revision" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
                    : "bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Buckets Grid */}
        {isLoading ? (
          <div className="p-16 text-center text-xs text-slate-500">
            Loading your submission buckets...
          </div>
        ) : buckets.length === 0 ? (
          <div className="p-16 rounded-2xl border border-white/[0.06] bg-white/[0.01] flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-center text-slate-500 mb-4">
              <Layers size={32} />
            </div>
            <h3 className="text-base font-bold text-white">No Mock Buckets Found</h3>
            <p className="text-xs text-slate-400 max-w-sm mt-1">
              You haven't created any Mock session questions yet. Click "New Mock Question" above to start authoring questions for your scheduled mock exam.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {buckets.map((bucket) => {
              const isLocked = bucket.status === "pending_review";
              const isApproved = bucket.status === "approved";
              const canSubmit = bucket.status === "draft" || bucket.status === "rejected" || bucket.status === "partially_rejected";

              return (
                <div
                  key={bucket.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#0c1424] p-4 flex flex-col justify-between hover:border-indigo-500/40 hover:shadow-xl hover:shadow-indigo-500/5 transition-all space-y-4"
                >
                  {/* Top Bar: Code & Status */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-black text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-lg border border-indigo-500/20">
                      {bucket.bucket_code}
                    </span>
                    {getStatusBadge(bucket.status)}
                  </div>

                  {/* Title & Scheduled Time */}
                  <div>
                    <h3 className="text-sm font-bold text-white line-clamp-1">
                      {bucket.session_name}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-1">
                      <Calendar size={13} className="text-slate-500" />
                      <span>
                        {bucket.session_datetime
                          ? new Date(bucket.session_datetime).toLocaleString()
                          : "Scheduled Mock Session"}
                      </span>
                    </div>
                  </div>

                  {/* Aggregate Breakdown Badges */}
                  <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Total Questions
                      </span>
                      <span className="font-black text-white font-mono">
                        {bucket.stats.totalCount}
                      </span>
                    </div>

                    {/* Difficulty Pills */}
                    <div className="grid grid-cols-3 gap-1 text-[10px] font-mono text-center">
                      <div className="p-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                        Easy: <strong>{bucket.stats.easyCount}</strong>
                      </div>
                      <div className="p-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20">
                        Med: <strong>{bucket.stats.mediumCount}</strong>
                      </div>
                      <div className="p-1 rounded-lg bg-rose-500/10 text-rose-300 border border-rose-500/20">
                        Hard: <strong>{bucket.stats.hardCount}</strong>
                      </div>
                    </div>

                    {/* Approval Progress */}
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-white/[0.04]">
                      <span>Approved: <strong className="text-emerald-400">{bucket.stats.approvedCount}</strong></span>
                      <span>Pending: <strong className="text-amber-400">{bucket.stats.pendingCount}</strong></span>
                      <span>Rejected: <strong className="text-rose-400">{bucket.stats.rejectedCount}</strong></span>
                    </div>
                  </div>

                  {/* Bottom Action Controls */}
                  <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setInspectBucketId(bucket.id)}
                      className="flex-1 py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white text-xs font-bold transition-all border border-white/[0.08] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye size={13} /> Inspect &amp; Review
                    </button>

                    {canSubmit && bucket.stats.totalCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleDirectSubmitBucket(bucket.id)}
                        className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-indigo-500/20 border border-indigo-400/30"
                        title="Submit bucket for Admin approval"
                      >
                        <Send size={13} /> Submit
                      </button>
                    )}

                    {isLocked && (
                      <span className="py-2 px-3 rounded-xl bg-amber-500/10 text-amber-400 text-xs font-bold flex items-center gap-1 border border-amber-500/20" title="Locked under review">
                        <Lock size={12} /> Locked
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── MODALS ── */}
        {/* Bucket Inspector Sequential Reviewer Modal */}
        {inspectBucketId && (
          <ExpertBucketReviewModal
            isOpen={!!inspectBucketId}
            onClose={() => {
              setInspectBucketId(null);
              fetchBucketsData();
            }}
            role="expert"
            initialBucketId={inspectBucketId}
            onEditQuestion={handleEditQuestionFromInspector}
          />
        )}

        {/* Question Modal (for creating or editing) */}
        {questionModalOpen && (
          <QuestionModal
            isOpen={questionModalOpen}
            onClose={() => setQuestionModalOpen(false)}
            onSubmit={handleQuestionSubmit}
            isSubmitting={isQuestionSubmitting}
            mode={questionModalMode}
            question={editingQuestion}
            metadata={metadata}
          />
        )}
      </div>
    </PageContainer>
  );
}

