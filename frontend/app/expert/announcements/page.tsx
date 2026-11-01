import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import UserAnnouncementCenter from "@/components/announcements/UserAnnouncementCenter";

export default function ExpertAnnouncementsPage() {
  return (
    <PageContainer>
      <UserAnnouncementCenter role="expert" />
    </PageContainer>
  );
}
