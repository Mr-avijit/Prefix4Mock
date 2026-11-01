import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import UserSupportCenter from "@/components/support/UserSupportCenter";
import ContextualHelpWidget from "@/components/support/ContextualHelpWidget";

export default function ExpertHelpPage() {
  return (
    <PageContainer>
      <UserSupportCenter role="expert" />
      <ContextualHelpWidget />
    </PageContainer>
  );
}
