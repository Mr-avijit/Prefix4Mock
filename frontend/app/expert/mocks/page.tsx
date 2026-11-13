'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { 
  Plus, Search, RefreshCw, Layers, Calendar, User, Info, 
  BarChart3, ChevronLeft, ChevronRight, Clock, AlertCircle, 
  CheckCircle2, Eye, Edit2, Sparkles, MessageSquare, X, RotateCcw,
  Radio, BookOpen, ShieldAlert
} from 'lucide-react';
import { LiveMock, SessionSummary } from '@/types/mock';
import QuizEntryKeyBadge from '@/components/shared/QuizEntryKeyBadge';

export default function ExpertLiveSessionStudioPage() {
  const [sessionTypeTab, setSessionTypeTab] = useState<'all' | 'mock' | 'quiz'>('all');
  const [sessions, setSessions] = useState<LiveMock[]>([]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);

  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedAudience, setSelectedAudience] = useState('all');
  const [selectedMockModal, setSelectedMockModal] = useState<LiveMock | null>(null);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  // 1. Fetch Expert KPI Summary
  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const res = await fetch('/api/expert/mocks/summary');
      if (res.ok) {
        const data = await res.json();
        setSummary(data.data || data);
      }
    } catch (err) {
      console.error('Failed to fetch expert summary KPIs:', err);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  // 2. Fetch Expert Sessions List (Strictly isolated to expert's own records)
  const fetchSessions = useCallback(async () => {
    setLoadingSessions(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        session_type: sessionTypeTab,
        status: selectedStatus,
        page: currentPage.toString(),
        limit: pageSize.toString(),
      });

      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (selectedAudience !== 'all') params.append('target_role', selectedAudience);

      const res = await fetch(`/api/expert/mocks?${params.toString()}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || errJson.message || `Failed with status ${res.status}`);
      }

      const data = await res.json();
      const listData = data.data || data;
      setSessions(listData.mocks || []);
      setTotalCount(listData.total || 0);
      setTotalPages(listData.totalPages || 1);
    } catch (err: any) {
      console.error('Failed to fetch expert sessions:', err);
      setError(err.message || 'Failed to load sessions.');
    } finally {
      setLoadingSessions(false);
    }
  }, [sessionTypeTab, selectedStatus, searchQuery, selectedAudience, currentPage]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchSummary(), fetchSessions()]);
    setIsRefreshing(false);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSessionTypeTab('all');
    setSelectedStatus('all');
    setSelectedAudience('all');
    setCurrentPage(1);
  };

  // Status Badge Helper
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'live':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-500/40 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span> Live
          </span>
        );
      case 'approved':
      case 'scheduled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-950/80 text-blue-400 border border-blue-500/30">
            <Calendar className="w-3 h-3" /> Approved & Scheduled
          </span>
        );
      case 'pending_review':
      case 'ready_for_review':
      case 'resubmitted':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-950/80 text-amber-400 border border-amber-500/30">
            <Clock className="w-3 h-3" /> Under Review
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-950/80 text-rose-400 border border-rose-500/30">
            <AlertCircle className="w-3 h-3" /> Needs Revision
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Completed
          </span>
        );
      case 'draft':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-400 border border-slate-700/60">
            Draft
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#070d19] text-slate-100 p-6 space-y-7">
      
      {/* ── TOP HEADER & DUAL CREATION CTAS ── */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded">
              Expert Studio
            </span>
            <span className="text-xs text-slate-500">• Expert / Live Session Studio</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white mt-1">Live Session Studio</h1>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Author and manage your live examination sessions. Mock sessions require administrative approval before launch; Quiz sessions publish directly.
          </p>
        </div>

        {/* Dual Actions for Mock & Quiz Builders */}
        <div className="flex items-center gap-3">
          <Link
            href="/expert/mocks/create?type=quiz"
            className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-600/20 transition flex items-center gap-2 border border-purple-400/30"
          >
            <Sparkles className="w-4 h-4 text-purple-200" /> Create Quiz Session
          </Link>
          <Link
            href="/expert/mocks/create?type=mock"
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 transition flex items-center gap-2 border border-blue-400/30"
          >
            <Plus className="w-4 h-4" /> Create Mock Session
          </Link>
        </div>
      </div>

      {/* ── 4 SUMMARY KPI CARDS (FILTERED TO EXPERT) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* TOTAL AUTHORED */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase">MY SESSIONS</span>
            <Layers className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-white">{summary?.totalSessions || 0}</div>
            )}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            <span className="text-blue-400 font-bold">{summary?.breakdown?.mockCount || 0}</span> Mocks •{' '}
            <span className="text-purple-400 font-bold">{summary?.breakdown?.quizCount || 0}</span> Quizzes
          </div>
        </div>

        {/* PENDING APPROVAL */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase text-amber-400">UNDER ADMIN REVIEW</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-amber-400">{summary?.pendingApprovals || 0}</div>
            )}
          </div>
          <span className="text-[10px] text-slate-400">Waiting for platform approval</span>
        </div>

        {/* APPROVED & SCHEDULED */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase text-blue-400">APPROVED & SCHEDULED</span>
            <Calendar className="w-4 h-4 text-blue-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-blue-300">{summary?.scheduledSessions || 0}</div>
            )}
          </div>
          <span className="text-[10px] text-slate-400">Ready for candidate join</span>
        </div>

        {/* LIVE & COMPLETED */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase text-emerald-400">LIVE / COMPLETED</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-emerald-300">
                {(summary?.liveSessions || 0) + (summary?.completedSessions || 0)}
              </div>
            )}
          </div>
          <span className="text-[10px] text-slate-400">
            {summary?.liveSessions || 0} active • {summary?.completedSessions || 0} completed
          </span>
        </div>

      </div>

      {/* ── SESSION TYPE TAB (UNIFIED UNIVERSAL SESSIONS) ── */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex items-center gap-1">
          <div
            data-testid="expert-universal-sessions-btn"
            className="px-5 py-2.5 text-xs font-bold flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white shadow-xs select-none"
          >
            <Layers className="w-4 h-4 text-white" />
            <span>Universal Sessions</span>
            <span
              data-testid="expert-universal-sessions-count"
              className="px-2 py-0.5 rounded-full text-[10px] bg-white/20 text-white font-mono"
            >
              {summary?.totalSessions ||
                (summary?.breakdown?.mockCount || 0) + (summary?.breakdown?.quizCount || 0) ||
                totalCount}
            </span>
          </div>
        </div>

        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="p-2 bg-[#0f172a] hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 transition text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          title="Refresh Sessions Data"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-purple-400' : ''}`} />
          <span className="text-[11px] font-semibold hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* ── SEARCH & FILTER BAR ── */}
      <div className="flex flex-wrap items-center gap-2.5 bg-[#0f172a] p-3 rounded-2xl border border-slate-800/80 shadow-md">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={
              sessionTypeTab === 'quiz'
                ? 'Search your Quiz sessions...'
                : sessionTypeTab === 'mock'
                ? 'Search your Mock sessions...'
                : 'Search your authored sessions...'
            }
            className="w-full pl-10 pr-4 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        {/* Session Type Filter Dropdown */}
        <div className="relative min-w-[130px]">
          <select
            data-testid="expert-session-type-filter"
            value={sessionTypeTab}
            onChange={(e) => {
              setSessionTypeTab(e.target.value as 'all' | 'mock' | 'quiz');
              setCurrentPage(1);
            }}
            aria-label="Filter by session type"
            className="w-full appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
          >
            <option value="all">All Types</option>
            <option value="mock">Mock Sessions</option>
            <option value="quiz">Quiz Sessions</option>
          </select>
          <Info className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        <div className="relative min-w-[140px]">
          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_review">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="scheduled">Scheduled</option>
            <option value="live">Live</option>
            <option value="completed">Completed</option>
            <option value="rejected">Needs Revision</option>
          </select>
          <Info className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        <div className="relative min-w-[130px]">
          <select
            value={selectedAudience}
            onChange={(e) => {
              setSelectedAudience(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
          >
            <option value="all">All Audiences</option>
            <option value="student">Student</option>
            <option value="aspirant">Aspirant</option>
          </select>
          <User className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        <button
          onClick={handleResetFilters}
          className="px-3 py-2 bg-[#1b2438] hover:bg-slate-700 border border-slate-700/60 rounded-xl text-slate-300 transition text-xs flex items-center gap-1 font-semibold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
          <span>Reset</span>
        </button>
      </div>

      {/* ── SESSIONS TABLE ── */}
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
        <div className="grid grid-cols-12 gap-4 px-6 py-3.5 border-b border-slate-800 text-[11px] font-bold tracking-wider text-slate-400 uppercase bg-[#0b132b]/50">
          <div className="col-span-5">SESSION DETAILS</div>
          <div className="col-span-2 text-center">AUDIENCE</div>
          <div className="col-span-2 text-center">STATUS</div>
          <div className="col-span-3 text-right">ACTIONS & FEEDBACK</div>
        </div>

        {loadingSessions ? (
          <div className="p-14 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p className="text-xs text-slate-400">Loading your sessions...</p>
          </div>
        ) : error ? (
          <div className="p-12 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
            <p className="text-xs text-rose-300">{error}</p>
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-white">
              {sessionTypeTab === 'quiz'
                ? 'No Quiz Sessions'
                : sessionTypeTab === 'mock'
                ? 'No Mock Sessions'
                : 'No Sessions Found'}
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {sessionTypeTab === 'quiz'
                ? "You haven't authored any Quiz sessions matching these filters yet."
                : sessionTypeTab === 'mock'
                ? "You haven't authored any Mock sessions matching these filters yet."
                : "You haven't authored any sessions matching these filters yet."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="grid grid-cols-12 gap-4 px-6 py-4 items-center hover:bg-slate-800/25 transition"
              >
                {/* Details */}
                <div className="col-span-5 space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded font-mono ${
                        session.session_type === 'quiz'
                          ? 'bg-purple-950/80 text-purple-300 border border-purple-500/30'
                          : 'bg-blue-950/80 text-blue-300 border border-blue-500/30'
                      }`}
                    >
                      {session.session_type === 'quiz' ? 'QUIZ' : 'MOCK'}
                    </span>
                    <span className="font-mono text-xs text-slate-400 font-semibold">
                      #{session.mock_code}
                    </span>
                    {session.session_type === 'quiz' && (
                      <QuizEntryKeyBadge mockId={session.id} role="expert" status={session.status} />
                    )}
                  </div>

                  <h4 className="text-sm font-bold text-white">{session.title}</h4>

                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span>{session.questionsCount || 0} Questions</span>
                    <span>•</span>
                    <span>{session.total_marks || 0} Marks</span>
                    <span>•</span>
                    <span>{session.est_duration_mins || 60}m</span>
                  </div>

                  {/* Rejection Feedback Note */}
                  {session.status === 'rejected' && session.rejection_reason && (
                    <div className="mt-2 p-2 bg-rose-950/40 border border-rose-500/30 rounded-lg text-xs text-rose-300 flex items-start gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-bold">Admin Feedback: </span>
                        <span>{session.rejection_reason}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Audience */}
                <div className="col-span-2 text-center">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      session.target_role === 'student'
                        ? 'bg-cyan-950/60 text-cyan-300 border border-cyan-500/20'
                        : session.target_role === 'aspirant'
                        ? 'bg-amber-950/60 text-amber-300 border border-amber-500/20'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {session.target_role || 'All'}
                  </span>
                </div>

                {/* Status */}
                <div className="col-span-2 text-center">
                  {renderStatusBadge(session.status)}
                </div>

                {/* Actions */}
                <div className="col-span-3 text-right flex items-center justify-end gap-2">
                  {(session.session_type === 'quiz' ? ['draft', 'scheduled', 'approved', 'rejected'].includes(session.status) : ['draft', 'rejected'].includes(session.status)) && (
                    <Link
                      href={`/expert/mocks/${session.id}/edit`}
                      className="px-2.5 py-1.5 bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow"
                      title="Edit Session"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </Link>
                  )}

                  {/* Control Center link for Expert's Quizzes and Approved Mocks */}
                  {((session.session_type === 'quiz' && ['scheduled', 'live', 'in_progress', 'completed'].includes(session.status)) ||
                    (session.session_type === 'mock' && ['approved', 'live', 'in_progress', 'completed'].includes(session.status))) && (
                    <Link
                      href={`/expert/mocks/${session.id}/control-room`}
                      className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-[0_0_15px_rgba(16,185,129,0.25)]"
                    >
                      <Radio className="w-3.5 h-3.5 animate-pulse" />
                      <span>Control Center</span>
                    </Link>
                  )}

                  {/* Session Analytics link for Expert's own live/completed Quizzes & Mocks */}
                  {['live', 'in_progress', 'completed'].includes(session.status) && (
                    <Link
                      href={`/expert/mocks/${session.id}/analytics`}
                      data-testid={`expert-session-analytics-btn-${session.id}`}
                      aria-label={`View analytics for ${session.title}`}
                      className="px-2.5 py-1.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>Analytics</span>
                    </Link>
                  )}

                  <button
                    onClick={() => setSelectedMockModal(session)}
                    className="p-1.5 bg-[#1b2438] hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition"
                    title="View Details"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-800 bg-[#0b132b]/40 text-xs text-slate-400">
          <div>
            Showing <span className="font-bold text-white">{totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1}</span> to{' '}
            <span className="font-bold text-white">{Math.min(currentPage * pageSize, totalCount)}</span> of{' '}
            <span className="font-bold text-white">{totalCount}</span> sessions
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1 || loadingSessions}
              className="p-1.5 rounded-lg bg-[#1b2438] border border-slate-700/60 hover:bg-slate-700 disabled:opacity-40 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono font-semibold text-slate-300">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages || loadingSessions}
              className="p-1.5 rounded-lg bg-[#1b2438] border border-slate-700/60 hover:bg-slate-700 disabled:opacity-40 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

      </div>

      {/* Selected Mock Detail Modal */}
      {selectedMockModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">{selectedMockModal.title}</h3>
              <button
                onClick={() => setSelectedMockModal(null)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              <div><strong>Session ID:</strong> #{selectedMockModal.mock_code}</div>
              <div><strong>Type:</strong> {selectedMockModal.session_type?.toUpperCase()}</div>
              <div><strong>Status:</strong> {selectedMockModal.status}</div>
              <div><strong>Questions:</strong> {selectedMockModal.questionsCount || 0}</div>
              <div><strong>Total Marks:</strong> {selectedMockModal.total_marks}</div>
              <div><strong>Duration:</strong> {selectedMockModal.est_duration_mins || 60} minutes</div>
              {selectedMockModal.rejection_reason && (
                <div className="p-3 bg-rose-950/50 border border-rose-500/30 rounded-lg text-rose-300">
                  <strong>Rejection Reason:</strong> {selectedMockModal.rejection_reason}
                </div>
              )}
            </div>

            <div className="text-right">
              <button
                onClick={() => setSelectedMockModal(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
