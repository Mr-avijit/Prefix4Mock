"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  Search,
  Plus,
  Edit2,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  X,
  ChevronDown,
  HelpCircle,
  FileText,
  Layers,
  Upload,
  ShieldCheck,
  ArrowRight,
  Clock,
  Home,
  ChevronRight,
  LayoutGrid,
  List,
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import toast from "react-hot-toast";

import {
  getQuestionsList,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  updateQuestionStatus,
  getQuestionStats,
} from "@/lib/actions/question";
import {
  fetchTaxonomyMetadata,
  getSubjectsForClass,
  getSubjectsForExamCategory,
  getTopicsForSubject,
  type ClassSubjectMappingDto,
  type ExamCategorySubjectMappingDto,
} from "@/lib/api/taxonomy";
import { Question, QuestionFilter, QuestionStatus } from "@/types/question";
import { Button } from "@/components/ui/button";

// Modular Sub-components & Modals
import QuestionBankGridCard from "./QuestionBankGridCard";
import QuestionBankListTable from "./QuestionBankListTable";
import QuestionModal from "./modals/QuestionModal";
import QuestionViewModal from "./modals/QuestionViewModal";
import TaxonomyModal from "./modals/TaxonomyModal";
import BulkQuestionUploadModal from "./modals/BulkQuestionUploadModal";
import ExpertQueueReviewModal from "./modals/ExpertQueueReviewModal";
import QuestionBankFloatingMenu from "./QuestionBankFloatingMenu";

interface QuestionBankClientProps {
  role: "admin" | "expert";
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function QuestionBankClient({ role }: QuestionBankClientProps) {
  // --- LIST & LOADING STATE ---
  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [isMetadataLoading, setIsMetadataLoading] = useState(true);
  const [isError, setIsError] = useState(false);

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  // Category Selector: Student vs Aspirant
  const [categoryType, setCategoryType] = useState<"student" | "aspirant" | "all">("all");

  // Selected Filters
  const [selectedFilters, setSelectedFilters] = useState<QuestionFilter>({
    availability: "all",
  });

  // Metadata Lookups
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
    classSubjects: ClassSubjectMappingDto[];
    examCategorySubjects: ExamCategorySubjectMappingDto[];
    mocks?: Array<{
      id: string;
      title: string;
      mock_code: string;
      scheduled_at?: string;
      starts_at?: string;
      status?: string;
    }>;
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
    mocks: [],
  });

  // Modal & Action State
  const [activeModal, setActiveModal] = useState<{
    type: "add" | "edit" | "view" | "add_sub_cat";
    question?: Question | null;
  } | null>(null);
  const [bulkUploadModalOpen, setBulkUploadModalOpen] = useState(false);
  const [expertQueueModalOpen, setExpertQueueModalOpen] = useState(false);
  const [deleteConfirmQId, setDeleteConfirmQId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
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
  }>({
    total: 0,
    approved: 0,
    pending: 0,
    draft: 0,
    rejected: 0,
    revision_requested: 0,
    suspended: 0,
    expert_pending: 0,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const requestSeqRef = useRef(0);

  // Debounce search input by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Escape key dismissal for inline Delete Confirmation dialog and Help popover
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deleteConfirmQId && !isDeleting) {
          setDeleteConfirmQId(null);
        } else if (helpOpen) {
          setHelpOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteConfirmQId, isDeleting, helpOpen]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await getQuestionStats();
      if (res.success && res.stats) {
        setStats(res.stats);
      }
    } catch (err) {
      console.error("Failed to load question stats", err);
    } finally {
      setIsStatsLoading(false);
    }
  }, []);

  const fetchMetadata = useCallback(async () => {
    setIsMetadataLoading(true);
    try {
      const res = await fetchTaxonomyMetadata();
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
        mocks: res.mocks || [],
      });
    } catch (err) {
      console.error("Failed to load filter metadata options", err);
      toast.error("Failed to load filter metadata options.");
    } finally {
      setIsMetadataLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMetadata();
    fetchStats();
  }, [fetchMetadata, fetchStats]);

  // Fetch questions with race-condition sequence guard and silent mode support
  const fetchQuestions = useCallback(
    async (options?: { silent?: boolean }) => {
      const seq = ++requestSeqRef.current;
      if (!options?.silent) {
        setIsLoading(true);
      }
      setIsError(false);

      try {
        const filters: QuestionFilter = {
          search: debouncedSearch,
          availability: selectedFilters.availability,
          status: selectedFilters.status,
          question_type: selectedFilters.question_type || undefined,
          difficulty_id: selectedFilters.difficulty_id || undefined,
          language_id: selectedFilters.language_id || undefined,
          subject_id: selectedFilters.subject_id || undefined,
          topic_id: selectedFilters.topic_id || undefined,
          session_type: selectedFilters.session_type || undefined,
          audience: categoryType !== "all" ? categoryType : undefined,
          exam_id: categoryType !== "student" ? selectedFilters.exam_id || undefined : undefined,
          exam_category_id:
            categoryType !== "student" ? selectedFilters.exam_category_id || undefined : undefined,
          class_id: categoryType !== "aspirant" ? selectedFilters.class_id || undefined : undefined,
        };

        const res = await getQuestionsList({
          page: currentPage,
          limit: pageSize,
          filters,
        });

        if (seq !== requestSeqRef.current) return;

        if (res.success && Array.isArray(res.questions)) {
          setQuestions(res.questions);
          setTotalCount(res.totalCount ?? res.questions.length);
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
    },
    [debouncedSearch, selectedFilters, categoryType, currentPage, pageSize]
  );

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const handleClearFilters = () => {
    setSelectedFilters({ availability: "all" });
    setCategoryType("all");
    setSearchQuery("");
    setDebouncedSearch("");
    setCurrentPage(1);
  };

  const handleApplyFilter = (key: keyof QuestionFilter, value: any) => {
    setSelectedFilters((prev) => {
      const normalized = value === "" ? undefined : value;
      if (prev[key] === normalized) return prev;
      const next = { ...prev, [key]: normalized };
      // Changing availability tab clears explicit status override so tabs remain authoritative
      if (key === "availability") {
        delete next.status;
      }
      // Clear dependent downstream filters when a parent taxonomy selector changes
      if (key === "class_id") {
        delete next.subject_id;
        delete next.topic_id;
      } else if (key === "exam_id") {
        delete next.exam_category_id;
        delete next.subject_id;
        delete next.topic_id;
      } else if (key === "exam_category_id") {
        delete next.subject_id;
        delete next.topic_id;
      } else if (key === "subject_id") {
        delete next.topic_id;
      }
      return next;
    });
    setCurrentPage(1);
  };

  // Targeted update handler when an Expert Question is moderated inside the Review Queue
  const handleExpertQuestionUpdated = useCallback(
    (details?: { questionIds: string[]; newStatus: QuestionStatus }) => {
      fetchStats();

      if (!details?.questionIds || details.questionIds.length === 0) {
        return;
      }

      const hasAffectedVisible = questions.some((q) => details.questionIds.includes(q.id));
      if (!hasAffectedVisible) {
        return;
      }

      setQuestions((prev) =>
        prev.map((q) =>
          details.questionIds.includes(q.id) ? { ...q, status: details.newStatus } : q
        )
      );

      const avail = selectedFilters.availability;
      const isExcluded =
        (avail === "in_review" && details.newStatus !== "pending_review") ||
        (avail === "available" && details.newStatus !== "approved") ||
        (avail === "revision_requested" && details.newStatus !== "revision_requested") ||
        (avail === "rejected" && details.newStatus !== "rejected");

      if (isExcluded) {
        fetchQuestions({ silent: true });
      }
    },
    [questions, selectedFilters.availability, fetchStats, fetchQuestions]
  );

  // --- CRUD ACTIONS ---
  const handleSaveQuestion = async (formData: any) => {
    setIsFormSubmitting(true);
    try {
      if (activeModal?.type === "add") {
        const res = await createQuestion(formData);
        if (res.success) {
          toast.success(
            role === "expert"
              ? "Question submitted for admin review"
              : "Question created successfully"
          );
          setActiveModal(null);
          fetchQuestions();
          fetchStats();
        } else {
          toast.error(res.error || "Failed to create question.");
        }
      } else if (activeModal?.type === "edit" && activeModal.question) {
        const res = await updateQuestion(activeModal.question.id, formData);
        if (res.success) {
          toast.success("Question updated successfully");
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
    setIsDeleting(true);
    try {
      const res = await deleteQuestion(questionId);
      if (res.success) {
        toast.success("Question permanently deleted");
        setDeleteConfirmQId(null);
        fetchQuestions();
        fetchStats();
      } else {
        toast.error(res.error || "Failed to delete question.");
      }
    } catch {
      toast.error("An error occurred while deleting.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleApprove = async (questionId: string, comment: string) => {
    try {
      const res = await updateQuestionStatus(questionId, "approved", comment);
      if (res.success) {
        toast.success("Question approved");
        setActiveModal(null);
        fetchQuestions();
        fetchStats();
      } else {
        toast.error(res.error || "Failed to approve question.");
      }
    } catch {
      toast.error("Failed to approve question.");
    }
  };

  const handleReject = async (questionId: string, comment: string) => {
    try {
      const res = await updateQuestionStatus(questionId, "rejected", comment);
      if (res.success) {
        toast.success("Question rejected");
        setActiveModal(null);
        fetchQuestions();
        fetchStats();
      } else {
        toast.error(res.error || "Failed to reject question.");
      }
    } catch {
      toast.error("Failed to reject question.");
    }
  };

  // Active filter calculation
  const taxonomyFilterCount = [
    categoryType !== "all" ? categoryType : undefined,
    selectedFilters.class_id,
    selectedFilters.exam_id,
    selectedFilters.exam_category_id,
    selectedFilters.subject_id,
    selectedFilters.topic_id,
    selectedFilters.session_type,
    selectedFilters.status,
  ].filter(Boolean).length;

  const hasActiveFilters =
    taxonomyFilterCount > 0 ||
    Boolean(selectedFilters.question_type) ||
    Boolean(selectedFilters.difficulty_id) ||
    Boolean(selectedFilters.language_id) ||
    (selectedFilters.availability && selectedFilters.availability !== "all") ||
    searchQuery.trim() !== "";

  // Scope Subject filter options dynamically by selected Student Class or Aspirant Exam Category
  const scopedFilterSubjects = (() => {
    if (selectedFilters.class_id) {
      return getSubjectsForClass(metadata.subjects, metadata.classSubjects, selectedFilters.class_id);
    }
    if (selectedFilters.exam_category_id) {
      return getSubjectsForExamCategory(
        metadata.subjects,
        metadata.examCategorySubjects,
        selectedFilters.exam_category_id
      );
    }
    if (selectedFilters.exam_id) {
      const catIds = new Set(
        metadata.examCategories
          .filter((ec) => ec.exam_id === selectedFilters.exam_id)
          .map((ec) => ec.id)
      );
      return metadata.subjects.filter((sub) =>
        metadata.examCategorySubjects.some(
          (m) => catIds.has(m.exam_category_id) && m.subject_id === sub.id
        ) || (sub.exam_category_ids || []).some((id) => catIds.has(id))
      );
    }
    if (categoryType === "student" && metadata.classSubjects.length > 0) {
      const studentSubIds = new Set(metadata.classSubjects.map((m) => m.subject_id));
      return metadata.subjects.filter(
        (sub) => studentSubIds.has(sub.id) || (sub.class_ids || []).length > 0
      );
    }
    if (categoryType === "aspirant" && metadata.examCategorySubjects.length > 0) {
      const aspirantSubIds = new Set(metadata.examCategorySubjects.map((m) => m.subject_id));
      return metadata.subjects.filter(
        (sub) => aspirantSubIds.has(sub.id) || (sub.exam_category_ids || []).length > 0
      );
    }
    return metadata.subjects;
  })();

  const scopedFilterTopics = selectedFilters.subject_id
    ? getTopicsForSubject(metadata.topics, selectedFilters.subject_id)
    : [];

  const expertPendingCount = role === "admin" ? (stats.expert_pending ?? stats.pending) : stats.pending;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const statusTabs = [
    { key: "all", label: "All", count: stats.total },
    { key: "available", label: "Available", count: stats.approved },
    { key: "in_review", label: "In Review", count: stats.pending },
    { key: "revision_requested", label: "Needs Revision", count: stats.revision_requested || 0 },
    { key: "draft", label: "Drafts", count: stats.draft || 0 },
    ...(role === "admin"
      ? [{ key: "archived", label: "Archived", count: stats.suspended || 0 }]
      : [{ key: "rejected", label: "Rejected", count: stats.rejected || 0 }]),
  ];

  const kpiCards = [
    {
      id: "total",
      label: "Total",
      value: stats.total,
      icon: Layers,
      accent: "default" as const,
      isActive: (selectedFilters.availability || "all") === "all" && !selectedFilters.status,
      onClick: () => handleApplyFilter("availability", "all"),
    },
    {
      id: "approved",
      label: "Approved",
      value: stats.approved,
      icon: CheckCircle2,
      accent: "emerald" as const,
      isActive: selectedFilters.availability === "available",
      onClick: () => handleApplyFilter("availability", "available"),
    },
    {
      id: "queue",
      label: role === "expert" ? "In Review" : "Expert Queue",
      value: expertPendingCount,
      icon: Clock,
      accent: "amber" as const,
      isActive: selectedFilters.availability === "in_review",
      onClick: () => {
        if (role === "admin") {
          setExpertQueueModalOpen(true);
        } else {
          handleApplyFilter("availability", "in_review");
        }
      },
    },
    {
      id: "drafts",
      label: "Drafts",
      value: stats.draft || 0,
      icon: FileText,
      accent: "sky" as const,
      isActive: selectedFilters.availability === "draft",
      onClick: () => handleApplyFilter("availability", "draft"),
    },
    {
      id: "revision",
      label: "Revision",
      value: stats.revision_requested || 0,
      icon: Edit2,
      accent: "violet" as const,
      isActive: selectedFilters.availability === "revision_requested",
      onClick: () => handleApplyFilter("availability", "revision_requested"),
    },
    {
      id: "suspended",
      label: role === "expert" ? "Rejected" : "Suspended",
      value: role === "expert" ? stats.rejected || 0 : stats.suspended || 0,
      icon: AlertTriangle,
      accent: "rose" as const,
      isActive:
        selectedFilters.availability === (role === "expert" ? "rejected" : "archived"),
      onClick: () =>
        handleApplyFilter("availability", role === "expert" ? "rejected" : "archived"),
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={containerRef}
        className="flex flex-col w-full max-w-full min-h-0 text-slate-900 dark:text-slate-100 select-none pb-20 sm:pb-2 box-border"
      >
        {/* ── 1. Breadcrumb Navigation ── */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-3">
          <Link
            href={role === "admin" ? "/admin/dashboard" : "/expert/dashboard"}
            className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label="Dashboard Home"
          >
            <Home className="w-3.5 h-3.5" />
          </Link>
          <Link
            href={role === "admin" ? "/admin/dashboard" : "/expert/dashboard"}
            className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
          >
            {role === "admin" ? "Admin" : "Expert"}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
          <span className="text-slate-900 dark:text-slate-200 font-medium">Question Bank</span>
        </nav>

        {/* ── 2. Header Section ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 shrink-0 relative">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-violet-50 dark:bg-[#131c31] border border-violet-200 dark:border-slate-800 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
                  {role === "expert" ? "My Question Bank" : "Question Bank"}
                </h1>
                <button
                  type="button"
                  onClick={() => setHelpOpen((prev) => !prev)}
                  aria-expanded={helpOpen}
                  aria-label="Question Bank Workflow Help"
                  className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                Search, filter, and manage all academic and competitive mock questions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveModal({ type: "add", question: null })}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer active:scale-[0.98] shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.25]" />
              <span>New Question</span>
            </button>
          </div>

          {/* Contextual Workflow Help Popover */}
          <AnimatePresence>
            {helpOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="absolute left-0 top-full mt-2 z-30 w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1527] p-4 shadow-lg text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Question Lifecycle &amp; Moderation
                  </span>
                  <button
                    type="button"
                    onClick={() => setHelpOpen(false)}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Questions move through Draft, Pending Review, Needs Revision, and Approved states before becoming available to Quiz and Mock Test builders.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── 3. KPI Summary Strip (6 Cards) ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-4 shrink-0 w-full">
          {isStatsLoading
            ? Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={`kpi-skel-${idx}`}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] animate-pulse motion-reduce:animate-none h-[76px] flex items-center justify-between"
                >
                  <div className="space-y-2">
                    <div className="h-3 w-14 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-6 w-12 rounded bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800" />
                </div>
              ))
            : kpiCards.map((card) => {
                const Icon = card.icon;
                const cardStyles = {
                  default: {
                    container: card.isActive
                      ? "border-violet-400 dark:border-violet-500/60 bg-white dark:bg-[#11192e]"
                      : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-[#111a30]",
                    label: "text-slate-500 dark:text-slate-400",
                    value: "text-slate-900 dark:text-white",
                    iconBox:
                      "bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400",
                  },
                  emerald: {
                    container: card.isActive
                      ? "border-emerald-400 dark:border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/20"
                      : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-[#111a30]",
                    label: "text-slate-500 dark:text-slate-400",
                    value: "text-slate-900 dark:text-white",
                    iconBox:
                      "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400",
                  },
                  amber: {
                    container:
                      "border-amber-300 dark:border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-50 dark:hover:bg-amber-950/35",
                    label: "text-amber-700 dark:text-amber-300",
                    value: "text-amber-900 dark:text-amber-200",
                    iconBox:
                      "bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-400",
                  },
                  sky: {
                    container: card.isActive
                      ? "border-sky-400 dark:border-sky-500/60 bg-sky-50/40 dark:bg-sky-950/20"
                      : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-[#111a30]",
                    label: "text-slate-500 dark:text-slate-400",
                    value: "text-slate-900 dark:text-white",
                    iconBox:
                      "bg-sky-50 dark:bg-sky-500/15 border-sky-200 dark:border-sky-500/30 text-sky-600 dark:text-sky-400",
                  },
                  violet: {
                    container: card.isActive
                      ? "border-violet-400 dark:border-violet-500/60 bg-violet-50/40 dark:bg-violet-950/20"
                      : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-[#111a30]",
                    label: "text-violet-700 dark:text-violet-300",
                    value: "text-slate-900 dark:text-white",
                    iconBox:
                      "bg-violet-50 dark:bg-violet-500/15 border-violet-200 dark:border-violet-500/30 text-violet-600 dark:text-violet-400",
                  },
                  rose: {
                    container: card.isActive
                      ? "border-rose-400 dark:border-rose-500/60 bg-rose-50/40 dark:bg-rose-950/20"
                      : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-[#111a30]",
                    label: "text-rose-700 dark:text-rose-300",
                    value: "text-slate-900 dark:text-white",
                    iconBox:
                      "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400",
                  },
                }[card.accent];

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={card.onClick}
                    className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-2 shadow-xs dark:shadow-none transition-[background-color,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${cardStyles.container}`}
                  >
                    <div className="space-y-1 min-w-0">
                      <span className={`text-xs font-medium block truncate ${cardStyles.label}`}>
                        {card.label}
                      </span>
                      <span
                        className={`text-xl sm:text-2xl font-semibold tracking-tight tabular-nums leading-none block ${cardStyles.value}`}
                      >
                        {card.value}
                      </span>
                    </div>
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${cardStyles.iconBox}`}
                    >
                      <Icon className="w-4 h-4 stroke-[1.75]" />
                    </div>
                  </button>
                );
              })}
        </div>

        {/* ── 4. Centralized Expert Review Queue Banner (Admin Only) ── */}
        {role === "admin" && (
          <div className="mb-4 p-3.5 sm:p-4 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                    Centralized Expert Question Review Queue
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500 text-slate-950 tabular-nums">
                    {expertPendingCount} Awaiting Review
                  </span>
                </div>
                <p className="text-xs text-amber-800/90 dark:text-amber-200/80 mt-0.5">
                  Single centralized queue for all expert questions (Single Entry, Bulk Entry, and Bulk Upload)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setExpertQueueModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 dark:hover:bg-amber-400 text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-[0.98] shrink-0 self-start sm:self-auto"
            >
              <span>Open Review Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ── 5. Status Navigation Tabs & Operational Action Buttons ── */}
        <div className="flex flex-wrap gap-3 items-center justify-between pb-3 shrink-0 w-full min-w-0">
          {/* Status Tabs */}
          <div className="w-full xl:w-auto min-w-0 relative">
            <div
              role="tablist"
              aria-label="Question status filters"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
            >
              {statusTabs.map((tab) => {
                const isActive = (selectedFilters.availability || "all") === tab.key && !selectedFilters.status;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleApplyFilter("availability", tab.key)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors shrink-0 cursor-pointer border whitespace-nowrap tabular-nums ${
                      isActive
                        ? "bg-violet-600 text-white border-violet-600 dark:border-violet-500 shadow-xs"
                        : "bg-white dark:bg-[#0d1527] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Operational Action Buttons (Desktop) */}
          <div className="hidden sm:flex items-center gap-2 shrink-0 flex-wrap">
            {role === "admin" && (
              <button
                type="button"
                onClick={() => setActiveModal({ type: "add_sub_cat" })}
                className="bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-[#131d36] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 px-3.5 py-2 rounded-xl font-medium text-xs inline-flex items-center gap-1.5 transition-colors h-9 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Add Subject &amp; Category</span>
              </button>
            )}

            {role === "admin" && (
              <button
                type="button"
                onClick={() => setExpertQueueModalOpen(true)}
                className="bg-white dark:bg-[#0d1527] hover:bg-amber-50/70 dark:hover:bg-[#131d36] text-slate-700 dark:text-slate-200 border border-amber-300 dark:border-amber-500/40 px-3.5 py-2 rounded-xl font-medium text-xs inline-flex items-center gap-1.5 transition-colors h-9 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Expert Queue</span>
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-semibold leading-none tabular-nums">
                  {expertPendingCount}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setBulkUploadModalOpen(true)}
              className="bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-[#131d36] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 px-3.5 py-2 rounded-xl font-medium text-xs inline-flex items-center gap-1.5 transition-colors h-9 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Bulk Upload</span>
            </button>
          </div>
        </div>

        {/* ── 6. Search & Filter Toolbar ── */}
        <div className="bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/90 rounded-xl p-2 px-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 mb-4 select-none w-full min-w-0 shadow-xs dark:shadow-none">
          {/* Search Input + Mobile Filters & View Toggle */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                aria-label="Search questions by text, ID, or code"
                placeholder="Search by question text, ID, or code"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs sm:text-[13px] bg-transparent border-0 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none text-slate-900 dark:text-slate-100 min-w-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Filter Button */}
            <button
              type="button"
              onClick={() => setFiltersExpanded((prev) => !prev)}
              aria-expanded={filtersExpanded}
              aria-label="Toggle filters"
              className={`md:hidden h-9 px-3 rounded-lg inline-flex items-center gap-1.5 shrink-0 border text-xs font-medium transition-colors cursor-pointer ${
                filtersExpanded || taxonomyFilterCount > 0
                  ? "bg-violet-50 dark:bg-violet-600/20 border-violet-300 dark:border-violet-500/50 text-violet-700 dark:text-violet-300"
                  : "bg-slate-50 dark:bg-[#11192e] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {taxonomyFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-semibold leading-none">
                  {taxonomyFilterCount}
                </span>
              )}
            </button>

            {/* Mobile View Toggle */}
            <div className="flex md:hidden items-center p-0.5 bg-slate-100 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid View"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-violet-600 text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="List View"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "bg-violet-600 text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Desktop Quick Filters & View Toggle */}
          <div className="hidden md:flex items-center gap-2 shrink-0 flex-wrap">
            {/* Taxonomy Panel Trigger */}
            <button
              type="button"
              onClick={() => setFiltersExpanded((prev) => !prev)}
              aria-expanded={filtersExpanded}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                filtersExpanded || taxonomyFilterCount > 0
                  ? "bg-violet-50 dark:bg-violet-600/20 border-violet-300 dark:border-violet-500/50 text-violet-700 dark:text-violet-300"
                  : "bg-slate-50 dark:bg-[#11192e] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162039]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Taxonomy</span>
              {taxonomyFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-semibold leading-none tabular-nums">
                  {taxonomyFilterCount}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                  filtersExpanded ? "rotate-180" : ""
                }`}
              />
            </button>

            {/* Type Dropdown */}
            <select
              aria-label="Filter by Question Type"
              value={selectedFilters.question_type || ""}
              onChange={(e) => handleApplyFilter("question_type", e.target.value)}
              className={`h-8 px-2.5 text-xs rounded-lg border focus:outline-none focus:border-violet-500 cursor-pointer transition-colors ${
                selectedFilters.question_type
                  ? "bg-violet-50 dark:bg-violet-600/20 border-violet-300 dark:border-violet-500/50 text-violet-700 dark:text-violet-200 font-medium"
                  : "bg-slate-50 dark:bg-[#11192e] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              <option value="">Type</option>
              <option value="single_choice">MCQ (Single Choice)</option>
              <option value="multiple_choice">MSQ (Multi-Select)</option>
              <option value="true_false">True / False</option>
              <option value="image_based">Image Based</option>
              <option value="passage">Passage</option>
              <option value="mixed">Mixed</option>
            </select>

            {/* Difficulty Dropdown */}
            <select
              aria-label="Filter by Difficulty"
              disabled={isMetadataLoading}
              value={selectedFilters.difficulty_id || ""}
              onChange={(e) => handleApplyFilter("difficulty_id", e.target.value)}
              className={`h-8 px-2.5 text-xs rounded-lg border focus:outline-none focus:border-violet-500 cursor-pointer transition-colors disabled:opacity-60 ${
                selectedFilters.difficulty_id
                  ? "bg-violet-50 dark:bg-violet-600/20 border-violet-300 dark:border-violet-500/50 text-violet-700 dark:text-violet-200 font-medium"
                  : "bg-slate-50 dark:bg-[#11192e] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              <option value="">
                {isMetadataLoading
                  ? "Loading..."
                  : metadata.difficulties.length === 0
                  ? "No Difficulties"
                  : "Difficulty"}
              </option>
              {metadata.difficulties.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            {/* Language Dropdown */}
            <select
              aria-label="Filter by Language"
              disabled={isMetadataLoading}
              value={selectedFilters.language_id || ""}
              onChange={(e) => handleApplyFilter("language_id", e.target.value)}
              className={`h-8 px-2.5 text-xs rounded-lg border focus:outline-none focus:border-violet-500 cursor-pointer transition-colors disabled:opacity-60 ${
                selectedFilters.language_id
                  ? "bg-violet-50 dark:bg-violet-600/20 border-violet-300 dark:border-violet-500/50 text-violet-700 dark:text-violet-200 font-medium"
                  : "bg-slate-50 dark:bg-[#11192e] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              <option value="">
                {isMetadataLoading
                  ? "Loading..."
                  : metadata.languages.length === 0
                  ? "No Languages"
                  : "Language"}
              </option>
              {metadata.languages.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>

            {/* Grid / List View Switcher */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title="Grid View"
                aria-label="Grid View"
                aria-pressed={viewMode === "grid"}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-violet-600 text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                title="List View"
                aria-label="List View"
                aria-pressed={viewMode === "list"}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "bg-violet-600 text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Reset All Filters */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* ── 7. Collapsible Taxonomy & Extended Filter Panel ── */}
        <AnimatePresence initial={false}>
          {filtersExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="overflow-hidden bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/80 rounded-xl mb-4 shrink-0 shadow-xs dark:shadow-none"
            >
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
                {/* Audience */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Audience Track
                  </label>
                  <select
                    value={categoryType}
                    onChange={(e) => {
                      setCategoryType(e.target.value as any);
                      setSelectedFilters((prev) => ({
                        ...prev,
                        class_id: undefined,
                        exam_id: undefined,
                        exam_category_id: undefined,
                        subject_id: undefined,
                        topic_id: undefined,
                      }));
                      setCurrentPage(1);
                    }}
                    className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer"
                  >
                    <option value="all">All Tracks (School &amp; Competitive)</option>
                    <option value="student">Student (Academic Class)</option>
                    <option value="aspirant">Aspirant (Competitive Exam)</option>
                  </select>
                </div>

                {/* Class (Student or All) */}
                {categoryType !== "aspirant" && (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Academic Class
                    </label>
                    <select
                      value={selectedFilters.class_id || ""}
                      onChange={(e) => handleApplyFilter("class_id", e.target.value)}
                      className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer"
                    >
                      <option value="">All Classes</option>
                      {metadata.classes.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Target Exam (Aspirant or All) */}
                {categoryType !== "student" && (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Target Exam
                    </label>
                    <select
                      value={selectedFilters.exam_id || ""}
                      onChange={(e) => handleApplyFilter("exam_id", e.target.value)}
                      className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer"
                    >
                      <option value="">All Exams</option>
                      {metadata.exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Exam Category (Aspirant or All) */}
                {categoryType !== "student" && (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Exam Category
                    </label>
                    <select
                      value={selectedFilters.exam_category_id || ""}
                      onChange={(e) => handleApplyFilter("exam_category_id", e.target.value)}
                      className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer"
                    >
                      <option value="">All Categories</option>
                      {metadata.examCategories
                        .filter((ec) => !selectedFilters.exam_id || ec.exam_id === selectedFilters.exam_id)
                        .map((ec) => (
                          <option key={ec.id} value={ec.id}>
                            {ec.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {/* Subject (scoped by parent Class / Exam Category) */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Subject
                  </label>
                  <select
                    aria-label="Filter by Subject"
                    value={selectedFilters.subject_id || ""}
                    onChange={(e) => handleApplyFilter("subject_id", e.target.value)}
                    disabled={
                      Boolean(selectedFilters.class_id || selectedFilters.exam_category_id) &&
                      scopedFilterSubjects.length === 0
                    }
                    className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {(selectedFilters.class_id || selectedFilters.exam_category_id) &&
                      scopedFilterSubjects.length === 0
                        ? "No mapped subjects"
                        : "All Subjects"}
                    </option>
                    {scopedFilterSubjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Topic (scoped strictly by selected Subject) */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Topic
                  </label>
                  <select
                    aria-label="Filter by Topic"
                    value={selectedFilters.topic_id || ""}
                    onChange={(e) => handleApplyFilter("topic_id", e.target.value)}
                    disabled={!selectedFilters.subject_id || scopedFilterTopics.length === 0}
                    className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {!selectedFilters.subject_id
                        ? "Select Subject first..."
                        : scopedFilterTopics.length === 0
                          ? "No topics defined"
                          : "All Topics"}
                    </option>
                    {scopedFilterTopics.map((top) => (
                      <option key={top.id} value={top.id}>
                        {top.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Session Format (Quiz / Mock) */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Session Context
                  </label>
                  <select
                    value={selectedFilters.session_type || ""}
                    onChange={(e) => handleApplyFilter("session_type", e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer"
                  >
                    <option value="">All Session Contexts</option>
                    <option value="quiz">Quiz</option>
                    <option value="mock">Mock Test</option>
                  </select>
                </div>

                {/* Mobile-only Question Type / Difficulty / Language controls */}
                <div className="space-y-1 md:hidden">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Question Type
                  </label>
                  <select
                    value={selectedFilters.question_type || ""}
                    onChange={(e) => handleApplyFilter("question_type", e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="">All Types</option>
                    <option value="single_choice">MCQ (Single Choice)</option>
                    <option value="multiple_choice">MSQ (Multi-Select)</option>
                    <option value="true_false">True / False</option>
                  </select>
                </div>

                <div className="space-y-1 md:hidden">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Difficulty
                  </label>
                  <select
                    value={selectedFilters.difficulty_id || ""}
                    onChange={(e) => handleApplyFilter("difficulty_id", e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="">All Difficulties</option>
                    {metadata.difficulties.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 md:hidden">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Language
                  </label>
                  <select
                    value={selectedFilters.language_id || ""}
                    onChange={(e) => handleApplyFilter("language_id", e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#11192e] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="">All Languages</option>
                    {metadata.languages.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Reset button on mobile */}
                {hasActiveFilters && (
                  <div className="flex items-end md:hidden">
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Filters</span>
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── 8. Question Bank Main Content Area ── */}
        <div className="flex-1 min-h-0 pb-4">
          {isLoading ? (
            viewMode === "grid" ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={`grid-skel-${i}`}
                    className="p-4 border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] rounded-xl h-[168px] animate-pulse motion-reduce:animate-none flex flex-col justify-between"
                  >
                    <div className="flex justify-between items-center gap-2">
                      <div className="flex gap-1.5">
                        <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-12" />
                        <div className="h-5 bg-slate-100 dark:bg-slate-800/80 rounded w-28" />
                        <div className="h-5 bg-slate-100 dark:bg-slate-800/80 rounded w-14" />
                      </div>
                      <div className="h-5 bg-slate-100 dark:bg-slate-800/80 rounded w-16" />
                    </div>
                    <div className="space-y-2">
                      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full" />
                      <div className="h-4 bg-slate-100 dark:bg-slate-800/70 rounded w-3/4" />
                    </div>
                    <div className="flex justify-between items-center pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-28" />
                      <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-24" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1527] p-4 space-y-3 animate-pulse motion-reduce:animate-none">
                <div className="h-9 bg-slate-100 dark:bg-slate-800/70 rounded-lg w-full" />
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={`list-skel-${i}`}
                    className="h-12 bg-slate-50 dark:bg-slate-800/40 rounded-lg w-full"
                  />
                ))}
              </div>
            )
          ) : isError ? (
            <div className="flex flex-col items-center justify-center p-12 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1527] min-h-[300px]">
              <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Failed to load Question Bank
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                Could not retrieve question records from the backend service. Please check your connection and try again.
              </p>
              <Button
                onClick={() => fetchQuestions()}
                className="mt-4 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium rounded-xl cursor-pointer inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Connection
              </Button>
            </div>
          ) : questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1527] min-h-[300px]">
              <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mb-3">
                <BookOpen className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {hasActiveFilters ? "No Matching Questions" : "Question Bank is Empty"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                {hasActiveFilters
                  ? "No questions match your current search query, tab, or taxonomy filters."
                  : "Start building your curriculum repository by creating a new question or uploading in bulk."}
              </p>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear All Filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveModal({ type: "add", question: null })}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create First Question
                </button>
              )}
            </div>
          ) : (
            <motion.div
              key={`${viewMode}-${currentPage}-${selectedFilters.availability || "all"}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
              {viewMode === "grid" ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {questions.map((q, idx) => (
                    <QuestionBankGridCard
                      key={q.id}
                      question={q}
                      serialNo={"#" + String((currentPage - 1) * pageSize + idx + 1).padStart(3, "0")}
                      role={role}
                      onView={(item) => setActiveModal({ type: "view", question: item })}
                      onEdit={(item) => setActiveModal({ type: "edit", question: item })}
                      onDelete={(id) => setDeleteConfirmQId(id)}
                    />
                  ))}
                </div>
              ) : (
                <QuestionBankListTable
                  questions={questions}
                  currentPage={currentPage}
                  pageSize={pageSize}
                  role={role}
                  onView={(item) => setActiveModal({ type: "view", question: item })}
                  onEdit={(item) => setActiveModal({ type: "edit", question: item })}
                  onDelete={(id) => setDeleteConfirmQId(id)}
                />
              )}
            </motion.div>
          )}
        </div>

        {/* ── 9. Pagination Footer ── */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800/80 shrink-0 select-none">
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              Showing {totalCount > 0 ? (currentPage - 1) * pageSize + 1 : 0}–
              {Math.min(currentPage * pageSize, totalCount)} of {totalCount} questions
            </span>
            <select
              aria-label="Questions per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="h-7 px-2 rounded-lg bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs focus:outline-none cursor-pointer"
            >
              <option value={8}>8 / page</option>
              <option value={16}>16 / page</option>
              <option value={32}>32 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage === 1 || isLoading}
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 disabled:opacity-40 cursor-pointer transition-colors"
            >
              Previous
            </button>

            {(() => {
              const pages: (number | string)[] = [];
              if (totalPages <= 7) {
                for (let i = 1; i <= totalPages; i++) pages.push(i);
              } else if (currentPage <= 4) {
                pages.push(1, 2, 3, 4, 5, "...", totalPages);
              } else if (currentPage >= totalPages - 3) {
                pages.push(1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
              } else {
                pages.push(1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages);
              }

              return pages.map((p, idx) => {
                if (p === "...") {
                  return (
                    <span key={`ellipsis-${idx}`} className="px-1 text-slate-400 dark:text-slate-500 text-xs">
                      ...
                    </span>
                  );
                }
                const pageNum = Number(p);
                const isActive = currentPage === pageNum;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    disabled={isLoading}
                    aria-current={isActive ? "page" : undefined}
                    className={`w-7 h-7 rounded-lg text-xs font-semibold tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                      isActive
                        ? "bg-violet-600 text-white"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              });
            })()}

            <button
              type="button"
              disabled={currentPage >= totalPages || isLoading}
              onClick={() => setCurrentPage((prev) => prev + 1)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#0d1527] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 disabled:opacity-40 cursor-pointer transition-colors"
            >
              Next
            </button>
          </div>
        </div>

        {/* ── UNIFIED CREATE/EDIT MODAL ── */}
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

        {/* ── DETAILS / PREVIEW / APPROVAL MODAL ── */}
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

        {/* ── CONFIRMATION DELETE DIALOG ── */}
        <AnimatePresence>
          {deleteConfirmQId &&
            (() => {
              const qToDelete = questions.find((q) => q.id === deleteConfirmQId);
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
                <div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="delete-question-title"
                  className="fixed inset-0 z-[60] flex items-center justify-center p-4"
                >
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => !isDeleting && setDeleteConfirmQId(null)}
                    className="absolute inset-0 bg-black/70 backdrop-blur-xs"
                  />
                  <motion.div
                    initial={{ scale: 0.96, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.96, opacity: 0 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="relative w-full max-w-sm bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-center text-slate-900 dark:text-white"
                  >
                    <div className="mx-auto w-11 h-11 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="space-y-2">
                      <h3 id="delete-question-title" className="text-sm font-semibold text-slate-900 dark:text-white">
                        Delete this question?
                      </h3>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-left">
                        <span className="text-[11px] font-mono text-violet-700 dark:text-violet-400 font-semibold block">
                          {qToDelete?.question_code || deleteConfirmQId.slice(0, 8)}
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 font-medium line-clamp-2 mt-0.5">
                          {snippet}
                        </p>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        This permanently deletes the question and its option records from the database.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        autoFocus
                        disabled={isDeleting}
                        onClick={() => setDeleteConfirmQId(null)}
                        className="flex-1 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer border border-slate-200 dark:border-slate-700 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDelete(deleteConfirmQId)}
                        className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        {isDeleting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Deleting...
                          </>
                        ) : (
                          "Delete Question"
                        )}
                      </button>
                    </div>
                  </motion.div>
                </div>
              );
            })()}
        </AnimatePresence>

        {/* ── ADD SUBJECT & CATEGORY (TAXONOMY) MODAL ── */}
        <TaxonomyModal
          isOpen={activeModal?.type === "add_sub_cat"}
          onClose={() => setActiveModal(null)}
          onRefreshMetadata={fetchMetadata}
          metadata={{
            exams: metadata.exams,
            subjects: metadata.subjects,
            topics: metadata.topics,
            classSubjects: metadata.classSubjects,
            examCategorySubjects: metadata.examCategorySubjects,
          }}
        />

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

        {/* ── MOBILE COMPACT FLOATING ACTION MENU ── */}
        {!activeModal && !expertQueueModalOpen && !bulkUploadModalOpen && !deleteConfirmQId && (
          <QuestionBankFloatingMenu
            role={role}
            onSelectSingle={() => setActiveModal({ type: "add", question: null })}
            onSelectBulkUpload={() => setBulkUploadModalOpen(true)}
            onSelectExpertQueue={() => setExpertQueueModalOpen(true)}
            onSelectSubCategory={() => setActiveModal({ type: "add_sub_cat" })}
            expertPendingCount={role === "admin" ? (stats.expert_pending ?? stats.pending) : 0}
          />
        )}
      </div>
    </MotionConfig>
  );
}
