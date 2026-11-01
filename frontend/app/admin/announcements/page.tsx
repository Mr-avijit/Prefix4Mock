import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AnnouncementCenterClient from "@/components/admin/announcements/AnnouncementCenterClient";

export default function AdminAnnouncementsPage() {
  return (
    <PageContainer>
      <AnnouncementCenterClient />
    </PageContainer>
  );
}
