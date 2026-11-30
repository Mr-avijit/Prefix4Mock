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
export async function getAdminDashboardSummary(
  window: "7d" | "30d" | "90d" = "7d"
): Promise<AdminDashboardData> {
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
    const res = await fetch(`${backendOrigin}/api/admin/dashboard/summary?window=${encodeURIComponent(window)}`, {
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
      ["Total Users", s.totalUsers, `Students: ${s.studentsCount ?? (s.totalUsers - s.expertsCount - s.aspirantsCount)} | Experts: ${s.expertsCount} | Aspirants: ${s.aspirantsCount} | Admins: ${s.adminsCount ?? 0}`],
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

export interface SystemHealthData {
  api: {
    status: "healthy" | "degraded" | "offline" | "unavailable";
    latencyMs?: number;
    uptime?: number;
  };
  database: {
    status: "connected" | "error" | "unavailable";
    latencyMs?: number;
  };
  auth: {
    status: "healthy" | "unavailable";
  };
  timestamp: string;
}

/**
 * Server Action to check real platform operational health.
 * Strictly queries real backend /api/health and /api/health/supabase endpoints.
 * Returns 'unavailable' if endpoints cannot be reached (never returns fake green status).
 */
export async function getAdminSystemHealth(): Promise<SystemHealthData> {
  const backendOrigin = getCanonicalBackendOrigin();
  const result: SystemHealthData = {
    api: { status: "unavailable" },
    database: { status: "unavailable" },
    auth: { status: "unavailable" },
    timestamp: new Date().toISOString(),
  };

  try {
    const apiStart = Date.now();
    const apiRes = await fetch(`${backendOrigin}/api/health`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });

    if (apiRes.ok) {
      const json = await apiRes.json().catch(() => ({}));
      result.api = {
        status: "healthy",
        latencyMs: Date.now() - apiStart,
        uptime: json.data?.uptime,
      };
      result.auth = { status: "healthy" };
    }
  } catch (_) {
    result.api = { status: "unavailable" };
    result.auth = { status: "unavailable" };
  }

  try {
    const dbStart = Date.now();
    const dbRes = await fetch(`${backendOrigin}/api/health/supabase`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });

    if (dbRes.ok) {
      const json = await dbRes.json().catch(() => ({}));
      result.database = {
        status: json.data?.database === "connected" ? "connected" : "error",
        latencyMs: json.data?.latencyMs || Date.now() - dbStart,
      };
    }
  } catch (_) {
    result.database = { status: "unavailable" };
  }

  return result;
}

export interface AdminActivityItem {
  id: string;
  type: "expert_application" | "aspirant_registration" | "user_action" | "system";
  title: string;
  description: string;
  timestamp: string;
  status: string;
  role: string;
  email?: string;
  name?: string;
}

/**
 * Server Action to fetch recent platform administrative events.
 * Uses real user registration logs from getUsersList.
 * Returns empty array if no events exist (never fabricates fake activity).
 */
export async function getRecentAdminActivity(): Promise<{
  success: boolean;
  activities: AdminActivityItem[];
}> {
  try {
    const user = await getAuthenticatedUser();
    if (!user || user.role !== "admin") {
      return { success: false, activities: [] };
    }

    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users?limit=6&sort=created_at&order=desc`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: `app_session=${token}`,
      },
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success || !Array.isArray(json.data?.users)) {
      return { success: true, activities: [] };
    }

    const activities: AdminActivityItem[] = json.data.users.map((u: any) => {
      const name = u.profile?.display_name || u.profile?.first_name || u.email?.split("@")[0] || "User";
      const role = u.role || "user";
      const isPending = u.account_status === "pending";

      let title = "User Account Registered";
      let type: AdminActivityItem["type"] = "user_action";
      if (role === "expert") {
        title = isPending ? "New Expert Application" : "Expert Account Verified";
        type = "expert_application";
      } else if (role === "aspirant") {
        title = isPending ? "Aspirant Profile Pending" : "Aspirant Registered";
        type = "aspirant_registration";
      }

      return {
        id: u.id,
        type,
        title,
        description: `${name} (${u.email}) joined as ${role}`,
        timestamp: u.created_at || new Date().toISOString(),
        status: u.account_status || "active",
        role,
        email: u.email,
        name,
      };
    });

    return { success: true, activities };
  } catch (error: any) {
    logger.error("[getRecentAdminActivity] error:", error.message || error);
    return { success: true, activities: [] };
  }
}

