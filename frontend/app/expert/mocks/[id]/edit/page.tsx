'use client';

import React, { Suspense, useState, useEffect, use } from 'react';
import UniversalSessionBuilder from '@/components/admin/mocks/universal-builder/UniversalSessionBuilder';
import { LiveMock } from '@/types/mock';

export default function ExpertEditMockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [mock, setMock] = useState<LiveMock | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchMock() {
      try {
        const res = await fetch(`/api/expert/mocks/${id}`);
        if (res.ok) {
          const json = await res.json();
          const data = json.data || json;
          setMock(data.mock || data);
        }
      } catch (err) {
        console.error('Failed to load expert mock', err);
      } finally {
        setLoading(false);
      }
    }
    fetchMock();
  }, [id]);

  if (loading) return <div className="p-12 text-center text-xs text-slate-400">Loading Session...</div>;
  if (!mock) return <div className="p-12 text-center text-xs text-red-500">Session not found or access restricted.</div>;

  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Universal Session Builder...</div>}>
      <UniversalSessionBuilder
        role="expert"
        initialSessionType={mock.session_type === 'quiz' ? 'quiz' : 'mock'}
        initialSession={mock}
      />
    </Suspense>
  );
}
