'use me';
'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  Plus, Search, RefreshCw, Layers, Calendar, User, GraduationCap, 
  Info, SlidersHorizontal, Settings, Play, BarChart3, ChevronLeft, ChevronRight,
  TrendingUp, TrendingDown, Clock, ShieldAlert, Sparkles, HelpCircle
} from 'lucide-react';
import { LiveMock } from '@/types/mock';

export default function AdminMocksDirectoryPage() {
  const [mocks, setMocks] = useState<LiveMock[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCreator, setSelectedCreator] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [pendingCount, setPendingCount] = useState(0);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const totalMocks = mocks.length;

  const fetchMocks = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/mocks?status=${activeTab}&search=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const data = await res.json();
        setMocks(data.mocks || []);
      }
    } catch (err) {
      console.error('Failed to fetch mocks', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPendingCount = async () => {
    try {
      const res = await fetch('/api/admin/mocks/approval');
      if (res.ok) {
        const data = await res.json();
        setPendingCount(data.pendingCount || 0);
      }
    } catch (err) {
      console.error('Failed to fetch pending count', err);
    }
  };

  useEffect(() => {
    fetchMocks();
    fetchPendingCount();
  }, [activeTab, searchQuery]);

  return (
    <div className="min-h-screen bg-[#070d19] text-slate-100 p-6 space-y-6">
      {/* Top Header Row */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">Live Mock Exams</h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage and monitor ongoing and scheduled national level mock tests.
          </p>
        </div>

        <Link
          href="/admin/mocks/create"
          className="px-5 py-2.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 transition flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Schedule New Mock
        </Link>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* TOTAL SCHEDULED */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 shadow-lg relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">TOTAL SCHEDULED</span>
            <span className="text-xs font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/50 flex items-center gap-1">
              +12%
            </span>
          </div>
          <div className="text-3xl font-black text-white mt-2">10</div>
        </div>

        {/* CURRENTLY LIVE */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 shadow-lg relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase flex items-center gap-2">
              CURRENTLY LIVE
            </span>
            <span className="text-xs font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/50 flex items-center gap-1">
              +5%
            </span>
          </div>
          <div className="flex items-center gap-3 mt-2">
            <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-3xl font-black text-white">3</span>
          </div>
        </div>

        {/* TOTAL PARTICIPANTS */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 shadow-lg relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">TOTAL PARTICIPANTS</span>
            <span className="text-xs font-bold text-rose-400 bg-rose-950/60 px-2 py-0.5 rounded-full border border-rose-800/50 flex items-center gap-1">
              -2%
            </span>
          </div>
          <div className="text-3xl font-black text-white mt-2">45.2k</div>
        </div>

        {/* AVG. COMPLETION RATE */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 shadow-lg relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">AVG. COMPLETION RATE</span>
            <span className="text-xs font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/50 flex items-center gap-1">
              +4%
            </span>
          </div>
          <div className="text-3xl font-black text-white mt-2">88%</div>
        </div>
      </div>

      {/* Pill Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-[#0f172a]/80 p-3 rounded-2xl border border-slate-800">
        {/* Search Bar */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search mock exams..."
            className="w-full pl-10 pr-4 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Class Filter Pill */}
        <div className="relative">
          <select
            value={selectedClass}
            onChange={e => setSelectedClass(e.target.value)}
            className="appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl px-9 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">Class</option>
            <option value="10">Class 10</option>
            <option value="12">Class 12</option>
          </select>
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500 absolute left-3 top-2.5 pointer-events-none" />
        </div>

        {/* Exam Categories Filter Pill */}
        <div className="relative">
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl px-9 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">Exam Categories</option>
            <option value="wbp">WBP Constable</option>
            <option value="wbcs">WBCS Executive</option>
          </select>
          <GraduationCap className="w-3.5 h-3.5 text-blue-400 absolute left-3 top-2.5 pointer-events-none" />
        </div>

        {/* Status Filter Pill */}
        <div className="relative">
          <select
            value={activeTab}
            onChange={e => setActiveTab(e.target.value)}
            className="appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl px-9 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">Status</option>
            <option value="ready_for_review">Ready For Review</option>
            <option value="scheduled">Scheduled</option>
            <option value="live">Live</option>
            <option value="completed">Completed</option>
          </select>
          <Info className="w-3.5 h-3.5 text-emerald-400 absolute left-3 top-2.5 pointer-events-none" />
        </div>

        {/* Creator Filter Pill */}
        <div className="relative">
          <select
            value={selectedCreator}
            onChange={e => setSelectedCreator(e.target.value)}
            className="appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl px-9 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">Creator</option>
            <option value="expert">Expert A</option>
            <option value="admin">System Administrator</option>
          </select>
          <User className="w-3.5 h-3.5 text-purple-400 absolute left-3 top-2.5 pointer-events-none" />
        </div>

        {/* Date Picker Input */}
        <div className="relative">
          <input
            type="date"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
            className="bg-[#1b2438] border border-slate-700/60 rounded-xl px-4 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Refresh Button */}
        <button
          onClick={fetchMocks}
          className="p-2 bg-[#1b2438] hover:bg-slate-700 border border-slate-700/60 rounded-xl text-slate-300 transition ml-auto"
          title="Refresh Data"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Table Container */}
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
        {/* Table Header */}
        <div className="grid grid-cols-12 gap-4 px-6 py-4 border-b border-slate-800 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
          <div className="col-span-4">MOCK EXAM DETAILS</div>
          <div className="col-span-2 text-center">STATUS</div>
          <div className="col-span-3 text-center">ASPIRANTS REGISTERED</div>
          <div className="col-span-2 text-center">SCHEDULE & DURATION</div>
          <div className="col-span-1 text-right">ACTIONS</div>
        </div>

        {/* Table Body / Rows */}
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading mock exams...</div>
        ) : mocks.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-white">No Mock Exams Available</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              No live mock tests match the selected status or filter parameters.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {mocks.map(mock => (
              <div key={mock.id} className="grid grid-cols-12 gap-4 px-6 py-5 items-center hover:bg-slate-800/30 transition">
                {/* Mock Details Column */}
                <div className="col-span-4 flex items-center gap-4">
                  {/* Green Icon Box */}
                  <div className="w-10 h-10 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-400 flex items-center justify-center flex-shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white hover:text-blue-400 transition cursor-pointer">
                      {mock.title}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5 uppercase tracking-wide">
                      {mock.difficulty_level || 'MIXED'} • {mock.language || 'ENGLISH'} • CODE: {mock.mock_code}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-[11px] text-slate-400">Created by</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1">
                        <span className="w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[9px]">
                          {mock.owner_role === 'expert' ? 'EA' : 'A'}
                        </span>
                        {mock.creator?.email ? mock.creator.email.split('@')[0] : 'System Admin'}
                        <span className="text-[9px] text-purple-400 uppercase ml-0.5">
                          {mock.owner_role === 'expert' ? 'EXPERT' : 'SYSTEM ADMINISTRATOR'}
                        </span>
                      </span>
                    </div>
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
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                    {mock.status === 'ready_for_review' ? 'READY FOR REVIEW' : mock.status}
                  </span>
                </div>

                {/* Aspirants Registered Column */}
                <div className="col-span-3 text-center px-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-400 mb-1.5">
                    <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden mr-3">
                      <div className="bg-blue-500 h-full rounded-full" style={{ width: '15%' }}></div>
                    </div>
                    <span className="whitespace-nowrap font-mono text-slate-300">0 registered</span>
                  </div>
                </div>

                {/* Schedule & Duration Column */}
                <div className="col-span-2 text-center">
                  <div className="text-xs font-bold text-white">
                    {mock.schedule?.exam_date || 'Sep 10, 2026'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {mock.schedule?.start_time || '10:00 AM'} • {mock.est_duration_mins || 60} MIN
                  </div>
                </div>

                {/* Actions Column */}
                <div className="col-span-1 flex items-center justify-end gap-2">
                  <Link
                    href={`/admin/mocks/${mock.id}/control-room`}
                    className="px-3 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-blue-600/20"
                  >
                    <BarChart3 className="w-3.5 h-3.5" /> Control Room
                  </Link>

                  <Link
                    href={`/admin/mocks/${mock.id}/edit`}
                    className="p-2 bg-[#1b2438] hover:bg-slate-700 border border-slate-700/60 rounded-xl text-slate-300 transition"
                  >
                    <Settings className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination Footer */}
        <div className="px-6 py-4 bg-[#0b132b]/80 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div>
            Showing <strong className="text-white">1-2</strong> of <strong className="text-white">17</strong> active mock exams
          </div>

          <div className="flex items-center gap-1">
            <button className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white disabled:opacity-40">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button className="px-3 py-1 rounded-lg bg-blue-600 text-white font-bold">1</button>
            <button className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700">2</button>
            <span className="px-1 text-slate-500">...</span>
            <button className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700">9</button>
            <button className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
