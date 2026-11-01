'use me';
'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { 
  ArrowLeft, Calendar, Clock, MoreHorizontal, Check, X, Plus, Search, 
  RefreshCw, Edit2, Copy, Trash2, Shield, Activity, ChevronDown, MessageSquare,
  Radio, Wifi, Server, Cpu, Database
} from 'lucide-react';
import { LiveMock, ControlRoomSession, ControlRoomLiveLog, ControlRoomBroadcast } from '@/types/mock';
import ApprovalReviewModal from '@/components/admin/mocks/ApprovalReviewModal';

export default function MockControlRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mock, setMock] = useState<LiveMock | null>(null);
  const [stats, setStats] = useState<any>({ totalJoined: 0, active: 0, completed: 0, disconnected: 0 });
  const [sessions, setSessions] = useState<ControlRoomSession[]>([]);
  const [logs, setLogs] = useState<ControlRoomLiveLog[]>([]);

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'QUESTIONS' | 'CANDIDATES' | 'LOGS' | 'SECURITY' | 'ANALYTICS' | 'BROADCAST' | 'SETTINGS'>('OVERVIEW');

  // Control Insights Tab
  const [insightsTab, setInsightsTab] = useState<'HEALTH' | 'TRAFFIC' | 'CANDIDATES' | 'LEADERBOARD'>('HEALTH');

  // Modal State
  const [showReviewModal, setShowReviewModal] = useState(false);

  const fetchControlRoomData = async () => {
    try {
      const res = await fetch(`/api/admin/mocks/${id}/control-room`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load Control Room overview.');

      setMock(data.mock);
      setStats(data.stats);
      setSessions(data.sessions);
      setLogs(data.logs);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Error loading Control Room');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchControlRoomData();
    const interval = setInterval(fetchControlRoomData, 4000);
    return () => clearInterval(interval);
  }, [id]);

  const handleApproveMock = async () => {
    try {
      const res = await fetch('/api/admin/mocks/approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'approve' }),
      });
      if (res.ok) fetchControlRoomData();
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-xs text-slate-400">Loading Operational Control Room...</div>;
  }

  if (error || !mock) {
    return (
      <div className="p-6 max-w-xl mx-auto space-y-4">
        <div className="p-6 bg-red-950/40 border border-red-800 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
            <Shield className="w-5 h-5" />
            <span>Control Room Locked</span>
          </div>
          <p className="text-xs text-red-300">{error || 'Mock session not found.'}</p>
        </div>
        <Link href="/admin/mocks" className="inline-flex items-center gap-2 text-xs font-semibold text-blue-400">
          <ArrowLeft className="w-4 h-4" /> Back to Live Mocks Directory
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070d19] text-slate-100 p-6 space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold text-white">{mock.title}</h1>
          <span className="text-xs font-mono font-bold text-blue-400">#{mock.mock_code}</span>

          {/* Pill Badges */}
          <span className="px-3 py-1 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-slate-300 font-medium">
            Created by <strong className="text-white">Expert A</strong>
          </span>

          <span className="px-3 py-1 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-slate-300 font-medium flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-blue-400" /> Exam Date <strong className="text-white">10 Sept 2026</strong>
          </span>

          <span className="px-3 py-1 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-slate-300 font-medium flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" /> Starts in <strong className="text-white">23 Days 20 Hours 00 Minutes 02 Seconds</strong>
          </span>

          <button className="p-2 bg-[#1b2438] hover:bg-slate-700 rounded-xl text-slate-300 transition">
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* Right Header Buttons */}
        <div className="flex items-center gap-3">
          <Link
            href="/admin/mocks"
            className="px-4 py-2 bg-[#1b2438] hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>

          <button className="px-4 py-2 bg-[#1b2438] hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5">
            <Calendar className="w-4 h-4" /> Reschedule
          </button>

          <button className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-lg shadow-blue-600/30">
            Actions (Ready_for_review) <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expert Submission Review Alert Banner */}
      {(mock.status === 'ready_for_review' || mock.status === 'resubmitted') && (
        <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Expert Submission Review</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Submitted by: <strong className="text-slate-200">Expert A</strong> (ID: -) on -.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleApproveMock}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/25 transition flex items-center gap-2"
            >
              <Check className="w-4 h-4" /> Approve Mock
            </button>
            <button
              onClick={() => setShowReviewModal(true)}
              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-600/25 transition flex items-center gap-2"
            >
              <X className="w-4 h-4" /> Reject Mock
            </button>
          </div>
        </div>
      )}

      {/* Centered Floating Pill Navigation Tabs */}
      <div className="flex justify-center">
        <div className="flex items-center gap-1 bg-[#0f172a] p-1.5 rounded-2xl border border-slate-800 shadow-xl overflow-x-auto">
          {['OVERVIEW', 'QUESTIONS', 'CANDIDATES', 'LOGS', 'SECURITY', 'ANALYTICS', 'BROADCAST', 'SETTINGS'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                activeTab === tab
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: QUESTIONS LIST & MANAGEMENT (8 Cols) */}
        <div className="lg:col-span-8 bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
          {/* Header Controls */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-300">Questions</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-950 text-blue-400 border border-blue-800">
                {mock.questions?.length || 2}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-48">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search questions..."
                  className="w-full pl-8 pr-3 py-1.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <select className="bg-[#1b2438] border border-slate-700/60 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-300">
                <option value="">Difficulty</option>
                <option value="Medium">Medium</option>
              </select>

              <select className="bg-[#1b2438] border border-slate-700/60 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-300">
                <option value="">Type</option>
                <option value="MCQ">MCQ</option>
              </select>

              <select className="bg-[#1b2438] border border-slate-700/60 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-300">
                <option value="">Language</option>
                <option value="English">English</option>
              </select>

              <button className="px-3.5 py-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-md shadow-blue-600/20">
                <Plus className="w-3.5 h-3.5" /> Add Question
              </button>
            </div>
          </div>

          {/* Question Cards */}
          <div className="space-y-3">
            {[1, 2].map(num => (
              <div
                key={num}
                className="p-4 bg-[#1b2438]/50 border border-slate-800 rounded-xl flex items-center justify-between gap-4 hover:border-slate-700 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-slate-500 font-mono text-xs">:: #{num}</span>
                  <div>
                    <h4 className="text-xs font-bold text-white">No question text</h4>
                    <div className="flex items-center gap-1.5 mt-2">
                      <span className="px-2 py-0.5 bg-amber-950/60 text-amber-400 border border-amber-800/40 rounded text-[10px] font-bold">
                        MEDIUM
                      </span>
                      <span className="px-2 py-0.5 bg-blue-950/60 text-blue-400 border border-blue-800/40 rounded text-[10px] font-bold">
                        MCQ
                      </span>
                      <span className="px-2 py-0.5 bg-purple-950/60 text-purple-400 border border-purple-800/40 rounded text-[10px] font-bold">
                        ENGLISH
                      </span>
                      <span className="px-2 py-0.5 bg-slate-800 text-blue-400 border border-slate-700 rounded text-[10px] font-bold font-mono">
                        +1 MARKS
                      </span>
                      <span className="px-2 py-0.5 bg-slate-800 text-slate-400 border border-slate-700 rounded text-[10px] font-bold">
                        PENDING
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 text-slate-400">
                  <button className="p-1.5 hover:text-white rounded-lg hover:bg-slate-800 transition">
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button className="p-1.5 hover:text-white rounded-lg hover:bg-slate-800 transition">
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button className="p-1.5 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT COLUMN: CONTROL INSIGHTS TELEMETRY (4 Cols) */}
        <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-5 shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-400" /> CONTROL INSIGHTS
            </h2>
            <button
              onClick={fetchControlRoomData}
              className="p-1 text-slate-400 hover:text-white transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Segmented Insight Tabs */}
          <div className="grid grid-cols-4 p-1 bg-[#1b2438] rounded-xl border border-slate-700/60">
            {['HEALTH', 'TRAFFIC', 'CANDIDATES', 'LEADERBOARD'].map(tab => (
              <button
                key={tab}
                onClick={() => setInsightsTab(tab as any)}
                className={`py-1.5 text-[10px] font-bold rounded-lg transition ${
                  insightsTab === tab ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Health Status Badges */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-[#1b2438]/80 border border-slate-800 rounded-xl space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">SERVER ENGINE</span>
              <span className="inline-block px-2.5 py-0.5 bg-emerald-950/80 text-emerald-400 border border-emerald-800 rounded text-[10px] font-bold">
                HEALTHY
              </span>
            </div>

            <div className="p-3 bg-[#1b2438]/80 border border-slate-800 rounded-xl space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">DATABASE INSTANCE</span>
              <span className="inline-block px-2.5 py-0.5 bg-emerald-950/80 text-emerald-400 border border-emerald-800 rounded text-[10px] font-bold">
                ONLINE
              </span>
            </div>
          </div>

          {/* Detailed Telemetry List */}
          <div className="space-y-3 pt-2 border-t border-slate-800/80">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">DETAILED TELEMETRY</h3>

            <div className="flex items-center justify-between text-xs py-1.5 border-b border-slate-800/50">
              <span className="text-slate-400 flex items-center gap-1.5"><Wifi className="w-3.5 h-3.5 text-slate-500" /> REST API Latency</span>
              <span className="font-mono font-bold text-emerald-400">120ms</span>
            </div>

            <div className="flex items-center justify-between text-xs py-1.5 border-b border-slate-800/50">
              <span className="text-slate-400 flex items-center gap-1.5"><Radio className="w-3.5 h-3.5 text-slate-500" /> WebSocket Connection</span>
              <span className="font-mono font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded text-[10px]">ACTIVE</span>
            </div>

            <div className="flex items-center justify-between text-xs py-1.5 border-b border-slate-800/50">
              <span className="text-slate-400 flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5 text-slate-500" /> CPU Engine Load</span>
              <span className="font-mono font-bold text-white">18%</span>
            </div>

            <div className="flex items-center justify-between text-xs py-1.5 border-b border-slate-800/50">
              <span className="text-slate-400 flex items-center gap-1.5"><Database className="w-3.5 h-3.5 text-slate-500" /> Server Memory Usage</span>
              <span className="font-mono font-bold text-white">34%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Review Modal */}
      {showReviewModal && (
        <ApprovalReviewModal
          mock={mock}
          isOpen={showReviewModal}
          onClose={() => setShowReviewModal(false)}
          onSuccess={fetchControlRoomData}
        />
      )}
    </div>
  );
}
