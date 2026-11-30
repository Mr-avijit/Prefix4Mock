"use client";

import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  getAdminDashboardSummary,
  generateAdminReport,
  getAdminSystemHealth,
  getRecentAdminActivity,
  SystemHealthData,
  AdminActivityItem,
} from "@/lib/actions/adminDashboard";
import { getUserStats, UserStatsResponse } from "@/lib/actions/users";

import AdminCommandHeader from "./AdminCommandHeader";
import AdminKpiGrid from "./AdminKpiGrid";
import AdminPlatformVelocityChart from "./AdminPlatformVelocityChart";
import AdminAttentionCenter from "./AdminAttentionCenter";
import AdminOperationalHealth from "./AdminOperationalHealth";
import AdminUserDistribution from "./AdminUserDistribution";
import AdminAssessmentOverview from "./AdminAssessmentOverview";
import AdminRecentActivity from "./AdminRecentActivity";
import AdminQuickActions from "./AdminQuickActions";

interface AdminDashboardClientProps {
  initialStats: {
    totalUsers: number;
    studentsCount?: number;
    expertsCount: number;
    aspirantsCount: number;
    adminsCount?: number;
    totalQuestions: number;
    pendingApprovals: number;
    pendingExperts: number;
    pendingAspirants: number;
    activeExams: number;
    approvedQuestions: number;
    pendingQuestions: number;
    draftQuestions: number;
    rejectedQuestions: number;
    liveExams: number;
    scheduledExams: number;
    pausedExams: number;
    completedExamsToday: number;
  };
  initialGrowth: Array<{
    name: string;
    Experts: number;
    Aspirants: number;
  }>;
  initialUserDistribution?: UserStatsResponse;
  initialHealth?: SystemHealthData;
  initialActivities?: AdminActivityItem[];
}

export default function AdminDashboardClient({
  initialStats,
  initialGrowth,
  initialUserDistribution,
  initialHealth,
  initialActivities = [],
}: AdminDashboardClientProps) {
  const [stats, setStats] = useState(initialStats);
  const [growthData, setGrowthData] = useState(initialGrowth);
  const [userDistribution, setUserDistribution] = useState<UserStatsResponse | undefined>(
    initialUserDistribution
  );
  const [health, setHealth] = useState<SystemHealthData | undefined>(initialHealth);
  const [activities, setActivities] = useState<AdminActivityItem[]>(initialActivities);

  const [dateRange, setDateRange] = useState<"7d" | "30d" | "90d">("7d");
  const [isSyncActive, setIsSyncActive] = useState<"active" | "connecting" | "offline">("active");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDownloadingReport, setIsDownloadingReport] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  // Dynamic window change
  const handleDateRangeChange = async (newRange: "7d" | "30d" | "90d") => {
    setDateRange(newRange);
    try {
      const summaryRes = await getAdminDashboardSummary(newRange);
      if (summaryRes.success && summaryRes.stats) {
        setStats(summaryRes.stats);
        if (summaryRes.growthData) {
          setGrowthData(summaryRes.growthData);
        }
      }
    } catch (e) {
      console.error("[AdminDashboardClient] Error changing window:", e);
    }
  };

  // Comprehensive data refresh
  const handleRefresh = useCallback(async (silent = false) => {
    setIsRefreshing(true);
    setIsSyncActive("connecting");

    try {
      const [summaryRes, userStatsRes, healthRes, activityRes] = await Promise.all([
        getAdminDashboardSummary(dateRange),
        getUserStats().catch(() => ({ success: false, stats: undefined })),
        getAdminSystemHealth().catch(() => null),
        getRecentAdminActivity().catch(() => ({ success: false, activities: [] })),
      ]);

      if (summaryRes.success && summaryRes.stats) {
        setStats(summaryRes.stats);
        if (summaryRes.growthData) {
          setGrowthData(summaryRes.growthData);
        }
      }

      if (userStatsRes?.success && userStatsRes.stats) {
        setUserDistribution(userStatsRes.stats);
      }

      if (healthRes) {
        setHealth(healthRes);
      }

      if (activityRes?.success && Array.isArray(activityRes.activities)) {
        setActivities(activityRes.activities);
      }

      setLastUpdated(new Date());
      setIsSyncActive("active");

      if (!silent) {
        toast.success("Command Center data synchronized", { id: "admin-refresh" });
      }
    } catch (err: unknown) {
      console.error("[AdminDashboardClient] Refresh error:", err);
      setIsSyncActive("offline");
      if (!silent) {
        toast.error("Failed to synchronize latest telemetry");
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [dateRange]);

  // CSV Report Generator
  const handleDownloadReport = async () => {
    setIsDownloadingReport(true);
    try {
      const report = await generateAdminReport();
      if (!report.success || !report.csvContent) {
        throw new Error(report.error || "Report compilation failed");
      }

      // Client-side Blob download trigger
      const blob = new Blob([report.csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", report.fileName || "prefix_admin_report.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success("System performance report downloaded", { id: "report-download" });
    } catch (err: unknown) {
      console.error("[handleDownloadReport] error:", err);
      const message = err instanceof Error ? err.message : "Failed to download administrative report";
      toast.error(message);
    } finally {
      setIsDownloadingReport(false);
    }
  };

  // Periodic Auto-Sync & Visibility Refresh
  useEffect(() => {
    const interval = setInterval(() => {
      handleRefresh(true);
    }, 30000);

    const onFocus = () => {
      handleRefresh(true);
    };
    window.addEventListener("focus", onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [handleRefresh]);

  return (
    <div className="space-y-4 md:space-y-5 pb-8">
      {/* ── SECTION A: Command Bar & Header ────────────────────────────── */}
      <AdminCommandHeader
        dateRange={dateRange}
        onDateRangeChange={handleDateRangeChange}
        isSyncActive={isSyncActive}
        isRefreshing={isRefreshing}
        onRefresh={() => handleRefresh(false)}
        onDownloadReport={handleDownloadReport}
        isDownloadingReport={isDownloadingReport}
        lastUpdated={lastUpdated}
      />

      {/* ── SECTION B: Core KPI Cards Grid ───────────────────────────── */}
      <AdminKpiGrid stats={stats} userDistribution={userDistribution} />

      {/* ── SECTIONS C & D: Primary Analytics + Action Required ─────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Platform Registration Velocity Chart (2 cols) */}
        <div className="lg:col-span-2">
          <AdminPlatformVelocityChart
            growthData={growthData}
            dateRange={dateRange}
            onDateRangeChange={handleDateRangeChange}
          />
        </div>

        {/* Right: Action Required — Admin Attention Center (1 col) */}
        <div className="lg:col-span-1">
          <AdminAttentionCenter stats={stats} />
        </div>
      </div>

      {/* ── SECTIONS F, G & H: Health, User Distribution & Assessment ─ */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Operational Infrastructure Health */}
        <AdminOperationalHealth health={health} liveExamsCount={stats.liveExams} />

        {/* User Distribution Across Roles */}
        <AdminUserDistribution stats={stats} userDistribution={userDistribution} />

        {/* Assessment & Content Health */}
        <AdminAssessmentOverview stats={stats} />
      </div>

      {/* ── SECTIONS E & J: Recent Activity & Quick Actions ─────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Platform Activity Timeline */}
        <AdminRecentActivity activities={activities} />

        {/* Administrative Command Shortcuts */}
        <AdminQuickActions />
      </div>
    </div>
  );
}
