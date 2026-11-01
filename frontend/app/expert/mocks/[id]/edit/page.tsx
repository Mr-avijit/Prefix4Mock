'use client';

import React, { useState, useEffect, use } from 'react';
import LiveMockBuilder from '@/components/admin/mocks/builder/LiveMockBuilder';
import { LiveMock } from '@/types/mock';

export default function ExpertEditMockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [mock, setMock] = useState<LiveMock | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchMock() {
      try {
        const res = await fetch(`/api/admin/mocks/${id}`);
        if (res.ok) {
          const data = await res.json();
          setMock(data.mock);
        }
      } catch (err) {
        console.error('Failed to load mock', err);
      } finally {
        setLoading(false);
      }
    }
    fetchMock();
  }, [id]);

  if (loading) return <div className="p-12 text-center text-xs text-slate-400">Loading Live Mock...</div>;
  if (!mock) return <div className="p-12 text-center text-xs text-red-500">Live Mock test not found.</div>;

  return (
    <div className="p-6">
      <LiveMockBuilder initialMock={mock} role="expert" />
    </div>
  );
}
