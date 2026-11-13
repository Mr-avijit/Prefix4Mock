'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { CheckCircle2, XCircle, Clock, Search, ArrowLeft, Eye, ShieldAlert, Sparkles } from 'lucide-react';
import { LiveMock } from '@/types/mock';
import ApprovalReviewModal from '@/components/admin/mocks/ApprovalReviewModal';

export default function ExpertApprovalCenterPage() {
  const [mocks, setMocks] = useState<LiveMock[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMock, setSelectedMock] = useState<LiveMock | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchPendingMocks = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/mocks?status=pending_review&creator_scope=all');
      if (res.ok) {
        const json = await res.json();
        const data = json.data || json;
        setMocks(data.mocks || []);
      }
    } catch (err) {
      console.error('Failed to fetch pending review mocks', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenReview = async (mock: LiveMock) => {
    try {
      const res = await fetch(`/api/admin/mocks/${encodeURIComponent(mock.id)}`);
      if (res.ok) {
        const json = await res.json();
        const fullMock = json?.data?.mock || json?.mock;
        if (fullMock) {
          setSelectedMock(fullMock);
          return;
        }
      }
    } catch (err) {
      console.error('Failed to hydrate mock questions for review:', err);
    }
    setSelectedMock(mock);
  };

  useEffect(() => {
    fetchPendingMocks();
  }, []);

  const filteredMocks = mocks.filter(m =>
    m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.mock_code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/mocks"
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <span className="p-2 bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-lg">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Expert Mock Approval Center</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 pl-11">
            Review expert-submitted live mocks, inspect attached questions, and grant approval or reject with revision feedback.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search pending submissions..."
            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Main List Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading pending approval queue...</div>
        ) : filteredMocks.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">All Clear! No Pending Submissions</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              There are currently no Expert-created mock tests waiting for Admin approval.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="p-4">Mock Exam</th>
                  <th className="p-4">Expert Creator</th>
                  <th className="p-4">Questions / Marks</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMocks.map(mock => (
                  <tr key={mock.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                    <td className="p-4">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block">{mock.title}</span>
                        <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono">#{mock.mock_code}</span>
                      </div>
                    </td>
                    <td className="p-4 text-slate-600 dark:text-slate-400">
                      {mock.creator?.email || 'Expert'}
                    </td>
                    <td className="p-4 text-slate-600 dark:text-slate-400">
                      {mock.questions?.length || 0} Questions ({mock.total_marks || 100} Marks)
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        mock.status === 'resubmitted'
                          ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800'
                          : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                      }`}>
                        <Clock className="w-3 h-3" />
                        {mock.status === 'resubmitted' ? 'Resubmitted' : 'Pending Review'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => handleOpenReview(mock)}
                        className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-bold text-xs shadow-md shadow-blue-500/20 transition flex items-center gap-1.5 ml-auto"
                      >
                        <Eye className="w-3.5 h-3.5" /> Review Mock
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Approval Review Modal */}
      {selectedMock && (
        <ApprovalReviewModal
          mock={selectedMock}
          isOpen={!!selectedMock}
          onClose={() => setSelectedMock(null)}
          onSuccess={fetchPendingMocks}
        />
      )}
    </div>
  );
}
