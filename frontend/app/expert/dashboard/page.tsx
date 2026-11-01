import React from 'react';
import PageContainer from '@/components/dashboard/layout/PageContainer';
import ExpertDashboardClient from '@/components/dashboard/expert/ExpertDashboardClient';

export default function ExpertDashboardPage() {
  return (
    <PageContainer>
      <ExpertDashboardClient />
    </PageContainer>
  );
}
