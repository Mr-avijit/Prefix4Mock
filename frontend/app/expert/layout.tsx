import React from "react";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import DashboardShell from "@/components/dashboard/layout/DashboardShell";

export default function ExpertLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRole="expert">
      <DashboardShell role="expert">
        {children}
      </DashboardShell>
    </RoleGuard>
  );
}
