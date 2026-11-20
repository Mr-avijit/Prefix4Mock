"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Library,
  BookOpen,
  Upload,
  Search,
  Eye,
  Download,
  Trash2,
  FileText,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  CheckCircle,
  X,
  Loader2,
  Lock,
  Globe,
  Sparkles,
  Wallet,
  Clock,
  AlertTriangle,
  RotateCcw,
  FileEdit,
  Send,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
} from "lucide-react";
import {
  LibraryResource,
  LibraryClientService,
  ExpertStudioAnalytics,
} from "@/lib/services/library.service";
import ResourcePreviewModal from "@/components/shared/library/ResourcePreviewModal";
import ExpertUploadWizardModal from "./ExpertUploadWizardModal";
import ExpertResourceEditModal from "./ExpertResourceEditModal";
import RejectionReasonModal from "./RejectionReasonModal";
import ExpertContributorGuidelinesTab from "./ExpertContributorGuidelinesTab";

export default function ExpertLibraryClient() {
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [analytics, setAnalytics] = useState<ExpertStudioAnalytics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [analyticsLoading, setAnalyticsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Active Main Studio Tab: "all" | "review" | "drafts" | "guidelines"
  const [activeTab, setActiveTab] = useState<"all" | "review" | "drafts" | "guidelines">("all");

  // Filters
  const [search, setSearch] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [accessFilter, setAccessFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Modals
  const [previewResource, setPreviewResource] = useState<LibraryResource | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [editingResource, setEditingResource] = useState<LibraryResource | null>(null);
  const [viewingRejectionResource, setViewingRejectionResource] = useState<LibraryResource | null>(null);

  // Loading state for submitting items
  const [submittingIds, setSubmittingIds] = useState<Record<string, boolean>>({});

  // 1. Fetch Analytics & Quotas
  const fetchAnalytics = useCallback(async () => {
    try {
      setAnalyticsLoading(true);
      const data = await LibraryClientService.getExpertAnalytics();
      setAnalytics(data);
    } catch (err: any) {
      console.warn("Could not load expert analytics:", err.message);
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  // 2. Fetch Catalog Items
  const fetchResources = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params: Record<string, string> = {
        search,
        page: String(page),
        limit: "15",
      };

      if (typeFilter !== "all") params.resource_type = typeFilter;
      if (accessFilter !== "all") params.access_type = accessFilter;

      // Handle Tab Specific Status Presets
      if (activeTab === "review") {
        params.status = "draft";
      } else if (activeTab === "drafts") {
        params.status = "draft";
      } else if (statusFilter !== "all") {
        params.status = statusFilter;
      }

      const data = await LibraryClientService.getExpertCatalog(params);
      let items = data.items || [];

      // Filter in-memory for tab nuances if needed
      if (activeTab === "review") {
        items = items.filter(
          (r) => r.moderation_status === "pending_review" || r.moderation_status === "rejected"
        );
      } else if (activeTab === "drafts") {
        items = items.filter(
          (r) => r.moderation_status === "draft"
        );
      }

      setResources(items);
      setTotalPages(data.pagination.totalPages || 1);
      setTotalCount(data.pagination.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load expert resources.");
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, accessFilter, statusFilter, page, activeTab]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    if (activeTab !== "guidelines") {
      fetchResources();
    }
  }, [fetchResources, activeTab]);

  // Handle Draft Deletion
  const handleDeleteDraft = async (resource: LibraryResource) => {
    if (resource.status === "published") {
      alert("Published resources cannot be deleted. Contact an administrator to unpublish.");
      return;
    }

    if (!confirm(`Are you sure you want to delete "${resource.title}"? This cannot be undone.`)) {
      return;
    }

    try {
      await LibraryClientService.expertDeleteResource(resource.id);
      setActionSuccess("Resource deleted successfully.");
      setTimeout(() => setActionSuccess(null), 4000);
      fetchResources();
      fetchAnalytics();
    } catch (err: any) {
      alert(err.message || "Failed to delete resource.");
    }
  };

  // Handle Submitting Draft for Moderation
  const handleSubmitForReview = async (resourceId: string) => {
    try {
      setSubmittingIds((prev) => ({ ...prev, [resourceId]: true }));
      await LibraryClientService.submitForModeration(resourceId);
      setActionSuccess("Resource submitted for Admin moderation review!");
      setTimeout(() => setActionSuccess(null), 4000);
      fetchResources();
      fetchAnalytics();
    } catch (err: any) {
      alert(err.message || "Failed to submit resource for review.");
    } finally {
      setSubmittingIds((prev) => ({ ...prev, [resourceId]: false }));
    }
  };

  const getStatusBadge = (resource: LibraryResource) => {
    const modStatus = resource.moderation_status || "draft";

    if (resource.status === "published" || modStatus === "approved") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Live / Published</span>
        </span>
      );
    }

    if (modStatus === "pending_review") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 animate-pulse">
          <Clock className="w-3.5 h-3.5" />
          <span>In Review</span>
        </span>
      );
    }

    if (modStatus === "rejected") {
      return (
        <button
          onClick={() => setViewingRejectionResource(resource)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 hover:bg-red-100 transition cursor-pointer"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Revision Required</span>
        </button>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
        <FileText className="w-3.5 h-3.5" />
        <span>Unsubmitted Draft</span>
      </span>
    );
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* 1. Header & Hero Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-xs uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" />
            <span>Expert Creator Hub</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Educational Resource Studio
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
            Author, organize, and publish curriculum-aligned educational materials for students and aspirants.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/expert/wallet"
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition active:scale-95 border border-slate-200/80 dark:border-slate-700/80"
          >
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>My Wallet</span>
            {analytics && (
              <span className="ml-1 px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/40 text-[10px] text-emerald-700 dark:text-emerald-300 font-extrabold">
                ₹{(analytics.wallet.available_paise / 100).toFixed(0)}
              </span>
            )}
          </Link>

          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md transition active:scale-95"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Resource</span>
          </button>
        </div>
      </div>

      {/* 2. Success Banner */}
      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3. Stat Cards & Quota Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Stat 1: Total & Lifecycle Breakdown */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-semibold uppercase tracking-wider">Resources Authored</span>
            <BookOpen className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {analyticsLoading ? "..." : analytics?.counts.total || 0}
            </span>
            <span className="text-xs text-slate-400">total items</span>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              {analytics?.counts.published || 0} Live
            </span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              {analytics?.counts.in_review || 0} Review
            </span>
            {(analytics?.counts.rejected || 0) > 0 && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {analytics?.counts.rejected} Revision
              </span>
            )}
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {analytics?.counts.drafts || 0} Draft
            </span>
          </div>
        </div>

        {/* Stat 2: Monthly Free Quota Progress */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-semibold uppercase tracking-wider">Monthly Free Quota</span>
            <Globe className="w-4 h-4 text-blue-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {analytics?.quota.free_published || 0}{" "}
              <span className="text-xs font-normal text-slate-400">
                / {analytics?.quota.free_quota_target || 3} target
              </span>
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                analytics?.quota.is_free_quota_met
                  ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                  : "bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
              }`}
            >
              {analytics?.quota.is_free_quota_met ? "Target Met ✓" : "In Progress"}
            </span>
          </div>
          {/* Progress Bar */}
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${
                analytics?.quota.is_free_quota_met ? "bg-emerald-500" : "bg-blue-500"
              }`}
              style={{
                width: `${Math.min(
                  100,
                  ((analytics?.quota.free_published || 0) /
                    Math.max(1, analytics?.quota.free_quota_target || 3)) *
                    100
                )}%`,
              }}
            />
          </div>
          <p className="text-[10px] text-slate-400 pt-0.5">
            Free resources keep quality education accessible to every student.
          </p>
        </div>

        {/* Stat 3: Contributor Rewards */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-semibold uppercase tracking-wider">Premium Rewards</span>
            <TrendingUp className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              ₹{(((analytics?.quota.earnings_paise || 0)) / 100).toFixed(0)}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                analytics?.quota.is_eligible_for_rewards
                  ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              {analytics?.quota.is_eligible_for_rewards ? "Reward Eligible" : "Prerequisites Pending"}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Fixed reward:{" "}
            <strong>
              ₹{((analytics?.quota.fixed_reward_per_premium_paise || 5000) / 100).toFixed(0)}
            </strong>{" "}
            per approved Premium resource.
          </p>
          <p className="text-[10px] text-slate-400 pt-0.5">
            Monthly Earned: {analytics?.quota.rewards_earned_count || 0} /{" "}
            {analytics?.quota.reward_count_cap || 20} max
          </p>
        </div>

        {/* Stat 4: Wallet Balance Overview */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/60 to-purple-50/60 dark:from-slate-900 dark:to-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              Wallet Balances
            </span>
            <Wallet className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-[10px] text-slate-500">Available</p>
              <span className="text-xl font-black text-slate-900 dark:text-white">
                ₹{(((analytics?.wallet.available_paise || 0)) / 100).toFixed(2)}
              </span>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-slate-500">Quality Hold</p>
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                ₹{(((analytics?.wallet.pending_paise || 0)) / 100).toFixed(2)}
              </span>
            </div>
          </div>
          <Link
            href="/expert/wallet"
            className="flex items-center justify-between text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline pt-1"
          >
            <span>View Ledger & Withdraw</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* 4. Tab Navigation Bar */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2">
        {[
          { id: "all", label: "My Resources", count: analytics?.counts.total },
          {
            id: "review",
            label: "Review & Revisions",
            count: (analytics?.counts.in_review || 0) + (analytics?.counts.rejected || 0),
          },
          { id: "drafts", label: "Unsubmitted Drafts", count: analytics?.counts.drafts },
          { id: "guidelines", label: "Contributor Guidelines & FAQ" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as any);
              setPage(1);
            }}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
              activeTab === tab.id
                ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === tab.id
                    ? "bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* 5. Tab Content */}
      {activeTab === "guidelines" ? (
        <ExpertContributorGuidelinesTab analytics={analytics} />
      ) : (
        <div className="space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search resources by title, description or tag..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="all">All Resource Types</option>
                <option value="notes">Notes & Summaries</option>
                <option value="study_material">Study Material</option>
                <option value="previous_year_question">PYQ</option>
                <option value="practice_worksheet">Worksheet</option>
                <option value="formula_sheet">Formula Sheet</option>
                <option value="solution">Solutions</option>
              </select>

              <select
                value={accessFilter}
                onChange={(e) => {
                  setAccessFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="all">All Access</option>
                <option value="free">Free Only</option>
                <option value="subscription_protected">Premium Only</option>
              </select>

              {activeTab === "all" && (
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
                >
                  <option value="all">All Status</option>
                  <option value="published">Published</option>
                  <option value="draft">Drafts</option>
                </select>
              )}

              <button
                onClick={() => {
                  fetchResources();
                  fetchAnalytics();
                }}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition"
                title="Refresh resources"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Resources Table / List */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center space-y-3">
                <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
                <p className="text-xs text-slate-500">Loading resources...</p>
              </div>
            ) : resources.length === 0 ? (
              <div className="p-12 text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <BookOpen className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-base">
                    {activeTab === "review"
                      ? "No Items Currently In Moderation"
                      : activeTab === "drafts"
                      ? "No Unsubmitted Drafts Found"
                      : "No Educational Resources Found"}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                    {activeTab === "review"
                      ? "You don't have any resources in the review queue or requiring revision."
                      : activeTab === "drafts"
                      ? "You haven't saved any drafts yet. Click 'Upload Resource' to author something new."
                      : "Start contributing to Prefix4Mock library by publishing your first educational material."}
                  </p>
                </div>
                <button
                  onClick={() => setIsUploadModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload First Resource</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3.5 px-4">Resource</th>
                      <th className="py-3.5 px-4">Audience</th>
                      <th className="py-3.5 px-4">Access & Mode</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Stats</th>
                      <th className="py-3.5 px-4">Version</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {resources.map((resource) => {
                      const isPendingReview = resource.moderation_status === "pending_review";
                      const isRejected = resource.moderation_status === "rejected";
                      const isDraft = resource.moderation_status === "draft";
                      const isPublished = resource.status === "published";
                      const isSubmitting = submittingIds[resource.id] || false;

                      return (
                        <tr
                          key={resource.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition group"
                        >
                          {/* Resource Column */}
                          <td className="py-3.5 px-4 max-w-xs">
                            <div className="flex items-start gap-3">
                              <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-white truncate">
                                  {resource.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                  {resource.file_name} • {formatFileSize(resource.file_size_bytes)}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Audience Column */}
                          <td className="py-3.5 px-4">
                            <span className="capitalize px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-300">
                              {resource.audience_type}
                            </span>
                          </td>

                          {/* Access & Mode */}
                          <td className="py-3.5 px-4">
                            {resource.access_type === "subscription_protected" ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                                <Lock className="w-3 h-3" />
                                <span>Premium</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                <Globe className="w-3 h-3" />
                                <span>Free</span>
                              </span>
                            )}
                            <p className="text-[10px] text-slate-400 mt-0.5 capitalize">
                              {resource.download_policy.replace(/_/g, " ")}
                            </p>
                          </td>

                          {/* Status Badge */}
                          <td className="py-3.5 px-4">
                            {getStatusBadge(resource)}
                          </td>

                          {/* Stats */}
                          <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-3 text-[11px]">
                              <span className="flex items-center gap-1" title="Views">
                                <Eye className="w-3 h-3 text-slate-400" />
                                {resource.view_count || 0}
                              </span>
                              <span className="flex items-center gap-1" title="Downloads">
                                <Download className="w-3 h-3 text-slate-400" />
                                {resource.download_count || 0}
                              </span>
                            </div>
                          </td>

                          {/* Version */}
                          <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                            v{resource.version || 1}
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Preview */}
                              <button
                                onClick={() => setPreviewResource(resource)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                title="Preview Document"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {/* Edit */}
                              <button
                                onClick={() => setEditingResource(resource)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                title="Edit Resource Details"
                              >
                                <FileEdit className="w-4 h-4" />
                              </button>

                              {/* Rejection Feedback View */}
                              {isRejected && (
                                <button
                                  onClick={() => setViewingRejectionResource(resource)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-red-600 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 transition"
                                  title="View Revision Feedback"
                                >
                                  Feedback
                                </button>
                              )}

                              {/* Submit for Review (if draft or rejected) */}
                              {(isDraft || isRejected) && (
                                <button
                                  disabled={isSubmitting}
                                  onClick={() => handleSubmitForReview(resource.id)}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition shadow-sm disabled:opacity-50"
                                  title="Submit to Admin Moderation"
                                >
                                  {isSubmitting ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Send className="w-3 h-3" />
                                  )}
                                  <span>Submit</span>
                                </button>
                              )}

                              {/* Delete Draft (strictly disabled for published) */}
                              {!isPublished && (
                                <button
                                  onClick={() => handleDeleteDraft(resource)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition"
                                  title="Delete Draft"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                <span>
                  Showing page {page} of {totalPages} ({totalCount} total resources)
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
          </div>
        </div>
      )}

      {/* 6. Modals */}
      {/* Upload Wizard */}
      <ExpertUploadWizardModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        analytics={analytics}
        onSuccess={() => {
          setActionSuccess("Resource created successfully!");
          setTimeout(() => setActionSuccess(null), 4000);
          fetchResources();
          fetchAnalytics();
        }}
      />

      {/* Edit Modal */}
      <ExpertResourceEditModal
        isOpen={Boolean(editingResource)}
        resource={editingResource}
        analytics={analytics}
        onClose={() => setEditingResource(null)}
        onSuccess={() => {
          setActionSuccess("Resource updated successfully!");
          setTimeout(() => setActionSuccess(null), 4000);
          fetchResources();
          fetchAnalytics();
        }}
      />

      {/* Rejection Reason Modal */}
      <RejectionReasonModal
        isOpen={Boolean(viewingRejectionResource)}
        resource={viewingRejectionResource}
        onClose={() => setViewingRejectionResource(null)}
        onEdit={(resource) => {
          setViewingRejectionResource(null);
          setEditingResource(resource);
        }}
      />

      {/* Shared In-App Document Preview Modal */}
      <ResourcePreviewModal
        isOpen={Boolean(previewResource)}
        resource={previewResource}
        onClose={() => setPreviewResource(null)}
      />
    </div>
  );
}
