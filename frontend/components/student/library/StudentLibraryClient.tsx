"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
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
  Sparkles,
  School,
  GraduationCap,
  Loader2,
  Clock,
  CheckCircle2,
  Globe,
  ChevronLeft,
  ChevronRight,
  X,
  RotateCcw,
  BookMarked,
  ArrowRight,
  Layers,
} from "lucide-react";
import {
  LibraryResource,
  LibraryClientService,
} from "@/lib/services/library.service";
import ResourcePreviewModal from "@/components/shared/library/ResourcePreviewModal";

const SUBJECT_FILTERS = [
  { id: "all", label: "All Subjects" },
  { id: "mathematics", label: "Mathematics" },
  { id: "physics", label: "Physics" },
  { id: "chemistry", label: "Chemistry" },
  { id: "biology", label: "Biology" },
  { id: "history", label: "History" },
  { id: "geography", label: "Geography" },
  { id: "english", label: "English" },
  { id: "computer_science", label: "Computer Science" },
];

const RESOURCE_TYPES = [
  { id: "all", label: "All Resource Types" },
  { id: "notes", label: "Notes & Summaries" },
  { id: "study_material", label: "Comprehensive Study Material" },
  { id: "previous_year_question", label: "Previous Years Question (PYQ)" },
  { id: "practice_worksheet", label: "Worksheets" },
  { id: "formula_sheet", label: "Formula Sheets" },
  { id: "solution", label: "Mock & Exam Solutions" },
];

export default function StudentLibraryClient() {
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState<"all" | "school" | "notes" | "pyq" | "assigned" | "bookmarked">("all");
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<string>("all");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [accessFilter, setAccessFilter] = useState<string>("all");
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Modals
  const [previewResource, setPreviewResource] = useState<LibraryResource | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchResources = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params: Record<string, string> = {
        category_tab: activeTab,
        page: String(page),
        limit: "15",
      };

      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (selectedType !== "all") params.resource_type = selectedType;
      if (accessFilter !== "all") params.access_type = accessFilter;

      const data = await LibraryClientService.getStudentCatalog(params);
      let items = data.items || [];

      // If user selected subject filter and backend returns subject relations
      if (selectedSubject !== "all") {
        items = items.filter((r) => {
          const subjectName = r.subjects?.name?.toLowerCase() || "";
          const tagsStr = Array.isArray(r.tags) ? r.tags.join(" ").toLowerCase() : "";
          const titleStr = r.title.toLowerCase();
          return (
            subjectName.includes(selectedSubject) ||
            tagsStr.includes(selectedSubject) ||
            titleStr.includes(selectedSubject)
          );
        });
      }

      setResources(items);
      setTotalPages(data.pagination.totalPages || 1);
      setTotalCount(data.pagination.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load study materials.");
    } finally {
      setLoading(false);
    }
  }, [activeTab, debouncedSearch, selectedType, accessFilter, selectedSubject, page]);

  useEffect(() => {
    fetchResources();
  }, [fetchResources]);

  const handleToggleBookmark = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      // Optimistic update
      setResources((prev) =>
        prev.map((r) => (r.id === id ? { ...r, is_bookmarked: !r.is_bookmarked } : r))
      );
      const res = await LibraryClientService.toggleBookmark(id);
      setResources((prev) =>
        prev.map((r) => (r.id === id ? { ...r, is_bookmarked: res.bookmarked } : r))
      );
    } catch (err: any) {
      console.warn("Failed to toggle bookmark:", err);
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setSelectedSubject("all");
    setSelectedType("all");
    setAccessFilter("all");
    setActiveTab("all");
    setPage(1);
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-6 pb-16 max-w-7xl mx-auto">
      {/* 1. Header Hero Banner */}
      <div className="relative overflow-hidden p-6 sm:p-8 bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 rounded-3xl text-white shadow-xl">
        <div className="relative z-10 max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-indigo-200 text-xs font-semibold">
            <School className="w-3.5 h-3.5" />
            <span>Curriculum & School Study Materials</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Academic Smart Library
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100/80 leading-relaxed max-w-xl">
            Access verified class notes, revision guides, high-yield formula sheets, previous year question papers, and homework assigned by your faculty.
          </p>
        </div>

        {/* Decorative background watermark */}
        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none translate-x-8 translate-y-8">
          <GraduationCap className="w-72 h-72 text-white" />
        </div>
      </div>

      {/* 2. Primary Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
        {[
          { id: "all", label: "All Study Materials" },
          { id: "school", label: "My School & Faculty" },
          { id: "notes", label: "Notes & Suggestions" },
          { id: "pyq", label: "Question Papers & PYQ" },
          { id: "assigned", label: "Assigned to Me" },
          { id: "bookmarked", label: "Saved Materials" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as any);
              setPage(1);
            }}
            className={`px-4 py-2.5 rounded-xl whitespace-nowrap transition cursor-pointer ${
              activeTab === tab.id
                ? "bg-indigo-600 text-white shadow-sm font-bold"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search study materials by title, subject, formula, or tag..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs text-slate-900 dark:text-white"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {/* Resource Type Dropdown */}
          <select
            value={selectedType}
            onChange={(e) => {
              setSelectedType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            {RESOURCE_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          {/* Access Filter */}
          <select
            value={accessFilter}
            onChange={(e) => {
              setAccessFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="all">All Access</option>
            <option value="free">Free Community Content</option>
            <option value="subscription_protected">Premium Only</option>
          </select>

          <button
            onClick={fetchResources}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition"
            title="Refresh materials"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4. Subject Discovery Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
          Subjects:
        </span>
        {SUBJECT_FILTERS.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setSelectedSubject(s.id);
              setPage(1);
            }}
            className={`px-3 py-1 rounded-full whitespace-nowrap text-xs transition cursor-pointer ${
              selectedSubject === s.id
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* 5. Error Banner */}
      {error && (
        <div className="p-4 text-center text-red-600 text-xs bg-red-50 dark:bg-red-950/20 rounded-2xl border border-red-200 dark:border-red-900/50">
          {error}
        </div>
      )}

      {/* 6. Materials Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse space-y-4"
            >
              <div className="flex justify-between items-center">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/4" />
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-full w-6" />
              </div>
              <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-4/5" />
              <div className="h-10 bg-slate-100 dark:bg-slate-800/50 rounded" />
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-16" />
              </div>
            </div>
          ))}
        </div>
      ) : resources.length === 0 ? (
        <div className="p-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <BookOpen className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              No Study Materials Found
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 leading-relaxed">
              No published educational resources matched your search or filters. Your school teachers and Prefix4Mock faculty upload fresh curriculum notes regularly.
            </p>
          </div>
          <button
            onClick={handleResetFilters}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 rounded-xl transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All Filters</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {resources.map((res) => {
            const ext = (res.file_extension || "").toLowerCase();
            const isPremium = res.access_type === "subscription_protected";
            const isPreviewOnly = res.download_policy === "preview_only";

            return (
              <div
                key={res.id}
                onClick={() => setPreviewResource(res)}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col justify-between hover:border-indigo-500/50 hover:shadow-md transition cursor-pointer group"
              >
                <div>
                  {/* Top Badges */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                        {res.resource_type.replace(/_/g, " ")}
                      </span>
                      {res.classes?.name && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {res.classes.name}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleToggleBookmark(res.id, e)}
                      className={`p-1.5 rounded-lg transition ${
                        res.is_bookmarked
                          ? "text-amber-500 bg-amber-50 dark:bg-amber-950/50"
                          : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                      title={res.is_bookmarked ? "Remove Bookmark" : "Bookmark Material"}
                    >
                      <Bookmark className={`w-4 h-4 ${res.is_bookmarked ? "fill-amber-500" : ""}`} />
                    </button>
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition leading-snug">
                    {res.title}
                  </h3>
                  {res.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                      {res.description}
                    </p>
                  )}
                </div>

                {/* Footer Metadata & Read CTA */}
                <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="font-mono uppercase font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {ext || "DOC"}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatFileSize(res.file_size_bytes)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {isPremium ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <Lock className="w-2.5 h-2.5" /> Premium
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <Globe className="w-2.5 h-2.5" /> Free
                      </span>
                    )}

                    <span className="px-3 py-1 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 font-bold rounded-xl text-[11px] group-hover:bg-indigo-600 group-hover:text-white transition">
                      Read
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 7. Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-500 shadow-sm">
          <span>
            Page {page} of {totalPages} ({totalCount} materials available)
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-semibold px-2">{page}</span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 8. Document Preview & Viewer Modal */}
      <ResourcePreviewModal
        resource={previewResource}
        isOpen={Boolean(previewResource)}
        onClose={() => setPreviewResource(null)}
      />
    </div>
  );
}
