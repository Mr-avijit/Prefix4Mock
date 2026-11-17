import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import StudentPerformanceClient from "@/components/dashboard/student/StudentPerformanceClient";

export default function StudentPerformancePage() {
  return (
    <PageContainer className="max-w-7xl mx-auto">
      <StudentPerformanceClient />
    </PageContainer>
  );
}
