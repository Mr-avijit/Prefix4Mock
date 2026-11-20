import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import StudentLibraryClient from "@/components/student/library/StudentLibraryClient";

export default function StudentLibraryPage() {
  return (
    <PageContainer>
      <StudentLibraryClient />
    </PageContainer>
  );
}
