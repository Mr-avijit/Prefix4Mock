'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { 
  Plus, Search, RefreshCw, Layers, Calendar, User, GraduationCap, 
  Info, SlidersHorizontal, Settings, Play, BarChart3, ChevronLeft, ChevronRight,
  TrendingUp, Clock, ShieldAlert, Sparkles, HelpCircle, Radio, CheckCircle2,
  Percent, Users, BookOpen, AlertCircle, Eye, Edit2, RotateCcw
} from 'lucide-react';
import { LiveMock, SessionSummary } from '@/types/mock';

export default function AdminLiveSessionAnalyticsPage() {
  // --- STATE ---
  const [sessionTypeTab, setSessionTypeTab] = useState<'mock' | 'quiz'>('mock');
  const [sessions, setSessions] = useState<LiveMock[]>([]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedClass, setSelectedClass] = useState('all');
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedAudience, setSelectedAudience] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  // Taxonomy Lookup State
  const [classesDB, setClassesDB] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [subjectsDB, setSubjectsDB] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [categoriesDB, setCategoriesDB] = useState<Array<{ id: string; name: string; code: string }>>([]);

  // 1. Fetch Taxonomy Metadata
  useEffect(() => {
    async function loadTaxonomy() {
      try {
        const res = await fetch('/api/admin/taxonomy/options');
        if (res.ok) {
          const data = await res.json();
          setClassesDB(data.classes || []);
          setSubjectsDB(data.subjects || []);
          setCategoriesDB(data.categories || []);
        }
      } catch (err) {
        console.error('Failed to load taxonomy metadata:', err);
      }
    }
    loadTaxonomy();
  }, []);

  // 2. Fetch Authentic KPI Summary
  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const res = await fetch('/api/admin/mocks/summary');
      if (res.ok) {
        const data = await res.json();
        setSummary(data.data || data);
      }
    } catch (err) {
      console.error('Failed to fetch session summary KPIs:', err);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  // 3. Fetch Filtered Sessions List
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
      if (selectedClass !== 'all') params.append('class_id', selectedClass);
      if (selectedSubject !== 'all') params.append('subject_id', selectedSubject);
      if (selectedCategory !== 'all') params.append('exam_category_id', selectedCategory);
      if (selectedAudience !== 'all') params.append('target_role', selectedAudience);
      if (selectedDate) params.append('date', selectedDate);

      const res = await fetch(`/api/admin/mocks?${params.toString()}`);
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
      console.error('Failed to fetch sessions:', err);
      setError(err.message || 'Failed to load sessions from the server.');
    } finally {
      setLoadingSessions(false);
    }
  }, [
    sessionTypeTab,
    selectedStatus,
    searchQuery,
    selectedClass,
    selectedSubject,
    selectedCategory,
    selectedAudience,
    selectedDate,
    currentPage,
  ]);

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
    setSelectedStatus('all');
    setSelectedClass('all');
    setSelectedSubject('all');
    setSelectedCategory('all');
    setSelectedAudience('all');
    setSelectedDate('');
    setCurrentPage(1);
  };

  const handleTabChange = (newTab: 'mock' | 'quiz') => {
    setSessionTypeTab(newTab);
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
      case 'scheduled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-950/80 text-blue-400 border border-blue-500/30">
            <Calendar className="w-3 h-3" /> Scheduled
          </span>
        );
      case 'pending_review':
      case 'ready_for_review':
      case 'resubmitted':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-950/80 text-amber-400 border border-amber-500/30">
            <Clock className="w-3 h-3" /> Pending Review
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Completed
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-950/80 text-rose-400 border border-rose-500/30">
            <AlertCircle className="w-3 h-3" /> Rejected
          </span>
        );
      case 'draft':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-400 border border-slate-700/60">
            Draft
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] bg-slate-800 text-slate-400">
            {status}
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
            <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded">
              Control Center
            </span>
            <span className="text-xs text-slate-500">• Admin / Live Session Analytics</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white mt-1">Live Session Analytics</h1>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Unified management and real-time operations for national-level Live Mock Exams and interactive Quiz Sessions.
          </p>
        </div>

        {/* Dual Actions for Mock & Quiz Builders */}
        <div className="flex items-center gap-3">
          <Link
            href="/admin/mocks/create?type=quiz"
            className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-600/20 transition flex items-center gap-2 border border-purple-400/30"
          >
            <Sparkles className="w-4 h-4 text-purple-200" /> Create Quiz Session
          </Link>
          <Link
            href="/admin/mocks/create?type=mock"
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 transition flex items-center gap-2 border border-blue-400/30"
          >
            <Plus className="w-4 h-4" /> Create Mock Session
          </Link>
        </div>
      </div>

      {/* ── 7 DYNAMIC DATABASE-DRIVEN KPI CARDS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        
        {/* KPI 1: TOTAL SESSIONS */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase">TOTAL SESSIONS</span>
            <Layers className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-white">{summary?.totalSessions || 0}</div>
            )}
          </div>
          <div className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
            <span className="text-blue-400 font-bold">{summary?.breakdown?.mockCount || 0}</span> Mocks •{' '}
            <span className="text-purple-400 font-bold">{summary?.breakdown?.quizCount || 0}</span> Quizzes
          </div>
        </div>

        {/* KPI 2: SCHEDULED SESSIONS */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase">SCHEDULED</span>
            <Calendar className="w-4 h-4 text-blue-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-blue-400">{summary?.scheduledSessions || 0}</div>
            )}
          </div>
          <span className="text-[10px] text-slate-400">Upcoming exam slots</span>
        </div>

        {/* KPI 3: CURRENTLY LIVE */}
        <div className="bg-[#0f172a] border border-emerald-900/40 rounded-2xl p-4 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase text-emerald-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> CURRENTLY LIVE
            </span>
            <Radio className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-emerald-300">{summary?.liveSessions || 0}</div>
            )}
          </div>
          <span className="text-[10px] text-emerald-400/80 font-medium">Active test streams</span>
        </div>

        {/* KPI 4: COMPLETED SESSIONS */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase">COMPLETED</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-slate-200">{summary?.completedSessions || 0}</div>
            )}
          </div>
          <span className="text-[10px] text-slate-400">Evaluated assessments</span>
        </div>

        {/* KPI 5: TOTAL PARTICIPANTS */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase">PARTICIPANTS</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-cyan-300">{summary?.totalParticipants || 0}</div>
            )}
          </div>
          <span className="text-[10px] text-slate-400">
            {summary?.totalStartedAttempts || 0} attempts launched
          </span>
        </div>

        {/* KPI 6: COMPLETION RATE */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black tracking-wider uppercase">COMPLETION RATE</span>
            <Percent className="w-4 h-4 text-amber-400" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-amber-300">{summary?.avgCompletionRate || 0}%</div>
            )}
          </div>
          <span className="text-[10px] text-slate-400">
            {summary?.totalCompletedAttempts || 0} submissions
          </span>
        </div>

        {/* KPI 7: PENDING APPROVALS */}
        <Link
          href="/admin/mocks/approval"
          className="bg-[#0f172a] hover:bg-[#131d36] border border-amber-500/30 rounded-2xl p-4 shadow-lg transition flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between text-amber-400">
            <span className="text-[10px] font-black tracking-wider uppercase">PENDING APPROVALS</span>
            <ShieldAlert className="w-4 h-4 group-hover:scale-110 transition-transform" />
          </div>
          <div className="my-2">
            {loadingSummary ? (
              <div className="h-8 w-14 bg-slate-800 animate-pulse rounded"></div>
            ) : (
              <div className="text-2xl font-black text-amber-400">{summary?.pendingApprovals || 0}</div>
            )}
          </div>
          <span className="text-[10px] text-amber-300/80 underline decoration-dotted">
            Review expert mocks →
          </span>
        </Link>

      </div>

      {/* ── SESSION TYPE INDEPENDENT TABS (MOCKS VS QUIZZES) ── */}
      <div className="flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-1">
          <button
            onClick={() => handleTabChange('mock')}
            className={`px-5 py-3 text-xs font-bold transition flex items-center gap-2 border-b-2 ${
              sessionTypeTab === 'mock'
                ? 'border-blue-500 text-white bg-blue-500/10'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            } rounded-t-xl`}
          >
            <BookOpen className="w-4 h-4 text-blue-400" />
            <span>Mock Sessions</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-blue-300 font-mono">
              {summary?.breakdown?.mockCount || 0}
            </span>
          </button>

          <button
            onClick={() => handleTabChange('quiz')}
            className={`px-5 py-3 text-xs font-bold transition flex items-center gap-2 border-b-2 ${
              sessionTypeTab === 'quiz'
                ? 'border-purple-500 text-white bg-purple-500/10'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            } rounded-t-xl`}
          >
            <Sparkles className="w-4 h-4 text-purple-400" />
            <span>Quiz Sessions</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-purple-300 font-mono">
              {summary?.breakdown?.quizCount || 0}
            </span>
          </button>
        </div>

        {/* Global Refresh Indicator */}
        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="p-2 bg-[#0f172a] hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 transition text-xs flex items-center gap-1.5"
          title="Refresh Sessions Data"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-400' : ''}`} />
          <span className="text-[11px] font-semibold hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* ── UNIFIED SEARCH AND FILTER BAR ── */}
      <div className="flex flex-wrap items-center gap-2.5 bg-[#0f172a] p-3 rounded-2xl border border-slate-800/80 shadow-md">
        
        {/* Search Query */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={`Search ${sessionTypeTab === 'mock' ? 'Mock' : 'Quiz'} title or session ID...`}
            className="w-full pl-10 pr-4 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Status Filter */}
        <div className="relative min-w-[130px]">
          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="live">Live</option>
            <option value="scheduled">Scheduled</option>
            <option value="pending_review">Pending Review</option>
            <option value="completed">Completed</option>
            <option value="draft">Draft</option>
            <option value="rejected">Rejected</option>
            <option value="archived">Archived</option>
          </select>
          <Info className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        {/* Class Filter */}
        <div className="relative min-w-[120px]">
          <select
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">All Classes</option>
            {classesDB.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        {/* Subject Filter */}
        <div className="relative min-w-[130px]">
          <select
            value={selectedSubject}
            onChange={(e) => {
              setSelectedSubject(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">All Subjects</option>
            {subjectsDB.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <BookOpen className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        {/* Exam Category Filter */}
        <div className="relative min-w-[140px]">
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">Exam Categories</option>
            {categoriesDB.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          <GraduationCap className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        {/* Target Audience Filter */}
        <div className="relative min-w-[130px]">
          <select
            value={selectedAudience}
            onChange={(e) => {
              setSelectedAudience(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full appearance-none bg-[#1b2438] border border-slate-700/60 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="all">All Audiences</option>
            <option value="student">Student (Class)</option>
            <option value="aspirant">Aspirant (Govt Exam)</option>
          </select>
          <User className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
        </div>

        {/* Date Filter */}
        <div className="relative min-w-[125px]">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full bg-[#1b2438] border border-slate-700/60 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Reset Filters */}
        <button
          onClick={handleResetFilters}
          className="px-3 py-2 bg-[#1b2438] hover:bg-slate-700 border border-slate-700/60 rounded-xl text-slate-300 transition text-xs flex items-center gap-1 font-semibold"
          title="Reset All Filters"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
          <span>Reset</span>
        </button>

      </div>

      {/* ── SESSION EXAM DETAILS TABLE ── */}
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
        
        {/* Table Column Headers */}
        <div className="grid grid-cols-12 gap-4 px-6 py-3.5 border-b border-slate-800 text-[11px] font-bold tracking-wider text-slate-400 uppercase bg-[#0b132b]/50">
          <div className="col-span-4">SESSION DETAILS</div>
          <div className="col-span-2 text-center">AUDIENCE & TAXONOMY</div>
          <div className="col-span-2 text-center">STATUS</div>
          <div className="col-span-2 text-center">PARTICIPANTS & ATTEMPTS</div>
          <div className="col-span-2 text-right">SCHEDULE & ACTIONS</div>
        </div>

        {/* Table Content */}
        {loadingSessions ? (
          <div className="p-14 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p className="text-xs text-slate-400">Loading {sessionTypeTab === 'mock' ? 'Mock' : 'Quiz'} sessions...</p>
          </div>
        ) : error ? (
          <div className="p-12 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
            <p className="text-xs text-rose-300">{error}</p>
            <button
              onClick={fetchSessions}
              className="px-3 py-1.5 bg-rose-950/60 hover:bg-rose-900 border border-rose-500/30 text-rose-200 rounded-lg text-xs font-semibold"
            >
              Retry Loading
            </button>
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-white">
              No {sessionTypeTab === 'mock' ? 'Mock' : 'Quiz'} Sessions Found
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              No sessions match your search criteria. Try modifying your filter options or create a new session.
            </p>
            <button
              onClick={handleResetFilters}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="grid grid-cols-12 gap-4 px-6 py-4 items-center hover:bg-slate-800/25 transition group"
              >
                
                {/* Col 1: Title, Code & Details */}
                <div className="col-span-4 space-y-1">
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
                  </div>

                  <h4 className="text-sm font-bold text-white group-hover:text-blue-400 transition-colors">
                    {session.title}
                  </h4>

                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span>By {session.creator_name || session.creator?.email || 'Platform'}</span>
                    <span>•</span>
                    <span>{session.questionsCount || 0} Questions</span>
                    <span>•</span>
                    <span>{session.total_marks || 0} Marks</span>
                  </div>
                </div>

                {/* Col 2: Audience & Taxonomy */}
                <div className="col-span-2 text-center space-y-1">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      session.target_role === 'student'
                        ? 'bg-cyan-950/60 text-cyan-300 border border-cyan-500/20'
                        : session.target_role === 'aspirant'
                        ? 'bg-amber-950/60 text-amber-300 border border-amber-500/20'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {session.target_role === 'student'
                      ? 'Student'
                      : session.target_role === 'aspirant'
                      ? 'Aspirant'
                      : 'All Audiences'}
                  </span>
                  
                  <div className="text-[11px] text-slate-400 truncate max-w-[160px] mx-auto">
                    {session.class_info?.name ||
                      session.exam_info?.name ||
                      session.subject_info?.name ||
                      'General'}
                  </div>
                </div>

                {/* Col 3: Status Badge */}
                <div className="col-span-2 text-center">
                  {renderStatusBadge(session.status)}
                </div>

                {/* Col 4: Participants & Attempts Breakdown */}
                <div className="col-span-2 text-center space-y-1">
                  <div className="font-mono text-xs font-bold text-white">
                    <span className="text-cyan-400" title="Pre-Registered Candidates">
                      {session.registeredCount || 0}
                    </span>{' '}
                    <span className="text-slate-500">/</span>{' '}
                    <span className="text-emerald-400" title="Joined Attempts">
                      {session.joinedCount || 0}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {session.completedCount || 0} Completed
                  </div>
                </div>

                {/* Col 5: Schedule & Contextual Action Buttons */}
                <div className="col-span-2 text-right space-y-1.5">
                  <div className="text-xs text-slate-300 font-medium flex items-center justify-end gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{session.est_duration_mins || 60}m</span>
                  </div>

                  {/* Contextual Actions */}
                  <div className="flex items-center justify-end gap-1.5">
                    {session.status === 'live' ? (
                      <Link
                        href={`/admin/mocks/${session.id}/control-room`}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-md shadow-emerald-950/50"
                      >
                        <Radio className="w-3 h-3 animate-pulse" /> Control Center
                      </Link>
                    ) : session.status === 'completed' ? (
                      <Link
                        href={`/admin/mocks/${session.id}/analytics`}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition flex items-center gap-1 border border-slate-700"
                      >
                        <BarChart3 className="w-3 h-3 text-blue-400" /> Analytics
                      </Link>
                    ) : session.status === 'ready_for_review' || session.status === 'pending_review' ? (
                      <Link
                        href="/admin/mocks/approval"
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1"
                      >
                        <ShieldAlert className="w-3 h-3" /> Review
                      </Link>
                    ) : (
                      <div className="flex items-center gap-1">
                        <Link
                          href={`/admin/mocks/${session.id}/edit`}
                          className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition"
                          title="Edit Session"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          href={`/admin/mocks/${session.id}/control-room`}
                          className="px-2 py-1 bg-[#1b2438] hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition"
                          title="Open Operational View"
                        >
                          Manage
                        </Link>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            ))}
          </div>
        )}

        {/* ── PAGINATION BAR ── */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-800 bg-[#0b132b]/40 text-xs text-slate-400">
          <div>
            Showing{' '}
            <span className="font-bold text-white">
              {totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1}
            </span>{' '}
            to{' '}
            <span className="font-bold text-white">
              {Math.min(currentPage * pageSize, totalCount)}
            </span>{' '}
            of <span className="font-bold text-white">{totalCount}</span> sessions
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1 || loadingSessions}
              className="p-1.5 rounded-lg bg-[#1b2438] border border-slate-700/60 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono font-semibold text-slate-300">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages || loadingSessions}
              className="p-1.5 rounded-lg bg-[#1b2438] border border-slate-700/60 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}
