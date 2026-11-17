import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AspirantPerformanceClient from "@/components/dashboard/aspirant/AspirantPerformanceClient";

export default function AspirantPerformancePage() {
  return (
    <PageContainer className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <AspirantPerformanceClient />
    </PageContainer>
  );
}
