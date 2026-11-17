import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import StudentPerformanceClient from "@/components/dashboard/student/StudentPerformanceClient";

export default function StudentPerformancePage() {
  return (
    <PageContainer className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <StudentPerformanceClient />
    </PageContainer>
  );
}
