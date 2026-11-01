import React from 'react';
import PageContainer from '@/components/dashboard/layout/PageContainer';
import AspirantDashboardClient from '@/components/dashboard/aspirant/AspirantDashboardClient';

export default function AspirantDashboardPage() {
  return (
    <PageContainer>
      <AspirantDashboardClient />
    </PageContainer>
  );
}
