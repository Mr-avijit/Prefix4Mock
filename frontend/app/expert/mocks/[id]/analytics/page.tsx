'use client';

import React, { use } from 'react';
import SessionAnalyticsView from '@/components/admin/mocks/analytics/SessionAnalyticsView';

export default function ExpertSessionAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <SessionAnalyticsView sessionId={id} role="expert" />;
}

