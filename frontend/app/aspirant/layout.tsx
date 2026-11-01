import React from "react";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import DashboardShell from "@/components/dashboard/layout/DashboardShell";

export default function AspirantLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRole="aspirant">
      <DashboardShell role="aspirant">
        {children}
      </DashboardShell>
    </RoleGuard>
  );
}
