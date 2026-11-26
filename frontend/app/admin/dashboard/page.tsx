import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import {
  getAdminDashboardSummary,
  getAdminSystemHealth,
  getRecentAdminActivity,
} from "@/lib/actions/adminDashboard";
import { getUserStats } from "@/lib/actions/users";
import AdminDashboardClient from "@/components/dashboard/admin/AdminDashboardClient";
import ErrorState from "@/components/dashboard/shared/ErrorState";

export default async function AdminDashboardPage() {
  const [summary, userStatsRes, health, activityRes] = await Promise.all([
    getAdminDashboardSummary(),
    getUserStats().catch(() => ({ success: false, stats: undefined })),
    getAdminSystemHealth().catch(() => null),
    getRecentAdminActivity().catch(() => ({ success: false, activities: [] })),
  ]);

  if (!summary.success || !summary.stats) {
    return (
      <PageContainer>
        <div className="pt-2">
          <ErrorState 
            title="Failed to Load System Statistics" 
            message={summary.error || "Please verify your session credentials and administrative privileges."}
          />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <AdminDashboardClient 
        initialStats={summary.stats} 
        initialGrowth={summary.growthData || []}
        initialUserDistribution={userStatsRes?.success ? userStatsRes.stats : undefined}
        initialHealth={health || undefined}
        initialActivities={activityRes?.success ? activityRes.activities : []}
      />
    </PageContainer>
  );
}
