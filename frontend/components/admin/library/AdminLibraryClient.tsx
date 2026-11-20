"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Library,
  BookOpen,
  Upload,
  Search,
  Filter,
  Eye,
  Download,
  Trash2,
  Lock,
  Globe,
  GraduationCap,
  Sparkles,
  FileText,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  CheckCircle,
  Clock,
  Layers,
  MoreVertical,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  ShieldCheck,
  Settings,
  Edit3,
  Archive,
  RotateCcw,
  Coins,
} from "lucide-react";
import {
  LibraryResource,
  LibraryAnalytics,
  LibraryClientService,
} from "@/lib/services/library.service";
import ResourcePreviewModal from "@/components/shared/library/ResourcePreviewModal";
import AdminUploadWizardModal from "@/components/admin/library/AdminUploadWizardModal";
import ResourceDetailModal from "@/components/admin/library/ResourceDetailModal";
import AdminExpertPolicyTab from "@/components/admin/library/AdminExpertPolicyTab";
import AdminModerationQueue from "@/components/admin/library/AdminModerationQueue";
import { AdminFinancialPolicyTab } from "@/components/admin/library/AdminFinancialPolicyTab";
import AdminRoadmapsView from "@/components/admin/roadmaps/AdminRoadmapsView";
import { Compass } from "lucide-react";

export default function AdminLibraryClient() {
  // Navigation Tabs: "catalog" | "moderation" | "policy" | "financial" | "roadmaps"
  const [activeTab, setActiveTab] = useState<"catalog" | "moderation" | "policy" | "financial" | "roadmaps">("catalog");

  // Catalog State
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [analytics, setAnalytics] = useState<LibraryAnalytics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [audienceFilter, setAudienceFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [accessFilter, setAccessFilter] = useState<string>("all");
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Modals State
  const [previewResource, setPreviewResource] = useState<LibraryResource | null>(null);
  const [editingResource, setEditingResource] = useState<LibraryResource | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);

  // Debounce Search Input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  const fetchResources = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await LibraryClientService.getAdminCatalog({
        search: debouncedSearch,
        status: statusFilter,
        audience_type: audienceFilter,
        resource_type: typeFilter,
        access_type: accessFilter,
        page: String(page),
        limit: "15",
      });
      setResources(data.items);
      setTotalPages(data.pagination.totalPages || 1);
      setTotalCount(data.pagination.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load master library catalog.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, audienceFilter, typeFilter, accessFilter, page]);

  const fetchAnalytics = useCallback(async () => {
    try {
      const data = await LibraryClientService.getAdminAnalytics();
      setAnalytics(data);
    } catch (_) {}
  }, []);

  useEffect(() => {
    if (activeTab === "catalog") {
      fetchResources();
    }
  }, [fetchResources, activeTab]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setAudienceFilter("all");
    setTypeFilter("all");
    setAccessFilter("all");
    setPage(1);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to permanently delete this educational resource?")) return;
    try {
      await LibraryClientService.deleteResource(id);
      fetchResources();
      fetchAnalytics();
    } catch (err: any) {
      alert(err.message || "Failed to delete resource.");
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType.includes("pdf")) return <FileText className="w-4 h-4 text-rose-500" />;
    if (mimeType.includes("word") || mimeType.includes("document"))
      return <FileText className="w-4 h-4 text-blue-500" />;
    if (mimeType.includes("excel") || mimeType.includes("sheet") || mimeType.includes("csv"))
      return <FileSpreadsheet className="w-4 h-4 text-emerald-500" />;
    if (mimeType.includes("zip") || mimeType.includes("archive"))
      return <FileArchive className="w-4 h-4 text-amber-500" />;
    if (mimeType.includes("image")) return <ImageIcon className="w-4 h-4 text-purple-500" />;
    return <BookOpen className="w-4 h-4 text-slate-500" />;
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 rounded-xl">
            <Library className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Master System Library
            </h1>
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-0.5">
              Central Educational Content Repository, Access Control & Expert Policy Engine
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsUploadModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-sm transition"
        >
          <Upload className="w-4 h-4" /> Upload New Resource
        </button>
      </div>

      {/* KPI Ribbon (9 Cards, Real API Data) */}
      {analytics && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3">
          {/* 1. Total */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Total</span>
              <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.totalResources}
            </p>
            <span className="text-[10px] text-slate-400">Master Catalog</span>
          </div>

          {/* 2. Published */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Published</span>
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.publishedCount}
            </p>
            <span className="text-[10px] text-emerald-600 font-medium">Live for learners</span>
          </div>

          {/* 3. Draft */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Drafts</span>
              <Clock className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.draftCount}
            </p>
            <span className="text-[10px] text-slate-400">Unlisted items</span>
          </div>

          {/* 4. Premium */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Premium</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.premiumCount}
            </p>
            <span className="text-[10px] text-amber-600 font-medium">Subscription locked</span>
          </div>

          {/* 5. Free */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Free Access</span>
              <Globe className="w-3.5 h-3.5 text-blue-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.freeCount}
            </p>
            <span className="text-[10px] text-slate-400">Open curriculum</span>
          </div>

          {/* 6. Expert Submitted */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Faculty</span>
              <GraduationCap className="w-3.5 h-3.5 text-purple-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.expertCount}
            </p>
            <span className="text-[10px] text-slate-400">Expert uploads</span>
          </div>

          {/* 7. Pending Review */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Review Queue</span>
              <ShieldCheck className="w-3.5 h-3.5 text-rose-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.pendingReviewCount}
            </p>
            <span className="text-[10px] text-rose-500 font-medium">Awaiting moderation</span>
          </div>

          {/* 8. Total Views */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Reads</span>
              <Eye className="w-3.5 h-3.5 text-indigo-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.totalViews}
            </p>
            <span className="text-[10px] text-slate-400">In-app reads</span>
          </div>

          {/* 9. Total Downloads */}
          <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider">Downloads</span>
              <Download className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {analytics.totalDownloads}
            </p>
            <span className="text-[10px] text-slate-400">Offline files</span>
          </div>
        </div>
      )}

      {/* Navigation View Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab("catalog")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
            activeTab === "catalog"
              ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <BookOpen className="w-4 h-4" /> Master Catalog
          <span className="ml-1 px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-full text-[10px]">
            {totalCount}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("moderation")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
            activeTab === "moderation"
              ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <ShieldCheck className="w-4 h-4" /> Moderation & Review
          {analytics && analytics.pendingReviewCount > 0 && (
            <span className="ml-1 px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[10px] font-bold">
              {analytics.pendingReviewCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("policy")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
            activeTab === "policy"
              ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Settings className="w-4 h-4" /> Expert Permissions & Policy
        </button>

        <button
          onClick={() => setActiveTab("financial")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
            activeTab === "financial"
              ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Coins className="w-4 h-4" /> Contributor & Financial Policy
        </button>

        <button
          onClick={() => setActiveTab("roadmaps")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
            activeTab === "roadmaps"
              ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Compass className="w-4 h-4" /> Study Roadmaps
        </button>
      </div>

      {/* TAB 1: MASTER CATALOG */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          {/* Filters & Search Toolbar */}
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search resources by title, description, or filename..."
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3 py-2 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
              </button>
            </div>

            {/* Filter Dropdowns Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Audience Scope
                </label>
                <select
                  value={audienceFilter}
                  onChange={(e) => {
                    setAudienceFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Audiences</option>
                  <option value="student">School Students</option>
                  <option value="aspirant">Competitive Aspirants</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Access Classification
                </label>
                <select
                  value={accessFilter}
                  onChange={(e) => {
                    setAccessFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 font-medium"
                >
                  <option value="all">All Access Types</option>
                  <option value="free">Free Access Only</option>
                  <option value="subscription_protected">Premium Only</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Publication Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">Published Live</option>
                  <option value="draft">Drafts / Inactive</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Resource Category
                </label>
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Categories</option>
                  <option value="notes">Notes</option>
                  <option value="study_material">Study Material</option>
                  <option value="previous_year_question">PYQs</option>
                  <option value="formula_sheet">Formula Sheets</option>
                  <option value="practice_worksheet">Worksheets</option>
                  <option value="solution">Solutions</option>
                </select>
              </div>
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs flex items-center justify-between">
              <span>{error}</span>
              <button onClick={() => fetchResources()} className="underline font-semibold">
                Retry
              </button>
            </div>
          )}

          {/* Master Catalog Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/50 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Resource Details</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Audience & Targeting</th>
                    <th className="py-3 px-4">Access & Gating</th>
                    <th className="py-3 px-4">Download Policy</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Reads / DL</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                          <span>Querying master catalog records...</span>
                        </div>
                      </td>
                    </tr>
                  ) : resources.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No educational resources found.
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Try adjusting search terms or click &quot;Reset Filters&quot;.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    resources.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition group"
                      >
                        {/* Resource Details */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="flex items-start gap-2.5">
                            <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl mt-0.5">
                              {getFileIcon(item.mime_type)}
                            </div>
                            <div className="min-w-0">
                              <h4
                                onClick={() => setEditingResource(item)}
                                className="font-bold text-slate-900 dark:text-white truncate hover:text-indigo-600 cursor-pointer"
                                title={item.title}
                              >
                                {item.title}
                              </h4>
                              <p className="text-[11px] text-slate-400 font-mono truncate">
                                {item.file_name} • {formatFileSize(item.file_size_bytes)}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded text-[10px] font-semibold uppercase">
                            {item.resource_type}
                          </span>
                        </td>

                        {/* Audience & Scope */}
                        <td className="py-3.5 px-4">
                          <div className="space-y-0.5">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize block">
                              {item.audience_type}
                            </span>
                            {item.schools && (
                              <span className="text-[10px] text-indigo-600 dark:text-indigo-400 truncate block">
                                {item.schools.name}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Access & Gating (Free vs Premium) */}
                        <td className="py-3.5 px-4">
                          {item.access_type === "free" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full text-[10px] font-bold">
                              <CheckCircle className="w-3 h-3" /> Free
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-full text-[10px] font-bold">
                              <Sparkles className="w-3 h-3" /> Premium
                            </span>
                          )}
                        </td>

                        {/* Download Policy */}
                        <td className="py-3.5 px-4">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            {item.download_policy}
                          </span>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              item.status === "published"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : item.status === "draft"
                                ? "bg-slate-100 dark:bg-slate-800 text-slate-500"
                                : "bg-rose-500/10 text-rose-500"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>

                        {/* Engagement Metrics */}
                        <td className="py-3.5 px-4 text-slate-500">
                          <div className="space-y-0.5">
                            <span className="text-[11px] font-medium block">
                              {item.view_count} views
                            </span>
                            <span className="text-[10px] text-slate-400 block">
                              {item.download_count} dl
                            </span>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setPreviewResource(item)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                              title="Preview Document"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditingResource(item)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                              title="Edit Resource"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(item.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                              title="Delete Resource"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Toolbar */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs">
                <span className="text-slate-500">
                  Showing page {page} of {totalPages} ({totalCount} total resources)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MODERATION & REVIEW QUEUE */}
      {activeTab === "moderation" && (
        <AdminModerationQueue
          onPreview={(res) => setPreviewResource(res)}
          onActionComplete={() => {
            fetchAnalytics();
            fetchResources();
          }}
        />
      )}

      {/* TAB 3: EXPERT PERMISSIONS & POLICY */}
      {activeTab === "policy" && <AdminExpertPolicyTab />}

      {/* TAB 4: CONTRIBUTOR REWARDS & FINANCIAL POLICY */}
      {activeTab === "financial" && <AdminFinancialPolicyTab />}

      {/* TAB 5: STUDY ROADMAPS */}
      {activeTab === "roadmaps" && <AdminRoadmapsView />}

      {/* MODAL 1: Upload Wizard */}
      <AdminUploadWizardModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onSuccess={() => {
          fetchResources();
          fetchAnalytics();
        }}
      />

      {/* MODAL 2: Resource Detail & Governance Modal */}
      <ResourceDetailModal
        resource={editingResource}
        isOpen={Boolean(editingResource)}
        onClose={() => setEditingResource(null)}
        onUpdated={() => {
          fetchResources();
          fetchAnalytics();
        }}
        onDeleted={() => {
          fetchResources();
          fetchAnalytics();
        }}
        onPreview={(res) => {
          setEditingResource(null);
          setPreviewResource(res);
        }}
      />

      {/* MODAL 3: In-App Document Preview Modal */}
      <ResourcePreviewModal
        resource={previewResource}
        isOpen={Boolean(previewResource)}
        onClose={() => setPreviewResource(null)}
      />
    </div>
  );
}
