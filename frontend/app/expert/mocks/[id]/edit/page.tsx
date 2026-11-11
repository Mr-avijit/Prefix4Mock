'use client';

import React, { useState, useEffect, use } from 'react';
import LiveMockBuilder from '@/components/admin/mocks/builder/LiveMockBuilder';
import QuizSessionBuilder from '@/components/admin/mocks/builder/QuizSessionBuilder';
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

  if (mock.session_type === 'quiz') {
    return <QuizSessionBuilder role="expert" initialQuiz={mock} />;
  }

  return (
    <div className="p-6">
      <LiveMockBuilder initialMock={mock} role="expert" />
    </div>
  );
}
