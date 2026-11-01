import React from 'react';
import PageContainer from '@/components/dashboard/layout/PageContainer';
import StudentDashboardClient from '@/components/dashboard/student/StudentDashboardClient';

export default function StudentDashboardPage() {
  return (
    <PageContainer>
      <StudentDashboardClient />
    </PageContainer>
  );
}
