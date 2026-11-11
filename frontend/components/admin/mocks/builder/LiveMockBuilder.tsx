'use me';
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  HelpCircle, Search, Plus, Trash2, Check, AlertCircle, X, Image as ImageIcon, 
  Sigma, Bold, Eye, Sparkles, ArrowRight, Upload, MoveUp, MoveDown, Layers, CheckCircle2
} from 'lucide-react';
import { LiveMock } from '@/types/mock';
import ScheduleMockWizardModal from './ScheduleMockWizardModal';

interface LiveMockBuilderProps {
  initialMock?: LiveMock | null;
  role: 'admin' | 'expert';
}

export default function LiveMockBuilder({ initialMock, role }: LiveMockBuilderProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Question Bank Role Filter Tabs (ALL, STUDENT, ASPIRANT)
  const [bankAudienceTab, setBankAudienceTab] = useState<'ALL' | 'STUDENT' | 'ASPIRANT'>('ALL');
  const [searchBankQuery, setSearchBankQuery] = useState('');
  const [availableBank, setAvailableBank] = useState<any[]>([]);
  const [isSearchingBank, setIsSearchingBank] = useState(false);

  // Taxonomy Data from Database
  const [languagesDB, setLanguagesDB] = useState<any[]>([]);
  const [difficultiesDB, setDifficultiesDB] = useState<any[]>([]);
  const [classesDB, setClassesDB] = useState<any[]>([]);
  const [subjectsDB, setSubjectsDB] = useState<any[]>([]);
  const [examsDB, setExamsDB] = useState<any[]>([]);
  const [categoriesDB, setCategoriesDB] = useState<any[]>([]);

  // Configuration State
  const [formData, setFormData] = useState({
    title: initialMock?.title || 'Automated Test Live Mock',
    mock_code: initialMock?.mock_code || `LM-${Date.now().toString().slice(-6)}`,
    language: initialMock?.language || 'Bengali',
    target_role: initialMock?.target_role || 'student', // student | aspirant
    difficulty: initialMock?.difficulty_level || 'Medium',
    correct_marks: '1.00',
    negative_marks: '0.33',
    class_id: '',
    subject_id: '',
    exam_id: '',
    category_id: '',
    exam_subject_id: '',
  });

  // Content Mode Switcher: TEXT | IMAGE | MIX
  const [contentMode, setContentMode] = useState<'TEXT' | 'IMAGE' | 'MIX'>('TEXT');

  // Active Question Editor State
  const [questionText, setQuestionText] = useState('');
  const [questionImage, setQuestionImage] = useState<string | null>(null);
  
  const [options, setOptions] = useState([
    { key: 'A', text: '', image: null as string | null, isCorrect: false },
    { key: 'B', text: '', image: null as string | null, isCorrect: false },
    { key: 'C', text: '', image: null as string | null, isCorrect: false },
    { key: 'D', text: '', image: null as string | null, isCorrect: false },
  ]);

  const [explanationText, setExplanationText] = useState('');
  const [explanationImage, setExplanationImage] = useState<string | null>(null);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);

  // Attached Mock List State
  const [mockList, setMockList] = useState<any[]>(
    initialMock?.questions?.map((q, idx) => ({
      id: q.question_id || `q_${idx}`,
      statement: q.question?.statement || `Question Item #${idx + 1}`,
      question_code: q.question?.question_code || `00${idx + 1}`,
      options: [
        { key: 'A', text: 'Option A', image: null, isCorrect: true },
        { key: 'B', text: 'Option B', image: null, isCorrect: false },
        { key: 'C', text: 'Option C', image: null, isCorrect: false },
        { key: 'D', text: 'Option D', image: null, isCorrect: false },
      ],
      marks: q.marks_override || q.question?.marks || 1,
    })) || []
  );

  // Question Preview Drawer State
  const [isPreviewDrawerOpen, setIsPreviewDrawerOpen] = useState(false);
  const [previewActiveIndex, setPreviewActiveIndex] = useState(0);

  // Schedule Wizard Modal State
  const [isWizardModalOpen, setIsWizardModalOpen] = useState(false);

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
        console.error('Failed to load taxonomy options from DB', err);
      }
    }
    fetchTaxonomy();
  }, []);

  // 2. Fetch Real Database Question Bank (RED Section)
  useEffect(() => {
    async function fetchBank() {
      setIsSearchingBank(true);
      try {
        const res = await fetch(
          `/api/admin/questions?audience=${bankAudienceTab}&search=${encodeURIComponent(searchBankQuery)}&limit=15`
        );
        if (res.ok) {
          const data = await res.json();
          setAvailableBank(data.questions || []);
        }
      } catch (err) {
        console.error('Failed to query Question Bank', err);
      } finally {
        setIsSearchingBank(false);
      }
    }

    const timer = setTimeout(fetchBank, 300);
    return () => clearTimeout(timer);
  }, [bankAudienceTab, searchBankQuery]);

  // 3. Question Bank ADD (+) Action — Load Question Metadata into Configuration & Content
  const handleSelectBankQuestion = (q: any) => {
    setActiveQuestionId(q.id);

    // Load question into Content Editor (Yellow Section)
    setQuestionText(q.statement || '');
    setExplanationText(q.explanation || '');
    setQuestionImage(q.question_image || null);
    setExplanationImage(q.explanation_image || null);

    // Load options with independent image media
    if (q.options && q.options.length > 0) {
      setOptions(
        q.options.map((opt: any, idx: number) => ({
          key: opt.option_key || String.fromCharCode(65 + idx),
          text: opt.option_text || '',
          image: opt.image || null,
          isCorrect: opt.is_correct || false,
        }))
      );
    }

    // Auto-detect mode if media exists
    if (q.question_image || q.options?.some((o: any) => o.image)) {
      setContentMode('MIX');
    }

    // Auto-populate Configuration from selected Question Bank record metadata!
    setFormData(prev => ({
      ...prev,
      language: q.language || prev.language,
      difficulty: q.difficulty || prev.difficulty,
      target_role: q.target_role || prev.target_role,
      class_id: q.class_id || prev.class_id,
      subject_id: q.subject_id || prev.subject_id,
      category_id: q.category_id || prev.category_id,
      exam_subject_id: q.subject_id || prev.exam_subject_id,
      correct_marks: String(q.marks || '1.00'),
      negative_marks: String(q.negative_marks || '0.33'),
    }));
  };

  // 4. Image Upload Handler
  const handleImageUpload = async (
    file: File,
    target: 'question' | 'explanation' | number
  ) => {
    const uploadData = new FormData();
    uploadData.append('file', file);

    try {
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: uploadData,
      });
      const data = await res.json();

      if (res.ok && data.url) {
        if (target === 'question') {
          setQuestionImage(data.url);
        } else if (target === 'explanation') {
          setExplanationImage(data.url);
        } else if (typeof target === 'number') {
          const newOpts = [...options];
          newOpts[target].image = data.url;
          setOptions(newOpts);
        }
      } else {
        alert('Image upload failed: ' + (data.error || 'Server error'));
      }
    } catch (err) {
      console.error(err);
      alert('Error uploading image file.');
    }
  };

  // 5. Add Current Active Question to Mock List
  const handleAddQuestionToMockList = () => {
    if (contentMode === 'TEXT' && !questionText.trim()) {
      setError('Please provide text content for the question.');
      return;
    }

    if (contentMode === 'IMAGE' && !questionImage) {
      setError('Please upload an image for the question.');
      return;
    }

    const hasCorrectAnswer = options.some(opt => opt.isCorrect);
    if (!hasCorrectAnswer) {
      setError('Please select the correct answer key circle among the options.');
      return;
    }

    setError(null);

    const newQuestionItem = {
      id: activeQuestionId || `q_${Date.now()}`,
      statement: questionText || 'Question Image Content',
      question_code: `00${mockList.length + 1}`,
      question_image: questionImage,
      options,
      explanation: explanationText,
      explanation_image: explanationImage,
      marks: Number(formData.correct_marks),
    };

    // Check if already in list -> update, else add
    setMockList(prev => {
      const existingIdx = prev.findIndex(item => item.id === newQuestionItem.id);
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = newQuestionItem;
        return updated;
      }
      return [...prev, newQuestionItem];
    });

    // Clear active editor
    setQuestionText('');
    setQuestionImage(null);
    setExplanationText('');
    setExplanationImage(null);
    setActiveQuestionId(null);
    setOptions([
      { key: 'A', text: '', image: null, isCorrect: false },
      { key: 'B', text: '', image: null, isCorrect: false },
      { key: 'C', text: '', image: null, isCorrect: false },
      { key: 'D', text: '', image: null, isCorrect: false },
    ]);
  };

  const isMinimumQuestionsMet = mockList.length >= 10;

  return (
    <div className="min-h-screen bg-[#070d19] text-slate-100 flex flex-col justify-between p-6 relative">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between bg-[#0f172a] border border-slate-800 rounded-2xl px-6 py-4 mb-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-xl">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-lg font-bold text-white">Live Mock Question Builder</h1>
              <span className="px-3 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-950 text-blue-400 border border-blue-800">
                Mock ID: {formData.mock_code}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="px-3 py-1 bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 rounded-full text-[11px] font-bold tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            SYSTEM SYNC ENABLED
          </span>
          <button
            onClick={() => router.back()}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-950/40 border border-red-800 rounded-xl text-xs text-red-400 mb-4 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* Main 3-Panel Split View Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
        {/* RED PANEL: REAL DATABASE QUESTION BANK (3 Cols) */}
        <div className="lg:col-span-3 bg-[#0f172a] border border-slate-800/80 rounded-2xl p-4 flex flex-col gap-4 shadow-xl">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchBankQuery}
              onChange={e => setSearchBankQuery(e.target.value)}
              placeholder="Search Bank..."
              className="w-full pl-9 pr-3 py-2 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Role Filter Tabs (ALL, STUDENT, ASPIRANT) */}
          <div className="grid grid-cols-3 p-1 bg-[#1b2438] rounded-xl border border-slate-700/60 text-[10px] font-bold">
            {(['ALL', 'STUDENT', 'ASPIRANT'] as const).map(tab => (
              <button
                key={tab}
                type="button"
                onClick={() => setBankAudienceTab(tab)}
                className={`py-1.5 rounded-lg transition ${
                  bankAudienceTab === tab
                    ? 'bg-blue-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Question Cards List */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[620px]">
            {isSearchingBank ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading database questions...</div>
            ) : availableBank.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No questions found in Question Bank for selected filters.
              </div>
            ) : (
              availableBank.map(q => {
                const isAdded = mockList.some(m => m.id === q.id);
                return (
                  <div
                    key={q.id}
                    className={`p-3 rounded-xl border space-y-2 transition ${
                      isAdded
                        ? 'bg-blue-950/20 border-blue-800/60'
                        : 'bg-[#1b2438]/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-blue-900/60 text-blue-300">
                          #{q.question_code}
                        </span>
                        <span className="text-[10px] text-slate-400 truncate">{q.subject_name || 'General'}</span>
                        <span className="text-[10px] text-slate-500">{q.language}</span>
                      </div>

                      <button
                        onClick={() => handleSelectBankQuestion(q)}
                        disabled={isAdded}
                        className={`p-1 rounded-lg text-xs font-medium transition flex items-center gap-1 ${
                          isAdded
                            ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800 cursor-default px-2 py-0.5 text-[10px]'
                            : 'bg-blue-600 hover:bg-blue-700 text-white'
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <Check className="w-3 h-3" /> Added
                          </>
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <p className="text-xs font-semibold text-white line-clamp-2">{q.statement}</p>

                    {/* Creator Metadata */}
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/60">
                      <div className="flex items-center gap-1.5">
                        {q.creator?.avatar_url ? (
                          <img
                            src={q.creator.avatar_url}
                            alt="Creator"
                            className="w-4 h-4 rounded-full object-cover"
                          />
                        ) : (
                          <span className="w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[8px] font-bold">
                            {q.creator?.name?.[0] || 'A'}
                          </span>
                        )}
                        <span className="font-medium text-slate-300 truncate max-w-[90px]">{q.creator?.name || 'Creator'}</span>
                        <span className="text-[9px] font-bold text-purple-400 uppercase">
                          {q.creator?.role || 'EXPERT'}
                        </span>
                      </div>
                      <span className="px-1.5 py-0.5 bg-amber-950/60 text-amber-400 border border-amber-800/40 rounded text-[9px] font-bold">
                        {q.difficulty}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* GREEN PANEL: DYNAMIC CONFIGURATION WORKFLOW (4 Cols) */}
        <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 space-y-5 shadow-xl">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-400 border-b border-slate-800 pb-3">
            CONFIGURATION
          </h2>

          {/* LANGUAGE (From Database) */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">LANGUAGE</label>
            <div className="grid grid-cols-2 p-1 bg-[#1b2438] rounded-xl border border-slate-700/60">
              {languagesDB.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, language: 'Bengali' })}
                    className={`py-2 text-xs font-bold rounded-lg transition ${formData.language === 'Bengali' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'}`}
                  >
                    Bengali
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, language: 'English' })}
                    className={`py-2 text-xs font-bold rounded-lg transition ${formData.language === 'English' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'}`}
                  >
                    English
                  </button>
                </>
              ) : (
                languagesDB.map(lang => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setFormData({ ...formData, language: lang.name })}
                    className={`py-2 text-xs font-bold rounded-lg transition ${
                      formData.language === lang.name ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang.name}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* TARGET ROLE (STUDENT vs ASPIRANT) */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">TARGET ROLE</label>
            <div className="grid grid-cols-2 p-1 bg-[#1b2438] rounded-xl border border-slate-700/60">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, target_role: 'student' })}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  formData.target_role === 'student' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                STUDENT
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, target_role: 'aspirant' })}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  formData.target_role === 'aspirant' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                ASPIRANT
              </button>
            </div>
          </div>

          {/* DIFFICULTY */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">DIFFICULTY</label>
            <div className="grid grid-cols-3 p-1 bg-[#1b2438] rounded-xl border border-slate-700/60">
              {['Easy', 'Medium', 'Hard'].map(diff => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setFormData({ ...formData, difficulty: diff as any })}
                  className={`py-2 text-xs font-bold rounded-lg transition ${
                    formData.difficulty === diff ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          {/* CORRECT & NEGATIVE MARKS */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">CORRECT MARKS</label>
              <input
                type="text"
                value={formData.correct_marks}
                onChange={e => setFormData({ ...formData, correct_marks: e.target.value })}
                className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">NEGATIVE MARKS</label>
              <input
                type="text"
                value={formData.negative_marks}
                onChange={e => setFormData({ ...formData, negative_marks: e.target.value })}
                className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* STUDENT WORKFLOW: CLASS LEVEL & SUBJECT */}
          {formData.target_role === 'student' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">CLASS LEVEL</label>
                <select
                  value={formData.class_id}
                  onChange={e => setFormData({ ...formData, class_id: e.target.value })}
                  className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-semibold text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Class</option>
                  {classesDB.map(cls => (
                    <option key={cls.id} value={cls.id}>{cls.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">SUBJECT</label>
                <select
                  disabled={!formData.class_id}
                  value={formData.subject_id}
                  onChange={e => setFormData({ ...formData, subject_id: e.target.value })}
                  className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-semibold text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-40"
                >
                  <option value="">Select Subject</option>
                  {subjectsDB.map(sbj => (
                    <option key={sbj.id} value={sbj.id}>{sbj.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* ASPIRANT WORKFLOW: EXAM CATEGORY & EXAM SUBJECT */}
          {formData.target_role === 'aspirant' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">EXAM TYPE / CATEGORY</label>
                <select
                  value={formData.category_id}
                  onChange={e => setFormData({ ...formData, category_id: e.target.value })}
                  className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-semibold text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Exam Category</option>
                  {categoriesDB.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">EXAM SUBJECT</label>
                <select
                  disabled={!formData.category_id}
                  value={formData.exam_subject_id}
                  onChange={e => setFormData({ ...formData, exam_subject_id: e.target.value })}
                  className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-semibold text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-40"
                >
                  <option value="">Select Exam Subject</option>
                  {subjectsDB.map(sbj => (
                    <option key={sbj.id} value={sbj.id}>{sbj.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* YELLOW PANEL: QUESTION CONTENT & OPTIONS EDITOR (5 Cols) */}
        <div className="lg:col-span-5 bg-[#0f172a] border border-slate-800/80 rounded-2xl p-5 space-y-5 shadow-xl flex flex-col justify-between">
          <div className="space-y-5">
            {/* Header Toolbar & Mode Switcher (TEXT | IMAGE | MIX) */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">QUESTION CONTENT</h2>
              
              <div className="grid grid-cols-3 p-1 bg-[#1b2438] rounded-xl border border-slate-700/60 text-[10px] font-bold">
                {(['TEXT', 'IMAGE', 'MIX'] as const).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setContentMode(mode)}
                    className={`px-2.5 py-1 rounded-lg transition ${
                      contentMode === mode ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* QUESTION EDITOR */}
            {(contentMode === 'TEXT' || contentMode === 'MIX') && (
              <textarea
                rows={4}
                value={questionText}
                onChange={e => setQuestionText(e.target.value)}
                placeholder="Type your question here..."
                className="w-full px-4 py-3 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            )}

            {(contentMode === 'IMAGE' || contentMode === 'MIX') && (
              <div className="p-4 bg-[#1b2438] border-2 border-dashed border-slate-700/60 rounded-xl text-center space-y-2">
                {questionImage ? (
                  <div className="relative group max-h-40 overflow-hidden rounded-lg">
                    <img src={questionImage} alt="Question Media" className="w-full object-cover max-h-40" />
                    <button
                      onClick={() => setQuestionImage(null)}
                      className="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-lg opacity-0 group-hover:opacity-100 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="cursor-pointer block space-y-1">
                    <Upload className="w-6 h-6 text-blue-400 mx-auto" />
                    <span className="text-xs text-slate-300 font-medium block">Click or Drag Question Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={e => e.target.files?.[0] && handleImageUpload(e.target.files[0], 'question')}
                    />
                  </label>
                )}
              </div>
            )}

            {/* OPTIONS SECTION (WITH INDEPENDENT MEDIA PER OPTION) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">OPTIONS</h3>
                <span className="text-[10px] text-slate-500">Check the circle for correct answer</span>
              </div>

              {/* 2x2 Grid */}
              <div className="grid grid-cols-2 gap-3">
                {options.map((opt, idx) => (
                  <div
                    key={opt.key}
                    className="p-3 bg-[#1b2438] border border-slate-700/60 rounded-xl space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-400 text-xs">{opt.key}</span>
                      <input
                        type="radio"
                        name="correct_option"
                        checked={opt.isCorrect}
                        onChange={() => {
                          const newOpts = options.map((o, i) => ({ ...o, isCorrect: i === idx }));
                          setOptions(newOpts);
                        }}
                        className="w-4 h-4 text-blue-600 border-slate-600 bg-slate-800 cursor-pointer"
                      />
                    </div>

                    {(contentMode === 'TEXT' || contentMode === 'MIX') && (
                      <input
                        type="text"
                        value={opt.text}
                        onChange={e => {
                          const newOpts = [...options];
                          newOpts[idx].text = e.target.value;
                          setOptions(newOpts);
                        }}
                        placeholder={`Option ${opt.key}`}
                        className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                      />
                    )}

                    {(contentMode === 'IMAGE' || contentMode === 'MIX') && (
                      <div className="space-y-1">
                        {opt.image ? (
                          <div className="relative group max-h-20 overflow-hidden rounded-lg">
                            <img src={opt.image} alt={`Option ${opt.key}`} className="w-full object-cover max-h-20" />
                            <button
                              type="button"
                              onClick={() => {
                                const newOpts = [...options];
                                newOpts[idx].image = null;
                                setOptions(newOpts);
                              }}
                              className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded opacity-0 group-hover:opacity-100 transition text-[9px]"
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <label className="cursor-pointer block text-[10px] text-blue-400 hover:underline">
                            + Add Option {opt.key} Image
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={e => e.target.files?.[0] && handleImageUpload(e.target.files[0], idx)}
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Prominent Add Button */}
            <button
              onClick={handleAddQuestionToMockList}
              className="w-full py-3 bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 transition flex items-center justify-center gap-2"
            >
              + ADD TO MOCK LIST
            </button>

            {/* EXPLANATION */}
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">EXPLANATION</h3>
              {(contentMode === 'TEXT' || contentMode === 'MIX') && (
                <textarea
                  rows={2}
                  value={explanationText}
                  onChange={e => setExplanationText(e.target.value)}
                  placeholder="Explain the reasoning for the correct answer..."
                  className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              )}

              {(contentMode === 'IMAGE' || contentMode === 'MIX') && (
                <div className="p-3 bg-[#1b2438] border-2 border-dashed border-slate-700/60 rounded-xl text-center space-y-1">
                  {explanationImage ? (
                    <div className="relative group max-h-24 overflow-hidden rounded-lg">
                      <img src={explanationImage} alt="Explanation Media" className="w-full object-cover max-h-24" />
                      <button
                        onClick={() => setExplanationImage(null)}
                        className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded opacity-0 group-hover:opacity-100 transition text-[9px]"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer block text-[10px] text-blue-400 hover:underline">
                      + Upload Explanation Image
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={e => e.target.files?.[0] && handleImageUpload(e.target.files[0], 'explanation')}
                      />
                    </label>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SLIDE-OUT QUESTION PREVIEW DRAWER */}
      {isPreviewDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex justify-end animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-[#0f172a] border-l border-slate-800 h-full p-6 space-y-6 flex flex-col justify-between shadow-2xl animate-in slide-in-from-right duration-300">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Eye className="w-4 h-4 text-blue-400" /> QUESTION PREVIEW
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Candidate view of attached questions ({mockList.length} total)
                </p>
              </div>
              <button
                onClick={() => setIsPreviewDrawerOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Question Selector List & Active Candidate View */}
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {mockList.length === 0 ? (
                <div className="p-12 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                  No questions added to the mock list yet.
                </div>
              ) : (
                <>
                  {/* Item Pills */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-2">
                    {mockList.map((item, idx) => (
                      <button
                        key={item.id || idx}
                        onClick={() => setPreviewActiveIndex(idx)}
                        className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition whitespace-nowrap ${
                          previewActiveIndex === idx
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                        }`}
                      >
                        Q{idx + 1}
                      </button>
                    ))}
                  </div>

                  {/* Active Question Card (Candidate View) */}
                  {mockList[previewActiveIndex] && (
                    <div className="p-4 bg-[#1b2438] border border-slate-700/60 rounded-xl space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-blue-400">
                          Question {previewActiveIndex + 1} of {mockList.length}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {mockList[previewActiveIndex].marks || 1} Marks
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-white">
                        {mockList[previewActiveIndex].statement}
                      </p>

                      {mockList[previewActiveIndex].question_image && (
                        <img
                          src={mockList[previewActiveIndex].question_image}
                          alt="Preview"
                          className="w-full rounded-lg max-h-48 object-cover"
                        />
                      )}

                      {/* Options List */}
                      <div className="space-y-2">
                        {mockList[previewActiveIndex].options?.map((opt: any) => (
                          <div
                            key={opt.key}
                            className="p-2.5 bg-slate-900/60 border border-slate-800 rounded-lg text-xs text-slate-300 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-5 h-5 rounded-full bg-slate-800 text-slate-400 font-bold text-[10px] flex items-center justify-center">
                                {opt.key}
                              </span>
                              <span>{opt.text || `Option ${opt.key}`}</span>
                            </div>
                            {opt.image && (
                              <img src={opt.image} alt="" className="w-10 h-10 object-cover rounded" />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <button
              onClick={() => setIsPreviewDrawerOpen(false)}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition"
            >
              Close Preview
            </button>
          </div>
        </div>
      )}

      {/* STICKY BOTTOM DOCK BAR (CONTAINED INSIDE BUILDER AREA) */}
      <div className="sticky bottom-4 mt-6 bg-[#0f172a]/95 backdrop-blur-md border border-slate-800 rounded-2xl p-4 px-6 flex items-center justify-between shadow-2xl z-20">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-300">Questions Added:</span>
            <span className={`px-3 py-1 rounded-full text-xs font-mono font-bold ${
              isMinimumQuestionsMet
                ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                : 'bg-amber-950/80 text-amber-400 border border-amber-800'
            }`}>
              {mockList.length} / 10 minimum
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsPreviewDrawerOpen(true)}
            className="px-4 py-2 bg-[#1b2438] hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-2 border border-slate-700/60"
          >
            <Eye className="w-4 h-4" /> Question Preview ({mockList.length})
          </button>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="px-5 py-2.5 bg-[#1b2438] hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-bold transition border border-slate-700/60"
          >
            DISCARD
          </button>

          <div className="flex flex-col items-end">
            <button
              type="button"
              onClick={() => setIsWizardModalOpen(true)}
              disabled={loading || !isMinimumQuestionsMet}
              className={`px-6 py-2.5 font-bold text-xs rounded-xl shadow-lg transition flex items-center gap-2 ${
                isMinimumQuestionsMet
                  ? 'bg-[#2563eb] hover:bg-[#1d4ed8] text-white shadow-blue-600/30'
                  : 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed opacity-60'
              }`}
            >
              {isMinimumQuestionsMet && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
              SCHEDULE MOCK <ArrowRight className="w-4 h-4" />
            </button>
            {!isMinimumQuestionsMet && (
              <span className="text-[10px] text-amber-400 mt-1 font-medium">
                Add at least {10 - mockList.length} more question{10 - mockList.length > 1 ? 's' : ''} to schedule
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SCHEDULE MOCK WIZARD MODAL */}
      {isWizardModalOpen && (
        <ScheduleMockWizardModal
          isOpen={isWizardModalOpen}
          onClose={() => setIsWizardModalOpen(false)}
          mockData={{
            id: initialMock?.id || undefined,
            session_type: 'mock',
            title: formData.title,
            language: formData.language,
            target_role: formData.target_role,
            difficulty_level: formData.difficulty,
            total_marks: mockList.length * Number(formData.correct_marks),
            negative_marks: Number(formData.negative_marks),
            question_ids: mockList.map(m => m.id),
            questionsCount: mockList.length,
            class_id: formData.class_id || null,
            subject_id: formData.subject_id || null,
            exam_id: formData.exam_id || null,
            category_id: formData.category_id || null,
          } as any}
          role={role}
          onSuccess={() => {
            setIsWizardModalOpen(false);
            router.push(role === 'admin' ? '/admin/mocks' : '/expert/mocks');
          }}
        />
      )}
    </div>
  );
}
