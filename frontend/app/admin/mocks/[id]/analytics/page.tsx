'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { 
  BarChart3, Users, CheckCircle2, Trophy, Clock, ArrowLeft, 
  HelpCircle, Target, Percent, Award, AlertCircle
} from 'lucide-react';
import { LiveMock, MockQuestionAnalytics } from '@/types/mock';

export default function LiveMockAnalyticsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mock, setMock] = useState<LiveMock | null>(null);
  const [summary, setSummary] = useState<any>(null);
  const [questionAnalytics, setQuestionAnalytics] = useState<MockQuestionAnalytics[]>([]);

  useEffect(() => {
    async function fetchAnalytics() {
      try {
        const res = await fetch(`/api/admin/mocks/${id}/analytics`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to fetch analytics.');

        setMock(data.mock);
        setSummary(data.summary);
        setQuestionAnalytics(data.questionAnalytics || []);
      } catch (err: any) {
        setError(err.message || 'Error fetching analytics');
      } finally {
        setLoading(false);
      }
    }
    fetchAnalytics();
  }, [id]);

  if (loading) {
    return <div className="p-12 text-center text-xs text-slate-400">Loading Live Mock Analytics...</div>;
  }

  if (error || !mock) {
    return (
      <div className="p-6 max-w-xl mx-auto space-y-4">
        <div className="p-6 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-2xl space-y-2">
          <div className="flex items-center gap-2 text-red-600 font-bold text-sm">
            <AlertCircle className="w-5 h-5" />
            <span>Analytics Unavailable</span>
          </div>
          <p className="text-xs text-red-600">{error || 'Mock session not found.'}</p>
        </div>
        <Link href="/admin/mocks" className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600">
          <ArrowLeft className="w-4 h-4" /> Back to Live Mocks Directory
        </Link>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/mocks"
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-lg">
                <BarChart3 className="w-5 h-5" />
              </span>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">Live Mock Analytics & Reports</h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 pl-11">
              Performance analysis, pass rates, score distributions, and question item response stats for <strong>{mock.title}</strong> (#{mock.mock_code})
            </p>
          </div>
        </div>
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-blue-500" /> Candidates
          </span>
          <span className="text-xl font-black text-slate-900 dark:text-white block">{summary?.totalParticipants || 0}</span>
          <span className="text-[10px] text-slate-500">{summary?.completedParticipants || 0} Completed</span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-500" /> Highest Score
          </span>
          <span className="text-xl font-black text-amber-600 dark:text-amber-400 block">{summary?.highestScore || 0}</span>
          <span className="text-[10px] text-slate-500">Out of {mock.total_marks || 100}</span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Target className="w-3.5 h-3.5 text-indigo-500" /> Average Score
          </span>
          <span className="text-xl font-black text-indigo-600 dark:text-indigo-400 block">{summary?.avgScore || 0}</span>
          <span className="text-[10px] text-slate-500">Mean candidate score</span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Percent className="w-3.5 h-3.5 text-emerald-500" /> Accuracy Rate
          </span>
          <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 block">{summary?.avgAccuracy || 0}%</span>
          <span className="text-[10px] text-slate-500">Average correctness</span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Award className="w-3.5 h-3.5 text-purple-500" /> Pass Rate
          </span>
          <span className="text-xl font-black text-purple-600 dark:text-purple-400 block">{summary?.passPercentage || 0}%</span>
          <span className="text-[10px] text-slate-500">Passing cut-off {mock.passing_percentage || 33}%</span>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-sky-500" /> Avg Time Spent
          </span>
          <span className="text-xl font-black text-sky-600 dark:text-sky-400 block">
            {summary?.avgTimeSpentSecs ? `${Math.round(summary.avgTimeSpentSecs / 60)}m` : '0m'}
          </span>
          <span className="text-[10px] text-slate-500">Per candidate</span>
        </div>
      </div>

      {/* Question Item Response Analytics Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-blue-500" /> Question-Wise Item Response Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Difficulty breakdown, average time spent, and response distribution per question item.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-slate-400 font-bold uppercase tracking-wider">
                <th className="p-3">#</th>
                <th className="p-3">Question Statement</th>
                <th className="p-3 text-center">Attempts</th>
                <th className="p-3 text-center">Correct %</th>
                <th className="p-3 text-center">Wrong %</th>
                <th className="p-3 text-center">Skipped %</th>
                <th className="p-3 text-right">Avg Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {questionAnalytics.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No item response data recorded yet. Analytics will populate as candidates attempt questions.
                  </td>
                </tr>
              ) : (
                questionAnalytics.map((qa, idx) => (
                  <tr key={qa.id || idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                    <td className="p-3 font-bold text-blue-600 dark:text-blue-400">{idx + 1}</td>
                    <td className="p-3 max-w-xs truncate font-medium text-slate-900 dark:text-white">
                      {qa.question?.statement || `Question Item #${qa.question_id}`}
                    </td>
                    <td className="p-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                      {qa.attempt_count || 0}
                    </td>
                    <td className="p-3 text-center font-bold text-emerald-600 dark:text-emerald-400">
                      {qa.correct_pct || 0}%
                    </td>
                    <td className="p-3 text-center font-bold text-red-600 dark:text-red-400">
                      {qa.wrong_pct || 0}%
                    </td>
                    <td className="p-3 text-center font-medium text-slate-400">
                      {qa.skipped_pct || 0}%
                    </td>
                    <td className="p-3 text-right font-mono text-slate-600 dark:text-slate-400">
                      {qa.avg_time_secs || 0}s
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
