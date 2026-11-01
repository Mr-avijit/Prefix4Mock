'use me';
'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  Plus, Search, RefreshCw, Layers, Calendar, User, Info, 
  Settings, BarChart3, ChevronLeft, ChevronRight, Clock, AlertCircle, 
  CheckCircle2, Eye, Edit2, Sparkles, MessageSquare, X
} from 'lucide-react';
import { LiveMock } from '@/types/mock';

export default function ExpertMocksDirectoryPage() {
  const [mocks, setMocks] = useState<LiveMock[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMockModal, setSelectedMockModal] = useState<LiveMock | null>(null);

  const fetchExpertMocks = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/expert/mocks?status=${activeTab}&search=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const data = await res.json();
        setMocks(data.mocks || []);
      }
    } catch (err) {
      console.error('Failed to fetch expert mocks', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpertMocks();
  }, [activeTab, searchQuery]);

  // Compute KPI Stats from real DB data
  const totalSubmitted = mocks.length;
  const pendingCount = mocks.filter(m => ['ready_for_review', 'resubmitted'].includes(m.status)).length;
  const approvedCount = mocks.filter(m => ['approved', 'scheduled'].includes(m.status)).length;
  const liveCount = mocks.filter(m => ['live', 'completed'].includes(m.status)).length;

  return (
    <div className="min-h-screen bg-[#070d19] text-slate-100 p-6 space-y-6">
      {/* Top Header Row */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
            <Layers className="w-6 h-6 text-purple-400" /> My Live Mock Submissions
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Create, configure, and manage your expert live mock test submissions for Admin approval.
          </p>
        </div>

        <Link
          href="/expert/mocks/create"
          className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-600/30 transition flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Create Live Mock
        </Link>
      </div>

      {/* 4 Summary KPI Metric Cards (Strictly Filtered to Expert's Mocks) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 shadow-lg">
          <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">TOTAL SUBMITTED</span>
          <div className="text-3xl font-black text-white mt-2">{totalSubmitted}</div>
        </div>

        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 shadow-lg">
          <span className="text-[11px] font-bold tracking-wider text-amber-400 uppercase">PENDING REVIEW</span>
          <div className="text-3xl font-black text-amber-400 mt-2">{pendingCount}</div>
        </div>

        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 shadow-lg">
          <span className="text-[11px] font-bold tracking-wider text-blue-400 uppercase">APPROVED & SCHEDULED</span>
          <div className="text-3xl font-black text-blue-400 mt-2">{approvedCount}</div>
        </div>

        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 shadow-lg">
          <span className="text-[11px] font-bold tracking-wider text-emerald-400 uppercase flex items-center gap-2">
            LIVE / COMPLETED
          </span>
          <div className="flex items-center gap-3 mt-2">
            {liveCount > 0 && <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>}
            <span className="text-3xl font-black text-white">{liveCount}</span>
          </div>
        </div>
      </div>

      {/* Pill Status Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-[#0f172a]/80 p-3 rounded-2xl border border-slate-800">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search my mock submissions..."
            className="w-full pl-10 pr-4 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'All Mocks' },
            { id: 'draft', label: 'Draft' },
            { id: 'ready_for_review', label: 'Pending Review' },
            { id: 'approved', label: 'Approved' },
            { id: 'scheduled', label: 'Scheduled' },
            { id: 'live', label: 'Live' },
            { id: 'completed', label: 'Completed' },
            { id: 'rejected', label: 'Rejected' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'bg-[#1b2438] text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          onClick={fetchExpertMocks}
          className="p-2 bg-[#1b2438] hover:bg-slate-700 border border-slate-700/60 rounded-xl text-slate-300 transition ml-auto"
          title="Refresh Data"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Table Container */}
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
        <div className="grid grid-cols-12 gap-4 px-6 py-4 border-b border-slate-800 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
          <div className="col-span-4">MOCK EXAM DETAILS</div>
          <div className="col-span-2 text-center">APPROVAL STATUS</div>
          <div className="col-span-3 text-center">QUESTIONS & MARKS</div>
          <div className="col-span-2 text-center">SCHEDULE</div>
          <div className="col-span-1 text-right">ACTIONS</div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading your mock submissions...</div>
        ) : mocks.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-white">No Mock Submissions Found</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              You have not submitted any mock tests in this status category yet.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {mocks.map(mock => (
              <div key={mock.id} className="grid grid-cols-12 gap-4 px-6 py-5 items-center hover:bg-slate-800/30 transition">
                {/* Mock Details Column */}
                <div className="col-span-4 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-purple-950/60 border border-purple-500/30 text-purple-400 flex items-center justify-center flex-shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white hover:text-purple-400 transition cursor-pointer">
                      {mock.title}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5 uppercase tracking-wide">
                      {mock.difficulty_level || 'MIXED'} • {mock.language || 'ENGLISH'} • CODE: {mock.mock_code}
                    </p>
                    {mock.rejection_reason && mock.status === 'rejected' && (
                      <p className="text-[10px] text-rose-400 mt-1 font-medium bg-rose-950/40 px-2 py-0.5 rounded border border-rose-800/40">
                        <strong>Admin Rejection Feedback:</strong> {mock.rejection_reason}
                      </p>
                    )}
                  </div>
                </div>

                {/* Status Column */}
                <div className="col-span-2 text-center">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                    mock.status === 'ready_for_review' || mock.status === 'resubmitted'
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                      : mock.status === 'scheduled' || mock.status === 'approved'
                      ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                      : mock.status === 'live'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : mock.status === 'rejected'
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                    {mock.status === 'ready_for_review' ? 'PENDING REVIEW' : mock.status}
                  </span>
                </div>

                {/* Questions & Marks */}
                <div className="col-span-3 text-center">
                  <div className="text-xs font-bold text-white">
                    {mock.questions?.length || 0} Questions Attached
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Total Marks: {mock.total_marks || 100} • Neg: -{mock.negative_marks || 0.33}
                  </div>
                </div>

                {/* Schedule & Duration */}
                <div className="col-span-2 text-center">
                  <div className="text-xs font-bold text-white">
                    {mock.schedule?.exam_date || 'Sep 10, 2026'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {mock.schedule?.start_time || '10:00 AM'} • {mock.est_duration_mins || 60} MIN
                  </div>
                </div>

                {/* Expert Actions Column (NO CONTROL ROOM BUTTON) */}
                <div className="col-span-1 flex items-center justify-end gap-2">
                  {['draft', 'rejected'].includes(mock.status) ? (
                    <Link
                      href={`/expert/mocks/${mock.id}/edit`}
                      className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-md shadow-purple-600/20"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </Link>
                  ) : (
                    <button
                      onClick={() => setSelectedMockModal(mock)}
                      className="px-3 py-1.5 bg-[#1b2438] hover:bg-slate-700 text-slate-300 border border-slate-700/60 rounded-xl text-xs font-bold transition flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Submission Details Modal */}
      {selectedMockModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#0f172a] border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">{selectedMockModal.title}</h3>
                <span className="text-[11px] font-mono text-purple-400">#{selectedMockModal.mock_code}</span>
              </div>
              <button onClick={() => setSelectedMockModal(null)} className="p-1 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">Submission Status:</span>
                <span className="font-bold text-amber-400 uppercase">{selectedMockModal.status}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">Target Audience:</span>
                <span className="font-bold text-white uppercase">{selectedMockModal.target_role || 'STUDENT'}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">Questions Count:</span>
                <span className="font-bold text-blue-400 font-mono">{selectedMockModal.questions?.length || 0} Questions</span>
              </div>
            </div>

            <button
              onClick={() => setSelectedMockModal(null)}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition"
            >
              Close Details
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
