'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  Eye,
  Check,
  Globe,
  Bookmark,
  Languages,
  Award,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Lock,
  AlertTriangle,
  Loader2,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import {
  BuilderMetadataOptions,
  SessionType,
  UniversalQuestionItem,
} from './types';

export interface BankFilterState {
  search: string;
  subjectId: string;
  classId: string;
  difficultyId: string;
  languageId: string;
  questionType: string;
  excludeReserved: boolean;
  onlyMine?: boolean;
  sortBy: 'relevance' | 'difficulty_asc' | 'marks_desc' | 'code_asc';
  page: number;
}

export interface CreateManualQuestionPayload {
  statement: string;
  explanation?: string;
  question_type: 'single_choice' | 'multiple_choice' | 'true_false';
  subject_id?: string;
  class_id?: string;
  difficulty_id: string;
  language_id: string;
  marks: number;
  negative_marks: number;
  options: Array<{
    option_key: string;
    option_text: string;
    is_correct: boolean;
    sort_order: number;
  }>;
}

interface QuestionBankPanelProps {
  sessionMode: SessionType;
  currentSessionId: string | null;
  metadata: BuilderMetadataOptions;
  bankQuestions: UniversalQuestionItem[];
  totalBankCount: number;
  totalPages: number;
  pageSize: number;
  filters: BankFilterState;
  onFiltersChange: (updater: (prev: BankFilterState) => BankFilterState) => void;
  loadingBank: boolean;
  bankError: string | null;
  onRetryBank: () => void;
  selectedQuestionIds: Set<string>;
  reservingIds: Set<string>;
  bulkReserving: boolean;
  conflictError: string | null;
  onDismissConflict: () => void;
  onReserveQuestions: (questionIds: string[]) => Promise<void>;
  onCreateQuestion: (payload: CreateManualQuestionPayload) => Promise<boolean>;
  onPreviewQuestion: (question: UniversalQuestionItem) => void;
}

type CenterMode = 'bank' | 'create';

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

function getVisiblePages(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export default function QuestionBankPanel({
  sessionMode,
  currentSessionId,
  metadata,
  bankQuestions,
  totalBankCount,
  totalPages,
  pageSize,
  filters,
  onFiltersChange,
  loadingBank,
  bankError,
  onRetryBank,
  selectedQuestionIds,
  reservingIds,
  bulkReserving,
  conflictError,
  onDismissConflict,
  onReserveQuestions,
  onCreateQuestion,
  onPreviewQuestion,
}: QuestionBankPanelProps) {
  const isQuiz = sessionMode === 'quiz';
  const [centerMode, setCenterMode] = useState<CenterMode>('bank');
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  // Manual Question Authoring State
  const [draftStatement, setDraftStatement] = useState('');
  const [draftExplanation, setDraftExplanation] = useState('');
  const [draftType, setDraftType] = useState<'single_choice' | 'multiple_choice' | 'true_false'>('single_choice');
  const [draftSubjectId, setDraftSubjectId] = useState('');
  const [draftClassId, setDraftClassId] = useState('');
  const [draftDifficultyId, setDraftDifficultyId] = useState('');
  const [draftLanguageId, setDraftLanguageId] = useState('');
  const [draftMarks, setDraftMarks] = useState('1.00');
  const [draftNegMarks, setDraftNegMarks] = useState(isQuiz ? '0.00' : '0.33');
  const [draftOptions, setDraftOptions] = useState([
    { key: 'A', text: '', isCorrect: true },
    { key: 'B', text: '', isCorrect: false },
    { key: 'C', text: '', isCorrect: false },
    { key: 'D', text: '', isCorrect: false },
  ]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creatingQuestion, setCreatingQuestion] = useState(false);

  const activeFilters = useMemo(() => {
    const chips: Array<{ key: string; label: string; reset: () => void }> = [];
    if (filters.subjectId) {
      const name = metadata.subjects.find((s) => s.id === filters.subjectId)?.name || 'Subject';
      chips.push({
        key: 'subject',
        label: `Subject: ${name}`,
        reset: () => onFiltersChange((prev) => ({ ...prev, subjectId: '', page: 1 })),
      });
    }
    if (filters.classId) {
      const name = metadata.classes.find((c) => c.id === filters.classId)?.name || 'Class';
      chips.push({
        key: 'class',
        label: `Class: ${name}`,
        reset: () => onFiltersChange((prev) => ({ ...prev, classId: '', page: 1 })),
      });
    }
    if (filters.difficultyId) {
      const name = metadata.difficulties.find((d) => d.id === filters.difficultyId)?.name || 'Difficulty';
      chips.push({
        key: 'difficulty',
        label: `Difficulty: ${name}`,
        reset: () => onFiltersChange((prev) => ({ ...prev, difficultyId: '', page: 1 })),
      });
    }
    if (filters.languageId) {
      const name = metadata.languages.find((l) => l.id === filters.languageId)?.name || 'Language';
      chips.push({
        key: 'language',
        label: `Language: ${name}`,
        reset: () => onFiltersChange((prev) => ({ ...prev, languageId: '', page: 1 })),
      });
    }
    if (filters.questionType) {
      chips.push({
        key: 'type',
        label: `Type: ${filters.questionType.toUpperCase()}`,
        reset: () => onFiltersChange((prev) => ({ ...prev, questionType: '', page: 1 })),
      });
    }
    if (filters.excludeReserved) {
      chips.push({
        key: 'excludeReserved',
        label: 'Available Only',
        reset: () => onFiltersChange((prev) => ({ ...prev, excludeReserved: false, page: 1 })),
      });
    }
    if (filters.onlyMine) {
      chips.push({
        key: 'onlyMine',
        label: 'Author: Mine',
        reset: () => onFiltersChange((prev) => ({ ...prev, onlyMine: false, page: 1 })),
      });
    }
    return chips;
  }, [filters, metadata, onFiltersChange]);

  const handleClearFilters = () => {
    onFiltersChange((prev) => ({
      ...prev,
      search: '',
      subjectId: '',
      classId: '',
      difficultyId: '',
      languageId: '',
      questionType: '',
      excludeReserved: false,
      onlyMine: false,
      page: 1,
    }));
  };

  const toggleCheckbox = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkAdd = async () => {
    const ids = Array.from(checkedIds).filter((id) => !selectedQuestionIds.has(id));
    if (ids.length === 0) return;
    await onReserveQuestions(ids);
    setCheckedIds(new Set());
  };

  const resolvedCreateDiffId =
    draftDifficultyId ||
    metadata.difficulties.find((d) => d.name.toLowerCase() === 'medium')?.id ||
    metadata.difficulties[0]?.id ||
    '';

  const resolvedCreateLangId =
    draftLanguageId ||
    metadata.languages.find((l) => l.name.toLowerCase() === 'bengali')?.id ||
    metadata.languages[0]?.id ||
    '';

  const handleSubmitCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const stmt = draftStatement.trim();
    if (!stmt || stmt.length < 5) {
      setCreateError('Please enter a question statement (at least 5 characters).');
      return;
    }

    if (!resolvedCreateDiffId || !resolvedCreateLangId) {
      setCreateError('Difficulty and Language metadata are still loading or unavailable.');
      return;
    }

    const activeOptions =
      draftType === 'true_false'
        ? draftOptions.slice(0, 2).map((o, idx) => ({
            option_key: o.key,
            option_text: o.text.trim() || (idx === 0 ? 'True' : 'False'),
            is_correct: o.isCorrect,
            sort_order: idx + 1,
          }))
        : draftOptions
            .filter((o) => o.text.trim().length > 0)
            .map((o, idx) => ({
              option_key: o.key,
              option_text: o.text.trim(),
              is_correct: o.isCorrect,
              sort_order: idx + 1,
            }));

    if (activeOptions.length < 2) {
      setCreateError('Please provide text for at least 2 answer options.');
      return;
    }

    if (!activeOptions.some((o) => o.is_correct)) {
      setCreateError('Please mark at least one option as the correct answer.');
      return;
    }

    setCreatingQuestion(true);
    try {
      const ok = await onCreateQuestion({
        statement: stmt,
        explanation: draftExplanation.trim() || undefined,
        question_type: draftType,
        subject_id: draftSubjectId || metadata.subjects[0]?.id || undefined,
        class_id: draftClassId || undefined,
        difficulty_id: resolvedCreateDiffId,
        language_id: resolvedCreateLangId,
        marks: Math.max(0.25, Number(draftMarks) || 1),
        negative_marks: Math.max(0, Number(draftNegMarks) || 0),
        options: activeOptions,
      });

      if (ok) {
        setDraftStatement('');
        setDraftExplanation('');
        setDraftOptions([
          { key: 'A', text: '', isCorrect: true },
          { key: 'B', text: '', isCorrect: false },
          { key: 'C', text: '', isCorrect: false },
          { key: 'D', text: '', isCorrect: false },
        ]);
        setCenterMode('bank');
      }
    } finally {
      setCreatingQuestion(false);
    }
  };

  const visiblePages = getVisiblePages(filters.page, Math.max(1, totalPages));

  return (
    <section
      data-testid="center-question-workspace"
      aria-label="Add Questions Workspace"
      className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0B1222] p-3.5 sm:p-4 flex flex-col gap-3"
    >
      {/* Workspace Title */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
            Add Questions to Session
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#7E90B2]">
            Choose from the live Question Bank or create and reserve a new question directly.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
          <Lock className="w-3 h-3" />
          Live DB Locking Active
        </span>
      </div>

      {/* Mode Switch Cards: [ Question Bank (N) ] [ Create Question ] */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          data-testid="mode-tab-bank"
          aria-pressed={centerMode === 'bank'}
          onClick={() => setCenterMode('bank')}
          className={`text-left rounded-xl px-3.5 py-2.5 border transition-all duration-200 motion-reduce:transition-none flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-500 ${
            centerMode === 'bank'
              ? isQuiz
                ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] border-purple-400/40 text-white shadow-[0_8px_24px_-8px_rgba(124,58,237,0.55)]'
                : 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] border-blue-400/40 text-white shadow-[0_8px_24px_-8px_rgba(37,99,235,0.55)]'
              : 'bg-slate-50 dark:bg-[#0E1629] border-slate-200 dark:border-[#1E2C4A] hover:border-slate-300 dark:hover:border-[#2C3F68] text-slate-800 dark:text-slate-100'
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
              centerMode === 'bank'
                ? 'bg-white/15 border-white/25 text-white'
                : 'bg-slate-200/70 dark:bg-[#16213A] border-slate-300 dark:border-[#243459] text-slate-600 dark:text-slate-300'
            }`}
          >
            <BookOpen className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold leading-tight">
              Question Bank ({totalBankCount})
            </span>
            <span
              className={`block text-[11px] mt-0.5 leading-tight truncate ${
                centerMode === 'bank'
                  ? 'text-white/85'
                  : 'text-slate-500 dark:text-[#7D90B2]'
              }`}
            >
              Search, filter and reserve existing questions
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="mode-tab-create"
          aria-pressed={centerMode === 'create'}
          onClick={() => setCenterMode('create')}
          className={`text-left rounded-xl px-3.5 py-2.5 border transition-all duration-200 motion-reduce:transition-none flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-500 ${
            centerMode === 'create'
              ? isQuiz
                ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] border-purple-400/40 text-white shadow-[0_8px_24px_-8px_rgba(124,58,237,0.55)]'
                : 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] border-blue-400/40 text-white shadow-[0_8px_24px_-8px_rgba(37,99,235,0.55)]'
              : 'bg-slate-50 dark:bg-[#0E1629] border-slate-200 dark:border-[#1E2C4A] hover:border-slate-300 dark:hover:border-[#2C3F68] text-slate-800 dark:text-slate-100'
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
              centerMode === 'create'
                ? 'bg-white/15 border-white/25 text-white'
                : 'bg-slate-200/70 dark:bg-[#16213A] border-slate-300 dark:border-[#243459] text-slate-600 dark:text-slate-300'
            }`}
          >
            <Plus className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold leading-tight">
              Create Question
            </span>
            <span
              className={`block text-[11px] mt-0.5 leading-tight truncate ${
                centerMode === 'create'
                  ? 'text-white/85'
                  : 'text-slate-500 dark:text-[#7D90B2]'
              }`}
            >
              Author & lock a new question to this session
            </span>
          </span>
        </button>
      </div>

      {/* Conflict Alert Banner (409) */}
      {conflictError && (
        <div
          data-testid="reservation-conflict-banner"
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start justify-between gap-2.5 text-xs text-amber-800 dark:text-amber-200"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-semibold">Question Reservation Conflict (409)</p>
              <p className="text-[11px] opacity-90 mt-0.5">{conflictError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissConflict}
            aria-label="Dismiss conflict message"
            className="p-1 rounded-md hover:bg-amber-500/20 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {centerMode === 'bank' ? (
        <>
          {/* Search + Filter Toggle Bar */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="bank-search-input"
                  value={filters.search}
                  onChange={(e) => {
                    const value = e.target.value;
                    onFiltersChange((prev) => ({ ...prev, search: value, page: 1 }));
                  }}
                  placeholder="Search by question text, code, or keyword..."
                  aria-label="Search by question text, code, or keyword"
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-[#66799C] focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              <button
                type="button"
                data-testid="toggle-filters-btn"
                aria-expanded={filtersVisible}
                onClick={() => setFiltersVisible((v) => !v)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border shrink-0 cursor-pointer transition-colors ${
                  filtersVisible
                    ? isQuiz
                      ? 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white border-purple-400/40'
                      : 'bg-[#1E5EEB] hover:bg-[#1950CA] text-white border-blue-400/40'
                    : 'bg-slate-100 dark:bg-[#10192D] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#1F2D4B]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  Filters{activeFilters.length > 0 ? ` (${activeFilters.length})` : ''}
                </span>
              </button>
            </div>

            {/* 5 Filter Dropdowns (Subject, Class, Difficulty, Language, Question Type) */}
            {filtersVisible && (
              <div
                data-testid="bank-filter-dropdowns"
                className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2"
              >
                <select
                  aria-label="Subject filter"
                  value={filters.subjectId}
                  onChange={(e) =>
                    onFiltersChange((prev) => ({ ...prev, subjectId: e.target.value, page: 1 }))
                  }
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  <option value="">All Subjects</option>
                  {metadata.subjects.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Class filter"
                  value={filters.classId}
                  onChange={(e) =>
                    onFiltersChange((prev) => ({ ...prev, classId: e.target.value, page: 1 }))
                  }
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  <option value="">All Classes</option>
                  {metadata.classes.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Difficulty filter"
                  value={filters.difficultyId}
                  onChange={(e) =>
                    onFiltersChange((prev) => ({ ...prev, difficultyId: e.target.value, page: 1 }))
                  }
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  <option value="">All Difficulties</option>
                  {metadata.difficulties.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Language filter"
                  value={filters.languageId}
                  onChange={(e) =>
                    onFiltersChange((prev) => ({ ...prev, languageId: e.target.value, page: 1 }))
                  }
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  <option value="">All Languages</option>
                  {metadata.languages.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Question type filter"
                  value={filters.questionType}
                  onChange={(e) =>
                    onFiltersChange((prev) => ({ ...prev, questionType: e.target.value, page: 1 }))
                  }
                  className="col-span-2 sm:col-span-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0D1526] text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  <option value="">All Types</option>
                  <option value="single_choice">MCQ (Single Choice)</option>
                  <option value="multiple_choice">MSQ (Multiple Choice)</option>
                  <option value="true_false">True / False</option>
                </select>
              </div>
            )}

            {/* Active Filter Chips + Clear All */}
            {(activeFilters.length > 0 || filters.search.trim().length > 0) && (
              <div className="flex items-center flex-wrap gap-1.5">
                {activeFilters.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.reset}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                      isQuiz
                        ? 'bg-purple-500/12 text-purple-600 dark:text-purple-300 border-purple-500/30 hover:bg-purple-500/20'
                        : 'bg-blue-500/12 text-blue-600 dark:text-blue-300 border-blue-500/30 hover:bg-blue-500/20'
                    }`}
                  >
                    <span>{chip.label}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="clear-filters-btn"
                  onClick={handleClearFilters}
                  className="px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-colors"
                >
                  Clear All
                </button>
              </div>
            )}

            {/* Results Counter + Bulk Action + Available Toggle + Sorting */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-slate-500 dark:text-[#8697B8] tabular-nums">
                  Found{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {totalBankCount}
                  </span>{' '}
                  questions
                </span>

                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={filters.excludeReserved}
                    onChange={(e) =>
                      onFiltersChange((prev) => ({
                        ...prev,
                        excludeReserved: e.target.checked,
                        page: 1,
                      }))
                    }
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-[#2A3B61]"
                  />
                  <span>Available Only</span>
                </label>

                <label
                  data-testid="filter-mine-toggle"
                  className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(filters.onlyMine)}
                    onChange={(e) =>
                      onFiltersChange((prev) => ({
                        ...prev,
                        onlyMine: e.target.checked,
                        page: 1,
                      }))
                    }
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-[#2A3B61]"
                  />
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                    <span>Mine</span>
                  </span>
                </label>

                {checkedIds.size > 0 && (
                  <button
                    type="button"
                    disabled={bulkReserving}
                    onClick={handleBulkAdd}
                    className={`h-6.5 px-2.5 rounded-md text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                      isQuiz
                        ? 'bg-[#7C3AED] hover:bg-[#6D28D9]'
                        : 'bg-[#1D6BFF] hover:bg-[#155AE0]'
                    }`}
                  >
                    {bulkReserving && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Add Selected ({checkedIds.size})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-[#7889AB]">Sort:</span>
                <div className="relative">
                  <select
                    aria-label="Sort questions"
                    value={filters.sortBy}
                    onChange={(e) =>
                      onFiltersChange((prev) => ({
                        ...prev,
                        sortBy: e.target.value as BankFilterState['sortBy'],
                        page: 1,
                      }))
                    }
                    className="appearance-none h-7 pl-2 pr-6 rounded-md bg-transparent text-[11px] font-semibold text-slate-800 dark:text-slate-200 border border-transparent hover:border-slate-200 dark:hover:border-[#1E2C4A] focus:outline-none cursor-pointer"
                  >
                    <option value="relevance" className="dark:bg-[#0B1222]">
                      Latest / Relevance
                    </option>
                    <option value="difficulty_asc" className="dark:bg-[#0B1222]">
                      Difficulty (Easy → Hard)
                    </option>
                    <option value="marks_desc" className="dark:bg-[#0B1222]">
                      Marks (High → Low)
                    </option>
                    <option value="code_asc" className="dark:bg-[#0B1222]">
                      Question ID
                    </option>
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* Question Cards List */}
          <div className="space-y-2.5 flex-1">
            {loadingBank ? (
              <div data-testid="bank-loading-skeletons" className="space-y-2.5">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="rounded-xl border border-slate-200 dark:border-[#192642] bg-slate-50/60 dark:bg-[#0D1526] p-3.5 animate-pulse space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <div className="h-4 w-16 rounded bg-slate-200 dark:bg-[#192642]" />
                      <div className="h-4 w-12 rounded bg-slate-200 dark:bg-[#192642]" />
                      <div className="h-4 w-14 rounded bg-slate-200 dark:bg-[#192642]" />
                    </div>
                    <div className="h-4 w-5/6 rounded bg-slate-200 dark:bg-[#192642]" />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="h-3.5 rounded bg-slate-200 dark:bg-[#192642]" />
                      <div className="h-3.5 rounded bg-slate-200 dark:bg-[#192642]" />
                      <div className="h-3.5 rounded bg-slate-200 dark:bg-[#192642]" />
                      <div className="h-3.5 rounded bg-slate-200 dark:bg-[#192642]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : bankError ? (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-6 text-center">
                <p className="text-sm font-semibold text-rose-600 dark:text-rose-300">
                  Failed to load Question Bank
                </p>
                <p className="text-xs text-rose-500/90 mt-1">{bankError}</p>
                <button
                  type="button"
                  onClick={onRetryBank}
                  className="mt-3 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            ) : bankQuestions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#223152] bg-slate-50/70 dark:bg-[#0D1526] p-8 text-center">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No questions match your current filters
                </p>
                <p className="text-xs text-slate-500 dark:text-[#7D90B2] mt-1">
                  Reset search or filter selections, or switch to &quot;Create Question&quot; to add one.
                </p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-3 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer transition-colors"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              bankQuestions.map((question) => {
                const isAdded = selectedQuestionIds.has(question.id);
                const isLockedByOther =
                  !isAdded &&
                  question.isReserved &&
                  Boolean(question.reservedBySessionId) &&
                  question.reservedBySessionId !== currentSessionId;
                const isReserving = reservingIds.has(question.id);
                const isChecked = checkedIds.has(question.id);

                return (
                  <article
                    key={question.id}
                    data-testid={`bank-question-card-${question.id}`}
                    className={`rounded-xl border p-3 sm:px-3.5 sm:py-3 transition-colors ${
                      isAdded
                        ? isQuiz
                          ? 'border-purple-500/35 bg-purple-50/40 dark:bg-[#12132A]'
                          : 'border-blue-500/35 bg-blue-50/40 dark:bg-[#0E182F]'
                        : isLockedByOther
                        ? 'border-amber-500/30 bg-amber-500/[0.04] dark:bg-[#121423] opacity-85'
                        : 'border-slate-200 dark:border-[#192642] bg-slate-50/60 dark:bg-[#0D1526] hover:border-slate-300 dark:hover:border-[#283B64]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Left Checkbox + Card Content */}
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          disabled={isAdded || isLockedByOther || isReserving}
                          checked={isChecked}
                          onChange={() => toggleCheckbox(question.id)}
                          aria-label={`Select ${question.code}`}
                          className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 dark:border-[#2A3B61] bg-transparent text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        />

                        <div className="min-w-0 flex-1 space-y-1.5">
                          {/* Top Metadata Pills: ID, Type, Difficulty, Lock Badge */}
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                              {question.code}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25">
                              {question.type}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${getDifficultyClasses(
                                question.difficulty
                              )}`}
                            >
                              {question.difficulty}
                            </span>
                            {isLockedByOther && (
                              <span
                                title={
                                  question.reservedBySessionTitle
                                    ? `Reserved for ${question.reservedBySessionTitle}`
                                    : 'Reserved in another active session'
                                }
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                              >
                                <Lock className="w-2.5 h-2.5" />
                                <span>
                                  Locked{question.reservedBySessionCode ? ` (#${question.reservedBySessionCode})` : ''}
                                </span>
                              </span>
                            )}
                          </div>

                          {/* Complete Question Text */}
                          <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white leading-snug">
                            {question.statement}
                          </p>

                          {/* MCQ Options Row */}
                          {question.options.length > 0 && (
                            <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 pt-0.5">
                              {question.options.map((opt) => (
                                <div
                                  key={opt.key}
                                  className={`flex items-center gap-1.5 text-[11px] min-w-0 ${
                                    opt.isCorrect
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : 'text-slate-600 dark:text-[#96A7C6]'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 border ${
                                      opt.isCorrect
                                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-600 dark:text-emerald-300'
                                        : 'bg-slate-200/80 dark:bg-[#16213B] border-slate-300 dark:border-[#26365A] text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {opt.key}
                                  </span>
                                  <span className="truncate">{opt.text}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Footer Taxonomy & Marks */}
                          <div className="flex items-center flex-wrap gap-x-3.5 gap-y-1 pt-1 text-[10px] sm:text-[11px] text-slate-500 dark:text-[#788BAE]">
                            <span className="inline-flex items-center gap-1">
                              <Globe className="w-3 h-3 opacity-80" />
                              {question.subject || 'General'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Bookmark className="w-3 h-3 opacity-80" />
                              {question.classLevel || 'All Classes'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Languages className="w-3 h-3 opacity-80" />
                              {question.language}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Award className="w-3 h-3 opacity-80" />
                              +{question.positiveMarks.toFixed(2)} / -{question.negativeMarks.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right Actions Column: Preview & + Add */}
                      <div className="flex sm:flex-col items-stretch gap-1.5 shrink-0 sm:w-[96px] pl-6 sm:pl-0">
                        <button
                          type="button"
                          data-testid={`preview-bank-${question.id}`}
                          onClick={() => onPreviewQuestion(question)}
                          className="flex-1 sm:flex-none h-7.5 px-2.5 rounded-lg border border-slate-200 dark:border-[#243459] bg-white dark:bg-[#111A30] hover:bg-slate-100 dark:hover:bg-[#182544] text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-400" />
                          <span>Preview</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`add-bank-${question.id}`}
                          disabled={isAdded || isLockedByOther || isReserving}
                          onClick={() => onReserveQuestions([question.id])}
                          className={`flex-1 sm:flex-none h-7.5 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all duration-150 motion-reduce:transition-none ${
                            isAdded
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 cursor-default'
                              : isLockedByOther
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-not-allowed'
                              : isReserving
                              ? 'bg-blue-500/70 text-white border border-blue-400/30 cursor-wait'
                              : isQuiz
                              ? 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white border border-purple-400/30 shadow-xs cursor-pointer'
                              : 'bg-[#1D6BFF] hover:bg-[#155AE0] text-white border border-blue-400/30 shadow-xs cursor-pointer'
                          }`}
                        >
                          {isReserving ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Locking</span>
                            </>
                          ) : isAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Added</span>
                            </>
                          ) : isLockedByOther ? (
                            <>
                              <Lock className="w-3 h-3" />
                              <span>Reserved</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Pagination Footer */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-[#15203A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#7E90B2]">
            <span className="tabular-nums">
              Showing{' '}
              {totalBankCount === 0
                ? '0'
                : `${(filters.page - 1) * pageSize + 1}–${Math.min(
                    filters.page * pageSize,
                    totalBankCount
                  )}`}{' '}
              of {totalBankCount}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous page"
                disabled={filters.page <= 1 || loadingBank}
                onClick={() =>
                  onFiltersChange((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                }
                className="w-7 h-7 rounded-md border border-slate-200 dark:border-[#1E2C4A] bg-slate-50 dark:bg-[#0E1629] flex items-center justify-center text-slate-500 dark:text-slate-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {visiblePages.map((p, idx) =>
                p === 'ellipsis' ? (
                  <span key={`el-${idx}`} className="px-1 text-slate-400">
                    ...
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    aria-current={p === filters.page ? 'page' : undefined}
                    onClick={() => onFiltersChange((prev) => ({ ...prev, page: p }))}
                    className={`w-7 h-7 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                      p === filters.page
                        ? isQuiz
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-[#1D6BFF] text-white'
                        : 'border border-slate-200 dark:border-[#1E2C4A] bg-slate-50 dark:bg-[#0E1629] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#17233F]'
                    }`}
                  >
                    {p}
                  </button>
                )
              )}

              <button
                type="button"
                aria-label="Next page"
                disabled={filters.page >= totalPages || loadingBank}
                onClick={() =>
                  onFiltersChange((prev) => ({
                    ...prev,
                    page: Math.min(totalPages, prev.page + 1),
                  }))
                }
                className="w-7 h-7 rounded-md border border-slate-200 dark:border-[#1E2C4A] bg-slate-50 dark:bg-[#0E1629] flex items-center justify-center text-slate-500 dark:text-slate-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      ) : (
        /* Create Question Tab — Real Question Bank DB Creation + Automatic Session Reservation */
        <form
          data-testid="create-question-form"
          onSubmit={handleSubmitCreateQuestion}
          className="rounded-xl border border-slate-200 dark:border-[#1A2744] bg-slate-50/70 dark:bg-[#0D1526] p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-[#192642]">
            <div className="flex items-center gap-2">
              <Sparkles
                className={`w-4 h-4 ${isQuiz ? 'text-purple-500' : 'text-blue-500'}`}
              />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                Create New Question
              </h3>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
              Saves & Locks to Session
            </span>
          </div>

          {createError && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
              {createError}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Question Statement <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={draftStatement}
              onChange={(e) => setDraftStatement(e.target.value)}
              placeholder="Enter complete question text..."
              className="w-full rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] p-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Question Type
              </label>
              <select
                value={draftType}
                onChange={(e) =>
                  setDraftType(e.target.value as 'single_choice' | 'multiple_choice' | 'true_false')
                }
                className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="single_choice">MCQ (Single Choice)</option>
                <option value="multiple_choice">MSQ (Multiple Choice)</option>
                <option value="true_false">True / False</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Subject
              </label>
              <select
                value={draftSubjectId || metadata.subjects[0]?.id || ''}
                onChange={(e) => setDraftSubjectId(e.target.value)}
                className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] text-xs text-slate-800 dark:text-slate-100"
              >
                {metadata.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Class Level
              </label>
              <select
                value={draftClassId}
                onChange={(e) => setDraftClassId(e.target.value)}
                className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="">General / All Classes</option>
                {metadata.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Difficulty
              </label>
              <select
                value={resolvedCreateDiffId}
                onChange={(e) => setDraftDifficultyId(e.target.value)}
                className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] text-xs text-slate-800 dark:text-slate-100"
              >
                {metadata.difficulties.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Language
              </label>
              <select
                value={resolvedCreateLangId}
                onChange={(e) => setDraftLanguageId(e.target.value)}
                className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] text-xs text-slate-800 dark:text-slate-100"
              >
                {metadata.languages.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Marks
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={draftMarks}
                  onChange={(e) => setDraftMarks(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Negative
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={draftNegMarks}
                  onChange={(e) => setDraftNegMarks(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(draftType === 'true_false' ? draftOptions.slice(0, 2) : draftOptions).map((opt, idx) => (
              <div
                key={opt.key}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] px-2.5 py-1.5"
              >
                <input
                  type={draftType === 'multiple_choice' ? 'checkbox' : 'radio'}
                  name="draft-correct-option"
                  checked={opt.isCorrect}
                  onChange={() =>
                    setDraftOptions((prev) =>
                      prev.map((o, i) =>
                        draftType === 'multiple_choice'
                          ? i === idx
                            ? { ...o, isCorrect: !o.isCorrect }
                            : o
                          : { ...o, isCorrect: i === idx }
                      )
                    )
                  }
                  aria-label={`Mark Option ${opt.key} correct`}
                  className="text-emerald-500 cursor-pointer"
                />
                <span className="text-[11px] font-bold text-slate-500">{opt.key}.</span>
                <input
                  type="text"
                  value={opt.text}
                  onChange={(e) =>
                    setDraftOptions((prev) =>
                      prev.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o))
                    )
                  }
                  placeholder={
                    draftType === 'true_false'
                      ? idx === 0
                        ? 'True'
                        : 'False'
                      : `Option ${opt.key}`
                  }
                  className="flex-1 min-w-0 bg-transparent text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Solution Explanation (Optional)
            </label>
            <input
              type="text"
              value={draftExplanation}
              onChange={(e) => setDraftExplanation(e.target.value)}
              placeholder="Explain why the correct answer is right..."
              className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#091020] text-xs text-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCenterMode('bank')}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingQuestion}
              data-testid="submit-create-question-btn"
              className={`h-8 px-3.5 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors ${
                isQuiz ? 'bg-[#7C3AED] hover:bg-[#6D28D9]' : 'bg-[#1D6BFF] hover:bg-[#155AE0]'
              }`}
            >
              {creatingQuestion && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{creatingQuestion ? 'Saving & Locking...' : 'Create & Add to Session'}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
