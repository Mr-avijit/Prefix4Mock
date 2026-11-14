import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AssessmentPreviewClient from "@/components/dashboard/student/mock/AssessmentPreviewClient";

export default async function StudentMockPreviewAliasPage({
  params,
}: {
  params: Promise<{ mockId: string }>;
}) {
  const { mockId } = await params;
  return (
    <PageContainer>
      <AssessmentPreviewClient mockId={mockId} role="student" />
    </PageContainer>
  );
}

