import React from "react";

interface DashboardWorkspaceProps {
  children: React.ReactNode;
}

export default function DashboardWorkspace({ children }: DashboardWorkspaceProps) {
  return (
    <div className="flex-1 flex flex-col gap-3 p-3 sm:p-3.5 lg:p-4 min-w-0 bg-dashboard-bg text-text-primary relative transition-colors duration-300">
      {children}
    </div>
  );
}
