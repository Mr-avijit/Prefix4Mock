import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import CandidateJobHubClient from "@/components/candidate/opportunities/CandidateJobHubClient";

export default function AspirantOpportunitiesPage() {
  return (
    <PageContainer>
      <CandidateJobHubClient role="aspirant" />
    </PageContainer>
  );
}
