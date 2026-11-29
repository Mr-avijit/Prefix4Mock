"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { Plus, Sparkles, RefreshCw, BookOpen, BarChart3, Layers, ShieldCheck } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { DateRangePreset, LiveMock, SessionSummary } from "@/types/mock";

import AtmosphereBackdrop from "@/components/admin/mocks/analytics/AtmosphereBackdrop";
import GlobalDateRangePicker, {
  formatGlobalDateRangeLabel,
} from "@/components/admin/mocks/analytics/GlobalDateRangePicker";
import KPICardsGrid from "@/components/admin/mocks/analytics/KPICardsGrid";
import SessionTrendChart, {
  TrendSessionType,
} from "@/components/admin/mocks/analytics/SessionTrendChart";
import SessionDistributionDonut from "@/components/admin/mocks/analytics/SessionDistributionDonut";
import SessionFilterToolbar from "@/components/admin/mocks/analytics/SessionFilterToolbar";
import SessionTable from "@/components/admin/mocks/analytics/SessionTable";
import ExpertMockBucketView from "@/components/admin/mocks/expert-bucket/ExpertMockBucketView";

export default function AdminLiveSessionAnalyticsPage() {
  // ── VIEW TOGGLE STATE: Analytics Overview vs Manage Sessions ──
  const [activeView, setActiveView] = useState<"analytics" | "sessions">("analytics");
  const [manageSubView, setManageSubView] = useState<"admin-sessions" | "expert-bucket">("admin-sessions");

  // ── GLOBAL DATE RANGE FILTER & TREND TOGGLE STATE ──
  const [dateRange, setDateRange] = useState<DateRangePreset>("7d");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [trendType, setTrendType] = useState<TrendSessionType>("mock");

  // ── SESSIONS & METRICS STATE ──
  const [sessionTypeTab, setSessionTypeTab] = useState<"all" | "mock" | "quiz">("all");
  const [sessions, setSessions] = useState<LiveMock[]>([]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);

  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Manage Sessions Toolbar Filters State (Default owner filter = logged-in Admin's own sessions)
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCreator, setSelectedCreator] = useState("mine");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedAudience, setSelectedAudience] = useState("all");
  const [selectedDate, setSelectedDate] = useState("");
  const [filteredTabCounts, setFilteredTabCounts] = useState<{
    mockCount: number;
    quizCount: number;
  } | null>(null);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  // Creators & Taxonomy Lookup State
  const [creatorsDB, setCreatorsDB] = useState<
    Array<{ id: string; name: string; role: string }>
  >([]);
  const [classesDB, setClassesDB] = useState<
    Array<{ id: string; name: string; code: string }>
  >([]);
  const [subjectsDB, setSubjectsDB] = useState<
    Array<{ id: string; name: string; code: string }>
  >([]);
  const [categoriesDB, setCategoriesDB] = useState<
    Array<{ id: string; name: string; code: string }>
  >([]);

  // Request synchronization refs to prevent stale out-of-order updates
  const summaryAbortRef = useRef<AbortController | null>(null);
  const summaryReqIdRef = useRef(0);
  const sessionsAbortRef = useRef<AbortController | null>(null);
  const sessionsReqIdRef = useRef(0);

  // 1. Fetch Taxonomy Metadata
  useEffect(() => {
    const controller = new AbortController();
    async function loadTaxonomy() {
      try {
        const [taxRes, creatorsRes] = await Promise.all([
          fetch("/api/admin/taxonomy/options", { signal: controller.signal }),
          fetch("/api/admin/mocks/creators", { signal: controller.signal }),
        ]);
        if (taxRes.ok) {
          const data = await taxRes.json();
          setClassesDB(data.classes || []);
          setSubjectsDB(data.subjects || []);
          setCategoriesDB(data.categories || []);
        }
        if (creatorsRes.ok) {
          const cJson = await creatorsRes.json();
          const cData = cJson.data || cJson;
          setCreatorsDB(Array.isArray(cData.creators) ? cData.creators : []);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Failed to load taxonomy metadata:", err);
        }
      }
    }
    loadTaxonomy();
    return () => controller.abort();
  }, []);

  // 2. Fetch Authentic Date-Scoped KPI Summary & Backend-Aggregated Trend Series
  const fetchSummary = useCallback(async () => {
    if (dateRange === "custom" && (!customStartDate || !customEndDate)) {
      return;
    }

    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;
    const reqId = ++summaryReqIdRef.current;

    setLoadingSummary(true);
    setSummaryError(null);

    try {
      const params = new URLSearchParams({ date_range: dateRange });
      if (dateRange === "custom") {
        params.set("start_date", customStartDate);
        params.set("end_date", customEndDate);
      }

      const res = await fetch(`/api/admin/mocks/summary?${params.toString()}`, {
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson.error ||
            errJson.message ||
            `Analytics summary failed with status ${res.status}`
        );
      }

      const data = await res.json();
      if (controller.signal.aborted || reqId !== summaryReqIdRef.current) {
        return;
      }

      const payload = (data.data || data) as SessionSummary;
      setSummary(payload);
      setSummaryError(null);
    } catch (err: any) {
      if (err?.name === "AbortError" || reqId !== summaryReqIdRef.current) {
        return;
      }
      console.error("Failed to fetch session summary KPIs:", err);
      setSummary(null);
      setSummaryError(
        err?.message || "Unable to retrieve analytics metrics from server."
      );
    } finally {
      if (!controller.signal.aborted && reqId === summaryReqIdRef.current) {
        setLoadingSummary(false);
      }
    }
  }, [dateRange, customStartDate, customEndDate]);

  // 3. Fetch Date-Scoped & Toolbar-Filtered Sessions List
  const fetchSessions = useCallback(async () => {
    if (dateRange === "custom" && (!customStartDate || !customEndDate)) {
      return;
    }

    sessionsAbortRef.current?.abort();
    const controller = new AbortController();
    sessionsAbortRef.current = controller;
    const reqId = ++sessionsReqIdRef.current;

    setLoadingSessions(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        session_type: sessionTypeTab,
        status: selectedStatus,
        page: currentPage.toString(),
        limit: pageSize.toString(),
        date_range: dateRange,
      });

      if (dateRange === "custom") {
        params.set("start_date", customStartDate);
        params.set("end_date", customEndDate);
      }
      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      if (["mine", "all", "admin", "expert"].includes(selectedCreator)) {
        params.set("creator_scope", selectedCreator);
      } else if (selectedCreator) {
        params.set("created_by", selectedCreator);
      }
      if (selectedClass !== "all") params.append("class_id", selectedClass);
      if (selectedSubject !== "all") params.append("subject_id", selectedSubject);
      if (selectedCategory !== "all") {
        params.append("exam_category_id", selectedCategory);
      }
      if (selectedAudience !== "all") {
        params.append("target_role", selectedAudience);
      }
      if (selectedDate) params.append("date", selectedDate);

      const res = await fetch(`/api/admin/mocks?${params.toString()}`, {
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson.error || errJson.message || `Failed with status ${res.status}`
        );
      }

      const data = await res.json();
      if (controller.signal.aborted || reqId !== sessionsReqIdRef.current) {
        return;
      }

      const listData = data.data || data;
      setSessions(listData.mocks || []);
      setTotalCount(listData.total || 0);
      setTotalPages(listData.totalPages || 1);
      if (listData.tabCounts) {
        setFilteredTabCounts({
          mockCount: Number(listData.tabCounts.mockCount ?? 0),
          quizCount: Number(listData.tabCounts.quizCount ?? 0),
        });
      }
    } catch (err: any) {
      if (err?.name === "AbortError" || reqId !== sessionsReqIdRef.current) {
        return;
      }
      console.error("Failed to fetch sessions:", err);
      setError(err?.message || "Failed to load sessions from the server.");
    } finally {
      if (!controller.signal.aborted && reqId === sessionsReqIdRef.current) {
        setLoadingSessions(false);
      }
    }
  }, [
    dateRange,
    customStartDate,
    customEndDate,
    sessionTypeTab,
    selectedCreator,
    selectedStatus,
    searchQuery,
    selectedClass,
    selectedSubject,
    selectedCategory,
    selectedAudience,
    selectedDate,
    currentPage,
    pageSize,
  ]);

  useEffect(() => {
    return () => {
      summaryAbortRef.current?.abort();
      sessionsAbortRef.current?.abort();
    };
  }, []);

  // Page boundary safety when pageSize or totalCount changes
  useEffect(() => {
    if (totalCount > 0) {
      const calculatedTotalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      if (currentPage > calculatedTotalPages) {
        setCurrentPage(calculatedTotalPages);
      }
    }
  }, [pageSize, totalCount, currentPage]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleApplyPreset = (nextPreset: Exclude<DateRangePreset, "custom">) => {
    if (nextPreset === dateRange && !customStartDate && !customEndDate) {
      return;
    }
    setSummary(null);
    setSummaryError(null);
    setDateRange(nextPreset);
    setCustomStartDate("");
    setCustomEndDate("");
    setCurrentPage(1);
  };

  const handleApplyCustomRange = (startDate: string, endDate: string) => {
    if (
      dateRange === "custom" &&
      customStartDate === startDate &&
      customEndDate === endDate
    ) {
      return;
    }
    setSummary(null);
    setSummaryError(null);
    setDateRange("custom");
    setCustomStartDate(startDate);
    setCustomEndDate(endDate);
    setCurrentPage(1);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchSummary(), fetchSessions()]);
    setIsRefreshing(false);
  };

  const hasToolbarFilters =
    Boolean(searchQuery.trim()) ||
    sessionTypeTab !== "all" ||
    selectedCreator !== "mine" ||
    selectedStatus !== "all" ||
    selectedClass !== "all" ||
    selectedSubject !== "all" ||
    selectedCategory !== "all" ||
    selectedAudience !== "all" ||
    Boolean(selectedDate);

  const handleResetFilters = () => {
    if (hasToolbarFilters) {
      setSearchQuery("");
      setSessionTypeTab("all");
      setSelectedCreator("mine");
      setSelectedStatus("all");
      setSelectedClass("all");
      setSelectedSubject("all");
      setSelectedCategory("all");
      setSelectedAudience("all");
      setSelectedDate("");
      setCurrentPage(1);
      return;
    }

    if (dateRange !== "all") {
      handleApplyPreset("all");
    }
  };

  const handleTabChange = (newTab: "all" | "mock" | "quiz") => {
    if (newTab === sessionTypeTab) return;
    setSessionTypeTab(newTab);
    setCurrentPage(1);
  };

  const activeRangeLabel = formatGlobalDateRangeLabel(
    dateRange,
    customStartDate,
    customEndDate,
    summary?.appliedRange?.label
  );

  const canResetToAllTime = dateRange !== "all";
  const resetToAllTimeHandler = canResetToAllTime
    ? () => handleApplyPreset("all")
    : undefined;

  const manageSessionsBadge = filteredTabCounts
    ? filteredTabCounts.mockCount + filteredTabCounts.quizCount
    : loadingSummary && !summary
    ? "…"
    : summaryError
    ? "—"
    : summary?.totalSessions ?? totalCount;

  const mockTabBadge = filteredTabCounts
    ? filteredTabCounts.mockCount
    : loadingSummary && !summary
    ? "…"
    : summaryError
    ? "—"
    : summary?.breakdown?.mockCount ?? 0;

  const quizTabBadge = filteredTabCounts
    ? filteredTabCounts.quizCount
    : loadingSummary && !summary
    ? "…"
    : summaryError
    ? "—"
    : summary?.breakdown?.quizCount ?? 0;

  return (
    <div className="relative w-full flex-1 flex flex-col bg-slate-50/60 dark:bg-[#070B16] text-slate-900 dark:text-slate-100 p-3.5 sm:p-4 lg:px-5 lg:py-3.5 rounded-xl selection:bg-blue-500/25 selection:text-blue-900 dark:selection:text-white transition-colors duration-200">
      <AtmosphereBackdrop />

      {/* ── CONTENT CONTAINER ── */}
      <div className="relative z-10 flex flex-col gap-3">
        {/* ── 1. COMPACT ENTERPRISE HEADER, GLOBAL DATE FILTER & CREATION CTAS ── */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="mt-4 w-10 h-10 rounded-xl bg-blue-50 dark:bg-[#0D1E3F] border border-blue-200/90 dark:border-[#1E3A6E] flex items-center justify-center text-blue-600 dark:text-[#3B82F6] shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 dark:bg-[#142648] text-blue-600 dark:text-[#4C8DFF] border border-blue-500/20 dark:border-[#24437A] transition-colors">
                CONTROL CENTER
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Live Session Analytics
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl leading-relaxed">
                Unified management and real-time operations for nation-level Live
                Mock Exams and interactive Quiz Sessions.
              </p>
            </div>
          </div>

          {/* Global Date Filter + Dual Action Creation Buttons */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap shrink-0">
            <GlobalDateRangePicker
              preset={dateRange}
              customStartDate={customStartDate}
              customEndDate={customEndDate}
              appliedLabel={summary?.appliedRange?.label}
              loading={loadingSummary}
              onApplyPreset={handleApplyPreset}
              onApplyCustomRange={handleApplyCustomRange}
            />
            <Link
              href="/admin/mocks/create?type=quiz"
              className="h-8 px-3.5 bg-white dark:bg-[#11192C] hover:bg-slate-50 dark:hover:bg-[#17223B] text-slate-800 dark:text-slate-100 font-semibold text-xs rounded-full border border-slate-300 dark:border-slate-700/80 shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
              <span>Create Quiz Session</span>
            </Link>
            <Link
              href="/admin/mocks/create?type=mock"
              className="h-8 px-3.5 bg-[#1A6BFF] hover:bg-[#145CE0] text-white font-semibold text-xs rounded-full border border-blue-500/40 shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-white" />
              <span>Create Mock Session</span>
            </Link>
          </div>
        </div>

        {/* ── 2. SEGMENTED NAVIGATION: [ Analytics Overview ] [ Manage Sessions ] ── */}
        <div>
          <div className="inline-flex items-center p-1 rounded-full bg-slate-100 dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800/90 max-w-full overflow-x-auto transition-colors duration-200">
            <button
              type="button"
              onClick={() => setActiveView("analytics")}
              className={`px-3.5 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap ${
                activeView === "analytics"
                  ? "bg-gradient-to-r from-[#1D6BFF] to-[#0E56E8] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Analytics Overview</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView("sessions")}
              className={`px-3.5 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap ${
                activeView === "sessions"
                  ? "bg-gradient-to-r from-[#1D6BFF] to-[#0E56E8] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Manage Sessions</span>
              <span
                data-testid="manage-sessions-badge"
                className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums transition-colors ${
                  activeView === "sessions"
                    ? "bg-white/20 text-white"
                    : "bg-slate-200 dark:bg-[#18243E] text-slate-700 dark:text-slate-300"
                }`}
              >
                {manageSessionsBadge}
              </span>
            </button>
          </div>
        </div>

        {/* ── 3. VIEW CONTAINER WITH SMOOTH RESTRAINED TRANSITION ── */}
        <AnimatePresence mode="wait">
          {activeView === "analytics" ? (
            /* ════════════ VIEW A: ANALYTICS OVERVIEW (DEFAULT) ════════════ */
            <motion.div
              key="analytics-view"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="space-y-3"
            >
              {/* 7 KPI Metric Cards Grid */}
              <KPICardsGrid
                summary={summary}
                loading={loadingSummary}
                error={summaryError}
                onRetry={fetchSummary}
                rangeLabel={activeRangeLabel}
                onResetToAllTime={resetToAllTimeHandler}
                onNavigateToExpertBucket={() => {
                  setActiveView("sessions");
                  setManageSubView("expert-bucket");
                }}
              />

              {/* Dual Visualizations (Trend Line Chart + Distribution Donut) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                <div className="lg:col-span-7 min-[1400px]:col-span-8 min-w-0">
                  <SessionTrendChart
                    trend={summary?.trend ?? null}
                    selectedType={trendType}
                    onTypeChange={setTrendType}
                    rangeLabel={activeRangeLabel}
                    loading={loadingSummary}
                    error={summaryError}
                    onRetry={fetchSummary}
                    onResetToAllTime={resetToAllTimeHandler}
                  />
                </div>
                <div className="lg:col-span-5 min-[1400px]:col-span-4 min-w-0">
                  <SessionDistributionDonut
                    summary={summary}
                    loading={loadingSummary}
                    error={summaryError}
                    onRetry={fetchSummary}
                    rangeLabel={activeRangeLabel}
                    onResetToAllTime={resetToAllTimeHandler}
                  />
                </div>
              </div>
            </motion.div>
          ) : (
            /* ════════════ VIEW B: MANAGE SESSIONS INTERFACE ════════════ */
            <motion.div
              key="sessions-view"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="flex flex-col gap-3"
            >
              {/* Segmented Sub-Navigation: [ Manage Sessions ] [ Expert Mock Bucket (N) ] */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800/90 max-w-full overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setManageSubView("admin-sessions")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                      manageSubView === "admin-sessions"
                        ? "bg-gradient-to-r from-[#1D6BFF] to-[#0E56E8] text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Manage Sessions</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                        manageSubView === "admin-sessions"
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 dark:bg-[#18243E] text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {manageSessionsBadge}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setManageSubView("expert-bucket")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                      manageSubView === "expert-bucket"
                        ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Expert Mock Bucket</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                        manageSubView === "expert-bucket"
                          ? "bg-black/20 text-slate-950"
                          : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {summary?.globalPendingApprovals ?? 0}
                    </span>
                  </button>
                </div>
              </div>

              {manageSubView === "expert-bucket" ? (
                <ExpertMockBucketView
                  classesDB={classesDB}
                  subjectsDB={subjectsDB}
                  categoriesDB={categoriesDB}
                  onRefreshKPIs={fetchSummary}
                  onSwitchToAllSessions={() => setManageSubView("admin-sessions")}
                />
              ) : (
                <>
                  {/* Session Control Bar (Universal Sessions Indicator & Global Refresh) */}
                  <div className="flex items-center justify-between gap-3 flex-wrap shrink-0">
                    {/* Left: Single Unified Universal Sessions Button */}
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <div
                        data-testid="universal-sessions-btn"
                        className="h-9 px-4 rounded-full text-xs font-semibold flex items-center gap-2 border bg-gradient-to-r from-[#2374FF] via-[#4F46E5] to-[#7C3AED] text-white border-blue-500/40 shadow-xs select-none"
                      >
                        <Layers className="w-3.5 h-3.5 shrink-0 text-white" />
                        <span>Universal Sessions</span>
                        <span
                          data-testid="universal-sessions-count"
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums bg-white/20 text-white"
                        >
                          {manageSessionsBadge}
                        </span>
                      </div>
                    </div>

                    {/* Right: Global Refresh Button */}
                    <button
                      type="button"
                      onClick={handleRefresh}
                      disabled={isRefreshing}
                      className="h-9 px-3.5 bg-white dark:bg-[#0E1629] hover:bg-slate-50 dark:hover:bg-[#142038] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      title="Refresh Sessions Data"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          isRefreshing ? "animate-spin text-blue-500" : "text-slate-400"
                        }`}
                      />
                      <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
                    </button>
                  </div>

                  {/* Single-Row Desktop Filter Toolbar */}
                  <SessionFilterToolbar
                    sessionTypeTab={sessionTypeTab}
                    selectedSessionType={sessionTypeTab}
                    onSessionTypeChange={handleTabChange}
                    searchQuery={searchQuery}
                    onSearchChange={(val) => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    selectedCreator={selectedCreator}
                    onCreatorChange={(val) => {
                      setSelectedCreator(val);
                      setCurrentPage(1);
                    }}
                    creatorsDB={creatorsDB}
                    selectedStatus={selectedStatus}
                    onStatusChange={(val) => {
                      setSelectedStatus(val);
                      setCurrentPage(1);
                    }}
                    selectedClass={selectedClass}
                    onClassChange={(val) => {
                      setSelectedClass(val);
                      setCurrentPage(1);
                    }}
                    selectedSubject={selectedSubject}
                    onSubjectChange={(val) => {
                      setSelectedSubject(val);
                      setCurrentPage(1);
                    }}
                    selectedCategory={selectedCategory}
                    onCategoryChange={(val) => {
                      setSelectedCategory(val);
                      setCurrentPage(1);
                    }}
                    selectedAudience={selectedAudience}
                    onAudienceChange={(val) => {
                      setSelectedAudience(val);
                      setCurrentPage(1);
                    }}
                    selectedDate={selectedDate}
                    onDateChange={(val) => {
                      setSelectedDate(val);
                      setCurrentPage(1);
                    }}
                    onReset={handleResetFilters}
                    classesDB={classesDB}
                    subjectsDB={subjectsDB}
                    categoriesDB={categoriesDB}
                  />

                  {/* Normal-Flow Session Table with Server Pagination */}
                  <SessionTable
                    sessions={sessions}
                    sessionTypeTab={sessionTypeTab}
                    loading={loadingSessions}
                    error={error}
                    hasActiveFilters={hasToolbarFilters || dateRange !== "all"}
                    onRetry={fetchSessions}
                    onSessionActionComplete={handleRefresh}
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalCount={totalCount}
                    pageSize={pageSize}
                    onPageChange={(page) => setCurrentPage(page)}
                    onPageSizeChange={(size) => {
                      setPageSize(size);
                      setCurrentPage(1);
                    }}
                    onResetFilters={handleResetFilters}
                  />
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
