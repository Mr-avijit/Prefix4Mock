import React from "react";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import DashboardShell from "@/components/dashboard/layout/DashboardShell";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRole="student">
      <DashboardShell role="student">
        {children}
      </DashboardShell>
    </RoleGuard>
  );
}
