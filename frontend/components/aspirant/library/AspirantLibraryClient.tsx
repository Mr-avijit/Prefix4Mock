"use client";

import React, { useState, useEffect, useCallback, useTransition } from "react";
import {
  Library,
  BookOpen,
  Search,
  Filter,
  Bookmark,
  Eye,
  Download,
  Lock,
  FileText,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  Trophy,
  Zap,
  Target,
  Sparkles,
  Loader2,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowUpDown,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Info,
  ShieldCheck,
  Compass,
  ArrowRight,
} from "lucide-react";
import {
  LibraryResource,
  LibraryClientService,
  AspirantLibrarySummary,
} from "@/lib/services/library.service";
import ResourcePreviewModal from "@/components/shared/library/ResourcePreviewModal";
import AspirantResourceDetailModal from "./AspirantResourceDetailModal";

export default function AspirantLibraryClient() {
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [summary, setSummary] = useState<AspirantLibrarySummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Tabs & Primary Filters
  const [activeTab, setActiveTab] = useState<
    "all" | "pyq" | "notes" | "formula" | "solutions" | "assigned" | "bookmarked" | "recent"
  >("all");
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [selectedExamId, setSelectedExamId] = useState<string>("all");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("all");
  const [selectedResourceType, setSelectedResourceType] = useState<string>("all");
  const [selectedAccessType, setSelectedAccessType] = useState<string>("all");
  const [selectedDownloadPolicy, setSelectedDownloadPolicy] = useState<string>("all");
  const [selectedSort, setSelectedSort] = useState<string>("recent");

  // Pagination
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Modals
  const [previewResource, setPreviewResource] = useState<LibraryResource | null>(null);
  const [detailResourceId, setDetailResourceId] = useState<string | null>(null);

  // Debounce search input by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch summary & taxonomy metadata once
  useEffect(() => {
    let isMounted = true;
    async function loadSummary() {
      try {
        setSummaryLoading(true);
        const data = await LibraryClientService.getAspirantSummary();
        if (isMounted) {
          setSummary(data);
        }
      } catch (err: any) {
        console.warn("Unable to fetch aspirant library summary:", err.message);
      } finally {
        if (isMounted) setSummaryLoading(false);
      }
    }
    loadSummary();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch catalog resources with active filters
  const fetchResources = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params: Record<string, string> = {
        category_tab: activeTab,
        page: String(page),
        limit: "18",
        sort: selectedSort,
      };

      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (selectedExamId !== "all") params.exam_id = selectedExamId;
      if (selectedSubjectId !== "all") params.subject_id = selectedSubjectId;
      if (selectedResourceType !== "all") params.resource_type = selectedResourceType;
      if (selectedAccessType !== "all") params.access_type = selectedAccessType;
      if (selectedDownloadPolicy !== "all") params.download_policy = selectedDownloadPolicy;

      const data = await LibraryClientService.getAspirantCatalog(params);
      setResources(data.items || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotalCount(data.pagination?.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load competitive examination materials.");
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    debouncedSearch,
    selectedExamId,
    selectedSubjectId,
    selectedResourceType,
    selectedAccessType,
    selectedDownloadPolicy,
    selectedSort,
    page,
  ]);

  useEffect(() => {
    fetchResources();
  }, [fetchResources]);

  // Reset filters handler
  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setSelectedExamId("all");
    setSelectedSubjectId("all");
    setSelectedResourceType("all");
    setSelectedAccessType("all");
    setSelectedDownloadPolicy("all");
    setSelectedSort("recent");
    setActiveTab("all");
    setPage(1);
  };

  // Bookmark toggle with optimistic UI update
  const handleToggleBookmark = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const currentResource = resources.find((r) => r.id === id);
      const newBookmarkedState = !currentResource?.is_bookmarked;

      // Optimistic update
      setResources((prev) =>
        prev.map((r) => (r.id === id ? { ...r, is_bookmarked: newBookmarkedState } : r))
      );

      const res = await LibraryClientService.toggleBookmark(id);
      // Synchronize with server response
      setResources((prev) =>
        prev.map((r) => (r.id === id ? { ...r, is_bookmarked: res.bookmarked } : r))
      );

      // If on bookmarked tab and unbookmarked, remove from view
      if (activeTab === "bookmarked" && !res.bookmarked) {
        setResources((prev) => prev.filter((r) => r.id !== id));
        setTotalCount((c) => Math.max(0, c - 1));
      }
    } catch (err: any) {
      alert("Failed to update bookmark.");
      fetchResources();
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    selectedExamId !== "all" ||
    selectedSubjectId !== "all" ||
    selectedResourceType !== "all" ||
    selectedAccessType !== "all" ||
    selectedDownloadPolicy !== "all" ||
    selectedSort !== "recent" ||
    activeTab !== "all";

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Aspirant Library Academic Hero Banner */}
      <div className="relative overflow-hidden p-6 sm:p-8 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 rounded-3xl text-white shadow-xl">
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-white/10 backdrop-blur-md rounded-full text-blue-200 text-xs font-semibold">
            <Target className="w-3.5 h-3.5 text-blue-400" />
            Competitive Examination Knowledge Vault
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Target Exam Preparation Library
          </h1>

          <p className="text-xs sm:text-sm text-blue-100/80 leading-relaxed max-w-2xl">
            Access authentic Previous Year Questions (PYQs), topic-wise revision summaries, high-yield formula sheets, and solved papers across SSC, Railways, Banking, State Govt, and Central Exams.
          </p>

          {/* Quick Real Stats Bar */}
          <div className="pt-2 flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-blue-200/90 font-medium">
            <div className="flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-blue-400" />
              <span>
                <strong className="text-white font-bold">
                  {summary ? summary.stats.total_resources : totalCount}
                </strong>{" "}
                Exam Materials
              </span>
            </div>
            {summary && (
              <>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>
                    <strong className="text-white font-bold">{summary.stats.pyqs_count}</strong> PYQs & Solutions
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-400" />
                  <span>
                    <strong className="text-white font-bold">{summary.stats.notes_count}</strong> Revision Notes
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Bookmark className="w-4 h-4 text-purple-400" />
                  <span>
                    <strong className="text-white font-bold">{summary.stats.bookmarked_count}</strong> Saved
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Quick link to Guided Roadmaps */}
          <div className="pt-1">
            <a
              href="/aspirant/roadmaps"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-bold text-xs border border-white/20 transition shadow-sm"
            >
              <Compass className="w-4 h-4 text-blue-300" />
              Structured Exam Preparation Roadmaps <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Decorative Background Trophy */}
        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none translate-x-8 translate-y-8">
          <Trophy className="w-72 h-72 text-white" />
        </div>
      </div>

      {/* 2. Target Exams & Dynamic Exam Discovery Strip */}
      {summary && summary.exams && summary.exams.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-blue-600" />
              Browse by Competitive Examination
            </span>
            {selectedExamId !== "all" && (
              <button
                onClick={() => {
                  setSelectedExamId("all");
                  setPage(1);
                }}
                className="text-blue-600 dark:text-blue-400 hover:underline text-[11px] font-semibold"
              >
                Clear Exam Selection
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
            <button
              onClick={() => {
                setSelectedExamId("all");
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
                selectedExamId === "all"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100"
              }`}
            >
              All Exams
            </button>

            {summary.exams.map((ex) => {
              const isSelected = selectedExamId === ex.id;
              const isTargetExam = summary.target_exams?.some((te) => te.id === ex.id);

              return (
                <button
                  key={ex.id}
                  onClick={() => {
                    setSelectedExamId(isSelected ? "all" : ex.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-2 ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-400"
                  }`}
                >
                  <span>{ex.name}</span>
                  {isTargetExam && !isSelected && (
                    <span className="text-[10px] px-1 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 font-bold">
                      Target
                    </span>
                  )}
                  {ex.resource_count > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {ex.resource_count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Popular Subject Chips */}
      {summary && summary.subjects && summary.subjects.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
          <span className="text-slate-400 text-[11px] font-semibold whitespace-nowrap mr-1">
            Subjects:
          </span>
          <button
            onClick={() => {
              setSelectedSubjectId("all");
              setPage(1);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition ${
              selectedSubjectId === "all"
                ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
            }`}
          >
            All
          </button>
          {summary.subjects.map((sub) => (
            <button
              key={sub.id}
              onClick={() => {
                setSelectedSubjectId(selectedSubjectId === sub.id ? "all" : sub.id);
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition flex items-center gap-1.5 ${
                selectedSubjectId === sub.id
                  ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              }`}
            >
              <span>{sub.name}</span>
              {sub.resource_count > 0 && (
                <span className="text-[10px] opacity-75 font-mono">({sub.resource_count})</span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* 4. Preparation Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold no-scrollbar">
        {[
          { id: "all", label: "All Exam Resources" },
          { id: "pyq", label: "Previous Year Questions (PYQ)" },
          { id: "notes", label: "Revision Notes & Summaries" },
          { id: "formula", label: "Formula Sheets & Mind Maps" },
          { id: "solutions", label: "Mock Solutions & Answer Keys" },
          { id: "assigned", label: "Assigned Materials" },
          { id: "bookmarked", label: "Saved for Revision" },
          { id: "recent", label: "Recently Viewed" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as any);
              setPage(1);
            }}
            className={`px-4 py-2.5 rounded-xl whitespace-nowrap transition flex items-center gap-1.5 ${
              activeTab === tab.id
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {tab.id === "bookmarked" && <Bookmark className="w-3.5 h-3.5" />}
            {tab.id === "recent" && <Clock className="w-3.5 h-3.5" />}
            {tab.label}
          </button>
        ))}
      </div>

      {/* 5. Filter & Search Controls Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search papers, topics, formulas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs"
            >
              ×
            </button>
          )}
        </div>

        {/* Dropdown Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Resource Type */}
          <select
            value={selectedResourceType}
            onChange={(e) => {
              setSelectedResourceType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 dark:text-slate-300"
          >
            <option value="all">All Types</option>
            <option value="notes">Notes</option>
            <option value="previous_year_question">PYQ Paper</option>
            <option value="solution">Mock Solution</option>
            <option value="formula_sheet">Formula Sheet</option>
            <option value="revision_notes">Revision Notes</option>
            <option value="exam_prep_guide">Prep Guide</option>
            <option value="mind_map">Mind Map</option>
          </select>

          {/* Access Type (Free vs Premium) */}
          <select
            value={selectedAccessType}
            onChange={(e) => {
              setSelectedAccessType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 dark:text-slate-300"
          >
            <option value="all">Access: All</option>
            <option value="free">Free Access Only</option>
            <option value="subscription_protected">Premium Only</option>
          </select>

          {/* Download Policy */}
          <select
            value={selectedDownloadPolicy}
            onChange={(e) => {
              setSelectedDownloadPolicy(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 dark:text-slate-300"
          >
            <option value="all">Policy: All</option>
            <option value="download_allowed">Download Allowed</option>
            <option value="preview_only">In-App Preview Only</option>
          </select>

          {/* Sort */}
          <select
            value={selectedSort}
            onChange={(e) => {
              setSelectedSort(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 dark:text-slate-300"
          >
            <option value="recent">Recently Published</option>
            <option value="popular">Most Viewed</option>
            <option value="downloads">Most Downloaded</option>
            <option value="title">Title (A-Z)</option>
          </select>

          {/* Reset Filters CTA */}
          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Reset All Filters"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 6. Materials Catalog Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-8" />
              </div>
              <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-4/5" />
              <div className="h-10 bg-slate-100 dark:bg-slate-800/50 rounded" />
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-8 text-center text-red-600 text-xs bg-red-50 dark:bg-red-950/20 rounded-2xl border border-red-200 dark:border-red-900/50 space-y-2">
          <p className="font-semibold">{error}</p>
          <button
            onClick={() => fetchResources()}
            className="px-4 py-1.5 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-700 transition"
          >
            Retry
          </button>
        </div>
      ) : resources.length === 0 ? (
        <div className="p-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl text-center space-y-4 shadow-sm">
          <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            No Exam Materials Found
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            No competitive examination materials match your active search and filter criteria. Try broadening your keywords or resetting filters.
          </p>
          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition shadow-sm"
            >
              Reset All Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {resources.map((res) => (
            <div
              key={res.id}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col justify-between hover:border-blue-500/50 transition group hover:shadow-md"
            >
              <div>
                {/* Card Top: Type pill, Access Type, and Bookmark Button */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
                      {res.resource_type.replace(/_/g, " ")}
                    </span>

                    {res.access_type === "subscription_protected" ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <Lock className="w-2.5 h-2.5" /> Premium
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-2.5 h-2.5" /> Free
                      </span>
                    )}

                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 font-medium">
                      {res.download_policy === "preview_only" ? "Preview Only" : "Download Allowed"}
                    </span>
                  </div>

                  <button
                    onClick={(e) => handleToggleBookmark(res.id, e)}
                    className={`p-1.5 rounded-lg transition ${
                      res.is_bookmarked
                        ? "text-amber-500 bg-amber-50 dark:bg-amber-950/50"
                        : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    }`}
                    title={res.is_bookmarked ? "Saved for Revision" : "Save for Revision"}
                  >
                    <Bookmark className={`w-4 h-4 ${res.is_bookmarked ? "fill-amber-500" : ""}`} />
                  </button>
                </div>

                {/* Title */}
                <h3
                  onClick={() => setPreviewResource(res)}
                  className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 group-hover:text-blue-600 transition cursor-pointer"
                >
                  {res.title}
                </h3>

                {/* Description */}
                {res.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {res.description}
                  </p>
                )}

                {/* Target Competitive Exams Tags */}
                {res.library_resource_exams && res.library_resource_exams.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-3">
                    {res.library_resource_exams.map((re, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      >
                        {re.exams.name}
                      </span>
                    ))}
                  </div>
                )}

                {/* Subject badge */}
                {res.subjects && (
                  <div className="mt-2 text-[11px] font-medium text-slate-400">
                    Subject: <span className="text-slate-600 dark:text-slate-300">{res.subjects.name}</span>
                  </div>
                )}
              </div>

              {/* Card Footer: Metadata and Preview / Details Actions */}
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span className="uppercase font-bold text-slate-700 dark:text-slate-300">
                    {res.file_extension}
                  </span>
                  <span>•</span>
                  <span>{formatFileSize(res.file_size_bytes)}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setDetailResourceId(res.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    title="View Details"
                  >
                    <Info className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setPreviewResource(res)}
                    className="px-3 py-1 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold rounded-lg text-xs group-hover:bg-blue-600 group-hover:text-white transition flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 7. Pagination Controls */}
      {totalPages > 1 && (
        <div className="pt-4 flex items-center justify-between text-xs text-slate-500 border-t border-slate-200 dark:border-slate-800">
          <div>
            Showing Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} items)
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-2 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 font-semibold text-slate-700 dark:text-slate-300">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-2 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 8. Shared Document Preview Modal */}
      <ResourcePreviewModal
        resource={previewResource}
        isOpen={Boolean(previewResource)}
        onClose={() => setPreviewResource(null)}
        billingHref="/aspirant/billing"
      />

      {/* 9. Comprehensive Resource Details Modal */}
      <AspirantResourceDetailModal
        resourceId={detailResourceId}
        isOpen={Boolean(detailResourceId)}
        onClose={() => setDetailResourceId(null)}
        onOpenPreview={(res) => setPreviewResource(res)}
        onBookmarkToggled={(id, isBookmarked) => {
          setResources((prev) =>
            prev.map((r) => (r.id === id ? { ...r, is_bookmarked: isBookmarked } : r))
          );
        }}
      />
    </div>
  );
}
