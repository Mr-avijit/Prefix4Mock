"use server";

import { cookies, headers } from "next/headers";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import { logger } from "@/lib/logger";

export interface AdminDashboardData {
  success: boolean;
  error?: string;
  stats?: {
    totalUsers: number;
    expertsCount: number;
    aspirantsCount: number;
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
  growthData?: Array<{
    name: string;
    Experts: number;
    Aspirants: number;
  }>;
}

/**
 * Server Action to fetch summary stats for the Admin Dashboard.
 * Authenticates user, verifies admin role, and delegates to Express backend pg.Pool endpoint.
 * (Zero dependency on Supabase GoTrue Auth or PostgREST client)
 */
export async function getAdminDashboardSummary(): Promise<AdminDashboardData> {
  try {
    // 1. Authenticate user from native session
    const user = await getAuthenticatedUser();

    if (!user) {
      return { success: false, error: "Unauthorized: No active session." };
    }

    if (user.role !== "admin") {
      return { success: false, error: "Access denied: Administrative privileges required." };
    }

    // 2. Resolve session token
    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";

    // 3. Delegate to Express backend
    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/dashboard/summary`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: `app_session=${token}`,
      },
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to query system dashboard statistics from backend.",
      };
    }

    return {
      success: true,
      stats: json.data?.stats,
      growthData: json.data?.growthData,
    };
  } catch (error: any) {
    logger.error("[getAdminDashboardSummary] error:", error.message || error);
    return { success: false, error: error?.message || "Failed to query database statistics." };
  }
}

export interface AdminReportData {
  success: boolean;
  error?: string;
  csvContent?: string;
  fileName?: string;
}

/**
 * Server Action to generate a real CSV report of administrative statistics.
 * Validates admin status first to prevent exposure.
 */
export async function generateAdminReport(): Promise<AdminReportData> {
  try {
    const summary = await getAdminDashboardSummary();
    if (!summary.success || !summary.stats) {
      return { success: false, error: summary.error || "Failed to generate report data." };
    }

    const s = summary.stats;
    const timestamp = new Date().toISOString();
    const rows = [
      ["Prefix Admin Control Room - System Performance Report"],
      ["Generated At", timestamp],
      [],
      ["Metric", "Value", "Breakdown / Status"],
      ["Total Users", s.totalUsers, `Experts: ${s.expertsCount} | Aspirants: ${s.aspirantsCount}`],
      ["Total Questions", s.totalQuestions, "Question Bank Size"],
      ["Pending Approvals", s.pendingApprovals, `Experts Pending: ${s.pendingExperts} | Aspirants Pending: ${s.pendingAspirants}`],
      ["Active Exams", s.activeExams, "Currently running mock exams"],
      ["Live Exams", s.liveExams, "Live status mocks"],
      ["Approved Questions", s.approvedQuestions, "Approved questions in bank"],
      ["Completed Exams Today", s.completedExamsToday, "Completed test sessions today"],
      [],
      ["Platform Registration Velocity (Last 7 Days)"],
      ["Day", "Expert Registrations", "Aspirant Registrations"]
    ];

    if (summary.growthData) {
      summary.growthData.forEach((d) => {
        rows.push([d.name, d.Experts.toString(), d.Aspirants.toString()]);
      });
    }

    const csvContent = rows
      .map((row) => row.map((cell) => `"${cell.toString().replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `prefix_admin_report_${dateStr}.csv`;

    return {
      success: true,
      csvContent,
      fileName,
    };
  } catch (error: any) {
    logger.error("[generateAdminReport] error:", error.message || error);
    return { success: false, error: error?.message || "Failed to compile administration report." };
  }
}

/**
 * Server Action to Approve or Reject a registration application.
 */
export async function adminApproveUser(
  userId: string,
  approveAction: "approve" | "reject"
): Promise<{ success: boolean; error?: string }> {
  try {
    // 1. Authenticate
    const user = await getAuthenticatedUser();
    if (!user || user.role !== "admin") {
      return { success: false, error: "Unauthorized: Administrative privileges required." };
    }

    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users/${userId}/approval`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        Cookie: `app_session=${token}`,
      },
      body: JSON.stringify({ action: approveAction }),
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return { success: false, error: json.message || `Failed to ${approveAction} user.` };
    }

    return { success: true };
  } catch (error: any) {
    logger.error("[adminApproveUser] error:", error.message || error);
    return { success: false, error: error?.message || "Failed to execute approval action." };
  }
}
