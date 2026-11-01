import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import UserSupportCenter from "@/components/support/UserSupportCenter";
import ContextualHelpWidget from "@/components/support/ContextualHelpWidget";

export default function StudentHelpPage() {
  return (
    <PageContainer>
      <UserSupportCenter role="student" />
      <ContextualHelpWidget />
    </PageContainer>
  );
}
