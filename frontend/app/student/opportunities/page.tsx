import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import CandidateJobHubClient from "@/components/candidate/opportunities/CandidateJobHubClient";

export default function StudentOpportunitiesPage() {
  return (
    <PageContainer>
      <CandidateJobHubClient role="student" />
    </PageContainer>
  );
}
