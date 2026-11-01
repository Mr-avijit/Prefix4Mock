import React from "react";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import DashboardShell from "@/components/dashboard/layout/DashboardShell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRole="admin">
      <DashboardShell role="admin">
        {children}
      </DashboardShell>
    </RoleGuard>
  );
}
