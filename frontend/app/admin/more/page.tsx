import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AdminMoreClient from "@/components/admin/more/AdminMoreClient";

export const metadata = {
  title: "More Modules - Admin Dashboard",
  description: "Access advanced admin modules, tools, and developer resources in the platform.",
};

export default function AdminMorePage() {
  return (
    <PageContainer>
      <AdminMoreClient />
    </PageContainer>
  );
}
