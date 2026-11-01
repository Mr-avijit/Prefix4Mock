"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";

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
 * Authenticates user, verifies admin role, and queries tables.
 */
export async function getAdminDashboardSummary(): Promise<AdminDashboardData> {
  try {
    // 1. Authenticate user
    const client = await createClient();
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Unauthorized: No active session." };
    }

    // 2. Fetch and check role (using admin client to bypass possible RLS on user_roles lookup)
    const adminClient = createAdminClient();
    const { data: roleData } = await adminClient
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const joinedRole = Array.isArray(roleData?.roles) ? roleData.roles[0] : roleData?.roles;
    const userRole = joinedRole && typeof joinedRole === "object" && "code" in joinedRole 
      ? (joinedRole as { code: string }).code 
      : null;

    if (userRole !== "admin") {
      return { success: false, error: "Access denied: Administrative privileges required." };
    }

    // 3. Query actual counts
    // Total Users count
    const { count: totalUsersCount } = await adminClient
      .from("users")
      .select("id", { count: "exact", head: true });

    // Experts count
    const { count: expertsCount } = await adminClient
      .from("user_roles")
      .select("user_id, roles!inner(code)", { count: "exact", head: true })
      .eq("roles.code", "expert");

    // Aspirants count
    const { count: aspirantsCount } = await adminClient
      .from("user_roles")
      .select("user_id, roles!inner(code)", { count: "exact", head: true })
      .eq("roles.code", "aspirant");

    // Total Questions count
    const { count: totalQuestions } = await adminClient
      .from("questions")
      .select("id", { count: "exact", head: true });

    // Pending Approvals count (users with status 'pending')
    const { data: pendingUsers } = await adminClient
      .from("users")
      .select("id, account_status, user_roles(roles(code))")
      .eq("account_status", "pending");

    let pendingExperts = 0;
    let pendingAspirants = 0;

    if (pendingUsers) {
      pendingUsers.forEach((u) => {
        const uRoles = u.user_roles;
        const rolesArray = Array.isArray(uRoles) ? uRoles : uRoles ? [uRoles] : [];
        const isExpert = rolesArray.some(
          (ur: any) => ur?.roles && (Array.isArray(ur.roles) ? ur.roles[0]?.code : ur.roles?.code) === "expert"
        );
        const isAspirant = rolesArray.some(
          (ur: any) => ur?.roles && (Array.isArray(ur.roles) ? ur.roles[0]?.code : ur.roles?.code) === "aspirant"
        );
        if (isExpert) pendingExperts++;
        if (isAspirant) pendingAspirants++;
      });
    }

    // Active Exams count (mocks with status = 'live')
    const { count: activeExams } = await adminClient
      .from("mocks")
      .select("id", { count: "exact", head: true })
      .eq("status", "live");

    // Questions breakdowns
    const { count: approvedQuestions } = await adminClient
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "approved");

    const { count: pendingQuestions } = await adminClient
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_review");

    const { count: draftQuestions } = await adminClient
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "draft");

    const { count: rejectedQuestions } = await adminClient
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "rejected");

    // Exams breakdowns
    const { count: liveExams } = await adminClient
      .from("mocks")
      .select("id", { count: "exact", head: true })
      .eq("status", "live");

    const { count: scheduledExams } = await adminClient
      .from("mocks")
      .select("id", { count: "exact", head: true })
      .eq("status", "scheduled");

    const { count: pausedExams } = await adminClient
      .from("mocks")
      .select("id", { count: "exact", head: true })
      .eq("status", "draft");

    // Count mocks completed today
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const { count: completedExamsToday } = await adminClient
      .from("mocks")
      .select("id", { count: "exact", head: true })
      .eq("status", "completed")
      .gte("updated_at", startOfToday.toISOString());

    // 4. Group registration growth data for past 6 months
    const { data: userGrowth } = await adminClient
      .from("users")
      .select("created_at, user_roles(roles(code))");

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const now = new Date();
    const growthDataList: Array<{
      monthIndex: number;
      year: number;
      name: string;
      Experts: number;
      Aspirants: number;
    }> = [];

    // Initialize past 6 months
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      growthDataList.push({
        monthIndex: d.getMonth(),
        year: d.getFullYear(),
        name: `${months[d.getMonth()]} ${d.getFullYear().toString().slice(-2)}`,
        Experts: 0,
        Aspirants: 0
      });
    }

    if (userGrowth) {
      userGrowth.forEach((u) => {
        if (!u.created_at) return;
        const cDate = new Date(u.created_at);
        const cMonth = cDate.getMonth();
        const cYear = cDate.getFullYear();

        const match = growthDataList.find((m) => m.monthIndex === cMonth && m.year === cYear);
        if (match) {
          const uRoles = u.user_roles;
          const rolesArray = Array.isArray(uRoles) ? uRoles : uRoles ? [uRoles] : [];
          const isExpert = rolesArray.some(
            (ur: any) => ur?.roles && (Array.isArray(ur.roles) ? ur.roles[0]?.code : ur.roles?.code) === "expert"
          );
          const isAspirant = rolesArray.some(
            (ur: any) => ur?.roles && (Array.isArray(ur.roles) ? ur.roles[0]?.code : ur.roles?.code) === "aspirant"
          );
          if (isExpert) match.Experts++;
          if (isAspirant) match.Aspirants++;
        }
      });
    }

    const growthData = growthDataList.map(({ name, Experts, Aspirants }) => ({
      name,
      Experts,
      Aspirants
    }));

    return {
      success: true,
      stats: {
        totalUsers: totalUsersCount || 0,
        expertsCount: expertsCount || 0,
        aspirantsCount: aspirantsCount || 0,
        totalQuestions: totalQuestions || 0,
        pendingApprovals: (pendingExperts + pendingAspirants) || 0,
        pendingExperts,
        pendingAspirants,
        activeExams: activeExams || 0,
        approvedQuestions: approvedQuestions || 0,
        pendingQuestions: pendingQuestions || 0,
        draftQuestions: draftQuestions || 0,
        rejectedQuestions: rejectedQuestions || 0,
        liveExams: liveExams || 0,
        scheduledExams: scheduledExams || 0,
        pausedExams: pausedExams || 0,
        completedExamsToday: completedExamsToday || 0,
      },
      growthData,
    };
  } catch (error: any) {
    console.error("[getAdminDashboardSummary] error:", error);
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
      ["Prefix Admin Control Room - Weekly Performance Report"],
      ["Generated At", timestamp],
      [],
      ["Metric", "Value", "Breakdown / Status"],
      ["Total Users", s.totalUsers, `Experts: ${s.expertsCount} | Aspirants: ${s.aspirantsCount}`],
      ["Total Questions", s.totalQuestions, "Question Bank Size"],
      ["Pending Approvals", s.pendingApprovals, `Experts Pending: ${s.pendingExperts} | Aspirants Pending: ${s.pendingAspirants}`],
      ["Active Exams", s.activeExams, "Currently running mock exams"],
      [],
      ["Platform Registration Velocity (Last 6 Months)"],
      ["Month", "Expert Registrations", "Aspirant Registrations"]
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
    console.error("[generateAdminReport] error:", error);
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
    const client = await createClient();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
      return { success: false, error: "Unauthorized." };
    }

    // 2. Validate role
    const adminClient = createAdminClient();
    const { data: roleData } = await adminClient
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const joinedRole = Array.isArray(roleData?.roles) ? roleData.roles[0] : roleData?.roles;
    const userRole = joinedRole && typeof joinedRole === "object" && "code" in joinedRole 
      ? (joinedRole as { code: string }).code 
      : null;

    if (userRole !== "admin") {
      return { success: false, error: "Access denied." };
    }

    // 3. Perform atomic update
    const nextStatus = approveAction === "approve" ? "active" : "rejected";
    const { error: userError } = await adminClient
      .from("users")
      .update({ account_status: nextStatus })
      .eq("id", userId);

    if (userError) throw userError;

    // Check if user has an expert profile and update its verification status
    const { data: expertProf } = await adminClient
      .from("expert_profiles")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();

    if (expertProf) {
      const expertStatus = approveAction === "approve" ? "verified" : "rejected";
      await adminClient
        .from("expert_profiles")
        .update({ verification_status: expertStatus })
        .eq("user_id", userId);
    }

    return { success: true };
  } catch (error: any) {
    console.error("[adminApproveUser] error:", error);
    return { success: false, error: error?.message || "Failed to execute approval action." };
  }
}
