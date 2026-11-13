'use client';

import React, { useState, useEffect, use, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Shield, CheckCircle2, AlertTriangle, X, RefreshCw,
} from 'lucide-react';
import {
  LiveMock,
  ControlRoomLiveLog,
  ControlRoomBroadcast,
  ControlRoomStats,
  ControlRoomCandidate,
  ControlRoomTrendPoint,
  ControlRoomProgressDistribution,
  ControlRoomSystemHealth,
} from '@/types/mock';
import ControlRoomHeader from '@/components/admin/mocks/control-room/ControlRoomHeader';
import ControlRoomTabs, { ControlRoomTabKey } from '@/components/admin/mocks/control-room/ControlRoomTabs';
import { ControlRoomPageSkeleton } from '@/components/dashboard/shared/DashboardSkeletons';
import OverviewTab from '@/components/admin/mocks/control-room/tabs/OverviewTab';
import QuestionsTab from '@/components/admin/mocks/control-room/tabs/QuestionsTab';
import CandidatesTab from '@/components/admin/mocks/control-room/tabs/CandidatesTab';
import LiveAnalyticsTab from '@/components/admin/mocks/control-room/tabs/LiveAnalyticsTab';
import ActivityLogsTab from '@/components/admin/mocks/control-room/tabs/ActivityLogsTab';
import BroadcastTab from '@/components/admin/mocks/control-room/tabs/BroadcastTab';
import SystemHealthTab from '@/components/admin/mocks/control-room/tabs/SystemHealthTab';
import IncidentsTab from '@/components/admin/mocks/control-room/tabs/IncidentsTab';
import CandidateDetailsDrawer from '@/components/admin/mocks/control-room/drawers/CandidateDetailsDrawer';
import QuestionDetailsDrawer from '@/components/admin/mocks/control-room/drawers/QuestionDetailsDrawer';

export default function MockControlRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<number | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Control Room Data State
  const [mock, setMock] = useState<LiveMock | null>(null);
  const [stats, setStats] = useState<ControlRoomStats | null>(null);
  const [candidates, setCandidates] = useState<ControlRoomCandidate[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [progressDistribution, setProgressDistribution] = useState<ControlRoomProgressDistribution | null>(null);
  const [participationTrend, setParticipationTrend] = useState<ControlRoomTrendPoint[]>([]);
  const [systemHealth, setSystemHealth] = useState<ControlRoomSystemHealth | null>(null);
  const [logs, setLogs] = useState<ControlRoomLiveLog[]>([]);
  const [broadcasts, setBroadcasts] = useState<ControlRoomBroadcast[]>([]);
  const [adminActions, setAdminActions] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<ControlRoomTabKey>('overview');
  const [actionLoading, setActionLoading] = useState(false);

  // Drawer states
  const [selectedCandidate, setSelectedCandidate] = useState<any | null>(null);
  const [isCandidateDrawerOpen, setIsCandidateDrawerOpen] = useState(false);

  const [selectedQuestion, setSelectedQuestion] = useState<any | null>(null);
  const [isQuestionDrawerOpen, setIsQuestionDrawerOpen] = useState(false);

  // Broadcast preselection
  const [broadcastCandidateId, setBroadcastCandidateId] = useState<string | null>(null);

  const hasLoadedRef = useRef(false);
  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  // Data fetching
  const fetchControlRoomData = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(`/api/admin/mocks/${id}/control-room`, {
        signal: controller.signal,
        cache: 'no-store',
      });
      const json = await res.json();
      if (seq !== requestSeqRef.current) return;

      if (!res.ok) {
        setErrorCode(res.status);
        throw new Error(json.error || json.message || 'Failed to load Control Room overview.');
      }

      const payload = json.data || json;
      if (!payload || !payload.mock) {
        setErrorCode(404);
        throw new Error('Mock session not found.');
      }

      setMock(payload.mock);
      if ('stats' in payload) setStats(payload.stats ?? null);
      if (Array.isArray(payload.candidates)) setCandidates(payload.candidates);
      if (Array.isArray(payload.questions)) setQuestions(payload.questions);
      if ('progressDistribution' in payload) setProgressDistribution(payload.progressDistribution ?? null);
      if (Array.isArray(payload.participationTrend)) setParticipationTrend(payload.participationTrend);
      if ('systemHealth' in payload) setSystemHealth(payload.systemHealth ?? null);
      if (Array.isArray(payload.logs)) setLogs(payload.logs);
      if (Array.isArray(payload.broadcasts)) setBroadcasts(payload.broadcasts);
      if (Array.isArray(payload.adminActions)) setAdminActions(payload.adminActions);
      if (Array.isArray(payload.incidents)) setIncidents(payload.incidents);

      hasLoadedRef.current = true;
      setError(null);
      setRefreshError(null);
      setErrorCode(null);
    } catch (err: any) {
      if (err?.name === 'AbortError' || seq !== requestSeqRef.current) return;
      const msg = err?.message || 'Error loading Control Room';
      if (hasLoadedRef.current) {
        setRefreshError(msg);
      } else {
        setError(msg);
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    hasLoadedRef.current = false;
    setLoading(true);
    fetchControlRoomData();
    const interval = setInterval(() => {
      if (hasLoadedRef.current) {
        fetchControlRoomData();
      }
    }, 4000);
    return () => {
      clearInterval(interval);
      abortRef.current?.abort();
    };
  }, [fetchControlRoomData]);

  // Auto-clear action feedback banner
  useEffect(() => {
    if (!actionFeedback) return;
    const t = setTimeout(() => setActionFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [actionFeedback]);

  // Execute control action
  const handleControlAction = async (action: string, payload: any = {}) => {
    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/mocks/${id}/control-room`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionFeedback({
          type: 'error',
          message: data.error || data.message || 'Control action failed',
        });
      } else {
        setActionFeedback({
          type: 'success',
          message: data.message || `Action "${action.replace(/_/g, ' ')}" executed successfully.`,
        });
        await fetchControlRoomData();
      }
    } catch (err: any) {
      console.error(err);
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Error executing control action',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Execute broadcast
  const handleSendBroadcast = async (broadcastPayload: {
    title: string;
    message: string;
    type: 'text' | 'warning' | 'reminder' | 'emergency';
    target_type: 'all' | 'individual' | 'group';
    target_user_id?: string;
    priority?: 'normal' | 'important' | 'urgent';
  }) => {
    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/mocks/${id}/control-room`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isBroadcast: true,
          broadcast: {
            title: broadcastPayload.title,
            message: broadcastPayload.message,
            type: broadcastPayload.type,
            target_type: broadcastPayload.target_type === 'individual' ? 'candidate' : broadcastPayload.target_type,
            target_value: broadcastPayload.target_user_id || null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to dispatch broadcast');
      }
      await fetchControlRoomData();
    } finally {
      setActionLoading(false);
    }
  };

  // Loading state with authentic Liquid Glass skeleton
  if (loading) {
    return <ControlRoomPageSkeleton />;
  }

  // Error state
  if (error || !mock) {
    const isNotFound = errorCode === 404 || error?.includes('not found') || error?.includes('Session not found');
    const isInvalidId = errorCode === 400 || error?.includes('Invalid') || error?.includes('UUID');
    const isForbidden = errorCode === 403 || error?.includes('Forbidden') || error?.includes('permission');

    return (
      <div className="flex-1 bg-[#060B18] flex items-center justify-center p-6 rounded-xl">
        <div className="max-w-md w-full bg-[#0B1222] border border-[#1E293B] rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="p-4 bg-red-950/40 border border-red-800/80 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
              <Shield className="w-5 h-5" />
              <span>
                {isNotFound
                  ? 'Session Not Found'
                  : isInvalidId
                  ? 'Invalid Session Identifier'
                  : isForbidden
                  ? 'Access Denied'
                  : 'Control Room Error'}
              </span>
            </div>
            <p className="text-xs text-red-300 leading-relaxed">
              {isNotFound
                ? 'The requested Mock or Quiz session does not exist in platform records. Verify the session ID and try again.'
                : isInvalidId
                ? 'The provided session ID is not a valid UUID format.'
                : isForbidden
                ? 'You do not have administrative authorization to view or host this Control Room.'
                : error || 'Failed to load Control Room overview.'}
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/admin/mocks"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-blue-600/20"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Live Sessions Directory
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col bg-[#060B18] text-slate-100 px-3 sm:px-4 lg:px-5 py-3.5 space-y-3.5">
      {/* Main Control Room Session Header */}
      <ControlRoomHeader
        mock={mock}
        actionLoading={actionLoading}
        onControlAction={handleControlAction}
        onOpenBroadcast={() => setActiveTab('broadcast')}
        role="admin"
      />

      {/* Action Feedback & Background Refresh Error Banners */}
      {actionFeedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="truncate">{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-slate-400 hover:text-white transition shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {refreshError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              Live polling interrupted ({refreshError}). Showing last confirmed snapshot.
            </span>
          </div>
          <button
            type="button"
            onClick={fetchControlRoomData}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-semibold shrink-0 transition"
          >
            <RefreshCw className="w-3 h-3" /> Retry
          </button>
        </div>
      )}

      {/* 8-Tab Navigation Bar */}
      <ControlRoomTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        candidateCount={stats?.totalRegistered ?? stats?.totalJoined ?? candidates.length}
        questionCount={questions.length}
        role="admin"
      />

      {/* Active Tab View Content Container */}
      <div className="flex-1 min-w-0">
        {activeTab === 'overview' && (
          <OverviewTab
            stats={stats}
            candidates={candidates}
            participationTrend={participationTrend}
            progressDistribution={progressDistribution}
            systemHealth={systemHealth}
            logs={logs}
            sessionCode={mock.mock_code}
            sessionType={mock.session_type}
            role="admin"
            loading={loading}
            error={refreshError}
            onRetry={fetchControlRoomData}
            onSelectCandidate={(candidate) => {
              setSelectedCandidate(candidate);
              setIsCandidateDrawerOpen(true);
            }}
            onAction={handleControlAction}
            onSendMessage={(candidateId) => {
              setBroadcastCandidateId(candidateId);
              setActiveTab('broadcast');
            }}
            onNavigateToTab={(tabKey) => setActiveTab(tabKey)}
          />
        )}

        {activeTab === 'questions' && (
          <QuestionsTab
            questions={questions}
            onFlagQuestion={async (questionId, reason) => {
              await handleControlAction('flag_question', {
                question_id: questionId,
                flag_reason: reason,
              });
            }}
          />
        )}

        {activeTab === 'candidates' && (
          <CandidatesTab
            stats={stats}
            candidates={candidates}
            onAction={handleControlAction}
            onSendMessage={(candidateId) => {
              setBroadcastCandidateId(candidateId);
              setActiveTab('broadcast');
            }}
            role="admin"
          />
        )}

        {activeTab === 'analytics' && (
          <LiveAnalyticsTab
            stats={stats}
            candidates={candidates}
            questions={questions}
            participationTrend={participationTrend}
            progressDistribution={progressDistribution}
            onOpenQuestion={(q) => {
              setSelectedQuestion(q);
              setIsQuestionDrawerOpen(true);
            }}
          />
        )}

        {activeTab === 'logs' && (
          <ActivityLogsTab
            logs={logs}
            adminActions={adminActions}
            candidates={candidates}
          />
        )}

        {activeTab === 'broadcast' && (
          <BroadcastTab
            broadcasts={broadcasts}
            candidates={candidates}
            onSendBroadcast={handleSendBroadcast}
            preselectedCandidateId={broadcastCandidateId}
          />
        )}

        {activeTab === 'health' && (
          <SystemHealthTab
            systemHealth={systemHealth}
            stats={stats}
          />
        )}

        {activeTab === 'incidents' && (
          <IncidentsTab
            candidates={candidates}
            onAction={handleControlAction}
            initialIncidents={incidents}
          />
        )}
      </div>

      {/* Global Slide-Over Drawers */}
      <CandidateDetailsDrawer
        candidate={selectedCandidate}
        isOpen={isCandidateDrawerOpen}
        onClose={() => setIsCandidateDrawerOpen(false)}
        onAction={handleControlAction}
        onSendMessage={(cId) => {
          setIsCandidateDrawerOpen(false);
          setBroadcastCandidateId(cId);
          setActiveTab('broadcast');
        }}
        role="admin"
      />

      <QuestionDetailsDrawer
        question={selectedQuestion}
        isOpen={isQuestionDrawerOpen}
        onClose={() => setIsQuestionDrawerOpen(false)}
        onFlagQuestion={async (qId, reason) => {
          await handleControlAction('flag_question', {
            question_id: qId,
            flag_reason: reason,
          });
        }}
      />
    </div>
  );
}
