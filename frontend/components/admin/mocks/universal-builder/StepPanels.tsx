'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  BuilderMetadataOptions,
  formatAudienceLabel,
  SessionConfigSummary,
  SessionScheduleConfig,
  SessionType,
  TargetAudience,
} from './types';

interface StepConfigurePanelProps {
  config: SessionConfigSummary;
  metadata: BuilderMetadataOptions;
  role: 'admin' | 'expert';
  savingDraft: boolean;
  onChangeConfig: (updater: (prev: SessionConfigSummary) => SessionConfigSummary) => void;
  onChangeSessionType: (mode: SessionType) => void;
  onSaveAndContinue: () => Promise<void>;
}

export function StepConfigurePanel({
  config,
  metadata,
  role,
  savingDraft,
  onChangeConfig,
  onChangeSessionType,
  onSaveAndContinue,
}: StepConfigurePanelProps) {
  const isQuiz = config.sessionType === 'quiz';
  const [titleError, setTitleError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config.title.trim()) {
      setTitleError('Please enter a session title before continuing.');
      return;
    }
    setTitleError(null);
    await onSaveAndContinue();
  };

  return (
    <section
      data-testid="step-1-configure-panel"
      aria-label="Configure Session"
      className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0B1222] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-[#15203A]">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            Configure Session Parameters
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#7E90B2]">
            Set title, taxonomy, scoring, and duration. Saving persists a real Draft in PostgreSQL so selected questions can be exclusively locked.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
            role === 'expert' && !isQuiz
              ? 'bg-amber-500/12 text-amber-600 dark:text-amber-300 border-amber-500/25'
              : 'bg-blue-500/12 text-blue-600 dark:text-blue-300 border-blue-500/25'
          }`}
        >
          {role === 'expert' && !isQuiz
            ? 'Expert Mock → Admin Approval Workflow'
            : isQuiz
            ? 'Quiz → Direct Publish + Entry Key'
            : 'Admin Mock → Direct Schedule / Live'}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Session Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              data-testid="session-title-input"
              value={config.title}
              onChange={(e) => {
                setTitleError(null);
                onChangeConfig((prev) => ({ ...prev, title: e.target.value }));
              }}
              placeholder={
                isQuiz
                  ? 'e.g. WBCS Prelims Rapid Geography Quiz #14'
                  : 'e.g. Class 10 Madhyamik Full-Length Geography Mock Test'
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
            {titleError && <p className="text-xs text-rose-500 mt-1">{titleError}</p>}
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              data-testid="session-description-input"
              value={config.description}
              onChange={(e) =>
                onChangeConfig((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder="Briefly describe the syllabus coverage, target exam, or session format..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Session Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeSessionType('mock')}
                className={`h-9 px-3 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  !isQuiz
                    ? 'bg-[#1D6BFF]/15 border-blue-500/50 text-blue-600 dark:text-blue-300'
                    : 'border-slate-200 dark:border-[#1F2D4B] text-slate-600 dark:text-slate-400'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Mock
              </button>
              <button
                type="button"
                onClick={() => onChangeSessionType('quiz')}
                className={`h-9 px-3 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  isQuiz
                    ? 'bg-[#7C3AED]/15 border-purple-500/50 text-purple-600 dark:text-purple-300'
                    : 'border-slate-200 dark:border-[#1F2D4B] text-slate-600 dark:text-slate-400'
                }`}
              >
                <Zap className="w-3.5 h-3.5" /> Quiz
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Target Audience
            </label>
            <select
              aria-label="Target Audience"
              value={config.targetRole}
              onChange={(e) => {
                const nextRole = e.target.value as TargetAudience;
                onChangeConfig((prev) => ({
                  ...prev,
                  targetRole: nextRole,
                  targetAudienceLabel: formatAudienceLabel(nextRole),
                }));
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
            >
              <option value="all">Student + Aspirant (All)</option>
              <option value="student">School Students Only</option>
              <option value="aspirant">Exam Aspirants Only</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Subject
            </label>
            <select
              aria-label="Session Subject"
              value={config.subjectId}
              onChange={(e) => {
                const found = metadata.subjects.find((s) => s.id === e.target.value);
                onChangeConfig((prev) => ({
                  ...prev,
                  subjectId: e.target.value,
                  subject: found?.name || 'All Subjects',
                }));
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
            >
              <option value="">Multi-Subject / General</option>
              {metadata.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Class Level
            </label>
            <select
              aria-label="Class Level"
              value={config.classId}
              onChange={(e) => {
                const found = metadata.classes.find((c) => c.id === e.target.value);
                onChangeConfig((prev) => ({
                  ...prev,
                  classId: e.target.value,
                  classLevel: found?.name || 'All Classes',
                }));
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
            >
              <option value="">All Classes / Open</option>
              {metadata.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Exam Category
            </label>
            <select
              aria-label="Exam Category"
              value={config.examCategoryId}
              onChange={(e) => {
                const found = metadata.examCategories.find((c) => c.id === e.target.value);
                onChangeConfig((prev) => ({
                  ...prev,
                  examCategoryId: e.target.value,
                  examCategory: found?.name || 'General',
                }));
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
            >
              <option value="">General</option>
              {metadata.examCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Language
            </label>
            <select
              aria-label="Session Language"
              value={config.languageId || config.language}
              onChange={(e) => {
                const found = metadata.languages.find(
                  (l) => l.id === e.target.value || l.name === e.target.value
                );
                onChangeConfig((prev) => ({
                  ...prev,
                  languageId: found?.id || '',
                  language: found?.name || e.target.value,
                }));
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
            >
              {metadata.languages.length > 0 ? (
                metadata.languages.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))
              ) : (
                <>
                  <option value="Bengali">Bengali</option>
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                </>
              )}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2 md:col-span-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Difficulty
              </label>
              <select
                aria-label="Difficulty Level"
                value={config.difficulty}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    difficulty: e.target.value as SessionConfigSummary['difficulty'],
                  }))
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
                <option value="Mixed">Mixed</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Negative Marks
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={config.negativeMarks}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, negativeMarks: e.target.value }))
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Duration (Mins)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={config.durationMins}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    durationMins: Math.max(5, Number(e.target.value) || 15),
                  }))
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Exam Instructions (Optional)
            </label>
            <textarea
              rows={2}
              value={config.instructions}
              onChange={(e) =>
                onChangeConfig((prev) => ({ ...prev, instructions: e.target.value }))
              }
              placeholder="Guidelines shown to learners before starting..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end">
          <button
            type="submit"
            disabled={savingDraft}
            data-testid="step1-save-continue-btn"
            className={`h-9 px-4 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors ${
              isQuiz
                ? 'bg-[#7C3AED] hover:bg-[#6D28D9]'
                : 'bg-[#1D6BFF] hover:bg-[#155AE0]'
            }`}
          >
            {savingDraft && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{savingDraft ? 'Saving Draft...' : 'Save Draft & Add Questions'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </section>
  );
}

interface StepSchedulePublishPanelProps {
  config: SessionConfigSummary;
  schedule: SessionScheduleConfig;
  onChangeConfig: (updater: (prev: SessionConfigSummary) => SessionConfigSummary) => void;
  onChangeSchedule: (updater: (prev: SessionScheduleConfig) => SessionScheduleConfig) => void;
  selectedCount: number;
  totalMarks: number;
  role: 'admin' | 'expert';
  publishing: boolean;
  publishedResult: {
    id: string;
    mock_code?: string;
    status: string;
    quiz_key?: string | null;
  } | null;
  apiPrefix?: string;
  onBackToQuestions: () => void;
  onPublish: () => Promise<void>;
  onNavigateList: () => void;
}

export function StepSchedulePublishPanel({
  config,
  schedule,
  onChangeConfig,
  onChangeSchedule,
  selectedCount,
  totalMarks,
  role,
  publishing,
  publishedResult,
  apiPrefix,
  onBackToQuestions,
  onPublish,
  onNavigateList,
}: StepSchedulePublishPanelProps) {
  const isQuiz = config.sessionType === 'quiz';
  const minRequired = isQuiz ? 3 : 10;
  const meetsQuestionMin = selectedCount >= minRequired;
  const [copiedKey, setCopiedKey] = useState(false);
  const [currentKey, setCurrentKey] = useState<string | null>(publishedResult?.quiz_key || null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [regenerateError, setRegenerateError] = useState<string | null>(null);
  const [regenerateSuccess, setRegenerateSuccess] = useState(false);

  // Sync initial key if publishedResult changes
  React.useEffect(() => {
    if (publishedResult?.quiz_key) {
      setCurrentKey(publishedResult.quiz_key);
    }
  }, [publishedResult?.quiz_key]);

  const handleRegenerateKey = async () => {
    if (!publishedResult?.id || isRegenerating) return;
    setIsRegenerating(true);
    setRegenerateError(null);
    setRegenerateSuccess(false);

    try {
      const endpoint = `${apiPrefix || (role === 'expert' ? '/api/expert/mocks' : '/api/admin/mocks')}/${encodeURIComponent(publishedResult.id)}/regenerate-entry-key`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to regenerate Quiz Entry Key');
      }

      const newKey = data.data?.entryKey || data.entryKey || data.key;
      if (newKey) {
        setCurrentKey(newKey);
        setRegenerateSuccess(true);
        setTimeout(() => setRegenerateSuccess(false), 3500);
      }
    } catch (err: any) {
      setRegenerateError(err.message || 'Failed to regenerate Quiz Entry Key');
    } finally {
      setIsRegenerating(false);
    }
  };

  if (publishedResult) {
    const isPendingReview = publishedResult.status === 'pending_review';
    const displayKey = currentKey || publishedResult.quiz_key;

    return (
      <section
        data-testid="session-publish-success"
        className="flex-1 min-w-0 rounded-xl border border-emerald-500/35 bg-white dark:bg-[#0B1222] p-6 text-center space-y-4"
      >
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-6 h-6" />
        </div>

        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isPendingReview
              ? 'Mock Submitted for Admin Approval'
              : isQuiz
              ? 'Quiz Session Published Successfully'
              : 'Mock Session Scheduled Successfully'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#7E90B2] max-w-lg mx-auto">
            {isPendingReview
              ? 'Your Mock is now Under Review. Attached questions remain exclusively locked during Admin review.'
              : `Session ${publishedResult.mock_code ? `#${publishedResult.mock_code}` : ''} is now ${publishedResult.status} with ${selectedCount} locked questions.`}
          </p>
        </div>

        {isQuiz && displayKey && (
          <div
            data-testid="quiz-entry-key-box"
            className="max-w-md mx-auto rounded-xl border border-purple-500/35 bg-purple-500/10 p-4 space-y-3 text-left"
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Quiz Entry Key</span>
              </span>
              <span className="text-[10px] normal-case font-normal px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-700 dark:text-purple-300">
                Secure Alphanumeric
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-white/70 dark:bg-[#12192e] border border-purple-500/20">
              <span className="text-2xl sm:text-3xl font-mono font-bold tracking-[0.25em] text-slate-900 dark:text-white">
                {displayKey}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="copy-quiz-entry-key-btn"
                  onClick={() => {
                    navigator.clipboard?.writeText(displayKey);
                    setCopiedKey(true);
                    setTimeout(() => setCopiedKey(false), 2000);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-purple-400/40 bg-white dark:bg-[#1a233d] text-[11px] font-semibold text-purple-700 dark:text-purple-200 inline-flex items-center gap-1 cursor-pointer hover:bg-purple-500/10 transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  {copiedKey ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  data-testid="regenerate-quiz-entry-key-btn"
                  disabled={isRegenerating}
                  onClick={handleRegenerateKey}
                  className="px-2.5 py-1.5 rounded-lg border border-purple-400/40 bg-white dark:bg-[#1a233d] text-[11px] font-semibold text-purple-700 dark:text-purple-200 inline-flex items-center gap-1 cursor-pointer hover:bg-purple-500/10 transition-colors disabled:opacity-50"
                  title="Regenerate Quiz Key"
                >
                  <RefreshCw className={`w-3 h-3 ${isRegenerating ? 'animate-spin' : ''}`} />
                  {isRegenerating ? 'Generating...' : 'Regenerate'}
                </button>
              </div>
            </div>

            {regenerateSuccess && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                New Quiz Entry Key generated and activated successfully.
              </p>
            )}

            {regenerateError && (
              <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium">
                {regenerateError}
              </p>
            )}

            <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-2.5 flex items-start gap-2 text-[11px] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
              <span>
                <strong>Security Notice:</strong> Regenerating a key immediately invalidates the previous key. Only the active key can be used by participants to join this Quiz session.
              </span>
            </div>
          </div>
        )}

        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            data-testid="back-to-manage-sessions-btn"
            onClick={onNavigateList}
            className={`h-9 px-5 rounded-lg text-xs font-semibold text-white cursor-pointer ${
              isQuiz ? 'bg-[#7C3AED] hover:bg-[#6D28D9]' : 'bg-[#1D6BFF] hover:bg-[#155AE0]'
            }`}
          >
            Back to Manage Sessions
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="step-3-publish-panel"
      aria-label="Schedule & Publish"
      className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0B1222] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-[#15203A]">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            Schedule & Publish {isQuiz ? 'Quiz Session' : 'Mock Session'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#7E90B2]">
            Confirm launch timing, visibility, and question locking rules before final submission.
          </p>
        </div>
      </div>

      {/* Question Count Readiness Check */}
      {!meetsQuestionMin && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex items-start justify-between gap-3 text-xs text-amber-800 dark:text-amber-200"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Minimum {minRequired} questions required to publish a{' '}
                {isQuiz ? 'Quiz' : 'Mock'} session
              </p>
              <p className="text-[11px] opacity-90 mt-0.5">
                Currently {selectedCount} question{selectedCount === 1 ? '' : 's'} attached. Add{' '}
                {minRequired - selectedCount} more question
                {minRequired - selectedCount === 1 ? '' : 's'} before publishing, or keep saved as a Draft.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToQuestions}
            className="shrink-0 h-7 px-3 rounded-lg bg-amber-500 text-white text-[11px] font-semibold cursor-pointer"
          >
            Add Questions
          </button>
        </div>
      )}

      {/* Role-Specific Publication Rule Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1A2744] bg-slate-50/70 dark:bg-[#0D1526] p-3.5 flex items-start gap-2.5 text-xs">
        <Lock
          className={`w-4 h-4 shrink-0 mt-0.5 ${
            isQuiz ? 'text-purple-500' : 'text-blue-500'
          }`}
        />
        <div className="space-y-1 text-slate-600 dark:text-[#96A7C6]">
          <p className="font-semibold text-slate-900 dark:text-white">
            {role === 'expert' && !isQuiz
              ? 'Expert Mock Submission Workflow'
              : isQuiz
              ? 'Quiz Direct Publication & Entry Key'
              : 'Admin Direct Session Publication'}
          </p>
          <p className="text-[11px] leading-relaxed">
            {role === 'expert' && !isQuiz
              ? 'Submitting moves this Mock to "Under Review" (pending_review). It remains hidden from Students/Aspirants while visible to Admins for inspection. All attached questions remain exclusively locked during review and are released automatically only if rejected or completed.'
              : isQuiz
              ? 'Quiz sessions publish directly without Admin approval and generate a unique 4-character Quiz Entry Key automatically. Selected questions remain locked until the Quiz ends or is cancelled.'
              : 'Admin Mock sessions publish directly without review. Selected questions stay exclusively locked until the Mock completes, is cancelled, or deleted.'}
          </p>
        </div>
      </div>

      {/* Launch Timing & Visibility */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
        <div className="sm:col-span-2 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            data-testid="schedule-mode-scheduled"
            onClick={() => onChangeSchedule((prev) => ({ ...prev, examType: 'scheduled' }))}
            className={`rounded-xl border p-3 text-left flex items-center gap-2.5 cursor-pointer ${
              schedule.examType === 'scheduled'
                ? isQuiz
                  ? 'border-purple-500/60 bg-purple-500/10'
                  : 'border-blue-500/60 bg-blue-500/10'
                : 'border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526]'
            }`}
          >
            <Calendar className="w-4 h-4 text-blue-500 shrink-0" />
            <div>
              <div className="font-bold text-slate-900 dark:text-white">Scheduled Slot</div>
              <div className="text-[11px] text-slate-500 dark:text-[#7E90B2]">
                Choose future date & start time
              </div>
            </div>
          </button>

          <button
            type="button"
            data-testid="schedule-mode-instant"
            onClick={() => onChangeSchedule((prev) => ({ ...prev, examType: 'instant' }))}
            className={`rounded-xl border p-3 text-left flex items-center gap-2.5 cursor-pointer ${
              schedule.examType === 'instant'
                ? isQuiz
                  ? 'border-purple-500/60 bg-purple-500/10'
                  : 'border-blue-500/60 bg-blue-500/10'
                : 'border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526]'
            }`}
          >
            <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
            <div>
              <div className="font-bold text-slate-900 dark:text-white">Go Live Immediately</div>
              <div className="text-[11px] text-slate-500 dark:text-[#7E90B2]">
                Starts right upon publish/approval
              </div>
            </div>
          </button>
        </div>

        {schedule.examType === 'scheduled' && (
          <>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Session Date
              </label>
              <input
                type="date"
                value={schedule.examDate}
                onChange={(e) =>
                  onChangeSchedule((prev) => ({ ...prev, examDate: e.target.value }))
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Start Time (IST)
              </label>
              <input
                type="time"
                value={schedule.startTime}
                onChange={(e) =>
                  onChangeSchedule((prev) => ({ ...prev, startTime: e.target.value }))
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              />
            </div>
          </>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Visibility
          </label>
          <select
            value={config.visibility}
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                visibility: e.target.value as 'public' | 'private',
              }))
            }
            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
          >
            <option value="public">Public (Listed for Target Audience)</option>
            <option value="private">Private (Direct Key / Invite Only)</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Grace Entry Window (Minutes)
          </label>
          <input
            type="number"
            min={0}
            max={60}
            value={schedule.graceTimeMins}
            onChange={(e) =>
              onChangeSchedule((prev) => ({
                ...prev,
                graceTimeMins: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Security Toggles */}
      <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-600 dark:text-slate-300">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={schedule.randomQuestionOrder}
            onChange={(e) =>
              onChangeSchedule((prev) => ({
                ...prev,
                randomQuestionOrder: e.target.checked,
              }))
            }
          />
          <span>Randomize Question Order</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={schedule.randomOptionOrder}
            onChange={(e) =>
              onChangeSchedule((prev) => ({
                ...prev,
                randomOptionOrder: e.target.checked,
              }))
            }
          />
          <span>Shuffle Options</span>
        </label>
      </div>

      {/* Summary & Final CTA */}
      <div className="pt-3 border-t border-slate-200/80 dark:border-[#15203A] flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-[#7E90B2] flex items-center gap-3">
          <span>
            <strong className="text-slate-900 dark:text-white tabular-nums">{selectedCount}</strong>{' '}
            Questions
          </span>
          <span>•</span>
          <span>
            <strong className="text-slate-900 dark:text-white tabular-nums">
              {totalMarks.toFixed(2)}
            </strong>{' '}
            Total Marks
          </span>
          <span>•</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> {config.durationMins} mins
          </span>
        </div>

        <button
          type="button"
          data-testid="final-publish-session-btn"
          disabled={publishing || !meetsQuestionMin}
          onClick={onPublish}
          className={`h-9 px-5 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
            role === 'expert' && !isQuiz
              ? 'bg-amber-600 hover:bg-amber-700'
              : isQuiz
              ? 'bg-[#7C3AED] hover:bg-[#6D28D9]'
              : 'bg-[#1D6BFF] hover:bg-[#155AE0]'
          }`}
        >
          {publishing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>
            {publishing
              ? 'Submitting...'
              : role === 'expert' && !isQuiz
              ? 'Submit Mock for Admin Approval'
              : isQuiz
              ? 'Publish Quiz & Generate Entry Key'
              : schedule.examType === 'instant'
              ? 'Go Live Now'
              : 'Schedule & Publish Mock'}
          </span>
        </button>
      </div>
    </section>
  );
}
