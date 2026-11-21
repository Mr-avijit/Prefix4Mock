'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CloudCheck,
  Eye,
  Loader2,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { LiveMock } from '@/types/mock';
import BuilderHeaderAndStepper, { BuilderStepId } from './BuilderHeaderAndStepper';
import SessionConfigSidebar from './SessionConfigSidebar';
import QuestionBankPanel, {
  BankFilterState,
  CreateManualQuestionPayload,
} from './QuestionBankPanel';
import SelectedQuestionsPanel from './SelectedQuestionsPanel';
import { StepConfigurePanel, StepSchedulePublishPanel } from './StepPanels';
import SchedulePublishStep from './SchedulePublishStep';
import {
  EditConfigModal,
  QuestionPreviewModal,
  SessionPreviewModal,
} from './PreviewModals';
import {
  BuilderDifficulty,
  BuilderMetadataOptions,
  formatAudienceLabel,
  mapApiQuestionToUniversal,
  mapMockQuestionToUniversal,
  QuestionReservationStatus,
  SessionConfigSummary,
  SessionScheduleConfig,
  SessionType,
  TargetAudience,
  UniversalQuestionItem,
} from './types';

interface UniversalSessionBuilderProps {
  initialSessionType?: SessionType;
  role?: 'admin' | 'expert';
  initialSession?: LiveMock | null;
}

const BANK_PAGE_SIZE = 6;

function formatTimeLabel(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getDefaultDateString(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function buildDefaultConfig(
  mode: SessionType,
  initial?: LiveMock | null
): SessionConfigSummary {
  const sessionType: SessionType =
    initial?.session_type === 'quiz'
      ? 'quiz'
      : initial?.session_type === 'mock'
        ? 'mock'
        : mode;

  const targetRole: TargetAudience =
    initial?.target_role === 'student' || initial?.target_role === 'aspirant'
      ? initial.target_role
      : 'all';

  const diffRaw = String(initial?.difficulty_level || 'Medium');
  const difficulty: BuilderDifficulty =
    diffRaw === 'Easy' || diffRaw === 'Hard' || diffRaw === 'Mixed' ? diffRaw : 'Medium';

  return {
    title: initial?.title || '',
    description: initial?.description || '',
    instructions: initial?.instructions || '',
    sessionType,
    language: initial?.language || 'English',
    languageId: '',
    targetRole,
    targetAudienceLabel: formatAudienceLabel(targetRole),
    subjectId: initial?.subject_id || '',
    subject: initial?.subject_info?.name || 'All Subjects',
    classId: initial?.class_id || '',
    classLevel: initial?.class_info?.name || 'All Classes',
    examId: initial?.exam_id || '',
    examCategoryId: initial?.exam_category_id || '',
    examCategory: initial?.category_info?.name || 'General',
    difficulty,
    marksPerQuestion: String((initial as any)?.marks_per_question ?? 1),
    negativeMarks: String(initial?.negative_marks ?? 0.25),
    durationMins: Number(initial?.est_duration_mins || (sessionType === 'quiz' ? 20 : 60)),
    passingPercentage: Number(initial?.passing_percentage ?? 40),
    visibility: initial?.visibility === 'private' ? 'private' : 'public',
    venue: initial?.venue || '',
    profileImageUrl: initial?.profile_image_url || null,
    bannerImageUrl: initial?.banner_image_url || null,
  };
}

function buildDefaultSchedule(initial?: LiveMock | null): SessionScheduleConfig {
  const sched = initial?.schedule;
  const rules = initial?.rules_and_security;
  const reg = initial?.registration;
  const examDateRaw = sched?.exam_date || initial?.scheduled_at;
  let examDate = getDefaultDateString();
  let startTime = '10:00';

  const rawStartTime = sched?.start_time ? String(sched.start_time) : '';
  if (rawStartTime) {
    if (rawStartTime.includes('T')) {
      startTime = rawStartTime.split('T')[1].slice(0, 5);
    } else if (rawStartTime.includes(':')) {
      startTime = rawStartTime.slice(0, 5);
    }
  }

  if (examDateRaw) {
    const parsed = new Date(examDateRaw);
    if (!Number.isNaN(parsed.getTime())) {
      const yyyy = parsed.getFullYear();
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const dd = String(parsed.getDate()).padStart(2, '0');
      examDate = `${yyyy}-${mm}-${dd}`;
      if (!rawStartTime) {
        const hh = String(parsed.getHours()).padStart(2, '0');
        const min = String(parsed.getMinutes()).padStart(2, '0');
        startTime = `${hh}:${min}`;
      }
    }
  }

  return {
    examType: sched?.exam_type === 'instant' ? 'instant' : 'scheduled',
    examDate,
    startTime,
    graceTimeMins: Number(sched?.grace_time_mins ?? 10),
    randomQuestionOrder: Boolean(rules?.random_question_order ?? true),
    randomOptionOrder: Boolean(rules?.random_option_order ?? true),
    calculatorAllowed: Boolean(rules?.calculator_allowed ?? false),
    venue: initial?.venue || '',
    registrationStart: (reg?.reg_open_date || reg?.registration_start)
      ? new Date(reg.reg_open_date || reg.registration_start!).toISOString().slice(0, 16)
      : '',
    registrationEnd: (reg?.reg_close_date || reg?.registration_end)
      ? new Date(reg.reg_close_date || reg.registration_end!).toISOString().slice(0, 16)
      : '',
    maxParticipants: reg?.max_participants ? String(reg.max_participants) : '500',
    resultVisibility: (initial as any)?.result_visibility || 'immediately',
    showExplanation: (initial as any)?.show_explanation ?? true,
    allowReattempt: (initial as any)?.allow_reattempt ?? true,
    sendNotification: (initial as any)?.send_notification ?? false,
    publishingAction: 'direct',
    profileImageUrl: initial?.profile_image_url || null,
    bannerImageUrl: initial?.banner_image_url || null,
  };
}

export default function UniversalSessionBuilder({
  initialSessionType = 'mock',
  role = 'admin',
  initialSession = null,
}: UniversalSessionBuilderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const apiPrefix = role === 'expert' ? '/api/expert/mocks' : '/api/admin/mocks';
  const listRoute = role === 'expert' ? '/expert/mocks' : '/admin/mocks';

  const resolvedInitType: SessionType =
    initialSession?.session_type === 'quiz'
      ? 'quiz'
      : initialSession?.session_type === 'mock'
        ? 'mock'
        : initialSessionType;

  const [sessionId, setSessionId] = useState<string | null>(initialSession?.id || null);
  const [sessionCode, setSessionCode] = useState<string | null>(
    initialSession?.mock_code || null
  );
  const [sessionStatus, setSessionStatus] = useState<string>(
    initialSession?.status || 'draft'
  );
  const [activeStep, setActiveStep] = useState<BuilderStepId>(
    initialSession ? 2 : 1
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [config, setConfig] = useState<SessionConfigSummary>(() =>
    buildDefaultConfig(resolvedInitType, initialSession)
  );
  const [schedule, setSchedule] = useState<SessionScheduleConfig>(() =>
    buildDefaultSchedule(initialSession)
  );

  // Taxonomy Metadata loaded from PostgreSQL
  const [metadata, setMetadata] = useState<BuilderMetadataOptions>({
    subjects: [],
    classes: [],
    exams: [],
    examCategories: [],
    languages: [],
    difficulties: [],
  });

  // Selected / Locked Session Questions
  const [selectedQuestions, setSelectedQuestions] = useState<UniversalQuestionItem[]>(() =>
    Array.isArray(initialSession?.questions)
      ? initialSession.questions.map(mapMockQuestionToUniversal)
      : []
  );

  // Bank Fetching State
  const [filters, setFilters] = useState<BankFilterState>({
    search: '',
    subjectId: '',
    classId: '',
    difficultyId: '',
    languageId: '',
    questionType: '',
    excludeReserved: false,
    onlyMine: false,
    sortBy: 'relevance',
    page: 1,
  });
  const [schemaMigrationPending, setSchemaMigrationPending] = useState(false);
  const selectionSyncSeqRef = useRef(0);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [bankQuestions, setBankQuestions] = useState<UniversalQuestionItem[]>([]);
  const [totalBankCount, setTotalBankCount] = useState(0);
  const [totalBankPages, setTotalBankPages] = useState(1);
  const [loadingBank, setLoadingBank] = useState(true);
  const [bankError, setBankError] = useState<string | null>(null);

  // Mutation & Feedback States
  const [savingDraft, setSavingDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    initialSession?.updated_at ? formatTimeLabel(new Date(initialSession.updated_at)) : null
  );
  const [reservingIds, setReservingIds] = useState<Set<string>>(new Set());
  const [bulkReserving, setBulkReserving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedResult, setPublishedResult] = useState<{
    id: string;
    mock_code?: string;
    status: string;
    quiz_key?: string | null;
  } | null>(null);

  const [conflictError, setConflictError] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Modals
  const [previewQuestion, setPreviewQuestion] = useState<UniversalQuestionItem | null>(null);
  const [editConfigOpen, setEditConfigOpen] = useState(false);
  const [sessionPreviewOpen, setSessionPreviewOpen] = useState(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Hydrate existing ?draftId=... when reloading /create mid-draft
  useEffect(() => {
    if (initialSession?.id) return;
    const urlDraftId = searchParams.get('draftId');
    if (!urlDraftId) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiPrefix}/${encodeURIComponent(urlDraftId)}`);
        const json = await res.json();
        const mock = json?.data?.mock || json?.mock;
        if (!cancelled && res.ok && mock) {
          setSessionId(mock.id);
          setSessionCode(mock.mock_code || null);
          setSessionStatus(mock.status || 'draft');
          setConfig(buildDefaultConfig(mock.session_type === 'quiz' ? 'quiz' : 'mock', mock));
          setSchedule(buildDefaultSchedule(mock));
          if (Array.isArray(mock.questions)) {
            setSelectedQuestions(mock.questions.map(mapMockQuestionToUniversal));
          }
          setLastSavedAt(
            mock.updated_at ? formatTimeLabel(new Date(mock.updated_at)) : formatTimeLabel(new Date())
          );
          setActiveStep(2);
        }
      } catch (err) {
        console.error('[UniversalSessionBuilder] Failed to restore draftId:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiPrefix, initialSession, searchParams]);

  // Heartbeat lease renewal for active draft sessions: renews reservation TTL every 5 minutes while builder is open
  useEffect(() => {
    if (!sessionId || sessionStatus !== 'draft' || schemaMigrationPending) return;

    const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${apiPrefix}/${encodeURIComponent(sessionId)}/questions/heartbeat`, {
          method: 'POST',
        });
        if (res.status === 503) {
          setSchemaMigrationPending(true);
          return;
        }
        if (!res.ok) {
          const json = await res.json().catch(() => null);
          console.warn('[UniversalSessionBuilder] Heartbeat renewal unsuccessful:', json?.error || res.statusText);
        }
      } catch (err) {
        console.warn('[UniversalSessionBuilder] Heartbeat network failure:', err);
      }
    }, HEARTBEAT_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [apiPrefix, sessionId, sessionStatus, schemaMigrationPending]);

  // Fetch Metadata for Dropdowns (works for both Admin & Expert via /api/questions/metadata)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/questions/metadata');
        const json = await res.json();
        const data = json?.data || json || {};
        if (!cancelled && res.ok) {
          setMetadata({
            subjects: Array.isArray(data.subjects) ? data.subjects : [],
            classes: Array.isArray(data.classes) ? data.classes : [],
            exams: Array.isArray(data.exams) ? data.exams : [],
            examCategories: Array.isArray(data.examCategories) ? data.examCategories : [],
            languages: Array.isArray(data.languages) ? data.languages : [],
            difficulties: Array.isArray(data.difficulties) ? data.difficulties : [],
          });
        }
      } catch (err) {
        console.error('[UniversalSessionBuilder] Failed to fetch metadata:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounce search query before querying server
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.search]);

  // Fetch Question Bank from Real PostgreSQL Backend (race-safe with AbortController + seq guard)
  const bankRequestSeqRef = useRef(0);
  const bankAbortRef = useRef<AbortController | null>(null);

  const fetchQuestionBank = useCallback(async () => {
    const reqSeq = ++bankRequestSeqRef.current;
    if (bankAbortRef.current) {
      bankAbortRef.current.abort();
    }
    const controller = new AbortController();
    bankAbortRef.current = controller;

    setLoadingBank(true);
    setBankError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(filters.page));
      params.set('limit', String(BANK_PAGE_SIZE));
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (filters.subjectId) params.set('subject_id', filters.subjectId);
      if (filters.classId) params.set('class_id', filters.classId);
      if (filters.difficultyId) params.set('difficulty_id', filters.difficultyId);
      if (filters.languageId) params.set('language_id', filters.languageId);
      if (filters.questionType) params.set('question_type', filters.questionType);
      if (filters.excludeReserved) params.set('exclude_reserved', 'true');
      if (filters.onlyMine) params.set('mine', 'true');
      if (sessionId) params.set('session_builder_id', sessionId);
      params.set('sort_by', filters.sortBy);

      const res = await fetch(`/api/questions?${params.toString()}`, {
        signal: controller.signal,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to load Question Bank');
      }
      if (!mountedRef.current || reqSeq !== bankRequestSeqRef.current) return;

      const data = json?.data || json || {};
      const list = Array.isArray(data.questions) ? data.questions : [];
      setBankQuestions(list.map(mapApiQuestionToUniversal));
      setTotalBankCount(Number(data.total ?? list.length));
      setTotalBankPages(Math.max(1, Number(data.totalPages ?? 1)));
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      if (mountedRef.current && reqSeq === bankRequestSeqRef.current) {
        setBankError(err.message || 'Unable to load Question Bank');
      }
    } finally {
      if (mountedRef.current && reqSeq === bankRequestSeqRef.current) {
        setLoadingBank(false);
      }
    }
  }, [
    debouncedSearch,
    filters.classId,
    filters.difficultyId,
    filters.excludeReserved,
    filters.onlyMine,
    filters.languageId,
    filters.page,
    filters.questionType,
    filters.sortBy,
    filters.subjectId,
    sessionId,
  ]);

  useEffect(() => {
    fetchQuestionBank();
  }, [fetchQuestionBank]);

  const reloadSessionFromServer = useCallback(
    async (id: string) => {
      const res = await fetch(`${apiPrefix}/${encodeURIComponent(id)}`);
      const json = await res.json();
      const mock = json?.data?.mock || json?.mock;
      if (res.ok && mock && mountedRef.current) {
        setSessionId(mock.id);
        setSessionCode(mock.mock_code || null);
        setSessionStatus(mock.status || 'draft');
        if (Array.isArray(mock.questions)) {
          setSelectedQuestions(mock.questions.map(mapMockQuestionToUniversal));
        }
        setLastSavedAt(formatTimeLabel(new Date()));
      }
      return mock;
    },
    [apiPrefix]
  );

  const selectedQuestionIds = useMemo(
    () => new Set(selectedQuestions.map((q) => q.id)),
    [selectedQuestions]
  );

  const totalSelectedMarks = useMemo(
    () => selectedQuestions.reduce((sum, q) => sum + Number(q.positiveMarks || 0), 0),
    [selectedQuestions]
  );

  const syncUrlDraftId = useCallback(
    (newDraftId: string, mode: SessionType) => {
      if (typeof window === 'undefined') return;
      if (pathname.endsWith('/edit')) return;
      const nextParams = new URLSearchParams(searchParams.toString());
      if (nextParams.get('draftId') === newDraftId) return;
      nextParams.set('type', mode);
      nextParams.set('draftId', newDraftId);
      router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const saveDraftToServer = useCallback(
    async (overrideConfig?: SessionConfigSummary): Promise<string | null> => {
      const activeCfg = overrideConfig || config;
      const effectiveTitle =
        activeCfg.title.trim() ||
        `Untitled ${activeCfg.sessionType === 'quiz' ? 'Quiz' : 'Mock'} Session`;

      if (!activeCfg.title.trim()) {
        setConfig((prev) => ({ ...prev, title: effectiveTitle }));
      }

      setSavingDraft(true);
      setGlobalError(null);
      try {
        const negVal = Number(activeCfg.negativeMarks || 0);
        const isQuizSession = activeCfg.sessionType === 'quiz';
        const res = await fetch(`${apiPrefix}/draft`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: sessionId || undefined,
            session_type: activeCfg.sessionType,
            title: effectiveTitle,
            description: activeCfg.description || '',
            instructions: activeCfg.instructions || '',
            target_role: activeCfg.targetRole,
            class_id: activeCfg.classId || null,
            exam_category_id: activeCfg.examCategoryId || null,
            subject_id: activeCfg.subjectId || null,
            est_duration_mins: Number(activeCfg.durationMins || 60),
            marks_per_question: Number(activeCfg.marksPerQuestion || 1),
            negative_marking: negVal > 0,
            negative_mark_value: negVal,
            difficulty: activeCfg.difficulty,
            difficulty_level: activeCfg.difficulty,
            language: activeCfg.language || config.language || 'Bengali',
            passing_percentage: Number(activeCfg.passingPercentage || 40),
            visibility: activeCfg.visibility,
            venue: schedule.venue || activeCfg.venue || null,
            profile_image_url: schedule.profileImageUrl || activeCfg.profileImageUrl || null,
            banner_image_url: schedule.bannerImageUrl || activeCfg.bannerImageUrl || null,
            rules: {
              random_question_order: schedule.randomQuestionOrder,
              random_option_order: schedule.randomOptionOrder,
              calculator_allowed: schedule.calculatorAllowed,
            },
            schedule: {
              exam_type: schedule.examType,
              exam_date: schedule.examDate,
              start_time: schedule.startTime,
              grace_time_mins: Number(schedule.graceTimeMins || 10),
            },
            registration: isQuizSession
              ? {
                  registration_start: schedule.registrationStart || null,
                  registration_end: schedule.registrationEnd || null,
                  max_participants: schedule.maxParticipants
                    ? parseInt(schedule.maxParticipants, 10)
                    : null,
                }
              : undefined,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || 'Failed to save draft session');
        }
        const savedMock = json?.data?.mock || json?.mock;
        if (!savedMock?.id) {
          throw new Error('Server did not return draft session ID');
        }
        if (mountedRef.current) {
          setSessionId(savedMock.id);
          setSessionCode(savedMock.mock_code || null);
          setSessionStatus(savedMock.status || 'draft');
          setLastSavedAt(formatTimeLabel(new Date()));
          syncUrlDraftId(savedMock.id, activeCfg.sessionType);
        }
        return String(savedMock.id);
      } catch (err: any) {
        if (mountedRef.current) {
          setGlobalError(err.message || 'Unable to save draft');
        }
        return null;
      } finally {
        if (mountedRef.current) {
          setSavingDraft(false);
        }
      }
    },
    [apiPrefix, config, sessionId, syncUrlDraftId, schedule]
  );

  const handleSessionModeChange = (mode: SessionType) => {
    if (sessionId && selectedQuestions.length > 0) {
      setGlobalError(
        'Clear selected questions or discard the current draft before switching between Mock and Quiz.'
      );
      return;
    }
    setConfig((prev) => ({
      ...prev,
      sessionType: mode,
      durationMins:
        prev.durationMins === 60 || prev.durationMins === 20
          ? mode === 'quiz'
            ? 20
            : 60
          : prev.durationMins,
    }));
    setGlobalError(null);
  };

  const handleStepChange = async (nextStep: BuilderStepId) => {
    if (nextStep === activeStep) return;
    if (activeStep === 1 && nextStep > 1 && !sessionId && config.title.trim()) {
      await saveDraftToServer();
    }
    setActiveStep(nextStep);
  };

  const handleRetryReservationCheck = useCallback(async () => {
    if (!sessionId) return;
    try {
      const res = await fetch(
        `${apiPrefix}/${encodeURIComponent(sessionId)}/questions/heartbeat`,
        { method: 'POST' }
      );
      if (res.ok) {
        setSchemaMigrationPending(false);
        setSelectedQuestions((prev) =>
          prev.map((q) => ({ ...q, reservationStatus: 'reserved' }))
        );
      } else if (res.status === 503) {
        setSchemaMigrationPending(true);
      }
    } catch (err) {
      console.warn('[UniversalSessionBuilder] Retry reservation check failed:', err);
    }
  }, [apiPrefix, sessionId]);

  const handleReserveQuestions = async (questionIds: string[]) => {
    if (questionIds.length === 0) return;
    const currentSyncSeq = ++selectionSyncSeqRef.current;
    setConflictError(null);
    setGlobalError(null);

    // Optimistic selection: immediately append to selectedQuestions
    const existingIds = new Set(selectedQuestions.map((q) => q.id));
    const newQuestionsToAppend = questionIds
      .filter((id) => !existingIds.has(id))
      .map((id) => {
        const fromBank = bankQuestions.find((b) => b.id === id);
        if (fromBank) {
          return {
            ...fromBank,
            reservationStatus: (schemaMigrationPending ? 'unreserved' : 'pending') as QuestionReservationStatus,
          };
        }
        return {
          id,
          code: `Q-${id.slice(0, 8)}`,
          statement: 'Selected question...',
          type: 'single_choice',
          difficulty: 'Medium' as const,
          subject: 'General',
          classLevel: 'All Classes',
          language: 'English',
          positiveMarks: 1,
          negativeMarks: 0,
          options: [],
          isReserved: false,
          reservationStatus: (schemaMigrationPending ? 'unreserved' : 'pending') as QuestionReservationStatus,
        };
      });

    if (newQuestionsToAppend.length > 0) {
      setSelectedQuestions((prev) => [...prev, ...newQuestionsToAppend]);
    }

    if (questionIds.length > 1) {
      setBulkReserving(true);
    } else {
      setReservingIds((prev) => {
        const next = new Set(prev);
        next.add(questionIds[0]);
        return next;
      });
    }

    try {
      let targetSessionId = sessionId;
      if (!targetSessionId) {
        targetSessionId = await saveDraftToServer();
        if (!targetSessionId) return;
      }

      const res = await fetch(
        `${apiPrefix}/${encodeURIComponent(targetSessionId)}/questions/reserve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question_ids: questionIds }),
        }
      );
      const json = await res.json().catch(() => ({}));

      // 503 SCHEMA_MIGRATION_REQUIRED Graceful Degradation (only for confirmed schema missing)
      if (json?.code === 'SCHEMA_MIGRATION_REQUIRED') {
        if (!mountedRef.current || currentSyncSeq !== selectionSyncSeqRef.current) return;
        setSchemaMigrationPending(true);
        setSelectedQuestions((prev) =>
          prev.map((q) =>
            questionIds.includes(q.id) ? { ...q, reservationStatus: 'unreserved' } : q
          )
        );
        return;
      }

      // 409 Conflict Handling
      if (res.status === 409) {
        if (!mountedRef.current || currentSyncSeq !== selectionSyncSeqRef.current) return;
        const firstConflict = Array.isArray(json?.conflicts) ? json.conflicts[0] : null;
        const conflictDetail = firstConflict
          ? `Question ${firstConflict.questionCode || firstConflict.questionId} is already locked by "${
              firstConflict.lockedBySessionTitle || firstConflict.lockedBySessionCode || 'another session'
            }".`
          : json?.error || 'One or more questions are already reserved by another session.';
        setConflictError(conflictDetail);
        // Remove the conflicted question(s) from optimistic selection
        setSelectedQuestions((prev) => prev.filter((q) => !questionIds.includes(q.id)));
        await fetchQuestionBank();
        return;
      }

      if (!res.ok) {
        throw new Error(json?.error || 'Failed to reserve questions');
      }

      if (!mountedRef.current || currentSyncSeq !== selectionSyncSeqRef.current) return;

      // Successful reservation
      setSchemaMigrationPending(false);
      setSelectedQuestions((prev) =>
        prev.map((q) =>
          questionIds.includes(q.id) ? { ...q, reservationStatus: 'reserved' } : q
        )
      );
      await fetchQuestionBank();
    } catch (err: any) {
      if (mountedRef.current && currentSyncSeq === selectionSyncSeqRef.current) {
        setGlobalError(err.message || 'Unable to reserve question');
      }
    } finally {
      if (mountedRef.current) {
        setBulkReserving(false);
        setReservingIds((prev) => {
          const next = new Set(prev);
          questionIds.forEach((id) => next.delete(id));
          return next;
        });
      }
    }
  };

  const handleRemoveQuestion = async (questionId: string) => {
    const currentSyncSeq = ++selectionSyncSeqRef.current;
    // Optimistic immediate removal from UI
    setSelectedQuestions((prev) => prev.filter((q) => q.id !== questionId));
    setConflictError(null);
    setGlobalError(null);

    if (!sessionId) {
      return;
    }

    setRemovingId(questionId);
    try {
      const res = await fetch(
        `${apiPrefix}/${encodeURIComponent(sessionId)}/questions/${encodeURIComponent(questionId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 503 && res.status !== 404) {
        throw new Error(json?.error || 'Failed to unlock and remove question');
      }
      if (!mountedRef.current || currentSyncSeq !== selectionSyncSeqRef.current) return;
      await fetchQuestionBank();
    } catch (err: any) {
      if (mountedRef.current && currentSyncSeq === selectionSyncSeqRef.current) {
        setGlobalError(err.message || 'Unable to remove question');
      }
    } finally {
      if (mountedRef.current) {
        setRemovingId(null);
      }
    }
  };

  const handleMoveQuestion = async (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= selectedQuestions.length) return;

    const prevList = [...selectedQuestions];
    const nextList = [...selectedQuestions];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIdx, 0, moved);
    setSelectedQuestions(nextList);

    if (!sessionId) return;

    setReordering(true);
    setGlobalError(null);
    try {
      const res = await fetch(
        `${apiPrefix}/${encodeURIComponent(sessionId)}/questions/reorder`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ordered_question_ids: nextList.map((q) => q.id),
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to reorder questions');
      }
      setLastSavedAt(formatTimeLabel(new Date()));
    } catch (err: any) {
      setSelectedQuestions(prevList);
      setGlobalError(err.message || 'Failed to save new question order');
    } finally {
      setReordering(false);
    }
  };

  const handleCreateQuestion = async (
    payload: CreateManualQuestionPayload
  ): Promise<boolean> => {
    setGlobalError(null);
    setConflictError(null);
    try {
      const res = await fetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          session_type: config.sessionType,
          audience: config.targetRole === 'aspirant' ? 'aspirant' : 'student',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to create question');
      }

      const createdQ = json?.data?.question || json?.data;
      const createdQuestionId: string | undefined =
        createdQ?.id || json?.data?.questionId || json?.questionId;
      if (!createdQuestionId) {
        throw new Error('Created question ID was not returned');
      }

      if (createdQ?.statement) {
        const mapped = mapApiQuestionToUniversal(createdQ);
        setSelectedQuestions((prev) => [
          ...prev.filter((q) => q.id !== mapped.id),
          {
            ...mapped,
            reservationStatus: (schemaMigrationPending ? 'unreserved' : 'pending') as QuestionReservationStatus,
          },
        ]);
      }

      await handleReserveQuestions([createdQuestionId]);
      return true;
    } catch (err: any) {
      setGlobalError(err.message || 'Unable to create and attach question');
      return false;
    }
  };

  const handleDiscardDraft = async () => {
    if (!sessionId) {
      router.push(listRoute);
      return;
    }
    setDiscarding(true);
    setGlobalError(null);
    try {
      const res = await fetch(
        `${apiPrefix}/${encodeURIComponent(sessionId)}/discard`,
        { method: 'POST' }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to discard draft session');
      }
      router.push(listRoute);
    } catch (err: any) {
      setGlobalError(err.message || 'Unable to discard draft');
    } finally {
      setDiscarding(false);
      setConfirmDiscard(false);
    }
  };

  const handlePublishSession = async () => {
    const isQuiz = config.sessionType === 'quiz';
    if (schedule.publishingAction === 'draft') {
      const savedId = await saveDraftToServer();
      if (savedId) {
        router.push(listRoute);
      }
      return;
    }

    const minReq = isQuiz ? 3 : 10;
    if (selectedQuestions.length < minReq) {
      setGlobalError(
        `${isQuiz ? 'Quiz' : 'Mock'} sessions require at least ${minReq} locked questions before publishing.`
      );
      return;
    }

    if (isQuiz && !schedule.venue?.trim()) {
      setGlobalError('Quiz Location (Venue) is required before publishing a Quiz Session.');
      return;
    }

    setPublishing(true);
    setGlobalError(null);
    setConflictError(null);
    try {
      let targetId = sessionId;
      if (!targetId) {
        targetId = await saveDraftToServer();
        if (!targetId) return;
      }

      const negVal = Number(config.negativeMarks || 0);
      const isExpertMock = role === 'expert' && !isQuiz;
      const targetStatus = isExpertMock
        ? undefined
        : schedule.examType === 'instant'
          ? 'live'
          : 'scheduled';

      const putBody: Record<string, any> = {
        title: config.title.trim() || `Untitled ${isQuiz ? 'Quiz' : 'Mock'} Session`,
        description: config.description || '',
        instructions: config.instructions || '',
        target_role: config.targetRole,
        class_id: config.classId || null,
        exam_category_id: config.examCategoryId || null,
        subject_id: config.subjectId || null,
        est_duration_mins: Number(config.durationMins || 60),
        marks_per_question: Number(config.marksPerQuestion || 1),
        negative_marking: negVal > 0,
        negative_mark_value: negVal,
        difficulty: config.difficulty,
        difficulty_level: config.difficulty,
        language: config.language || 'Bengali',
        passing_percentage: Number(config.passingPercentage || 40),
        visibility: config.visibility,
        venue: schedule.venue || config.venue || null,
        profile_image_url: schedule.profileImageUrl || config.profileImageUrl || null,
        banner_image_url: schedule.bannerImageUrl || config.bannerImageUrl || null,
        total_marks: totalSelectedMarks,
        question_ids: selectedQuestions.map((q) => q.id),
        schedule: {
          exam_type: schedule.examType,
          exam_date: schedule.examDate,
          start_time: schedule.startTime,
          grace_time_mins: Number(schedule.graceTimeMins || 0),
        },
        rules: {
          random_question_order: schedule.randomQuestionOrder,
          random_option_order: schedule.randomOptionOrder,
          calculator_allowed: schedule.calculatorAllowed,
        },
        registration: isQuiz
          ? {
              registration_start: schedule.registrationStart || null,
              registration_end: schedule.registrationEnd || null,
              max_participants: schedule.maxParticipants
                ? parseInt(schedule.maxParticipants, 10)
                : null,
            }
          : undefined,
      };

      if (targetStatus) {
        putBody.status = targetStatus;
      }

      const putRes = await fetch(`${apiPrefix}/${encodeURIComponent(targetId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(putBody),
      });
      const putJson = await putRes.json();

      if (putRes.status === 409) {
        const firstConflict = Array.isArray(putJson?.conflicts) ? putJson.conflicts[0] : null;
        setConflictError(
          firstConflict
            ? `Question ${firstConflict.questionCode || firstConflict.questionId} is reserved by another session.`
            : putJson?.error || 'Question conflict detected while publishing.'
        );
        return;
      }
      if (!putRes.ok) {
        throw new Error(putJson?.error || 'Failed to update session details');
      }

      if (isExpertMock) {
        const submitRes = await fetch(
          `/api/expert/mocks/${encodeURIComponent(targetId)}/submit`,
          { method: 'POST' }
        );
        const submitJson = await submitRes.json();
        if (!submitRes.ok) {
          throw new Error(submitJson?.error || 'Failed to submit mock for Admin review');
        }
        const nextStatus =
          submitJson?.data?.newStatus || submitJson?.newStatus || 'pending_review';
        setSessionStatus(nextStatus);
        setPublishedResult({
          id: targetId,
          mock_code: sessionCode || putJson?.data?.mock?.mock_code || undefined,
          status: nextStatus,
        });
      } else {
        const updatedMock = putJson?.data?.mock || putJson?.mock || {};
        setSessionStatus(updatedMock.status || targetStatus || 'scheduled');
        setSessionCode(updatedMock.mock_code || sessionCode);
        setPublishedResult({
          id: targetId,
          mock_code: updatedMock.mock_code || sessionCode || undefined,
          status: updatedMock.status || targetStatus || 'scheduled',
          quiz_key: updatedMock.quiz_key || null,
        });
      }
    } catch (err: any) {
      setGlobalError(err.message || 'Unable to publish session');
    } finally {
      setPublishing(false);
    }
  };

  const isQuiz = config.sessionType === 'quiz';
  const sessionStatusLabel = sessionStatus
    ? sessionStatus === 'pending_review'
      ? 'Under Review'
      : sessionStatus.charAt(0).toUpperCase() + sessionStatus.slice(1)
    : null;

  return (
    <div
      data-testid="universal-session-builder"
      className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 py-4 space-y-3.5"
    >
      <div className="rounded-xl border border-slate-200 dark:border-[#18233C] bg-white/95 dark:bg-[#070C1A] shadow-sm overflow-hidden">
        <BuilderHeaderAndStepper
          sessionMode={config.sessionType}
          onSessionModeChange={handleSessionModeChange}
          activeStep={activeStep}
          onStepChange={handleStepChange}
          role={role}
          sessionStatusLabel={sessionStatusLabel}
          typeLocked={Boolean(sessionId)}
        />

        {/* Global Error / Conflict Feedback */}
        {globalError && (
          <div
            role="alert"
            className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              <span className="truncate">{globalError}</span>
            </div>
            <button
              type="button"
              onClick={() => setGlobalError(null)}
              className="p-1 rounded hover:bg-rose-500/15 cursor-pointer shrink-0"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Step 2 Schema Migration Pending Notice */}
        {activeStep === 2 && schemaMigrationPending && (
          <div
            data-testid="schema-migration-pending-banner"
            role="alert"
            className="mx-4 mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4.5 h-4.5 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <p className="font-semibold text-xs sm:text-sm">Database Schema Migration 0062 Pending</p>
                <p className="text-[11px] sm:text-xs text-amber-700 dark:text-amber-300/90 mt-0.5">
                  Questions are selected for your draft session, but atomic locking is operating in unreserved compatibility mode. Run migration 0062 when deploying to enable exclusive reservation leases.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRetryReservationCheck}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[11px] transition-colors shrink-0 cursor-pointer"
            >
              Retry / Check DB
            </button>
          </div>
        )}

        {/* Main Workspace Body */}
        <div
          className={`p-3.5 sm:p-4 flex ${
            activeStep === 3 ? 'flex-col' : 'flex-col lg:flex-row'
          } items-stretch gap-3.5`}
        >
          {activeStep === 2 && (
            <SessionConfigSidebar
              config={config}
              collapsed={sidebarCollapsed}
              isConfigured={Boolean(sessionId || config.title.trim())}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
              onEditConfiguration={() => setEditConfigOpen(true)}
            />
          )}

          {activeStep === 1 && (
            <StepConfigurePanel
              config={config}
              metadata={metadata}
              role={role}
              savingDraft={savingDraft}
              onChangeConfig={setConfig}
              onChangeSessionType={handleSessionModeChange}
              onSaveAndContinue={async () => {
                const id = await saveDraftToServer();
                if (id) setActiveStep(2);
              }}
            />
          )}

          {activeStep === 2 && (
            <div
              data-testid="center-question-workspace"
              className="flex-1 min-w-0 flex flex-col xl:flex-row gap-3.5 items-stretch"
            >
              <QuestionBankPanel
                sessionMode={config.sessionType}
                currentSessionId={sessionId}
                metadata={metadata}
                bankQuestions={bankQuestions}
                totalBankCount={totalBankCount}
                totalPages={totalBankPages}
                pageSize={BANK_PAGE_SIZE}
                filters={filters}
                onFiltersChange={setFilters}
                loadingBank={loadingBank}
                bankError={bankError}
                onRetryBank={fetchQuestionBank}
                selectedQuestionIds={selectedQuestionIds}
                reservingIds={reservingIds}
                bulkReserving={bulkReserving}
                conflictError={conflictError}
                onDismissConflict={() => setConflictError(null)}
                onReserveQuestions={handleReserveQuestions}
                onCreateQuestion={handleCreateQuestion}
                onPreviewQuestion={setPreviewQuestion}
              />

              <SelectedQuestionsPanel
                questions={selectedQuestions}
                sessionMode={config.sessionType}
                removingId={removingId}
                reordering={reordering}
                schemaMigrationPending={schemaMigrationPending}
                onPreviewQuestion={setPreviewQuestion}
                onRemoveQuestion={handleRemoveQuestion}
                onMoveQuestion={handleMoveQuestion}
              />
            </div>
          )}

          {activeStep === 3 &&
            (publishedResult ? (
              <StepSchedulePublishPanel
                config={config}
                schedule={schedule}
                onChangeConfig={setConfig}
                onChangeSchedule={setSchedule}
                selectedCount={selectedQuestions.length}
                totalMarks={totalSelectedMarks}
                role={role}
                publishing={publishing}
                publishedResult={publishedResult}
                apiPrefix={apiPrefix}
                onBackToQuestions={() => {
                  setPublishedResult(null);
                  setActiveStep(2);
                }}
                onPublish={handlePublishSession}
                onNavigateList={() => router.push(listRoute)}
              />
            ) : (
              <SchedulePublishStep
                config={config}
                schedule={schedule}
                metadata={metadata}
                selectedCount={selectedQuestions.length}
                totalMarks={totalSelectedMarks}
                role={role}
                publishing={publishing}
                savingDraft={savingDraft}
                lastSavedAt={lastSavedAt}
                hasUnsavedChanges={false}
                onChangeConfig={setConfig}
                onChangeSchedule={setSchedule}
                onBackToQuestions={() => setActiveStep(2)}
                onSaveDraft={async () => {
                  await saveDraftToServer();
                }}
                onPreviewSession={() => setSessionPreviewOpen(true)}
                onPublish={handlePublishSession}
                apiPrefix={apiPrefix}
              />
            ))}
        </div>

        {/* Bottom Action Footer Bar: only for step 1 & 2 */}
        {activeStep !== 3 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-[#18233C] bg-slate-50/90 dark:bg-[#080E1E] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-[#7E90B2]">
            {sessionCode && (
              <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-[#131E36] font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                #{sessionCode}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <CloudCheck className="w-3.5 h-3.5 text-emerald-500" />
              {lastSavedAt
                ? `Saved in PostgreSQL at ${lastSavedAt}`
                : 'Ready to persist to PostgreSQL'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sessionId && sessionStatus === 'draft' && (
              confirmDiscard ? (
                <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30">
                  <span className="text-[11px] text-rose-600 dark:text-rose-300 font-medium">
                    Release locks & discard?
                  </span>
                  <button
                    type="button"
                    data-testid="confirm-discard-draft-btn"
                    onClick={handleDiscardDraft}
                    disabled={discarding}
                    className="h-7 px-2.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {discarding ? 'Discarding...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="h-7 px-2 rounded text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="discard-draft-btn"
                  onClick={() => setConfirmDiscard(true)}
                  className="h-8.5 px-3 rounded-lg border border-rose-300 dark:border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Discard Draft</span>
                </button>
              )
            )}

            <button
              type="button"
              data-testid="save-draft-btn"
              onClick={() => saveDraftToServer()}
              disabled={savingDraft}
              className="h-8.5 px-3.5 rounded-lg border border-slate-300 dark:border-[#243558] bg-white dark:bg-[#0D162B] hover:bg-slate-50 dark:hover:bg-[#131F3A] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {savingDraft ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{savingDraft ? 'Saving...' : 'Save as Draft'}</span>
            </button>

            <button
              type="button"
              data-testid="preview-session-btn"
              onClick={() => setSessionPreviewOpen(true)}
              className="h-8.5 px-3.5 rounded-lg border border-slate-300 dark:border-[#243558] bg-white dark:bg-[#0D162B] hover:bg-slate-50 dark:hover:bg-[#131F3A] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Session</span>
            </button>

            {activeStep === 2 && (
              <>
                <button
                  type="button"
                  data-testid="back-step-btn"
                  onClick={() => setActiveStep(1)}
                  className="h-8.5 px-3 rounded-lg border border-slate-300 dark:border-[#243558] bg-white dark:bg-[#0D162B] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Configure</span>
                </button>
                <button
                  type="button"
                  data-testid="next-step-btn"
                  onClick={() => setActiveStep(3)}
                  className={`h-8.5 px-4 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors ${isQuiz
                    ? 'bg-[#7C3AED] hover:bg-[#6D28D9]'
                    : 'bg-[#1D6BFF] hover:bg-[#155AE0]'
                    }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Next: Schedule & Publish</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Modals */}
      <QuestionPreviewModal
        question={previewQuestion}
        onClose={() => setPreviewQuestion(null)}
      />

      <EditConfigModal
        open={editConfigOpen}
        config={config}
        metadata={metadata}
        onClose={() => setEditConfigOpen(false)}
        onApply={async (nextCfg) => {
          setConfig(nextCfg);
          await saveDraftToServer(nextCfg);
        }}
      />

      <SessionPreviewModal
        open={sessionPreviewOpen}
        sessionMode={config.sessionType}
        config={config}
        selectedQuestions={selectedQuestions}
        onClose={() => setSessionPreviewOpen(false)}
      />
    </div>
  );
}
