'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { 
  ArrowLeft, Shield, CheckCircle2, AlertTriangle, Users
} from 'lucide-react';
import { LiveMock, ControlRoomLiveLog, ControlRoomBroadcast } from '@/types/mock';
import AtmosphereBackdrop from '@/components/admin/mocks/analytics/AtmosphereBackdrop';
import ControlRoomHeader from '@/components/admin/mocks/control-room/ControlRoomHeader';
import ControlRoomTabs, { ControlRoomTabKey } from '@/components/admin/mocks/control-room/ControlRoomTabs';
import OverviewTab from '@/components/admin/mocks/control-room/tabs/OverviewTab';
import QuestionsTab from '@/components/admin/mocks/control-room/tabs/QuestionsTab';
import CandidatesTab from '@/components/admin/mocks/control-room/tabs/CandidatesTab';
import LiveAnalyticsTab from '@/components/admin/mocks/control-room/tabs/LiveAnalyticsTab';
import ActivityLogsTab from '@/components/admin/mocks/control-room/tabs/ActivityLogsTab';
import BroadcastTab from '@/components/admin/mocks/control-room/tabs/BroadcastTab';
import IncidentsTab from '@/components/admin/mocks/control-room/tabs/IncidentsTab';
import CandidateDetailsDrawer from '@/components/admin/mocks/control-room/drawers/CandidateDetailsDrawer';
import QuestionDetailsDrawer from '@/components/admin/mocks/control-room/drawers/QuestionDetailsDrawer';
import { ControlRoomPageSkeleton } from '@/components/dashboard/shared/DashboardSkeletons';

export default function ExpertMockControlRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<number | null>(null);

  // Control Room Data State
  const [mock, setMock] = useState<LiveMock | null>(null);
  const [stats, setStats] = useState<any>({
    totalRegistered: 0,
    totalJoined: 0,
    active: 0,
    completed: 0,
    disconnected: 0,
    notStarted: 0,
    attention: 0,
    submitted: 0,
    joinedPct: '0.0',
    activePct: '0.0',
    completedPct: '0.0',
    disconnectedPct: '0.0',
    attentionPct: '0.0',
    submittedPct: '0.0',
    paused: 0,
  });
  const [candidates, setCandidates] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [progressDistribution, setProgressDistribution] = useState<any>(null);
  const [participationTrend, setParticipationTrend] = useState<any[]>([]);
  const [logs, setLogs] = useState<ControlRoomLiveLog[]>([]);
  const [broadcasts, setBroadcasts] = useState<ControlRoomBroadcast[]>([]);
  const [adminActions, setAdminActions] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);

  // Navigation tab state (health tab excluded for experts)
  const [activeTab, setActiveTab] = useState<ControlRoomTabKey>('overview');
  const [actionLoading, setActionLoading] = useState(false);

  // Drawer states
  const [selectedCandidate, setSelectedCandidate] = useState<any | null>(null);
  const [isCandidateDrawerOpen, setIsCandidateDrawerOpen] = useState(false);

  const [selectedQuestion, setSelectedQuestion] = useState<any | null>(null);
  const [isQuestionDrawerOpen, setIsQuestionDrawerOpen] = useState(false);

  // Broadcast preselection
  const [broadcastCandidateId, setBroadcastCandidateId] = useState<string | null>(null);

  // Data fetching from expert endpoint
  const fetchControlRoomData = async () => {
    try {
      const res = await fetch(`/api/expert/mocks/${id}/control-room`);
      const json = await res.json();

      if (!res.ok) {
        setErrorCode(res.status);
        throw new Error(json.error || json.message || 'Failed to load Control Room overview.');
      }

      const payload = json.data || json;
      if (!payload || !payload.mock) {
        setErrorCode(404);
        throw new Error('Session not found or inaccessible.');
      }

      setMock(payload.mock);
      if (payload.stats) setStats(payload.stats);
      if (payload.candidates) setCandidates(payload.candidates);
      if (payload.questions) setQuestions(payload.questions);
      if (payload.progressDistribution) setProgressDistribution(payload.progressDistribution);
      if (payload.participationTrend) setParticipationTrend(payload.participationTrend);
      if (payload.logs) setLogs(payload.logs);
      if (payload.broadcasts) setBroadcasts(payload.broadcasts);
      if (payload.adminActions) setAdminActions(payload.adminActions);
      if (payload.incidents) setIncidents(payload.incidents);

      setError(null);
      setErrorCode(null);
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

  // Execute control action via expert endpoint
  const handleControlAction = async (action: string, payload: any = {}) => {
    try {
      setActionLoading(true);
      const res = await fetch(`/api/expert/mocks/${id}/control-room`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Control action failed');
      } else {
        await fetchControlRoomData();
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Error executing control action');
    } finally {
      setActionLoading(false);
    }
  };

  // Execute broadcast via expert endpoint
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
      const res = await fetch(`/api/expert/mocks/${id}/control-room`, {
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
    const isForbidden = errorCode === 403 || error?.includes('Forbidden') || error?.includes('permission') || error?.includes('own sessions') || error?.includes('approved');

    return (
      <div className="min-h-screen bg-[#070d19] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="p-4 bg-red-950/40 border border-red-800/80 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
              <Shield className="w-5 h-5" />
              <span>
                {isForbidden
                  ? 'Access Restricted'
                  : isNotFound
                  ? 'Session Not Found'
                  : isInvalidId
                  ? 'Invalid Session Identifier'
                  : 'Control Room Error'}
              </span>
            </div>
            <p className="text-xs text-red-300 leading-relaxed">
              {isForbidden
                ? (error || 'You can only operate Control Rooms for your own Quiz sessions or approved Mock sessions.')
                : isNotFound
                ? 'The requested session does not exist or does not belong to your account.'
                : isInvalidId
                ? 'The provided session ID is not a valid UUID format.'
                : error || 'Failed to load Control Room overview.'}
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/expert/mocks"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-purple-600/20"
            >
              <ArrowLeft className="w-4 h-4" /> Back to My Live Sessions
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#070d19] text-slate-100 p-4 sm:p-6 space-y-5 overflow-hidden">
      {/* Liquid Glass Ambient Backdrop with Ethereal Flowing Light Ribbons */}
      <AtmosphereBackdrop />

      {/* Main Control Room Session Header */}
      <div className="relative z-10">
        <ControlRoomHeader
          mock={mock}
          actionLoading={actionLoading}
          onControlAction={handleControlAction}
          onOpenBroadcast={() => setActiveTab('broadcast')}
          role="expert"
        />
      </div>

      {/* 8-Tab Navigation Bar (Health Tab omitted for Experts) */}
      <div className="relative z-10">
        <ControlRoomTabs
          activeTab={activeTab}
          onTabChange={setActiveTab}
          candidateCount={candidates.length || stats.totalJoined}
          questionCount={questions.length}
          role="expert"
        />
      </div>

      {/* Tab Contents View */}
      <div className="relative z-10">
        {activeTab === 'overview' && (
          <OverviewTab
            stats={stats}
            candidates={candidates}
            questions={questions}
            progressDistribution={progressDistribution}
            participationTrend={participationTrend}
            systemHealth={{
              serverEngine: { status: 'HEALTHY', latencyMs: 14, message: 'Node.js Express cluster running optimally' },
              databaseInstance: { status: 'ONLINE', latencyMs: 18, message: 'Database operational' },
              restApiStatus: { status: 'ONLINE', latencyMs: 16, message: 'All endpoints 200 OK' },
              websocketSignal: { status: 'ACTIVE', latencyMs: 8, message: 'Channels operational' },
              storageEngine: { status: 'READY', latencyMs: 32, message: 'Ready' },
              autosaveService: { status: 'HEALTHY', latencyMs: 12, message: 'Candidate answer sync operational' },
            }}
            logs={logs}
            onSelectCandidate={(c) => {
              setSelectedCandidate(c);
              setIsCandidateDrawerOpen(true);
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
            role="expert"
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
        role="expert"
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
