'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import LiveMockBuilder from '@/components/admin/mocks/builder/LiveMockBuilder';
import QuizSessionBuilder from '@/components/admin/mocks/builder/QuizSessionBuilder';

function CreateSessionContent() {
  const searchParams = useSearchParams();
  const sessionType = searchParams.get('type');

  if (sessionType === 'quiz') {
    return <QuizSessionBuilder role="admin" />;
  }

  return (
    <div className="p-6">
      <LiveMockBuilder role="admin" />
    </div>
  );
}

export default function AdminCreateMockPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading session builder...</div>}>
      <CreateSessionContent />
    </Suspense>
  );
}
