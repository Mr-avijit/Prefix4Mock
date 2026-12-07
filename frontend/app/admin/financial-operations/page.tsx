import React, { Suspense } from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AdminFinancialOperationsClient from "@/components/admin/financial-operations/AdminFinancialOperationsClient";

export const metadata = {
  title: "Financial Operations (Read-Only) - Admin Dashboard",
  description:
    "Unified read-only Admin Financial Operations console covering Partner KYC readiness, ledger reconciliation, audit logs, and policy dependencies.",
};

export default function AdminFinancialOperationsPage() {
  return (
    <PageContainer>
      <Suspense
        fallback={
          <div className="p-8 text-center text-muted-foreground animate-pulse">
            Loading Admin Financial Operations...
          </div>
        }
      >
        <AdminFinancialOperationsClient />
      </Suspense>
    </PageContainer>
  );
}
