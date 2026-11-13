'use client';

import React from 'react';
import {
  GripVertical,
  Lock,
  Eye,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  Info,
  HelpCircle,
  ChevronUp,
  ChevronDown,
  Loader2,
} from 'lucide-react';
import { SessionType, UniversalQuestionItem } from './types';

interface SelectedQuestionsPanelProps {
  questions: UniversalQuestionItem[];
  sessionMode: SessionType;
  removingId?: string | null;
  reordering?: boolean;
  onPreviewQuestion: (question: UniversalQuestionItem) => void;
  onRemoveQuestion: (questionId: string) => void;
  onMoveQuestion?: (index: number, direction: 'up' | 'down') => void;
}

function getDifficultyClasses(difficulty: UniversalQuestionItem['difficulty']): string {
  switch (difficulty) {
    case 'Easy':
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    case 'Hard':
      return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
    default:
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30';
  }
}

export default function SelectedQuestionsPanel({
  questions,
  sessionMode,
  removingId = null,
  reordering = false,
  onPreviewQuestion,
  onRemoveQuestion,
  onMoveQuestion,
}: SelectedQuestionsPanelProps) {
  const isQuiz = sessionMode === 'quiz';
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.positiveMarks || 0), 0);

  return (
    <aside
      data-testid="selected-questions-panel"
      aria-label="Selected Questions"
      className="w-full xl:w-[272px] min-[1400px]:w-[312px] shrink-0 flex flex-col md:grid md:grid-cols-2 xl:flex xl:flex-col gap-3"
    >
      {/* Card 1: Selected Questions List */}
      <div className="rounded-xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0B1222] p-3.5 flex flex-col gap-3">
        {/* Header + Lock pill */}
        <div className="space-y-1.5 pb-2.5 border-b border-slate-200/80 dark:border-[#15203A]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] sm:text-[14px] font-bold text-slate-900 dark:text-white tracking-tight whitespace-nowrap">
              Selected Questions ({questions.length})
            </h2>

            <span
              title="Questions attached to this session are exclusively reserved in PostgreSQL until removed or the session completes"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-purple-500/12 text-purple-700 dark:text-purple-300 border border-purple-500/25 shrink-0 whitespace-nowrap"
            >
              <Lock className="w-2.5 h-2.5 shrink-0" />
              <span>Locked for this session</span>
              <Info className="w-2.5 h-2.5 opacity-75 shrink-0" />
            </span>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-[#8697B8]">
            Total:{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
              {questions.length} Questions
            </span>{' '}
            •{' '}
            <span
              className={`font-semibold tabular-nums ${isQuiz ? 'text-purple-600 dark:text-purple-300' : 'text-blue-600 dark:text-blue-300'
                }`}
            >
              {totalMarks.toFixed(2)} Marks
            </span>
          </p>
        </div>

        {/* Selected Items */}
        {questions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#223152] bg-slate-50/70 dark:bg-[#0D1527] px-4 py-8 text-center">
            <HelpCircle className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              No questions selected yet
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#7889AB] mt-1">
              Click + Add on any Question Bank card or create a question manually.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {questions.map((q, index) => (
              <li
                key={q.id}
                data-testid={`selected-question-item-${q.id}`}
                className="group rounded-lg border border-slate-200/90 dark:border-[#1A2744] bg-slate-50/80 dark:bg-[#0D1629] hover:border-blue-500/35 dark:hover:border-blue-500/35 p-2.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <GripVertical className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0" />
                    <span className="w-4.5 h-4.5 rounded bg-slate-200/90 dark:bg-[#16223D] text-[10px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center tabular-nums shrink-0">
                      {index + 1}
                    </span>

                    {q.isManual ? (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/30">
                        Manual
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-100">
                        {q.code}
                      </span>
                    )}

                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25">
                      {q.type}
                    </span>

                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border ${getDifficultyClasses(
                        q.difficulty
                      )}`}
                    >
                      {q.difficulty}
                    </span>

                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {q.positiveMarks.toFixed(2)}
                    </span>
                  </div>

                  {/* Reorder + Lock + Preview + Remove Actions */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {onMoveQuestion && (
                      <>
                        <button
                          type="button"
                          disabled={index === 0 || reordering}
                          onClick={() => onMoveQuestion(index, 'up')}
                          aria-label={`Move ${q.code} up`}
                          title="Move Up"
                          className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#192644] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === questions.length - 1 || reordering}
                          onClick={() => onMoveQuestion(index, 'down')}
                          aria-label={`Move ${q.code} down`}
                          title="Move Down"
                          className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#192644] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <span
                      title="Reserved exclusively for this session"
                      className="p-1 text-purple-600 dark:text-purple-400"
                    >
                      <Lock className="w-3 h-3" />
                    </span>
                    <button
                      type="button"
                      onClick={() => onPreviewQuestion(q)}
                      aria-label={`Preview ${q.code}`}
                      title="Preview Question"
                      className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#192644] cursor-pointer transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid={`remove-selected-${q.id}`}
                      disabled={removingId === q.id}
                      onClick={() => onRemoveQuestion(q.id)}
                      aria-label={`Remove ${q.code}`}
                      title="Remove & Unlock Question"
                      className="p-1 rounded-md text-rose-500/80 hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      {removingId === q.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Truncated question text preview */}
                <p className="mt-1.5 pl-5 text-[11px] text-slate-600 dark:text-slate-300 truncate leading-snug">
                  {q.statement}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Card 2: Question Locking Status (Informational Only) */}
      <div
        data-testid="question-locking-status-card"
        className="rounded-xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0B1222] p-3.5"
      >
        <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200/80 dark:border-[#15203A]">
          <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-[#121D36] border border-slate-200 dark:border-[#243459] flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
            Question Locking Status
          </h3>
        </div>

        <ul className="mt-2.5 space-y-2.5 text-[11px] text-slate-600 dark:text-[#96A7C6] leading-relaxed">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
            <span>Questions are reserved exclusively for this session.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
            <span>Reserved questions are unavailable to other users.</span>
          </li>
          <li className="flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400 shrink-0 mt-0.5" />
            <span>Expert-created Mock questions remain reserved during Admin review.</span>
          </li>
          <li className="flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400 shrink-0 mt-0.5" />
            <span>Reservations are released after the applicable session lifecycle ends.</span>
          </li>
        </ul>
      </div>
    </aside>
  );
}