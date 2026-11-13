'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Users,
  CheckCircle2,
  Trophy,
  Clock,
  ArrowLeft,
  HelpCircle,
  Target,
  Percent,
  Award,
  AlertCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  FileText,
  Radio,
} from 'lucide-react';
import {
  LiveMock,
  MockQuestionAnalytics,
  SessionAnalyticsCandidateResult,
  SessionAnalyticsSummary,
} from '@/types/mock';

interface SessionAnalyticsViewProps {
  sessionId: string;
  role: 'admin' | 'expert';
}

function formatDurationSecs(secs: number | null | undefined): string {
  if (secs === null || secs === undefined || Number.isNaN(secs)) return '—';
  const rounded = Math.max(0, Math.round(secs));
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export default function SessionAnalyticsView({ sessionId, role }: SessionAnalyticsViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [session, setSession] = useState<LiveMock | null>(null);
  const [sessionType, setSessionType] = useState<'mock' | 'quiz'>('mock');
  const [summary, setSummary] = useState<SessionAnalyticsSummary | null>(null);
  const [questionAnalytics, setQuestionAnalytics] = useState<MockQuestionAnalytics[]>([]);
  const [candidateResults, setCandidateResults] = useState<SessionAnalyticsCandidateResult[]>([]);

  const backHref = role === 'expert' ? '/expert/mocks' : '/admin/mocks';
  const apiEndpoint =
    role === 'expert'
      ? `/api/expert/mocks/${sessionId}/analytics`
      : `/api/admin/mocks/${sessionId}/analytics`;
  const controlRoomHref =
    role === 'expert'
      ? `/expert/mocks/${sessionId}/control-room`
      : `/admin/mocks/${sessionId}/control-room`;

  const fetchAnalytics = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setErrorStatus(null);
      try {
        const res = await fetch(apiEndpoint, { signal, cache: 'no-store' });
        const json = await res.json().catch(() => ({}));

        if (!res.ok) {
          setErrorStatus(res.status);
          const msg =
            res.status === 403
              ? json.error || 'You do not have permission to view analytics for this session.'
              : res.status === 404
              ? json.error || 'Session not found.'
              : json.error || json.message || `Failed to fetch analytics (HTTP ${res.status}).`;
          throw new Error(msg);
        }

        const payload = json?.data ?? json;
        const resolvedMock: LiveMock | null = payload?.mock || null;
        if (!resolvedMock) {
          setErrorStatus(404);
          throw new Error('Session not found.');
        }

        const resolvedType: 'mock' | 'quiz' =
          payload?.sessionType === 'quiz' || resolvedMock.session_type === 'quiz'
            ? 'quiz'
            : 'mock';

        setSession(resolvedMock);
        setSessionType(resolvedType);
        setSummary(payload?.summary || null);
        setQuestionAnalytics(Array.isArray(payload?.questionAnalytics) ? payload.questionAnalytics : []);
        setCandidateResults(Array.isArray(payload?.candidateResults) ? payload.candidateResults : []);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'Unable to load session analytics.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [apiEndpoint]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchAnalytics(controller.signal);
    return () => controller.abort();
  }, [fetchAnalytics]);

  if (loading) {
    return (
      <div
        data-testid="session-analytics-loading"
        className="p-12 text-center text-xs text-slate-400 space-y-2"
      >
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p>Loading Session Analytics...</p>
      </div>
    );
  }

  if (error || !session) {
    const isForbidden = errorStatus === 403;
    return (
      <div className="p-6 max-w-xl mx-auto space-y-4" data-testid="session-analytics-error">
        <div className="p-6 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-sm">
            {isForbidden ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
            <span>{isForbidden ? 'Access Restricted' : 'Analytics Unavailable'}</span>
          </div>
          <p className="text-xs text-rose-700 dark:text-rose-200">
            {error || 'Session not found.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {role === 'expert' ? 'Live Session Studio' : 'Live Session Analytics'}</span>
          </Link>
          {!isForbidden && (
            <button
              type="button"
              onClick={() => fetchAnalytics()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const isQuiz = sessionType === 'quiz';
  const totalMarksDisplay =
    summary?.totalMarks !== null && summary?.totalMarks !== undefined
      ? summary.totalMarks
      : session.total_marks || '—';

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6" data-testid="session-analytics-view">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <Link
            href={backHref}
            aria-label="Back to sessions list"
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`p-2 rounded-lg ${
                  isQuiz
                    ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400'
                    : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400'
                }`}
              >
                {isQuiz ? <Sparkles className="w-5 h-5" /> : <BarChart3 className="w-5 h-5" />}
              </span>
              <h1
                data-testid="analytics-page-title"
                className="text-xl font-bold text-slate-900 dark:text-white"
              >
                {isQuiz ? 'Quiz Session Analytics & Reports' : 'Live Mock Analytics & Reports'}
              </h1>
              <span
                data-testid="analytics-session-type-badge"
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                  isQuiz
                    ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30'
                    : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-sky-300 dark:border-blue-500/30'
                }`}
              >
                {isQuiz ? 'Quiz Session' : 'Mock Session'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {session.status.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 pl-11">
              Performance breakdown for{' '}
              <strong className="text-slate-900 dark:text-white">{session.title}</strong> (#{session.mock_code})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={() => fetchAnalytics()}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <Link
            href={controlRoomHref}
            className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Open Control Room</span>
          </Link>
        </div>
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <div className="p-3.5 bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-sky-500" /> Registered
          </span>
          <span className="text-xl font-black text-slate-900 dark:text-white block tabular-nums">
            {summary?.totalRegistered ?? 0}
          </span>
          <span className="text-[10px] text-slate-500">Enrolled candidates</span>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-blue-500" /> Participants
          </span>
          <span className="text-xl font-black text-slate-900 dark:text-white block tabular-nums">
            {summary?.totalParticipants ?? 0}
          </span>
          <span className="text-[10px] text-slate-500 tabular-nums">
            {summary?.startedAttempts ?? 0} Started
          </span>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Completed
          </span>
          <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 block tabular-nums">
            {summary?.completedParticipants ?? 0}
          </span>
          <span className="text-[10px] text-slate-500 tabular-nums">
            {summary?.pendingAttempts ?? 0} Pending
          </span>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Percent className="w-3.5 h-3.5 text-cyan-500" /> Completion
          </span>
          <span className="text-xl font-black text-cyan-600 dark:text-cyan-400 block tabular-nums">
            {summary?.completionRate ?? 0}%
          </span>
          <span className="text-[10px] text-slate-500">Completed / Started</span>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Target className="w-3.5 h-3.5 text-indigo-500" /> Avg Score
          </span>
          <span className="text-xl font-black text-indigo-600 dark:text-indigo-400 block tabular-nums">
            {summary?.avgScore !== null && summary?.avgScore !== undefined ? summary.avgScore : '—'}
          </span>
          <span className="text-[10px] text-slate-500">Out of {totalMarksDisplay}</span>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-500" /> High / Low
          </span>
          <span className="text-xl font-black text-amber-600 dark:text-amber-400 block tabular-nums">
            {summary?.highestScore !== null && summary?.highestScore !== undefined
              ? `${summary.highestScore} / ${summary.lowestScore ?? summary.highestScore}`
              : '—'}
          </span>
          <span className="text-[10px] text-slate-500">
            {summary?.hasEvaluatedScores ? `${summary.evaluatedAttemptsCount} evaluated` : 'No evaluated scores'}
          </span>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Award className="w-3.5 h-3.5 text-purple-500" /> Accuracy & Pass
          </span>
          <span className="text-xl font-black text-purple-600 dark:text-purple-400 block tabular-nums">
            {summary?.avgAccuracy !== null && summary?.avgAccuracy !== undefined
              ? `${summary.avgAccuracy}%`
              : '—'}
          </span>
          <span className="text-[10px] text-slate-500">
            Pass:{' '}
            {summary?.passPercentage !== null && summary?.passPercentage !== undefined
              ? `${summary.passPercentage}%`
              : '—'}
          </span>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-sky-500" /> Avg Time
          </span>
          <span className="text-xl font-black text-sky-600 dark:text-sky-400 block tabular-nums">
            {formatDurationSecs(summary?.avgTimeSpentSecs)}
          </span>
          <span className="text-[10px] text-slate-500">Per completed attempt</span>
        </div>
      </div>

      {/* Question-Wise Item Response Analytics Table */}
      <div className="bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 space-y-4 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-blue-500" />
            <span>Question-Wise Performance ({questionAnalytics.length})</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Correct, incorrect, unanswered breakdown, and average response time scoped strictly to this {isQuiz ? 'quiz' : 'mock'} session.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1528] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="p-3 w-10">#</th>
                <th className="p-3">Question</th>
                <th className="p-3 text-center">Attempts</th>
                <th className="p-3 text-center">Correct</th>
                <th className="p-3 text-center">Incorrect</th>
                <th className="p-3 text-center">Unanswered</th>
                <th className="p-3 text-right">Avg Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {questionAnalytics.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No questions attached to this session yet.
                  </td>
                </tr>
              ) : (
                questionAnalytics.map((qa, idx) => (
                  <tr
                    key={qa.id || qa.question_id || idx}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#101A31]/70 transition"
                  >
                    <td className="p-3 font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="p-3 max-w-md">
                      <div className="truncate font-medium text-slate-900 dark:text-white">
                        {qa.question?.statement || `Question Item #${qa.question_id}`}
                      </div>
                      {qa.question?.question_code && (
                        <div className="text-[10px] font-mono text-slate-400">
                          #{qa.question.question_code}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {qa.attempt_count ?? 0}
                    </td>
                    <td className="p-3 text-center font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {qa.correct_count !== undefined
                        ? `${qa.correct_count} (${qa.correct_pct ?? 0}%)`
                        : `${qa.correct_pct ?? 0}%`}
                    </td>
                    <td className="p-3 text-center font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                      {qa.incorrect_count !== undefined
                        ? `${qa.incorrect_count} (${qa.wrong_pct ?? 0}%)`
                        : `${qa.wrong_pct ?? 0}%`}
                    </td>
                    <td className="p-3 text-center font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {qa.unanswered_count !== undefined
                        ? `${qa.unanswered_count} (${qa.skipped_pct ?? 0}%)`
                        : `${qa.skipped_pct ?? 0}%`}
                    </td>
                    <td className="p-3 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {qa.avg_time_secs ?? 0}s
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Candidate-Wise Results Table */}
      <div className="bg-white dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-500" />
              <span>Candidate-Wise Results ({candidateResults.length})</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {role === 'expert'
                ? 'Individual attempt outcomes with candidate PII masked per Expert data-isolation policy.'
                : 'Individual participant scores, correctness breakdown, and completion timings.'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1528] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="p-3 w-10">#</th>
                <th className="p-3">Candidate</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-center">Score</th>
                <th className="p-3 text-center">Correct / Wrong / Unans</th>
                <th className="p-3 text-center">Accuracy</th>
                <th className="p-3 text-right">Time Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {candidateResults.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No candidate attempts recorded for this {isQuiz ? 'quiz' : 'mock'} session yet.
                  </td>
                </tr>
              ) : (
                candidateResults.map((cand, idx) => (
                  <tr
                    key={cand.sessionId || idx}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#101A31]/70 transition"
                  >
                    <td className="p-3 font-mono text-slate-400 tabular-nums">{idx + 1}</td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {cand.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        #{cand.studentCode}
                        {cand.email ? ` • ${cand.email}` : ''}
                      </div>
                    </td>
                    <td className="p-3 text-center">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {String(cand.status || '').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="p-3 text-center font-semibold text-slate-900 dark:text-white tabular-nums">
                      {cand.score !== null && cand.score !== undefined
                        ? `${cand.score}${cand.maxMarks ? ` / ${cand.maxMarks}` : ''}`
                        : '—'}
                    </td>
                    <td className="p-3 text-center font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      {cand.correctAnswers !== null
                        ? `${cand.correctAnswers} / ${cand.incorrectAnswers ?? 0} / ${cand.unansweredQuestions ?? 0}`
                        : '—'}
                    </td>
                    <td className="p-3 text-center font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {cand.accuracy !== null && cand.accuracy !== undefined
                        ? `${cand.accuracy}%`
                        : '—'}
                    </td>
                    <td className="p-3 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatDurationSecs(cand.timeSpentSeconds)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

