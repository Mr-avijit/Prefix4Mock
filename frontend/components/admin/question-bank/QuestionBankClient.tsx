"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Search,
  Filter,
  Plus,
  Edit2,
  Trash2,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  X,
  Eye,
  ChevronDown,
  ChevronUp,
  Languages,
  Award,
  Calendar,
  User,
  Sparkles,
  HelpCircle,
  FileText,
  ImageIcon,
  Layers,
  Upload,
  ShieldCheck,
  ArrowRight,
  Clock,
  MessageSquare,
  Home,
  ChevronRight,
  LayoutGrid,
  List,
  SlidersHorizontal
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

import {
  getQuestionsList,
  getQuestionMetadata,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  updateQuestionStatus,
  getQuestionStats,
  createSubject,
  createTopic
} from "@/lib/actions/question";
import { Question, QuestionFilter, QuestionType, QuestionStatus } from "@/types/question";
import { Button } from "@/components/ui/button";

// Modals
import QuestionModal from "./modals/QuestionModal";
import QuestionViewModal from "./modals/QuestionViewModal";
import TaxonomyModal from "./modals/TaxonomyModal";
import BulkQuestionUploadModal from "./modals/BulkQuestionUploadModal";
import ExpertQueueReviewModal from "./modals/ExpertQueueReviewModal";
import QuestionBankFloatingMenu from "./QuestionBankFloatingMenu";

interface QuestionBankClientProps {
  role: "admin" | "expert";
}

export default function QuestionBankClient({ role }: QuestionBankClientProps) {
  const router = useRouter();
  // --- STATE ---
  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [bulkUploadModalOpen, setBulkUploadModalOpen] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  // Debounce search input by 300ms to eliminate keystroke-by-keystroke API thrashing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Category Selector: academic (Student) vs competitive (Aspirant)
  const [categoryType, setCategoryType] = useState<"student" | "aspirant" | "all">("all");

  // Selected Filters
  const [selectedFilters, setSelectedFilters] = useState<QuestionFilter>({
    availability: "all"
  });

  // Metadata Lookups
  const [metadata, setMetadata] = useState<{
    languages: Array<{ id: string; name: string; code: string }>;
    difficulties: Array<{ id: string; name: string; code: string }>;
    boards: Array<{ id: string; name: string; code: string }>;
    classes: Array<{ id: string; name: string; code: string }>;
    exams: Array<{ id: string; name: string; code: string }>;
    examCategories: Array<{ id: string; name: string; code: string; exam_id: string }>;
    subjects: Array<{ id: string; name: string; code: string }>;
    topics: Array<{ id: string; name: string; parent_id: string | null; subject_id: string }>;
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
    mocks: []
  });

  // Modal State
  const [activeModal, setActiveModal] = useState<{
    type: "add" | "edit" | "view" | "add_sub_cat" | "bulk_queue";
    question?: Question | null;
  } | null>(null);

  // Delete Confirm Modal State
  const [deleteConfirmQId, setDeleteConfirmQId] = useState<string | null>(null);

  // Centralized Expert Question Review Queue Modal
  const [expertQueueModalOpen, setExpertQueueModalOpen] = useState(false);

  const [isFormSubmitting, setIsFormSubmitting] = useState(false);

  // Question Stats State
  const [stats, setStats] = useState<{
    total: number;
    approved: number;
    pending: number;
    draft?: number;
    rejected?: number;
    revision_requested?: number;
    suspended: number;
    expert_pending?: number;
  }>({ total: 0, approved: 0, pending: 0, draft: 0, rejected: 0, revision_requested: 0, suspended: 0, expert_pending: 0 });

  const containerRef = useRef<HTMLDivElement>(null);

  const fetchStats = useCallback(async () => {
    try {
      const res = await getQuestionStats();
      if (res.success && res.stats) {
        setStats(res.stats);
      }
    } catch (err) {
      console.error("Failed to load question stats", err);
    }
  }, []);

  // Reusable metadata refresh action
  const fetchMetadata = async () => {
    const res = await getQuestionMetadata();
    if (res.success) {
      setMetadata({
        languages: res.languages || [],
        difficulties: res.difficulties || [],
        boards: res.boards || [],
        classes: res.classes || [],
        exams: res.exams || [],
        examCategories: (res as any).examCategories || [],
        subjects: res.subjects || [],
        topics: res.topics || [],
        mocks: res.mocks || []
      });
    } else {
      toast.error("Failed to load filter metadata options.");
    }
  };

  // Load metadata and stats on mount
  useEffect(() => {
    fetchMetadata();
    fetchStats();
  }, [fetchStats]);

  // Request sequence counter to drop stale/out-of-order network responses
  const requestSeqRef = useRef(0);

  // Fetch questions with optional silent mode (prevents loading skeleton flicker during targeted background updates)
  const fetchQuestions = useCallback(async (options?: { silent?: boolean }) => {
    const seq = ++requestSeqRef.current;
    if (!options?.silent) {
      setIsLoading(true);
    }
    setIsError(false);
    try {
      const filters: QuestionFilter = {
        search: debouncedSearch,
        availability: selectedFilters.availability,
        difficulty_id: selectedFilters.difficulty_id,
        language_id: selectedFilters.language_id,
        subject_id: selectedFilters.subject_id,
        exam_id: categoryType === "aspirant" ? selectedFilters.exam_id : undefined,
        class_id: categoryType === "student" ? selectedFilters.class_id : undefined
      };

      const res = await getQuestionsList({
        page: currentPage,
        limit: pageSize,
        filters
      });

      // Discard response if a newer request has already been dispatched
      if (seq !== requestSeqRef.current) {
        return;
      }

      if (res.success && res.questions) {
        setQuestions(res.questions);
        setTotalCount(res.totalCount);
      } else {
        setIsError(true);
        toast.error(res.error || "Failed to fetch question bank.");
      }
    } catch (err) {
      if (seq === requestSeqRef.current) {
        console.error(err);
        setIsError(true);
      }
    } finally {
      if (seq === requestSeqRef.current && !options?.silent) {
        setIsLoading(false);
      }
    }
  }, [debouncedSearch, selectedFilters, categoryType, currentPage, pageSize]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const handleClearFilters = () => {
    setSelectedFilters({ availability: "all" });
    setCategoryType("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const handleApplyFilter = (key: keyof QuestionFilter, value: any) => {
    setSelectedFilters(prev => {
      if (prev[key] === value) return prev;
      return {
        ...prev,
        [key]: value
      };
    });
    setCurrentPage(1);
  };

  // Targeted update handler when an Expert Question is moderated inside the Review Queue
  const handleExpertQuestionUpdated = useCallback((details?: { questionIds: string[]; newStatus: QuestionStatus }) => {
    // 1. Refresh queue counters and KPI statistics immediately
    fetchStats();

    // 2. Determine if any updated questions are in the currently visible main list
    if (!details?.questionIds || details.questionIds.length === 0) {
      return;
    }

    const hasAffectedVisible = questions.some(q => details.questionIds.includes(q.id));
    if (!hasAffectedVisible) {
      // The moderated questions are not currently on screen in the main list.
      // Do not refetch or trigger loading flicker on the main list.
      return;
    }

    // 3. Targeted in-place update for visible items to prevent any skeleton or loading flicker
    setQuestions(prev => prev.map(q => {
      if (details.questionIds.includes(q.id)) {
        return {
          ...q,
          status: details.newStatus
        };
      }
      return q;
    }));

    // 4. If current filter strictly excludes the new status, silently refetch in background
    const avail = selectedFilters.availability;
    const isExcluded =
      (avail === "in_review" && details.newStatus !== "pending_review" && details.newStatus !== "draft") ||
      (avail === "available" && details.newStatus !== "approved") ||
      (avail === "revision_requested" && details.newStatus !== "revision_requested") ||
      (avail === "rejected" && details.newStatus !== "rejected");

    if (isExcluded) {
      fetchQuestions({ silent: true });
    }
  }, [questions, selectedFilters.availability, fetchStats, fetchQuestions]);

  // --- CRUD ACTIONS ---
  const handleSaveQuestion = async (formData: any) => {
    setIsFormSubmitting(true);
    try {
      if (activeModal?.type === "add") {
        const res = await createQuestion(formData);
        if (res.success) {
          if (role === "expert") {
            toast.success("Question submitted successfully for Admin review!");
          } else {
            toast.success("Question created successfully!");
          }
          setActiveModal(null);
          fetchQuestions();
          fetchStats();
        } else {
          toast.error(res.error || "Failed to create question.");
        }
      } else if (activeModal?.type === "edit" && activeModal.question) {
        const res = await updateQuestion(activeModal.question.id, formData);
        if (res.success) {
          toast.success("Question updated successfully!");
          setActiveModal(null);
          fetchQuestions();
          fetchStats();
        } else {
          toast.error(res.error || "Failed to update question.");
        }
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred.");
    } finally {
      setIsFormSubmitting(false);
    }
  };

  const handleDelete = async (questionId: string) => {
    setDeleteConfirmQId(null);
    try {
      const res = await deleteQuestion(questionId);
      if (res.success) {
        toast.success("Question successfully deleted!");
        fetchQuestions();
        fetchStats();
      } else {
        toast.error(res.error || "Failed to delete question.");
      }
    } catch (err) {
      toast.error("An error occurred while deleting.");
    }
  };

  const handleApprove = async (questionId: string, comment: string) => {
    try {
      const res = await updateQuestionStatus(questionId, "approved", comment);
      if (res.success) {
        toast.success("Question approved successfully!");
        setActiveModal(null);
        fetchQuestions();
        fetchStats();
      } else {
        toast.error(res.error || "Failed to approve question.");
      }
    } catch (err) {
      toast.error("Failed to approve question.");
    }
  };

  const handleReject = async (questionId: string, comment: string) => {
    try {
      const res = await updateQuestionStatus(questionId, "rejected", comment);
      if (res.success) {
        toast.success("Question rejected successfully.");
        setActiveModal(null);
        fetchQuestions();
        fetchStats();
      } else {
        toast.error(res.error || "Failed to reject question.");
      }
    } catch (err) {
      toast.error("Failed to reject question.");
    }
  };



  // --- UI BADGE STYLES ---
  const getQuestionTypeBadge = (qType?: string) => {
    const normalized = (qType || "single_choice").toLowerCase();
    if (normalized === "true_false") {
      return (
        <span className="px-2 py-0.5 rounded-md bg-emerald-950/60 text-emerald-300 border border-emerald-800/40 text-[9px] font-bold shrink-0">
          T/F
        </span>
      );
    }
    if (normalized === "multiple_choice") {
      return (
        <span className="px-2 py-0.5 rounded-md bg-purple-950/60 text-purple-300 border border-purple-800/40 text-[9px] font-bold shrink-0">
          MSQ
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md bg-cyan-950/60 text-cyan-300 border border-cyan-800/40 text-[9px] font-bold shrink-0">
        MCQ
      </span>
    );
  };

  const getStatusBadge = (status: QuestionStatus) => {
    switch (status) {
      case "approved":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">
            Approved
          </span>
        );
      case "pending_review":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
            Pending Review
          </span>
        );
      case "draft":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-slate-800 text-slate-300 border border-slate-700/60 shrink-0">
            Draft
          </span>
        );
      case "revision_requested":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 shrink-0">
            Revision Requested
          </span>
        );
      case "rejected":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
            Rejected
          </span>
        );
      case "suspended":
      case "archived":
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0 capitalize">
            {status.replace("_", " ")}
          </span>
        );
    }
  };

  const getDifficultyBadge = (diff: string) => {
    const key = (diff || "medium").toLowerCase();
    if (key === "easy") {
      return (
        <span className="px-2 py-0.5 rounded-md bg-emerald-950/60 text-emerald-300 border border-emerald-800/40 text-[9.5px] font-bold shrink-0 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
          Easy
        </span>
      );
    }
    if (key === "hard") {
      return (
        <span className="px-2 py-0.5 rounded-md bg-rose-950/60 text-rose-300 border border-rose-800/40 text-[9.5px] font-bold shrink-0 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
          Hard
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md bg-amber-950/60 text-amber-300 border border-amber-800/40 text-[9.5px] font-bold shrink-0 flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
        Medium
      </span>
    );
  };

  return (
    <div ref={containerRef} className="flex flex-col min-h-screen sm:min-h-0 h-full w-full max-w-full bg-[#080d1a] text-slate-100 p-3 sm:p-5 lg:p-6 overflow-x-hidden select-none pb-24 sm:pb-6 box-border">

      {/* ── Breadcrumb Navigation ── */}
      <div className="flex items-center gap-2 text-xs text-slate-400 mb-2.5 select-none">
        <div className="w-6 h-6 rounded-lg bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-slate-300">
          <Home className="w-3.5 h-3.5" />
        </div>
        <span className="hover:text-slate-300 cursor-pointer">Admin</span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
        <span className="text-slate-200 font-semibold">Question Bank</span>
      </div>

      {/* ── Header Title & Actions ── */}
      <div className="flex items-center justify-between gap-4 mb-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#131c31] border border-slate-700/80 text-indigo-400 flex items-center justify-center shadow-inner shrink-0">
            <Layers className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {role === "expert" ? "My Question Bank" : "Question Bank"}
              </h1>
              <button
                type="button"
                title="Guidelines & Information"
                className="w-5 h-5 rounded-full border border-slate-600/80 text-slate-400 hover:text-white flex items-center justify-center text-xs transition-colors cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Search, filter, and manage all academic and competitive mock questions.
            </p>
          </div>
        </div>

        {/* Desktop "+ New Question" Button */}
        <button
          onClick={() => setActiveModal({ type: "add", question: null })}
          className="hidden sm:flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold text-xs shadow-lg shadow-purple-600/30 transition-all cursor-pointer active:scale-95 shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>+ New Question</span>
        </button>
      </div>

      {/* ── KPI Grid (Responsive 2-Col Mobile / 3-Col Tablet / 6-Col Desktop) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5 mb-4 shrink-0 select-none w-full max-w-full">
        {/* KPI Card 1: Total Questions */}
        <div 
          onClick={() => handleApplyFilter("availability", "all")}
          className="p-3 bg-[#0e172a] hover:bg-[#121e36] border border-slate-800 rounded-2xl flex items-center justify-between shadow-sm relative group overflow-hidden cursor-pointer transition-all"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 block truncate">
              Total
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-none block">
                {stats.total}
              </span>
              <span className="hidden sm:inline-flex items-center text-[10px] font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.2 rounded">
                ↑ +12%
              </span>
            </div>
          </div>
          <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
        </div>

        {/* KPI Card 2: Approved */}
        <div 
          onClick={() => handleApplyFilter("availability", "available")}
          className="p-3 bg-[#0e172a] hover:bg-[#121e36] border border-slate-800 rounded-2xl flex items-center justify-between shadow-sm relative group overflow-hidden cursor-pointer transition-all"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 block truncate">
              Approved
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-none block">
                {stats.approved}
              </span>
              <span className="hidden sm:inline-flex items-center text-[10px] font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.2 rounded">
                ↑ +8%
              </span>
            </div>
          </div>
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        {/* KPI Card 3: Expert Queue (Amber Glow!) */}
        <div 
          onClick={() => {
            if (role === "admin") {
              setExpertQueueModalOpen(true);
            } else {
              handleApplyFilter("availability", "in_review");
            }
          }}
          className="p-3 bg-amber-950/20 hover:bg-amber-950/30 border border-amber-500/50 rounded-2xl flex items-center justify-between shadow-[0_0_15px_rgba(245,158,11,0.15)] ring-1 ring-amber-500/30 relative group overflow-hidden cursor-pointer transition-all"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-medium text-amber-300 block truncate">
              {role === "expert" ? "In Review" : "Expert Queue"}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-lg sm:text-2xl font-bold tracking-tight text-amber-300 leading-none block">
                {role === "admin" ? (stats.expert_pending ?? stats.pending) : stats.pending}
              </span>
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
            </div>
          </div>
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        {/* KPI Card 4: Drafts */}
        <div 
          onClick={() => handleApplyFilter("availability", "draft")}
          className="p-3 bg-[#0e172a] hover:bg-[#121e36] border border-slate-800 rounded-2xl flex items-center justify-between shadow-sm relative group overflow-hidden cursor-pointer transition-all"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 block truncate">
              Drafts
            </span>
            <span className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-none block">
              {stats.draft || 0}
            </span>
          </div>
          <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
        </div>

        {/* KPI Card 5: Revision */}
        <div 
          onClick={() => {
            if (role === "admin") {
              setExpertQueueModalOpen(true);
            } else {
              handleApplyFilter("availability", "revision_requested");
            }
          }}
          className="p-3 bg-[#0e172a] hover:bg-[#121e36] border border-slate-800 rounded-2xl flex items-center justify-between shadow-sm relative group overflow-hidden cursor-pointer transition-all"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-medium text-purple-300 block truncate">
              Revision
            </span>
            <span className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-none block">
              {stats.revision_requested || 0}
            </span>
          </div>
          <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0">
            <Edit2 className="w-4 h-4" />
          </div>
        </div>

        {/* KPI Card 6: Suspended / Rejected */}
        <div 
          onClick={() => handleApplyFilter("availability", role === "admin" ? "archived" : "rejected")}
          className="p-3 bg-[#0e172a] hover:bg-[#121e36] border border-slate-800 rounded-2xl flex items-center justify-between shadow-sm relative group overflow-hidden cursor-pointer transition-all"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-medium text-rose-300 block truncate">
              {role === "expert" ? "Rejected" : "Suspended"}
            </span>
            <span className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-none block">
              {(stats.rejected || 0) + (stats.suspended || 0)}
            </span>
          </div>
          <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* ── Centralized Expert Review Queue Banner (Admin Only) ─────── */}
      {role === "admin" && (
        <>
          {/* Desktop Banner */}
          <div className="hidden sm:flex mb-4 p-4 rounded-2xl bg-gradient-to-r from-amber-950/60 via-[#3a200a]/80 to-amber-950/40 border border-amber-500/40 items-center justify-between shadow-md shadow-amber-950/30 relative overflow-hidden select-none">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-bold text-white">Centralized Expert Question Review Queue</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-400 text-slate-950 shadow-xs">
                    {(stats.expert_pending ?? stats.pending)} Awaiting Review
                  </span>
                </div>
                <p className="text-xs text-amber-200/80 mt-0.5">
                  Single centralized queue for all expert questions (Single Entry, Bulk Entry, and Bulk Upload).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setExpertQueueModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <span>Open Review Queue</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>

          {/* Mobile Compact Banner */}
          <div 
            onClick={() => setExpertQueueModalOpen(true)}
            className="sm:hidden mb-3 p-3 rounded-2xl bg-gradient-to-r from-amber-950/70 via-[#3a200a]/80 to-amber-950/50 border border-amber-500/40 flex items-center justify-between shadow-md shadow-amber-950/20 cursor-pointer active:scale-[0.99] transition-all select-none"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-white block truncate">Centralized Expert Review Queue</span>
                <span className="inline-block mt-0.5 px-2 py-0.2 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950">
                  {(stats.expert_pending ?? stats.pending)} Awaiting Review
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-amber-400 shrink-0 ml-2" />
          </div>
        </>
      )}

      {/* ── Tabs & Action Controls Row ── */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between pb-3 shrink-0 w-full max-w-full min-w-0">

        {/* Availability Filter Tabs (Left) */}
        <div className="w-full sm:w-auto min-w-0 relative">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1 touch-pan-x w-full">
            {[
              { key: "all", label: `All (${totalCount || stats.total})` },
              { key: "available", label: `Available (${stats.approved})` },
              { key: "in_review", label: `In Review (${role === "admin" ? (stats.expert_pending ?? stats.pending) : stats.pending})` },
              { key: "revision_requested", label: `Needs Revision (${stats.revision_requested || 0})` },
              ...(role === "expert" ? [{ key: "rejected", label: `Rejected (${stats.rejected || 0})` }] : []),
              { key: "draft", label: `Drafts (${stats.draft || 0})` },
              ...(role === "admin" ? [{ key: "archived", label: `Archived (${stats.suspended || 0})` }] : [])
            ].map(f => {
              const isActive = (selectedFilters.availability || "all") === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => handleApplyFilter("availability", f.key)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-purple-600 text-white shadow-md shadow-purple-600/30 border border-purple-500/50"
                      : "bg-[#131b2e] text-slate-400 hover:text-white border border-slate-800/80 hover:bg-slate-800"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          {/* Subtle mobile right edge fade cue to indicate horizontal scrollability */}
          <div className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-[#080d1a] to-transparent" />
        </div>

        {/* Action Controls (Right, Desktop) */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          {/* Add Sub & Cat (Admin only) */}
          {role === "admin" && (
            <button
              type="button"
              onClick={() => setActiveModal({ type: "add_sub_cat" })}
              className="bg-[#131b2e] hover:bg-slate-800 text-slate-200 border border-slate-700/60 px-3.5 py-2 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm h-9 active:scale-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-slate-400" />
              <span className="whitespace-nowrap">+ Add Sub &amp; Cat</span>
            </button>
          )}

          {/* Expert Review Queue (Admin only) */}
          {role === "admin" && (
            <button
              type="button"
              onClick={() => setExpertQueueModalOpen(true)}
              className="bg-[#131b2e] hover:bg-slate-800 text-slate-200 border border-amber-500/40 px-3.5 py-2 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm h-9 active:scale-95 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span className="whitespace-nowrap">Expert Queue</span>
              <span className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold flex items-center justify-center">
                {(stats.expert_pending ?? stats.pending)}
              </span>
            </button>
          )}

          {/* Bulk Question Upload */}
          <button
            type="button"
            onClick={() => setBulkUploadModalOpen(true)}
            className="bg-[#131b2e] hover:bg-slate-800 text-slate-200 border border-slate-700/60 px-3.5 py-2 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm h-9 active:scale-95 cursor-pointer"
            title="Bulk Question Upload"
          >
            <Upload className="w-3.5 h-3.5 text-slate-400" />
            <span className="whitespace-nowrap">↑ Bulk Upload</span>
          </button>
        </div>
      </div>

      {/* ── Search and Filter Toolbar (Full-width dark container) ── */}
      <div className="bg-[#0e172a] border border-slate-800 rounded-2xl p-2 px-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 select-none w-full max-w-full min-w-0">

        {/* Search Row: Search Input + Mobile Filter Icon Button */}
        <div className="flex items-center gap-2 w-full sm:flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder={role === "admin" ? "Search by text, ID code..." : "Search questions by text..."}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-9 py-2 text-xs bg-transparent border-0 placeholder:text-slate-500 focus:outline-none text-slate-100 min-w-0"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-800 rounded-full text-slate-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mobile Filter Toggle Button (Funnel icon matching Screenshot) */}
          <button
            type="button"
            onClick={() => setFiltersExpanded(prev => !prev)}
            aria-label="Toggle filters"
            className={`sm:hidden w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-all cursor-pointer ${
              filtersExpanded || Object.keys(selectedFilters).length > 1
                ? "bg-purple-600/20 border-purple-500/60 text-purple-300 shadow-sm"
                : "bg-[#131b2e] border-slate-700/60 text-slate-300 hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Controls (Right, Desktop) */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          {/* Taxonomy dropdown toggle */}
          <button
            type="button"
            onClick={() => setFiltersExpanded(!filtersExpanded)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              filtersExpanded
                ? "bg-purple-600/20 border-purple-500/50 text-purple-300"
                : "bg-[#131b2e] border-slate-700/60 text-slate-300 hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Taxonomy</span>
            <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${filtersExpanded ? "rotate-180" : ""}`} />
          </button>

          {/* Type filter dropdown */}
          <select
            value={selectedFilters.question_type || ""}
            onChange={(e) => handleApplyFilter("question_type", e.target.value)}
            className="h-8 px-2.5 text-xs bg-[#131b2e] border border-slate-700/60 rounded-xl text-slate-300 hover:text-white focus:outline-none cursor-pointer"
          >
            <option value="">Type ▾</option>
            <option value="single_choice">MCQ</option>
            <option value="multiple_choice">Multi-Select</option>
            <option value="true_false">True / False</option>
          </select>

          {/* Difficulty filter dropdown */}
          <select
            value={selectedFilters.difficulty_id || ""}
            onChange={(e) => handleApplyFilter("difficulty_id", e.target.value)}
            className="h-8 px-2.5 text-xs bg-[#131b2e] border border-slate-700/60 rounded-xl text-slate-300 hover:text-white focus:outline-none cursor-pointer"
          >
            <option value="">Difficulty ▾</option>
            {metadata.difficulties.map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          {/* Language filter dropdown */}
          <select
            value={selectedFilters.language_id || ""}
            onChange={(e) => handleApplyFilter("language_id", e.target.value)}
            className="h-8 px-2.5 text-xs bg-[#131b2e] border border-slate-700/60 rounded-xl text-slate-300 hover:text-white focus:outline-none cursor-pointer"
          >
            <option value="">Language ▾</option>
            {metadata.languages.map(l => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>

          {/* View toggle (Grid / List) */}
          <div className="flex items-center p-0.5 bg-[#131b2e] border border-slate-700/60 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === "grid" ? "bg-purple-600 text-white" : "text-slate-400 hover:text-white"
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === "list" ? "bg-purple-600 text-white" : "text-slate-400 hover:text-white"
              }`}
              title="List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Reset Filters Button */}
          {(Object.keys(selectedFilters).length > 1 || searchQuery !== "" || categoryType !== "all") && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-rose-500/20 rounded-xl transition-all cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* 4. Collapsible Taxonomy Filter Section */}
      <AnimatePresence initial={false}>
        {filtersExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden bg-slate-50/50 dark:bg-slate-950/20 border border-border/60 dark:border-slate-800/40 rounded-xl mb-4 shrink-0"
          >
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">

              {/* Category Selector Tab/Type */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Category Type
                </label>
                <select
                  value={categoryType}
                  onChange={(e) => {
                    setCategoryType(e.target.value as any);
                    handleApplyFilter("class_id", "");
                    handleApplyFilter("exam_id", "");
                  }}
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  <option value="all">All (School & Exams)</option>
                  <option value="student">Student (Class Academic)</option>
                  <option value="aspirant">Aspirant (Competitive Exam)</option>
                </select>
              </div>

              {/* Class Filter (only for student category) */}
              {categoryType === "student" && (
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Class Level
                  </label>
                  <select
                    value={selectedFilters.class_id || ""}
                    onChange={(e) => handleApplyFilter("class_id", e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="">All Classes</option>
                    {metadata.classes.map(cls => (
                      <option key={cls.id} value={cls.id}>{cls.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Exam Filter (only for competitive category) */}
              {categoryType === "aspirant" && (
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Target Exam
                  </label>
                  <select
                    value={selectedFilters.exam_id || ""}
                    onChange={(e) => handleApplyFilter("exam_id", e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="">All Exams</option>
                    {metadata.exams.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Subject Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Subject
                </label>
                <select
                  value={selectedFilters.subject_id || ""}
                  onChange={(e) => handleApplyFilter("subject_id", e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  <option value="">All Subjects</option>
                  {metadata.subjects.map(sub => (
                    <option key={sub.id} value={sub.id}>{sub.name}</option>
                  ))}
                </select>
              </div>

              {/* Difficulty Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Difficulty
                </label>
                <select
                  value={selectedFilters.difficulty_id || ""}
                  onChange={(e) => handleApplyFilter("difficulty_id", e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  <option value="">All Difficulties</option>
                  {metadata.difficulties.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>

              {/* Language Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Language
                </label>
                <select
                  value={selectedFilters.language_id || ""}
                  onChange={(e) => handleApplyFilter("language_id", e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  <option value="">All Languages</option>
                  {metadata.languages.map(l => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>

              {/* Question Type Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Question Type
                </label>
                <select
                  value={selectedFilters.question_type || ""}
                  onChange={(e) => handleApplyFilter("question_type", e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  <option value="">All Question Types</option>
                  <option value="single_choice">Single Choice (MCQ)</option>
                  <option value="multiple_choice">Multiple Choice (Multi-Select)</option>
                  <option value="true_false">True / False</option>
                </select>
              </div>

              {/* Reset Filters in Expanded Panel */}
              {(Object.keys(selectedFilters).length > 1 || searchQuery !== "" || categoryType !== "all") && (
                <div className="sm:hidden flex items-end">
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="w-full h-9 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-400 hover:text-rose-300 bg-rose-500/10 border border-rose-500/30 transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset All Filters</span>
                  </button>
                </div>
              )}

            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 5. Cards list rendering (Scrollable container) */}
      <div className="flex-1 min-h-0 relative overflow-y-auto no-scrollbar pb-4">

        {isLoading ? (
          /* Loading Card skeletons */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="p-4 border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/40 rounded-xl space-y-3 h-[140px] animate-pulse flex flex-col justify-between"
              >
                <div className="flex justify-between items-center">
                  <div className="h-4 bg-slate-150 dark:bg-slate-800 rounded w-20" />
                  <div className="h-4 bg-slate-150 dark:bg-slate-800 rounded w-16" />
                </div>
                <div className="space-y-1.5">
                  <div className="h-3.5 bg-slate-150 dark:bg-slate-800 rounded w-full" />
                  <div className="h-3.5 bg-slate-150 dark:bg-slate-800 rounded w-3/4" />
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="h-3 bg-slate-150 dark:bg-slate-800 rounded w-12" />
                  <div className="h-3 bg-slate-150 dark:bg-slate-800 rounded w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          /* Error Layout */
          <div className="flex flex-col items-center justify-center p-12 text-center h-full min-h-[300px]">
            <div className="w-16 h-16 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mb-4">
              <AlertTriangle className="w-8 h-8 animate-pulse" />
            </div>
            <h3 className="text-sm font-bold text-text-primary dark:text-white">Failed to connect to Question Bank</h3>
            <p className="text-xs text-text-secondary dark:text-slate-400 mt-1 max-w-[280px]">
              Could not retrieve items from Supabase database. Try checking your credentials.
            </p>
            <Button
              onClick={() => fetchQuestions()}
              className="mt-4 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
            >
              Retry
            </Button>
          </div>
        ) : questions.length === 0 ? (
          /* Empty layout */
          <div className="flex flex-col items-center justify-center p-12 text-center h-full min-h-[300px]">
            <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-900 text-slate-400 flex items-center justify-center mb-4">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="text-sm font-bold text-text-primary dark:text-white">No Questions Found</h3>
            <p className="text-xs text-text-secondary dark:text-slate-400 mt-1 max-w-[280px]">
              We couldn't find any questions matching the current filter configurations. Try creating a new question!
            </p>
          </div>
        ) : (
          /* Cards Grid / List (Responsive 2-col desktop / 1-col mobile) */
          <div className={viewMode === "grid" ? "grid grid-cols-1 lg:grid-cols-2 gap-3.5" : "flex flex-col gap-3"}>
            {questions.map((q, idx) => {
              const serialNo = "#" + String((currentPage - 1) * pageSize + idx + 1).padStart(3, "0");
              const isOwner = q.created_by === "system" || q.author_role === "You"; // for permissions
              const parsedStmt = (() => {
                if (!q.statement) return { text: "(Image-only question)", image: "" };
                const tr = q.statement.trim();
                if (tr.startsWith("{") && tr.endsWith("}")) {
                  try {
                    const parsed = JSON.parse(tr);
                    return { text: parsed.text || "", image: parsed.image || "" };
                  } catch {}
                }
                return { text: q.statement, image: "" };
              })();

              return (
                <div
                  key={q.id}
                  className="group relative flex flex-col justify-between min-h-[160px] p-4 border border-slate-800/90 hover:border-purple-500/40 bg-[#0e172a]/95 hover:bg-[#121e36] rounded-2xl shadow-sm transition-all duration-200 box-border select-text"
                >
                  {/* Card Header: Serial, Code, Type, Session Type, Subject, Language, Action Buttons */}
                  <div className="flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="text-[10px] font-mono font-bold text-indigo-300 bg-indigo-950/80 px-2 py-0.5 rounded-md border border-indigo-700/40 shrink-0">
                        {serialNo}
                      </span>

                      {/* Question Code Badge */}
                      {q.question_code && (
                        <span className="text-[9.5px] font-mono font-medium text-slate-300 px-2 py-0.5 rounded-md bg-slate-800/90 shrink-0">
                          {q.question_code}
                        </span>
                      )}

                      {/* Question Type Badge */}
                      {getQuestionTypeBadge(q.question_type)}

                      {/* Session Type Badge */}
                      <span className="px-2 py-0.5 rounded-md bg-purple-950/60 text-purple-300 text-[9px] font-bold border border-purple-800/40 shrink-0 capitalize">
                        {q.session_type === "mock" ? "Mock" : "Quiz"}
                      </span>

                      {/* Subject Name */}
                      {q.subject_name && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-800/70 text-slate-300 text-[9px] font-medium truncate max-w-[95px] shrink-0">
                          {q.subject_name}
                        </span>
                      )}

                      {/* Language */}
                      {q.language_name && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-800/70 text-slate-400 text-[9px] font-medium shrink-0">
                          {q.language_name}
                        </span>
                      )}
                    </div>

                    {/* Top-Right action options */}
                    <div className="flex items-center gap-1 shrink-0">
                      {/* View Details */}
                      <button
                        onClick={() => setActiveModal({ type: "view", question: q })}
                        title="View Details"
                        aria-label="View Details"
                        className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      {/* Edit (Admin or Owner if not approved) */}
                      {(role === "admin" || (isOwner && q.status !== "approved")) && (
                        <button
                          onClick={() => setActiveModal({ type: "edit", question: q })}
                          title="Edit Question"
                          aria-label="Edit Question"
                          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-purple-400 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Delete (Admin or Owner if not approved) */}
                      {(role === "admin" || (isOwner && q.status !== "approved")) && (
                        <button
                          onClick={() => setDeleteConfirmQId(q.id)}
                          title="Delete Question"
                          aria-label="Delete Question"
                          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Card Body: Thumbnail (if present) + Statement text */}
                  <div className="flex-1 my-2.5 overflow-hidden flex items-center gap-3 min-w-0">
                    {parsedStmt.image && (
                      <div className="shrink-0 w-14 h-11 rounded-lg border border-slate-700/80 bg-slate-900 overflow-hidden flex items-center justify-center">
                        <img
                          src={parsedStmt.image}
                          alt="Thumbnail"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <p
                      onClick={() => setActiveModal({ type: "view", question: q })}
                      title="Click to view full statement details"
                      className="text-xs sm:text-sm font-semibold leading-relaxed text-slate-100 hover:text-purple-300 cursor-pointer transition-colors line-clamp-2 flex-1 break-words select-text"
                    >
                      {parsedStmt.text || (parsedStmt.image ? "(Image Diagram Question)" : "(Question content)")}
                    </p>
                  </div>

                  {/* Card Footer: Difficulty, Status, Author name & Date */}
                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-800/80 mt-auto shrink-0 select-none">
                    <div className="flex items-center gap-2">
                      {getDifficultyBadge(q.difficulty_name || "Easy")}
                      {getStatusBadge(q.status)}
                    </div>

                    {/* Author Metadata */}
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 min-w-0">
                      <span className="font-medium text-slate-300 truncate max-w-[90px]">
                        {q.author_name || "System"}
                      </span>
                      <span>•</span>
                      <span>
                        {new Date(q.created_at).toLocaleDateString("en-GB")}
                      </span>
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Pagination Footer ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-800/80 shrink-0 select-none">
        <span className="text-xs text-slate-400 font-medium">
          Showing {totalCount > 0 ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, totalCount)} of {totalCount} questions
        </span>

        <div className="flex items-center gap-1.5">
          <button
            disabled={currentPage === 1 || isLoading}
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#131b2e] hover:bg-slate-800 text-slate-300 border border-slate-800 disabled:opacity-40 cursor-pointer transition-colors"
          >
            &lt; Previous
          </button>

          {/* Page numbers */}
          {(() => {
            const totalPages = Math.ceil(totalCount / pageSize) || 1;
            const pages: (number | string)[] = [];
            if (totalPages <= 7) {
              for (let i = 1; i <= totalPages; i++) pages.push(i);
            } else {
              if (currentPage <= 4) {
                pages.push(1, 2, 3, 4, 5, "...", totalPages);
              } else if (currentPage >= totalPages - 3) {
                pages.push(1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
              } else {
                pages.push(1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages);
              }
            }

            return pages.map((p, idx) => {
              if (p === "...") {
                return (
                  <span key={`ellipsis-${idx}`} className="px-1 text-slate-500 text-xs">
                    ...
                  </span>
                );
              }
              const pageNum = Number(p);
              const isActive = currentPage === pageNum;
              return (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  disabled={isLoading}
                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${
                    isActive
                      ? "bg-purple-600 text-white shadow-md shadow-purple-600/40"
                      : "text-slate-400 hover:text-white hover:bg-slate-800"
                  }`}
                >
                  {pageNum}
                </button>
              );
            });
          })()}

          <button
            disabled={currentPage >= Math.ceil(totalCount / pageSize) || isLoading}
            onClick={() => setCurrentPage(prev => prev + 1)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#131b2e] hover:bg-slate-800 text-slate-300 border border-slate-800 disabled:opacity-40 cursor-pointer transition-colors"
          >
            Next &gt;
          </button>
        </div>
      </div>

      {/* --- UNIFIED CREATE/EDIT MODAL --- */}
      <AnimatePresence>
        {activeModal && (activeModal.type === "add" || activeModal.type === "edit") && (
          <QuestionModal
            isOpen={true}
            onClose={() => setActiveModal(null)}
            onSubmit={handleSaveQuestion}
            isSubmitting={isFormSubmitting}
            mode={activeModal.type === "add" ? "create" : "edit"}
            question={activeModal.question}
            metadata={metadata}
            role={role}
            onOpenBulkUpload={() => {
              setActiveModal(null);
              setBulkUploadModalOpen(true);
            }}
            onBulkCreateSuccess={() => {
              fetchQuestions();
              fetchStats();
            }}
          />
        )}
      </AnimatePresence>

      {/* --- DETAILS/PREVIEW/APPROVAL MODAL --- */}
      <AnimatePresence>
        {activeModal && activeModal.type === "view" && activeModal.question && (
          <QuestionViewModal
            question={activeModal.question}
            role={role}
            onClose={() => setActiveModal(null)}
            onEdit={() => setActiveModal({ type: "edit", question: activeModal.question })}
            onApprove={(comment) => handleApprove(activeModal.question!.id, comment)}
            onReject={(comment) => handleReject(activeModal.question!.id, comment)}
          />
        )}
      </AnimatePresence>

      {/* --- CONFIRMATION DELETE DIALOG --- */}
      <AnimatePresence>
        {deleteConfirmQId && (() => {
          const qToDelete = questions.find(q => q.id === deleteConfirmQId);
          const snippet = (() => {
            if (!qToDelete?.statement) return "Question";
            const tr = qToDelete.statement.trim();
            if (tr.startsWith("{") && tr.endsWith("}")) {
              try {
                const parsed = JSON.parse(tr);
                return parsed.text || "Image question";
              } catch {}
            }
            return qToDelete.statement;
          })();

          return (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDeleteConfirmQId(null)}
                className="absolute inset-0 bg-black/75 backdrop-blur-xs"
              />
              {/* Box */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="relative w-full max-w-sm bg-[#0f172a] border border-white/[0.1] rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-center text-white"
              >
                <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-white">Delete Question?</h3>
                  <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] text-left">
                    <span className="text-[10px] font-mono text-indigo-400 font-bold block">
                      {qToDelete?.question_code || deleteConfirmQId.slice(0, 8)}
                    </span>
                    <p className="text-xs text-slate-300 font-medium line-clamp-2 mt-0.5">
                      {snippet}
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    This action permanently deletes this question and all associated option records from the database.
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmQId(null)}
                    className="flex-1 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-bold text-slate-300 cursor-pointer border border-white/[0.08]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(deleteConfirmQId)}
                    className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-500/20 cursor-pointer transition-all"
                  >
                    Delete Question
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* --- ADD SUB & CAT (TAXONOMY) MODAL --- */}
      <TaxonomyModal
        isOpen={activeModal?.type === "add_sub_cat"}
        onClose={() => setActiveModal(null)}
        onRefreshMetadata={fetchMetadata}
        metadata={{
          exams: metadata.exams,
          subjects: metadata.subjects
        }}
      />

      {/* --- BULK QUEUE MODAL --- */}
      <AnimatePresence>
        {activeModal && activeModal.type === "bulk_queue" && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveModal(null)}
              className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            />

            {/* Modal — premium two-panel dark navy shell */}
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 14 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 14 }}
              transition={{ type: "spring", stiffness: 340, damping: 26 }}
              className="relative w-full max-w-[960px] bg-[#0d1526] border border-white/[0.07] rounded-2xl shadow-[0_32px_64px_rgba(0,0,0,0.6)] z-10 overflow-hidden flex flex-col"
              style={{ height: "88vh" }}
            >

              {/* ── Header ────────────────────────────────────────────── */}
              <div className="flex items-center gap-4 px-6 py-5 border-b border-white/[0.06] shrink-0">
                {/* Diamond logo */}
                <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5 text-indigo-400" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                  </svg>
                </div>

                {/* Title + subtitle */}
                <div className="flex-1 min-w-0">
                  <h3 className="text-[15px] font-black text-white tracking-tight leading-none">
                    Bulk Queue Imports
                  </h3>
                  <p className="text-[9.5px] font-bold text-cyan-500 uppercase tracking-[0.18em] mt-1">
                    Review &amp; Moderate Bulk Content
                  </p>
                </div>

                {/* Close button */}
                <motion.button
                  whileHover={{ rotate: 90, scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  transition={{ type: "spring", stiffness: 280, damping: 18 }}
                  onClick={() => setActiveModal(null)}
                  className="w-8 h-8 flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5 stroke-[2.5]" />
                </motion.button>
              </div>

              {/* ── Two-panel body ────────────────────────────────────── */}
              <div className="flex-1 grid grid-cols-[260px_1fr] min-h-0 overflow-hidden">

                {/* Left: submitter list */}
                <div className="border-r border-white/[0.06] flex flex-col overflow-hidden bg-white/[0.02]">
                  <div className="px-4 py-3 shrink-0 border-b border-white/[0.04]">
                    <p className="text-[8.5px] font-black text-slate-500 uppercase tracking-[0.18em]">Pending Submitters</p>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-2" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.08) transparent" }}>
                    {/* Empty state */}
                    <div className="flex flex-col items-center justify-center h-36 text-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center">
                        <HelpCircle className="w-5 h-5 text-slate-600" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-500">No pending submissions</p>
                        <p className="text-[9px] text-slate-700 mt-0.5">Queue is empty</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: centered empty state */}
                <div className="flex-1 flex flex-col items-center justify-center p-8">
                  <div className="w-full max-w-sm rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-8 flex flex-col items-center text-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                      <HelpCircle className="w-8 h-8 text-amber-400" />
                    </div>
                    <div className="space-y-2">
                      <h4 className="text-base font-black text-white tracking-tight">Active Queue is Empty</h4>
                      <p className="text-[12px] text-slate-400 leading-relaxed">
                        Load bulk spreadsheet files or LaTeX builders inside the Builder Tool to feed questions into the moderation list queue.
                      </p>
                    </div>
                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => { setActiveModal(null); router.push("/admin/question-bank/bulk-entry"); }}
                      className="mt-2 px-5 py-2.5 rounded-xl bg-indigo-600/80 hover:bg-indigo-600 border border-indigo-500/30 text-white text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Open Builder Tool
                    </motion.button>
                  </div>
                </div>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── CENTRALIZED EXPERT QUESTION REVIEW QUEUE MODAL ── */}
      {expertQueueModalOpen && (
        <ExpertQueueReviewModal
          isOpen={expertQueueModalOpen}
          onClose={() => setExpertQueueModalOpen(false)}
          onQuestionUpdated={handleExpertQuestionUpdated}
          metadata={metadata}
        />
      )}

      {/* ── BULK QUESTION UPLOAD MODAL ── */}
      {bulkUploadModalOpen && (
        <BulkQuestionUploadModal
          isOpen={bulkUploadModalOpen}
          onClose={() => setBulkUploadModalOpen(false)}
          onImportSuccess={() => {
            fetchQuestions();
            fetchStats();
          }}
          metadata={metadata}
          role={role}
        />
      )}

      {/* ── MOBILE COMPACT FLOATING ACTION MENU (SPEED-DIAL PATTERN) ── */}
      <QuestionBankFloatingMenu
        role={role}
        onSelectSingle={() => setActiveModal({ type: "add", question: null })}
        onSelectBulkUpload={() => setBulkUploadModalOpen(true)}
        onSelectExpertQueue={() => setExpertQueueModalOpen(true)}
        onSelectSubCategory={() => setActiveModal({ type: "add_sub_cat" })}
        expertPendingCount={role === "admin" ? (stats.expert_pending ?? stats.pending) : 0}
      />

    </div>
  );
}
