'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  HelpCircle,
  Search,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Clock,
  Calendar,
  Layers,
  ArrowRight,
  Zap,
  ShieldCheck,
  MoveUp,
  MoveDown,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { LiveMock } from '@/types/mock';

interface QuizSessionBuilderProps {
  role: 'admin' | 'expert';
  initialQuiz?: LiveMock | null;
}

export default function QuizSessionBuilder({ role, initialQuiz }: QuizSessionBuilderProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Taxonomy Data from Database
  const [languagesDB, setLanguagesDB] = useState<any[]>([]);
  const [difficultiesDB, setDifficultiesDB] = useState<any[]>([]);
  const [classesDB, setClassesDB] = useState<any[]>([]);
  const [subjectsDB, setSubjectsDB] = useState<any[]>([]);
  const [examsDB, setExamsDB] = useState<any[]>([]);
  const [categoriesDB, setCategoriesDB] = useState<any[]>([]);

  // Bank search state
  const [bankAudienceTab, setBankAudienceTab] = useState<'ALL' | 'STUDENT' | 'ASPIRANT'>('ALL');
  const [searchBankQuery, setSearchBankQuery] = useState('');
  const [availableBank, setAvailableBank] = useState<any[]>([]);
  const [isSearchingBank, setIsSearchingBank] = useState(false);

  // Form Configuration State
  const [title, setTitle] = useState(initialQuiz?.title || '');
  const [description, setDescription] = useState(initialQuiz?.description || '');
  const [language, setLanguage] = useState(initialQuiz?.language || 'Bengali');
  const [targetRole, setTargetRole] = useState<'student' | 'aspirant' | 'all'>(
    (initialQuiz?.target_role as any) || 'all'
  );
  const [difficulty, setDifficulty] = useState(initialQuiz?.difficulty_level || 'Medium');
  const [durationMins, setDurationMins] = useState(initialQuiz?.est_duration_mins || 15);
  const [correctMarks, setCorrectMarks] = useState(
    initialQuiz?.total_marks && (initialQuiz as any).questions?.length
      ? (Number(initialQuiz.total_marks) / (initialQuiz as any).questions.length).toFixed(2)
      : '1.00'
  );
  const [negativeMarks, setNegativeMarks] = useState(
    initialQuiz ? String(initialQuiz.negative_marks || '0.00') : '0.00'
  );

  // Taxonomy IDs
  const [classId, setClassId] = useState(initialQuiz?.class_id || '');
  const [subjectId, setSubjectId] = useState(initialQuiz?.subject_id || '');
  const [examId, setExamId] = useState(initialQuiz?.exam_id || '');
  const [categoryId, setCategoryId] = useState(initialQuiz?.exam_category_id || '');

  // Selected questions list
  const [selectedQuestions, setSelectedQuestions] = useState<any[]>(
    (initialQuiz as any)?.questions?.map((q: any) => ({
      id: q.question_id || q.id,
      statement: q.question?.statement || q.statement || `Question Item`,
      question_code: q.question?.question_code || q.question_code || 'Q',
      difficulty: q.question?.difficulty || { name: 'Medium' },
    })) || []
  );

  // Schedule state
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const [examDate, setExamDate] = useState(
    initialQuiz?.scheduled_at ? new Date(initialQuiz.scheduled_at).toISOString().split('T')[0] : tomorrow
  );
  const [startTime, setStartTime] = useState(
    initialQuiz?.scheduled_at ? new Date(initialQuiz.scheduled_at).toISOString().slice(11, 16) : '12:00'
  );
  const [isInstantLive, setIsInstantLive] = useState(initialQuiz?.status === 'live');
  const [visibility, setVisibility] = useState<'public' | 'private'>(
    initialQuiz?.visibility === 'private' ? 'private' : 'public'
  );

  // 1. Fetch Taxonomy Options from Database
  useEffect(() => {
    async function fetchTaxonomy() {
      try {
        const res = await fetch('/api/admin/taxonomy/options');
        if (res.ok) {
          const data = await res.json();
          setLanguagesDB(data.languages || []);
          setDifficultiesDB(data.difficulties || []);
          setClassesDB(data.classes || []);
          setSubjectsDB(data.subjects || []);
          setExamsDB(data.exams || []);
          setCategoriesDB(data.categories || []);
        }
      } catch (err) {
        console.error('Failed to load taxonomy:', err);
      }
    }
    fetchTaxonomy();
  }, []);

  // 2. Fetch Questions from Question Bank
  useEffect(() => {
    async function fetchBank() {
      setIsSearchingBank(true);
      try {
        const params = new URLSearchParams();
        if (bankAudienceTab !== 'ALL') {
          params.set('audience', bankAudienceTab.toLowerCase());
        }
        if (searchBankQuery.trim()) {
          params.set('search', searchBankQuery.trim());
        }
        params.set('limit', '25');

        const res = await fetch(`/api/admin/questions?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setAvailableBank(data.questions || []);
        }
      } catch (err) {
        console.error('Failed to load question bank:', err);
      } finally {
        setIsSearchingBank(false);
      }
    }
    const timer = setTimeout(fetchBank, 300);
    return () => clearTimeout(timer);
  }, [bankAudienceTab, searchBankQuery]);

  // Question manipulation handlers
  const handleAddQuestion = (q: any) => {
    if (selectedQuestions.some(item => item.id === q.id)) return;
    setSelectedQuestions(prev => [...prev, q]);
  };

  const handleRemoveQuestion = (id: string) => {
    setSelectedQuestions(prev => prev.filter(q => q.id !== id));
  };

  const handleMoveQuestion = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === selectedQuestions.length - 1) return;

    setSelectedQuestions(prev => {
      const next = [...prev];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  // Validation
  const isMinimumQuestionsMet = selectedQuestions.length >= 3;
  const canPublish = isMinimumQuestionsMet && title.trim().length > 0;

  // Submit Handler
  const handlePublishQuiz = async () => {
    if (!title.trim()) {
      setError('Please provide a title for the Quiz Session.');
      return;
    }
    if (!isMinimumQuestionsMet) {
      setError(`A minimum of 3 questions is required to publish a Quiz (Selected: ${selectedQuestions.length}).`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const totalMarksCalc = selectedQuestions.length * Number(correctMarks || 1);
      const payload = {
        session_type: 'quiz',
        title: title.trim(),
        description: description.trim() || null,
        language,
        target_role: targetRole,
        difficulty_level: difficulty,
        est_duration_mins: durationMins,
        total_marks: totalMarksCalc,
        negative_marks: Number(negativeMarks || 0),
        status: isInstantLive ? 'live' : 'scheduled',
        class_id: classId || null,
        subject_id: subjectId || null,
        exam_id: examId || null,
        exam_category_id: categoryId || null,
        question_ids: selectedQuestions.map(q => q.id),
        schedule: {
          exam_type: isInstantLive ? 'instant' : 'scheduled',
          exam_date: isInstantLive ? new Date().toISOString().split('T')[0] : examDate,
          start_time: isInstantLive ? '00:00' : startTime,
          duration_mins: durationMins,
          grace_time_mins: 5,
        },
      };

      const isEdit = Boolean(initialQuiz?.id);
      const endpoint = isEdit
        ? role === 'admin'
          ? `/api/admin/mocks/${initialQuiz!.id}`
          : `/api/expert/mocks/${initialQuiz!.id}`
        : role === 'admin'
        ? '/api/admin/mocks'
        : '/api/expert/mocks';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save Quiz Session.');
      }

      // Successfully created quiz session
      const targetPath = role === 'admin' ? '/admin/mocks?tab=quiz' : '/expert/mocks?tab=quiz';
      router.push(targetPath);
    } catch (err: any) {
      console.error('[QuizSessionBuilder] Error:', err);
      setError(err.message || 'Failed to publish Quiz Session.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070d19] text-slate-100 flex flex-col font-sans">
      {/* Studio Header */}
      <div className="bg-[#0b132b]/80 border-b border-slate-800 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 sticky top-0 z-40 backdrop-blur-md">
        <div>
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-purple-600/20 text-purple-400 border border-purple-500/30">
              <Zap className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-white tracking-tight">
                  {initialQuiz?.id ? 'Edit Quiz Session' : 'Quiz Session Studio'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-950 text-purple-300 border border-purple-800 uppercase">
                  QUIZ MODE
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800 uppercase flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> DIRECT ACTIVATION
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {initialQuiz?.id
                  ? 'Update quiz parameters, modify question selections, and adjust schedule.'
                  : 'Fast-paced interactive quiz orchestration. Direct publishing enabled without administrative delays.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="px-4 py-2 bg-[#1b2438] hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-bold transition border border-slate-700/60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePublishQuiz}
            disabled={loading || !canPublish}
            className={`px-6 py-2.5 rounded-xl font-bold text-xs shadow-lg transition flex items-center gap-2 ${
              canPublish
                ? 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-600/30'
                : 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed opacity-60'
            }`}
          >
            {loading ? (
              <span>Publishing...</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                {initialQuiz?.id
                  ? 'Save Quiz Changes'
                  : role === 'admin'
                  ? 'Publish & Schedule Quiz'
                  : 'Publish & Schedule Quiz (Direct Activation)'}
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-6 mt-4 p-3 bg-red-950/40 border border-red-800 rounded-xl text-xs text-red-400 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
        </div>
      )}

      {/* Main Studio 3-Column Grid */}
      <div className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* COLUMN 1: CONFIGURATION & TAXONOMY (3 Cols) */}
        <div className="lg:col-span-3 bg-[#0f172a] border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <Layers className="w-4 h-4 text-purple-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              1. Quiz Parameters
            </h2>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto pr-1">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Quiz Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Weekly Indian History Rapid Quiz"
                className="w-full px-3 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Description (Optional)
              </label>
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Brief summary or instructions for students..."
                rows={2}
                className="w-full px-3 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Target Audience
                </label>
                <select
                  value={targetRole}
                  onChange={e => setTargetRole(e.target.value as any)}
                  className="w-full px-2.5 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="all">All Users</option>
                  <option value="student">Students</option>
                  <option value="aspirant">Aspirants</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Language
                </label>
                <select
                  value={language}
                  onChange={e => setLanguage(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="Bengali">Bengali</option>
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                </select>
              </div>
            </div>

            {/* Taxonomy Dropdowns */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Subject
              </label>
              <select
                value={subjectId}
                onChange={e => setSubjectId(e.target.value)}
                className="w-full px-2.5 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="">-- All Subjects --</option>
                {subjectsDB.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Class (Optional)
                </label>
                <select
                  value={classId}
                  onChange={e => setClassId(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="">-- Optional --</option>
                  {classesDB.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Exam Category
                </label>
                <select
                  value={categoryId}
                  onChange={e => setCategoryId(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="">-- Optional --</option>
                  {categoriesDB.map(cat => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quiz Scoring & Duration */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Duration
                </label>
                <div className="flex items-center gap-1 bg-[#1b2438] border border-slate-700/60 rounded-xl px-2 py-1.5">
                  <input
                    type="number"
                    min={3}
                    max={120}
                    value={durationMins}
                    onChange={e => setDurationMins(Math.max(3, parseInt(e.target.value, 10) || 15))}
                    className="w-full bg-transparent text-xs text-white focus:outline-none font-bold"
                  />
                  <span className="text-[10px] text-slate-400">m</span>
                </div>
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Marks/Q
                </label>
                <input
                  type="text"
                  value={correctMarks}
                  onChange={e => setCorrectMarks(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white font-bold text-center focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Negative
                </label>
                <input
                  type="text"
                  value={negativeMarks}
                  onChange={e => setNegativeMarks(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white font-bold text-center focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* COLUMN 2: QUESTION BANK SELECTION (5 Cols) */}
        <div className="lg:col-span-5 bg-[#0f172a] border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-purple-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                2. Select From Question Bank
              </h2>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">
              {availableBank.length} Available
            </span>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchBankQuery}
              onChange={e => setSearchBankQuery(e.target.value)}
              placeholder="Search by topic or statement..."
              className="w-full pl-9 pr-3 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          {/* Role Filter Tabs */}
          <div className="grid grid-cols-3 p-1 bg-[#1b2438] rounded-xl border border-slate-700/60 text-[10px] font-bold">
            {(['ALL', 'STUDENT', 'ASPIRANT'] as const).map(tab => (
              <button
                key={tab}
                type="button"
                onClick={() => setBankAudienceTab(tab)}
                className={`py-1.5 rounded-lg transition ${
                  bankAudienceTab === tab
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Question Cards List */}
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 max-h-[560px]">
            {isSearchingBank ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading Question Bank...</div>
            ) : availableBank.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No questions found matching search criteria.
              </div>
            ) : (
              availableBank.map(q => {
                const isSelected = selectedQuestions.some(item => item.id === q.id);
                return (
                  <div
                    key={q.id}
                    className={`p-3 rounded-xl border transition flex flex-col gap-2 ${
                      isSelected
                        ? 'bg-purple-950/20 border-purple-800/60 opacity-60'
                        : 'bg-[#1b2438] border-slate-700/60 hover:border-purple-500/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-slate-800 text-slate-300">
                          {q.question_code || 'Q'}
                        </span>
                        {q.difficulty?.name && (
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                            q.difficulty.name === 'Easy'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                              : q.difficulty.name === 'Medium'
                              ? 'bg-amber-950 text-amber-400 border border-amber-800'
                              : 'bg-rose-950 text-rose-400 border border-rose-800'
                          }`}>
                            {q.difficulty.name}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddQuestion(q)}
                        disabled={isSelected}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition ${
                          isSelected
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : 'bg-purple-600 hover:bg-purple-700 text-white'
                        }`}
                      >
                        {isSelected ? 'Added' : <><Plus className="w-3 h-3" /> Add</>}
                      </button>
                    </div>

                    <p className="text-xs text-slate-200 line-clamp-2 leading-relaxed">
                      {q.statement || 'Question content'}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* COLUMN 3: SELECTED QUIZ QUESTIONS & SCHEDULING (4 Cols) */}
        <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                3. Attached Quiz Questions
              </h2>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold ${
                isMinimumQuestionsMet
                  ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                  : 'bg-amber-950/80 text-amber-400 border border-amber-800'
              }`}
            >
              {selectedQuestions.length} / 3 min
            </span>
          </div>

          {/* Selected Questions List */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[380px]">
            {selectedQuestions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No questions selected yet. Pick at least 3 questions from the Question Bank.
              </div>
            ) : (
              selectedQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-purple-950 text-purple-400 border border-purple-800 text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                      {idx + 1}
                    </span>
                    <p className="text-xs text-slate-200 truncate flex-1">
                      {q.statement || q.question_code}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveQuestion(idx, 'up')}
                      disabled={idx === 0}
                      className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                    >
                      <MoveUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveQuestion(idx, 'down')}
                      disabled={idx === selectedQuestions.length - 1}
                      className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                    >
                      <MoveDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(q.id)}
                      className="p-1 text-rose-400 hover:text-rose-300 ml-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Quick Schedule Options */}
          <div className="p-3 bg-[#1b2438] border border-slate-700/60 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-purple-400" /> Instant Live Launch
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInstantLive}
                  onChange={e => setIsInstantLive(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
              </label>
            </div>

            {!isInstantLive && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-700/60">
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Exam Date
                  </label>
                  <input
                    type="date"
                    value={examDate}
                    onChange={e => setExamDate(e.target.value)}
                    className="w-full px-2 py-1.5 bg-[#0f172a] border border-slate-700 rounded-lg text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={e => setStartTime(e.target.value)}
                    className="w-full px-2 py-1.5 bg-[#0f172a] border border-slate-700 rounded-lg text-xs text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Expert Direct Publishing Guarantee */}
          {role === 'expert' && (
            <div className="p-3 bg-purple-950/40 border border-purple-800/60 rounded-xl text-xs text-purple-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-purple-400" />
              <span>
                <strong>Expert Studio Privilege:</strong> Quiz sessions bypass administrative approval and activate directly for your candidates.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

