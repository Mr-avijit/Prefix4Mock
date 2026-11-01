import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import ContentManagementClient from "@/components/admin/content/ContentManagementClient";

export const metadata = {
  title: "School Management - Admin Dashboard",
  description: "Manage and maintain the schools stored in the platform database.",
};

export default function AdminContentPage() {
  return (
    <PageContainer>
      <ContentManagementClient />
    </PageContainer>
  );
}
