'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import UniversalSessionBuilder from '@/components/admin/mocks/universal-builder/UniversalSessionBuilder';

function CreateSessionContent() {
  const searchParams = useSearchParams();
  const sessionType = searchParams.get('type');

  return (
    <UniversalSessionBuilder
      initialSessionType={sessionType === 'quiz' ? 'quiz' : 'mock'}
      role="admin"
    />
  );
}

export default function AdminCreateMockPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Universal Session Builder...</div>}>
      <CreateSessionContent />
    </Suspense>
  );
}
