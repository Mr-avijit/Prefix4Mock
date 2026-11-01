import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import { getAdminDashboardSummary } from "@/lib/actions/adminDashboard";
import AdminDashboardClient from "@/components/dashboard/admin/AdminDashboardClient";
import ErrorState from "@/components/dashboard/shared/ErrorState";

export default async function AdminDashboardPage() {
  const summary = await getAdminDashboardSummary();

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
      />
    </PageContainer>
  );
}
