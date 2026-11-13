'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  CheckCircle2,
  Eye,
  SlidersHorizontal,
  Layers,
  Zap,
  Lock,
  Info,
} from 'lucide-react';
import {
  BuilderMetadataOptions,
  formatAudienceLabel,
  SessionConfigSummary,
  SessionType,
  TargetAudience,
  UniversalQuestionItem,
} from './types';

interface QuestionPreviewModalProps {
  question: UniversalQuestionItem | null;
  onClose: () => void;
}

export function QuestionPreviewModal({
  question,
  onClose,
}: QuestionPreviewModalProps) {
  useEffect(() => {
    if (!question) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [question, onClose]);

  if (!question) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Question Preview"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-[#1E2C4A] bg-white dark:bg-[#0B1222] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-[#17233D]">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-blue-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Question Preview • {question.code}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F38] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center flex-wrap gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-semibold">
              {question.type}
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 font-semibold">
              {question.difficulty}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#121C33] text-slate-600 dark:text-slate-300">
              {question.subject} • {question.classLevel} • {question.language}
            </span>
          </div>

          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
            {question.statement}
          </p>

          <div className="space-y-2">
            {question.options.map((opt) => (
              <div
                key={opt.key}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                  opt.isCorrect
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'bg-slate-50 dark:bg-[#0E1629] border-slate-200 dark:border-[#1B2846] text-slate-700 dark:text-slate-300'
                }`}
              >
                <span>
                  <strong className="mr-2">{opt.key}.</strong>
                  {opt.text}
                </span>
                {opt.isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-[#17233D] flex items-center justify-between text-xs text-slate-500 dark:text-[#8697B8]">
            <span>
              Scoring: +{question.positiveMarks.toFixed(2)} / -{question.negativeMarks.toFixed(2)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-blue-500" />
              <span>{question.isReserved ? 'Reserved for session' : 'Question Bank item'}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface EditConfigModalProps {
  open: boolean;
  config: SessionConfigSummary;
  metadata: BuilderMetadataOptions;
  onClose: () => void;
  onApply: (next: SessionConfigSummary) => Promise<void> | void;
}

export function EditConfigModal({
  open,
  config,
  metadata,
  onClose,
  onApply,
}: EditConfigModalProps) {
  const [draft, setDraft] = useState<SessionConfigSummary>(config);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit Session Configuration"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-[#1E2C4A] bg-white dark:bg-[#0B1222] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-[#17233D]">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-blue-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Edit Session Configuration
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close configuration editor"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F38] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await onApply(draft);
              onClose();
            } finally {
              setSaving(false);
            }
          }}
          className="p-5 space-y-3.5"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Session Title
            </label>
            <input
              type="text"
              required
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Enter session title..."
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Language
              </label>
              <select
                value={draft.languageId || draft.language}
                onChange={(e) => {
                  const found = metadata.languages.find(
                    (l) => l.id === e.target.value || l.name === e.target.value
                  );
                  setDraft({
                    ...draft,
                    languageId: found?.id || '',
                    language: found?.name || e.target.value,
                  });
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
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

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Target Audience
              </label>
              <select
                value={draft.targetRole}
                onChange={(e) => {
                  const nextRole = e.target.value as TargetAudience;
                  setDraft({
                    ...draft,
                    targetRole: nextRole,
                    targetAudienceLabel: formatAudienceLabel(nextRole),
                  });
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              >
                <option value="all">Student + Aspirant</option>
                <option value="student">Students Only</option>
                <option value="aspirant">Aspirants Only</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Subject
              </label>
              <select
                value={draft.subjectId}
                onChange={(e) => {
                  const found = metadata.subjects.find((s) => s.id === e.target.value);
                  setDraft({
                    ...draft,
                    subjectId: e.target.value,
                    subject: found?.name || 'All Subjects',
                  });
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              >
                <option value="">All Subjects</option>
                {metadata.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Class Level
              </label>
              <select
                value={draft.classId}
                onChange={(e) => {
                  const found = metadata.classes.find((c) => c.id === e.target.value);
                  setDraft({
                    ...draft,
                    classId: e.target.value,
                    classLevel: found?.name || 'All Classes',
                  });
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              >
                <option value="">All Classes</option>
                {metadata.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Exam Category
              </label>
              <select
                value={draft.examCategoryId}
                onChange={(e) => {
                  const found = metadata.examCategories.find((c) => c.id === e.target.value);
                  setDraft({
                    ...draft,
                    examCategoryId: e.target.value,
                    examCategory: found?.name || 'General',
                  });
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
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
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Difficulty
              </label>
              <select
                value={draft.difficulty}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    difficulty: e.target.value as SessionConfigSummary['difficulty'],
                  })
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
                <option value="Mixed">Mixed</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Marks per Question
              </label>
              <input
                type="text"
                value={draft.marksPerQuestion}
                onChange={(e) => setDraft({ ...draft, marksPerQuestion: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Negative Marks
              </label>
              <input
                type="text"
                value={draft.negativeMarks}
                onChange={(e) => setDraft({ ...draft, negativeMarks: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Duration (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={draft.durationMins}
                onChange={(e) =>
                  setDraft({ ...draft, durationMins: Math.max(5, Number(e.target.value) || 15) })
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-200 dark:border-[#17233D]">
            <span className="text-[11px] text-slate-500 dark:text-[#7A8EAC]">
              Changes sync to your active session configuration
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`h-8 px-4 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60 ${
                  draft.sessionType === 'quiz'
                    ? 'bg-[#7C3AED] hover:bg-[#6D28D9]'
                    : 'bg-[#1D6BFF] hover:bg-[#155AE0]'
                }`}
              >
                {saving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SessionPreviewModalProps {
  open: boolean;
  sessionMode: SessionType;
  config: SessionConfigSummary;
  selectedQuestions: UniversalQuestionItem[];
  onClose: () => void;
}

export function SessionPreviewModal({
  open,
  sessionMode,
  config,
  selectedQuestions,
  onClose,
}: SessionPreviewModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isQuiz = sessionMode === 'quiz';
  const totalMarks = selectedQuestions.reduce((s, q) => s + q.positiveMarks, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Session Preview"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2C4A] bg-white dark:bg-[#0B1222] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-[#17233D]">
          <div className="flex items-center gap-2">
            {isQuiz ? (
              <Zap className="w-4 h-4 text-purple-500" />
            ) : (
              <Layers className="w-4 h-4 text-blue-500" />
            )}
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isQuiz ? 'Quiz Session' : 'Mock Session'} • Visual Preview
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session preview"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F38] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-lg border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#0D1526] p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Subject</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {config.subject}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#0D1526] p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Duration</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {config.durationMins} Minutes
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#0D1526] p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Questions</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {selectedQuestions.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#0D1526] p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Total Marks</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {totalMarks.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 px-3 py-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Info className="w-4 h-4 text-blue-500 shrink-0" />
            <span>
              {config.title ? `${config.title} — ` : ''}
              {selectedQuestions.length} locked question{selectedQuestions.length === 1 ? '' : 's'} totaling{' '}
              {totalMarks.toFixed(2)} marks ({config.durationMins} mins).
            </span>
          </div>

          <div className="space-y-2">
            {selectedQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-lg border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#0D1526] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {idx + 1}. {q.code} ({q.type} • {q.difficulty})
                  </span>
                  <span className="inline-flex items-center gap-1 text-purple-500 text-[11px]">
                    <Lock className="w-3 h-3" /> +{q.positiveMarks.toFixed(2)}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">{q.statement}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

