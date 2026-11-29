'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Eye,
  Search,
  Filter,
  RefreshCw,
  User,
  BookOpen,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  AlertCircle,
  HelpCircle,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { LiveMock } from '@/types/mock';
import ExpertMockDetailModal from './ExpertMockDetailModal';
import RejectMockModal from './RejectMockModal';

interface ExpertMockBucketViewProps {
  classesDB: Array<{ id: string; name: string; code: string }>;
  subjectsDB: Array<{ id: string; name: string; code: string }>;
  categoriesDB: Array<{ id: string; name: string; code: string }>;
  onRefreshKPIs?: () => void;
  onSwitchToAllSessions?: () => void;
}

export default function ExpertMockBucketView({
  classesDB,
  subjectsDB,
  categoriesDB,
  onRefreshKPIs,
  onSwitchToAllSessions,
}: ExpertMockBucketViewProps) {
  // Status tab: 'pending_review' | 'approved' | 'rejected' | 'all'
  const [statusTab, setStatusTab] = useState<'pending_review' | 'approved' | 'rejected' | 'all'>('pending_review');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionType, setSessionType] = useState<'all' | 'mock' | 'quiz'>('all');
  const [selectedClass, setSelectedClass] = useState('all');
  const [selectedSubject, setSelectedSubject] = useState('all');

  // List Data & Pagination State
  const [submissions, setSubmissions] = useState<LiveMock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  // Status Tab Counts
  const [counts, setCounts] = useState<{
    pending: number;
    approved: number;
    rejected: number;
    all: number;
  }>({
    pending: 0,
    approved: 0,
    rejected: 0,
    all: 0,
  });

  // Modals & Active Actions State
  const [selectedMockForDetail, setSelectedMockForDetail] = useState<LiveMock | null>(null);
  const [selectedMockForReject, setSelectedMockForReject] = useState<LiveMock | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Fetch status tab counts
  const fetchCounts = useCallback(async () => {
    try {
      const [pendingRes, approvedRes, rejectedRes, allRes] = await Promise.all([
        fetch('/api/admin/mocks?creator_scope=expert&status=pending_review&limit=1&date_range=all'),
        fetch('/api/admin/mocks?creator_scope=expert&status=approved&limit=1&date_range=all'),
        fetch('/api/admin/mocks?creator_scope=expert&status=rejected&limit=1&date_range=all'),
        fetch('/api/admin/mocks?creator_scope=expert&status=all&limit=1&date_range=all'),
      ]);

      const [pJson, aJson, rJson, allJson] = await Promise.all([
        pendingRes.json(),
        approvedRes.json(),
        rejectedRes.json(),
        allRes.json(),
      ]);

      setCounts({
        pending: Number((pJson.data || pJson).total ?? 0),
        approved: Number((aJson.data || aJson).total ?? 0),
        rejected: Number((rJson.data || rJson).total ?? 0),
        all: Number((allJson.data || allJson).total ?? 0),
      });
    } catch (e) {
      console.error('Failed to fetch expert mock bucket counts:', e);
    }
  }, []);

  // Fetch Expert Mock Submissions List
  const fetchSubmissions = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        creator_scope: 'expert',
        status: statusTab,
        session_type: sessionType,
        page: currentPage.toString(),
        limit: pageSize.toString(),
        date_range: 'all',
      });

      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (selectedClass !== 'all') params.append('class_id', selectedClass);
      if (selectedSubject !== 'all') params.append('subject_id', selectedSubject);

      const res = await fetch(`/api/admin/mocks?${params.toString()}`, {
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || errJson.message || `Failed to fetch submissions (${res.status})`);
      }

      const data = await res.json();
      if (controller.signal.aborted) return;

      const listData = data.data || data;
      setSubmissions(listData.mocks || []);
      setTotalCount(listData.total || 0);
      setTotalPages(listData.totalPages || 1);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.error('Failed to load expert mock submissions:', err);
      setError(err?.message || 'Failed to load expert submissions');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [statusTab, sessionType, searchQuery, selectedClass, selectedSubject, currentPage, pageSize]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  useEffect(() => {
    fetchSubmissions();
    return () => abortRef.current?.abort();
  }, [fetchSubmissions]);

  // Page boundary safety
  useEffect(() => {
    if (totalCount > 0) {
      const calculatedPages = Math.max(1, Math.ceil(totalCount / pageSize));
      if (currentPage > calculatedPages) {
        setCurrentPage(calculatedPages);
      }
    }
  }, [pageSize, totalCount, currentPage]);

  const handleRefreshAll = () => {
    fetchCounts();
    fetchSubmissions();
    if (onRefreshKPIs) onRefreshKPIs();
  };

  const handleQuickApprove = async (mock: LiveMock) => {
    setApprovingId(mock.id);
    setError(null);

    try {
      const res = await fetch('/api/admin/mocks/approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: mock.id, action: 'approve' }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Failed to approve mock session.');
      }

      setActionSuccessMessage(`Session "${mock.title}" successfully approved and published!`);
      setTimeout(() => setActionSuccessMessage(null), 4000);

      handleRefreshAll();
    } catch (err: any) {
      setError(err.message || 'Approval failed. Please review session questions.');
    } finally {
      setApprovingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Rejected
          </span>
        );
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            Pending Review
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 capitalize whitespace-nowrap">
            {status}
          </span>
        );
    }
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    sessionType !== 'all' ||
    selectedClass !== 'all' ||
    selectedSubject !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSessionType('all');
    setSelectedClass('all');
    setSelectedSubject('all');
    setCurrentPage(1);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* ── 1. HEADER & METRIC PILLS BAR ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <ShieldCheck className="w-3 h-3" />
              EXPERT MODERATION
            </span>
            <span className="text-xs text-slate-400 font-mono">•</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Queue & Audit
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Expert Mock Session Approval Queue
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Review, verify, edit, and moderate mock exam and quiz sessions authored by Verified Experts.
          </p>
        </div>

        {/* Global Refresh & Return CTA */}
        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={loading}
            className="h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-[#11192C] text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            title="Refresh expert submissions"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-500' : 'text-slate-400'}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {actionSuccessMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
          <span>{actionSuccessMessage}</span>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* ── 2. SEGMENTED STATUS TABS & QUICK METRICS ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Status Pills */}
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800/90 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => {
              setStatusTab('pending_review');
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              statusTab === 'pending_review'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Pending Review</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                statusTab === 'pending_review'
                  ? 'bg-black/20 text-slate-950'
                  : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
              }`}
            >
              {counts.pending}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusTab('approved');
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              statusTab === 'approved'
                ? 'bg-emerald-600 text-white font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Approved</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                statusTab === 'approved'
                  ? 'bg-white/25 text-white'
                  : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {counts.approved}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusTab('rejected');
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              statusTab === 'rejected'
                ? 'bg-rose-600 text-white font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Rejected</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                statusTab === 'rejected'
                  ? 'bg-white/25 text-white'
                  : 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
              }`}
            >
              {counts.rejected}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusTab('all');
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              statusTab === 'all'
                ? 'bg-blue-600 text-white font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>All Submissions</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                statusTab === 'all'
                  ? 'bg-white/25 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {counts.all}
            </span>
          </button>
        </div>

        {/* Counter Summary */}
        <span className="text-xs text-slate-500 dark:text-slate-400 self-end md:self-auto font-medium">
          Showing <strong>{submissions.length}</strong> of <strong>{totalCount}</strong> submissions
        </span>
      </div>

      {/* ── 3. FILTER TOOLBAR ── */}
      <div className="flex flex-wrap items-center gap-2.5 p-3 bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search by title, mock code, or subject..."
            className="w-full pl-8.5 pr-3 py-1.5 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        {/* Session Type Select */}
        <select
          value={sessionType}
          onChange={(e) => {
            setSessionType(e.target.value as any);
            setCurrentPage(1);
          }}
          className="h-8 px-2.5 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <option value="all">All Session Types</option>
          <option value="mock">Mock Test</option>
          <option value="quiz">Quiz Session</option>
        </select>

        {/* Class Filter */}
        <select
          value={selectedClass}
          onChange={(e) => {
            setSelectedClass(e.target.value);
            setCurrentPage(1);
          }}
          className="h-8 px-2.5 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <option value="all">All Classes</option>
          {classesDB.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        {/* Subject Filter */}
        <select
          value={selectedSubject}
          onChange={(e) => {
            setSelectedSubject(e.target.value);
            setCurrentPage(1);
          }}
          className="h-8 px-2.5 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <option value="all">All Subjects</option>
          {subjectsDB.map((s) => (
            <option key={s.id} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>

        {/* Reset Filter Button */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="h-8 px-3 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* ── 4. SUBMISSIONS TABLE / LIST ── */}
      <div className="bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-2.5">
            <Loader2 className="w-7 h-7 animate-spin text-amber-500" />
            <span className="text-xs font-medium">Loading Expert Mock Submissions...</span>
          </div>
        ) : submissions.length === 0 ? (
          <div className="py-16 px-4 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 flex items-center justify-center text-amber-500 mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No Expert Mock Sessions Found
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              {statusTab === 'pending_review'
                ? 'There are currently no expert submissions awaiting administrative review in this filter view.'
                : 'No submissions matched the selected status and filter parameters.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3.5 px-4 py-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#0E1629] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase font-bold text-[10px] tracking-wider select-none">
                <tr>
                  <th className="py-3 px-4">Session & Code</th>
                  <th className="py-3 px-4">Submitting Expert</th>
                  <th className="py-3 px-4">Taxonomy</th>
                  <th className="py-3 px-4">Questions & Marks</th>
                  <th className="py-3 px-4">Schedule / Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {submissions.map((mock) => {
                  const isPending = mock.status === 'pending_review';
                  const isApprovingThis = approvingId === mock.id;

                  return (
                    <tr
                      key={mock.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Session & Code */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5 max-w-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                              #{mock.mock_code}
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400">
                              {mock.session_type === 'quiz' ? 'Quiz' : 'Mock'}
                            </span>
                          </div>
                          <span
                            onClick={() => setSelectedMockForDetail(mock)}
                            className="font-semibold text-slate-900 dark:text-white line-clamp-1 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                            title={mock.title}
                          >
                            {mock.title}
                          </span>
                        </div>
                      </td>

                      {/* Submitting Expert */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 font-bold text-xs shrink-0">
                            <User className="w-3.5 h-3.5 text-blue-500" />
                          </div>
                          <div className="min-w-0">
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate block">
                              {mock.creator?.name || mock.creator?.display_name || 'Expert'}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate block">
                              {mock.creator?.email || 'expert@prefix4mock.com'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Taxonomy */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          <span className="font-medium text-slate-700 dark:text-slate-300 block">
                            {mock.class_info?.name || 'Class 10'}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                            {mock.subject_info?.name || mock.subject_id || 'General'}
                          </span>
                        </div>
                      </td>

                      {/* Questions & Marks */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {mock.questionsCount ?? mock.questions?.length ?? 0} Questions
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                          {mock.total_marks || 100} Marks • {mock.est_duration_mins || 60}m
                        </span>
                      </td>

                      {/* Schedule / Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-medium text-slate-700 dark:text-slate-300 block">
                          {mock.schedule?.exam_date || 'Unscheduled'}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                          {mock.schedule?.start_time ? `${mock.schedule.start_time} IST` : 'Instant Access'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {getStatusBadge(mock.status)}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {/* Review Details CTA */}
                          <button
                            type="button"
                            onClick={() => setSelectedMockForDetail(mock)}
                            className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                            title="Audit complete session details & questions"
                          >
                            <Eye className="w-3.5 h-3.5 text-blue-500" />
                            <span>Review</span>
                          </button>

                          {/* Quick Approve button if pending */}
                          {isPending && (
                            <button
                              type="button"
                              onClick={() => handleQuickApprove(mock)}
                              disabled={isApprovingThis}
                              className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 transition shadow-xs cursor-pointer"
                              title="Quick approve and publish"
                            >
                              {isApprovingThis ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>Approve</span>
                            </button>
                          )}

                          {/* Quick Reject button if pending */}
                          {isPending && (
                            <button
                              type="button"
                              onClick={() => setSelectedMockForReject(mock)}
                              className="h-7 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                              title="Reject with mandatory feedback"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── 5. PAGINATION FOOTER ── */}
        {!loading && totalCount > 0 && (
          <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div>
              Showing{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * pageSize + 1}
              </strong>{' '}
              to{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * pageSize, totalCount)}
              </strong>{' '}
              of{' '}
              <strong className="text-slate-800 dark:text-slate-200">{totalCount}</strong>{' '}
              submissions
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <span className="font-semibold text-slate-800 dark:text-slate-200 px-2">
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── 6. COMPLETE DETAIL REVIEW MODAL ── */}
      {selectedMockForDetail && (
        <ExpertMockDetailModal
          mock={selectedMockForDetail}
          isOpen={Boolean(selectedMockForDetail)}
          onClose={() => setSelectedMockForDetail(null)}
          onSuccess={() => {
            setSelectedMockForDetail(null);
            handleRefreshAll();
          }}
        />
      )}

      {/* ── 7. REJECT MODAL ── */}
      {selectedMockForReject && (
        <RejectMockModal
          mock={selectedMockForReject}
          isOpen={Boolean(selectedMockForReject)}
          onClose={() => setSelectedMockForReject(null)}
          onSuccess={() => {
            setSelectedMockForReject(null);
            handleRefreshAll();
          }}
        />
      )}
    </div>
  );
}
