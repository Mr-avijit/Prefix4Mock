"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Plus, Sparkles, RefreshCw, BookOpen, BarChart3, Layers } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { LiveMock, SessionSummary } from "@/types/mock";

import AtmosphereBackdrop from "@/components/admin/mocks/analytics/AtmosphereBackdrop";
import KPICardsGrid from "@/components/admin/mocks/analytics/KPICardsGrid";
import SessionTrendChart from "@/components/admin/mocks/analytics/SessionTrendChart";
import SessionDistributionDonut from "@/components/admin/mocks/analytics/SessionDistributionDonut";
import SessionFilterToolbar from "@/components/admin/mocks/analytics/SessionFilterToolbar";
import SessionTable from "@/components/admin/mocks/analytics/SessionTable";
import { useAvailableTableHeight } from "@/hooks/useAvailableTableHeight";

export default function AdminLiveSessionAnalyticsPage() {
  // ── VIEW TOGGLE STATE: Analytics Overview vs Manage Sessions ──
  const [activeView, setActiveView] = useState<"analytics" | "sessions">("analytics");

  // ── SESSIONS & METRICS STATE ──
  const [sessionTypeTab, setSessionTypeTab] = useState<"mock" | "quiz">("mock");
  const [sessions, setSessions] = useState<LiveMock[]>([]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);

  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedAudience, setSelectedAudience] = useState("all");
  const [selectedDate, setSelectedDate] = useState("");

  // Pagination State & Viewport-Aware Responsive Height
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Dynamic Viewport-Aware Page Size Hook
  const { containerRef, pageSize, tableHeight, setPageSize } = useAvailableTableHeight({
    rowHeight: 48,
    headerHeight: 34,
    footerHeight: 40,
    minRows: 5,
    maxRows: 15,
    buffer: 28,
  });

  // Taxonomy Lookup State
  const [classesDB, setClassesDB] = useState<
    Array<{ id: string; name: string; code: string }>
  >([]);
  const [subjectsDB, setSubjectsDB] = useState<
    Array<{ id: string; name: string; code: string }>
  >([]);
  const [categoriesDB, setCategoriesDB] = useState<
    Array<{ id: string; name: string; code: string }>
  >([]);

  // 1. Fetch Taxonomy Metadata
  useEffect(() => {
    async function loadTaxonomy() {
      try {
        const res = await fetch("/api/admin/taxonomy/options");
        if (res.ok) {
          const data = await res.json();
          setClassesDB(data.classes || []);
          setSubjectsDB(data.subjects || []);
          setCategoriesDB(data.categories || []);
        }
      } catch (err) {
        console.error("Failed to load taxonomy metadata:", err);
      }
    }
    loadTaxonomy();
  }, []);

  // 2. Fetch Authentic KPI Summary
  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const res = await fetch("/api/admin/mocks/summary");
      if (res.ok) {
        const data = await res.json();
        setSummary(data.data || data);
      }
    } catch (err) {
      console.error("Failed to fetch session summary KPIs:", err);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  // 3. Fetch Filtered Sessions List using dynamic viewport pageSize
  const fetchSessions = useCallback(async () => {
    setLoadingSessions(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        session_type: sessionTypeTab,
        status: selectedStatus,
        page: currentPage.toString(),
        limit: pageSize.toString(),
      });

      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      if (selectedClass !== "all") params.append("class_id", selectedClass);
      if (selectedSubject !== "all") params.append("subject_id", selectedSubject);
      if (selectedCategory !== "all")
        params.append("exam_category_id", selectedCategory);
      if (selectedAudience !== "all")
        params.append("target_role", selectedAudience);
      if (selectedDate) params.append("date", selectedDate);

      const res = await fetch(`/api/admin/mocks?${params.toString()}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson.error || errJson.message || `Failed with status ${res.status}`
        );
      }

      const data = await res.json();
      const listData = data.data || data;
      setSessions(listData.mocks || []);
      setTotalCount(listData.total || 0);
      setTotalPages(listData.totalPages || 1);
    } catch (err: any) {
      console.error("Failed to fetch sessions:", err);
      setError(err.message || "Failed to load sessions from the server.");
    } finally {
      setLoadingSessions(false);
    }
  }, [
    sessionTypeTab,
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

  // Handle page boundary safety when pageSize changes due to viewport resizing
  useEffect(() => {
    if (totalCount > 0) {
      const calculatedTotalPages = Math.ceil(totalCount / pageSize);
      if (currentPage > calculatedTotalPages) {
        setCurrentPage(Math.max(1, calculatedTotalPages));
      }
    }
  }, [pageSize, totalCount, currentPage]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchSummary(), fetchSessions()]);
    setIsRefreshing(false);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedStatus("all");
    setSelectedClass("all");
    setSelectedSubject("all");
    setSelectedCategory("all");
    setSelectedAudience("all");
    setSelectedDate("");
    setCurrentPage(1);
  };

  const handleTabChange = (newTab: "mock" | "quiz") => {
    setSessionTypeTab(newTab);
    setCurrentPage(1);
  };

  return (
    <div className="relative w-full lg:overflow-hidden bg-slate-50 dark:bg-[#080C16] text-slate-900 dark:text-slate-100 p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800/80 shadow-xs selection:bg-indigo-500/30 selection:text-indigo-900 dark:selection:text-white transition-colors duration-200">
      {/* ── ETHEREAL ATMOSPHERE BACKDROP ── */}
      <AtmosphereBackdrop />

      {/* ── CONTENT CONTAINER ── */}
      <div className="relative z-10 space-y-2.5">
        {/* ── 1. COMPACT HEADER & CREATION CTAS ── */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-2.5">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/25 transition-colors">
              CONTROL CENTER
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-sans">
              Live Session Analytics
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-normal">
              Unified management and real-time operations for nation-level Live
              Mock Exams and interactive Quiz Sessions.
            </p>
          </div>

          {/* Dual Action Creation Buttons */}
          <div className="flex items-center gap-2.5 flex-wrap flex-shrink-0">
            <Link
              href="/admin/mocks/create?type=quiz"
              className="px-3.5 py-1.5 bg-white dark:bg-slate-900/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-xs rounded-lg border border-slate-300 dark:border-slate-700/80 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>Create Quiz Session</span>
            </Link>
            <Link
              href="/admin/mocks/create?type=mock"
              className="px-3.5 py-1.5 bg-[#0066FF] hover:bg-blue-600 text-white font-semibold text-xs rounded-lg shadow-xs hover:shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-white" />
              <span>Create Mock Session</span>
            </Link>
          </div>
        </div>

        {/* ── 2. COMPACT SEGMENTED TOGGLE: [ Analytics Overview ] [ Manage Sessions ] ── */}
        <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800/80 w-fit my-1.5 shadow-xs transition-colors duration-200">
          <button
            onClick={() => setActiveView("analytics")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeView === "analytics"
                ? "bg-[#0066FF] text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analytics Overview</span>
          </button>
          <button
            onClick={() => setActiveView("sessions")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeView === "sessions"
                ? "bg-[#0066FF] text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Manage Sessions</span>
            <span
              className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono transition-colors ${
                activeView === "sessions"
                  ? "bg-white/20 text-white font-bold"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold"
              }`}
            >
              {totalCount || summary?.totalSessions || 0}
            </span>
          </button>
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
              className="space-y-2.5"
            >
              {/* 7 KPI Metric Cards Grid */}
              <KPICardsGrid summary={summary} loading={loadingSummary} />

              {/* Dual Visualizations (Trend Area Chart + Distribution Donut) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                <div className="lg:col-span-8">
                  <SessionTrendChart sessions={sessions} summary={summary} />
                </div>
                <div className="lg:col-span-4">
                  <SessionDistributionDonut summary={summary} />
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
              className="space-y-2.5"
            >
              {/* Session Type Tabs (Mock vs Quiz) & Global Refresh Bar */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                {/* Left: Prominent Tabs */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleTabChange("mock")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                      sessionTypeTab === "mock"
                        ? "bg-[#0066FF] text-white shadow-xs border border-blue-500"
                        : "bg-white dark:bg-[#0D1424] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800/80 shadow-xs"
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-blue-300" />
                    <span>Mock Sessions</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold ${
                        sessionTypeTab === "mock"
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-400"
                      }`}
                    >
                      {summary?.breakdown?.mockCount ?? 0}
                    </span>
                  </button>

                  <button
                    onClick={() => handleTabChange("quiz")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                      sessionTypeTab === "quiz"
                        ? "bg-purple-600 text-white shadow-xs border border-purple-500"
                        : "bg-white dark:bg-[#0D1424] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800/80 shadow-xs"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                    <span>Quiz Sessions</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold ${
                        sessionTypeTab === "quiz"
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-400"
                      }`}
                    >
                      {summary?.breakdown?.quizCount ?? 0}
                    </span>
                  </button>
                </div>

                {/* Right: Global Refresh Button */}
                <button
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  className="px-3 py-1.5 bg-white dark:bg-[#0D1424] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer shadow-xs disabled:opacity-50"
                  title="Refresh Sessions Data"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isRefreshing ? "animate-spin text-blue-500" : "text-slate-400"
                    }`}
                  />
                  <span>Refresh</span>
                </button>
              </div>

              {/* Unified Glass Filter Toolbar */}
              <SessionFilterToolbar
                sessionTypeTab={sessionTypeTab}
                searchQuery={searchQuery}
                onSearchChange={(val) => {
                  setSearchQuery(val);
                  setCurrentPage(1);
                }}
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

              {/* Viewport-Aware Compact Session Table with Sticky Pagination */}
              <SessionTable
                sessions={sessions}
                sessionTypeTab={sessionTypeTab}
                loading={loadingSessions}
                error={error}
                onRetry={fetchSessions}
                currentPage={currentPage}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={pageSize}
                tableHeight={tableHeight}
                onPageChange={(page) => setCurrentPage(page)}
                onPageSizeChange={setPageSize}
                onResetFilters={handleResetFilters}
                containerRef={containerRef}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
