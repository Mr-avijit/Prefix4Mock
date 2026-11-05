'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import LiveMockBuilder from '@/components/admin/mocks/builder/LiveMockBuilder';
import QuizSessionBuilder from '@/components/admin/mocks/builder/QuizSessionBuilder';

function CreateSessionContent() {
  const searchParams = useSearchParams();
  const sessionType = searchParams.get('type');

  if (sessionType === 'quiz') {
    return <QuizSessionBuilder role="expert" />;
  }

  return (
    <div className="p-6">
      <LiveMockBuilder role="expert" />
    </div>
  );
}

export default function ExpertCreateMockPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading session studio...</div>}>
      <CreateSessionContent />
    </Suspense>
  );
}
