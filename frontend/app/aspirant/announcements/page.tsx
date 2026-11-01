import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import UserAnnouncementCenter from "@/components/announcements/UserAnnouncementCenter";

export default function AspirantAnnouncementsPage() {
  return (
    <PageContainer>
      <UserAnnouncementCenter role="aspirant" />
    </PageContainer>
  );
}
