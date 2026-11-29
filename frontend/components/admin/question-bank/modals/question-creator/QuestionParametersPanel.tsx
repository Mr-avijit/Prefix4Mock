"use client";

import React, { useState } from "react";
import { 
  Sliders, 
  ChevronDown, 
  ChevronUp, 
  Edit3, 
  Check, 
  Sparkles, 
  GraduationCap, 
  Target, 
  Languages as LangIcon,
  HelpCircle,
  FileQuestion,
  Layers,
  Gauge,
  BookOpen,
  Award,
  CheckCircle2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface QuestionParametersPanelProps {
  sessionType?: "quiz" | "mock";
  setSessionType?: (type: "quiz" | "mock") => void;
  languageId: string;
  setLanguageId: (id: string) => void;
  difficultyId?: string;
  setDifficultyId?: (id: string) => void;
  mockId?: string;
  setMockId?: (id: string) => void;
  audience: "student" | "aspirant";
  setAudience: (aud: "student" | "aspirant") => void;
  classId: string;
  setClassId: (id: string) => void;
  subjectId: string;
  setSubjectId: (id: string) => void;
  examCategoryId: string;
  setExamCategoryId: (id: string) => void;
  examSubjectId: string;
  setExamSubjectId: (id: string) => void;
  metadata: {
    languages: Array<{ id: string; name: string; code: string }>;
    difficulties?: Array<{ id: string; name: string; code: string; weight?: number }>;
    classes: Array<{ id: string; name: string; code: string }>;
    examCategories: Array<{ id: string; name: string; code: string; exam_id: string; exams?: any }>;
    subjects: Array<{ id: string; name: string; code: string }>;
    mocks?: Array<{ id: string; title: string; mock_code: string; scheduled_at?: string; starts_at?: string; status?: string }>;
  };
  errors: Record<string, string>;
  hasAttemptedSubmit: boolean;
  marks: number;
  setMarks: (v: number) => void;
  negativeMarks: number;
  setNegativeMarks: (v: number) => void;
  isCollapsed?: boolean;
  setIsCollapsed?: (collapsed: boolean) => void;
  isLoadingMetadata?: boolean;
}

export default function QuestionParametersPanel({
  sessionType: propSessionType,
  setSessionType: propSetSessionType,
  languageId,
  setLanguageId,
  difficultyId: propDifficultyId,
  setDifficultyId: propSetDifficultyId,
  mockId,
  setMockId,
  audience,
  setAudience,
  classId,
  setClassId,
  subjectId,
  setSubjectId,
  examCategoryId,
  setExamCategoryId,
  examSubjectId,
  setExamSubjectId,
  metadata,
  errors,
  hasAttemptedSubmit,
  marks,
  setMarks,
  negativeMarks,
  setNegativeMarks,
  isCollapsed = false,
  setIsCollapsed,
  isLoadingMetadata = false
}: QuestionParametersPanelProps) {
  const [internalSessionType, setInternalSessionType] = useState<"quiz" | "mock">("quiz");
  const sessionType = propSessionType ?? internalSessionType;
  const setSessionType = propSetSessionType ?? setInternalSessionType;

  const [internalDifficultyId, setInternalDifficultyId] = useState(
    metadata.difficulties?.[1]?.id || metadata.difficulties?.[0]?.id || ""
  );
  const difficultyId = propDifficultyId ?? internalDifficultyId;
  const setDifficultyId = propSetDifficultyId ?? setInternalDifficultyId;

  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed = isCollapsed ?? internalCollapsed;
  const toggleCollapse = () => {
    if (setIsCollapsed) {
      setIsCollapsed(!collapsed);
    } else {
      setInternalCollapsed(!collapsed);
    }
  };

  // Find label names for collapsed summary badge
  const selectedLang = metadata.languages.find(l => l.id === languageId)?.name || "Language Not Selected";
  const selectedDiff = (metadata.difficulties || []).find(d => d.id === difficultyId);
  const selectedClass = metadata.classes.find(c => c.id === classId)?.name;
  const selectedExamCat = metadata.examCategories.find(c => c.id === examCategoryId)?.name;
  const selectedSub = metadata.subjects.find(s => s.id === (audience === "student" ? subjectId : examSubjectId))?.name;
  const selectedMock = (metadata.mocks || []).find(m => m.id === mockId);

  // Validation check before allowing manual collapse
  const canCollapse = !!languageId && !!difficultyId && (audience === "student" ? (!!classId && !!subjectId) : (!!examCategoryId && !!examSubjectId));

  // --- COLLAPSED SUMMARY VIEW ---
  if (collapsed) {
    return (
      <div className="p-4 bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl m-3 space-y-3 transition-all duration-200 shadow-xl">
        <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-4 ring-emerald-500/20 animate-pulse" />
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-200">
              Parameters Configured
            </span>
          </div>
          <button
            type="button"
            onClick={toggleCollapse}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25 border border-indigo-500/30 text-[10px] font-bold transition-all cursor-pointer"
          >
            <Edit3 size={12} />
            Edit Parameters
          </button>
        </div>

        {/* Compact summary badges grid */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Session</span>
            <span className="font-extrabold text-white text-[11px] capitalize">
              {sessionType === "mock" ? "Mock Test" : "Quiz Session"}
            </span>
          </div>

          <div className="p-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Difficulty</span>
            <span className={`font-extrabold text-[11px] capitalize ${
              selectedDiff?.code?.toLowerCase() === "easy"
                ? "text-emerald-400"
                : selectedDiff?.code?.toLowerCase() === "hard"
                ? "text-rose-400"
                : "text-amber-400"
            }`}>
              {selectedDiff?.name || "Medium"}
            </span>
          </div>

          <div className="p-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Language</span>
            <span className="font-extrabold text-white text-[11px]">{selectedLang}</span>
          </div>

          <div className="p-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Scoring</span>
            <span className="font-mono font-bold text-emerald-400 text-[11px]">+{marks} / -{negativeMarks}</span>
          </div>

          {sessionType === "mock" && selectedMock && (
            <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 col-span-2">
              <span className="text-[9px] font-bold text-indigo-300 uppercase tracking-wider block">Mock Queue</span>
              <span className="font-bold text-white text-[11px] truncate block" title={selectedMock.title}>
                {selectedMock.title} ({selectedMock.mock_code})
              </span>
            </div>
          )}

          <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] col-span-2">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Target Mapping</span>
            <span className="font-bold text-indigo-300 text-[11px]">
              {audience === "student" ? `Student • ${selectedClass || "Class"} • ${selectedSub || "Subject"}` : `Aspirant • ${selectedExamCat || "Category"} • ${selectedSub || "Subject"}`}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // --- FULL EXPANDED VIEW ---
  return (
    <div className="flex flex-col space-y-4 p-4 select-none">
      
      {/* Title block with Collapse Toggle */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Sliders className="w-3.5 h-3.5" />
          </div>
          <div>
            <h4 className="text-[11px] font-black text-slate-200 uppercase tracking-wider leading-none">
              Parameters
            </h4>
            <p className="text-[9px] text-slate-400 mt-0.5">Classification & Taxonomy</p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleCollapse}
          className="flex items-center gap-1 text-[9.5px] font-bold text-slate-400 hover:text-white px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-all cursor-pointer"
        >
          Collapse <ChevronUp size={12} className={collapsed ? "rotate-180" : ""} />
        </button>
      </div>

      {/* ── GROUP A: ASSESSMENT CONFIGURATION ────────────────────────── */}
      <div className="space-y-3.5 p-3 rounded-2xl bg-white/[0.02] border border-white/[0.06]">
        <div className="flex items-center gap-1.5 pb-1 border-b border-white/[0.04]">
          <Sparkles className="w-3 h-3 text-indigo-400" />
          <span className="text-[9px] font-black text-indigo-300 uppercase tracking-widest">
            Group A — Assessment Config
          </span>
        </div>

        {/* 1. Session Type Toggle */}
        <div className="space-y-1.5">
          <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
            Session Type
          </label>
          <div className="grid grid-cols-2 p-1 bg-white/[0.04] rounded-xl border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setSessionType("quiz")}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                sessionType === "quiz"
                  ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30 border border-purple-400/50"
                  : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <FileQuestion className="w-3.5 h-3.5" />
                <span className="tracking-wide">Quiz Session</span>
              </div>
              <span className="text-[7.5px] opacity-80 uppercase tracking-widest font-semibold">Self-paced practice</span>
            </button>

            <button
              type="button"
              onClick={() => setSessionType("mock")}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                sessionType === "mock"
                  ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30 border border-purple-400/50"
                  : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span className="tracking-wide">Mock Test</span>
              </div>
              <span className="text-[7.5px] opacity-80 uppercase tracking-widest font-semibold">Timed exam format</span>
            </button>
          </div>
        </div>

        {/* Mock Queue Bucket selector if Mock Test */}
        {sessionType === "mock" && (
          <div className="space-y-1.5 p-2.5 rounded-xl bg-indigo-500/[0.07] border border-indigo-500/20">
            <label className="text-[9px] font-black text-indigo-300 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-indigo-400" />
                Target Mock Bucket
              </span>
              <span className="text-[8px] text-indigo-400/80 font-mono">Queue</span>
            </label>
            <select
              value={mockId || ""}
              onChange={(e) => setMockId && setMockId(e.target.value)}
              className="w-full h-8 px-2.5 text-xs font-semibold bg-[#111928] border border-indigo-500/30 rounded-lg text-white focus:outline-none focus:border-indigo-400 cursor-pointer"
            >
              <option value="">General Open Mock Queue...</option>
              {(metadata.mocks || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.mock_code})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* 2. Language Selector */}
        <div className="space-y-1.5">
          <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <LangIcon className="w-3 h-3 text-indigo-400" />
              Language
            </span>
            <span className="text-[8px] text-slate-500 font-mono">DB Loaded</span>
          </label>

          {isLoadingMetadata || metadata.languages.length === 0 ? (
            <div className="flex gap-2">
              <div className="h-8 flex-1 rounded-xl bg-white/[0.05] animate-pulse" />
              <div className="h-8 flex-1 rounded-xl bg-white/[0.05] animate-pulse" />
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {metadata.languages.map((lang) => {
                const active = languageId === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setLanguageId(lang.id)}
                    className={`px-3 py-1.5 rounded-xl text-[10.5px] font-black uppercase tracking-wider transition-all border cursor-pointer ${
                      active
                        ? "bg-indigo-600 border-indigo-400/50 text-white shadow-md shadow-indigo-500/20"
                        : "bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white border-white/[0.08]"
                    }`}
                  >
                    {lang.name}
                  </button>
                );
              })}
            </div>
          )}

          {hasAttemptedSubmit && errors.languageId && (
            <span className="text-[9px] text-rose-400 font-bold block leading-none pt-0.5">
              {errors.languageId}
            </span>
          )}
        </div>

        {/* 3. Question Difficulty Level */}
        <div className="space-y-1.5">
          <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Gauge className="w-3 h-3 text-indigo-400" />
              Difficulty Level
            </span>
            <span className="text-[8px] text-slate-500 font-mono">Required</span>
          </label>

          <div className="grid grid-cols-3 gap-1.5 pt-0.5">
            {(metadata.difficulties && metadata.difficulties.length > 0 ? metadata.difficulties : [
              { id: "11a3e821-5a6b-4c2d-9a8b-1b2c3d4e5f11", code: "easy", name: "Easy" },
              { id: "22b3e822-6b7c-5d3e-0b9c-2c3d4e5f6a22", code: "medium", name: "Medium" },
              { id: "33c3e823-7c8d-6e4f-1c0d-3d4e5f6a7b33", code: "hard", name: "Hard" }
            ]).map((diff) => {
              const active = difficultyId === diff.id;
              const code = diff.code?.toLowerCase();
              const isEasy = code === "easy";
              const isHard = code === "hard";

              const activeClass = isEasy
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-md shadow-emerald-500/20"
                : isHard
                ? "bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-md shadow-rose-500/20"
                : "bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-md shadow-amber-500/20";

              const hoverClass = isEasy
                ? "hover:border-emerald-500/30 text-slate-300 hover:text-emerald-200"
                : isHard
                ? "hover:border-rose-500/30 text-slate-300 hover:text-rose-200"
                : "hover:border-amber-500/30 text-slate-300 hover:text-amber-200";

              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => setDifficultyId(diff.id)}
                  className={`py-2 px-1 rounded-xl text-center font-black transition-all border cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                    active
                      ? activeClass
                      : `bg-white/[0.03] border-white/[0.08] ${hoverClass}`
                  }`}
                >
                  <span className="text-[11px] uppercase tracking-wider">{diff.name}</span>
                  <span className="text-[8px] opacity-75 font-mono">
                    {isEasy ? "Level 1" : isHard ? "Level 3" : "Level 2"}
                  </span>
                </button>
              );
            })}
          </div>

          {hasAttemptedSubmit && errors.difficultyId && (
            <span className="text-[9px] text-rose-400 font-bold block leading-none pt-0.5">
              {errors.difficultyId}
            </span>
          )}
        </div>
      </div>

      {/* ── GROUP B: TARGET AUDIENCE & TAXONOMY ──────────────────────── */}
      <div className="space-y-3.5 p-3 rounded-2xl bg-white/[0.02] border border-white/[0.06]">
        <div className="flex items-center gap-1.5 pb-1 border-b border-white/[0.04]">
          <BookOpen className="w-3 h-3 text-indigo-400" />
          <span className="text-[9px] font-black text-indigo-300 uppercase tracking-widest">
            Group B — Audience & Taxonomy
          </span>
        </div>

        {/* Audience toggle */}
        <div className="space-y-1.5">
          <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
            Target Audience
          </label>
          <div className="grid grid-cols-2 p-1 bg-white/[0.04] rounded-xl border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setAudience("student")}
              className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                audience === "student"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <GraduationCap size={14} /> Student
            </button>
            <button
              type="button"
              onClick={() => setAudience("aspirant")}
              className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                audience === "aspirant"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Target size={14} /> Aspirant
            </button>
          </div>
        </div>

        {/* Sub-panels (Student vs Aspirant) */}
        <AnimatePresence mode="wait">
          {audience === "student" ? (
            <motion.div
              key="student-subpanel"
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-3"
            >
              {/* Class Dropdown */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
                  Academic Class
                </label>
                <select
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSubjectId("");
                  }}
                  className={`w-full h-9 px-3 text-xs font-bold bg-[#111928] border rounded-xl text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/50 cursor-pointer transition-all ${
                    hasAttemptedSubmit && errors.classId
                      ? "border-rose-500"
                      : "border-white/[0.1] focus:border-indigo-500"
                  }`}
                >
                  <option value="">Select Academic Class...</option>
                  {metadata.classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.code})
                    </option>
                  ))}
                </select>
                {hasAttemptedSubmit && errors.classId && (
                  <span className="text-[9px] text-rose-400 font-bold block">{errors.classId}</span>
                )}
              </div>

              {/* Subject Dropdown */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
                  Subject
                </label>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  disabled={!classId}
                  className={`w-full h-9 px-3 text-xs font-bold bg-[#111928] border rounded-xl text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/50 cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                    hasAttemptedSubmit && errors.subjectId
                      ? "border-rose-500"
                      : "border-white/[0.1] focus:border-indigo-500"
                  }`}
                >
                  <option value="">
                    {!classId ? "Select Academic Class first..." : "Select Subject..."}
                  </option>
                  {metadata.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
                {hasAttemptedSubmit && errors.subjectId && (
                  <span className="text-[9px] text-rose-400 font-bold block">{errors.subjectId}</span>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="aspirant-subpanel"
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-3"
            >
              {/* Exam Category Dropdown */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
                  Competitive Exam Category
                </label>
                <select
                  value={examCategoryId}
                  onChange={(e) => {
                    setExamCategoryId(e.target.value);
                    setExamSubjectId("");
                  }}
                  className={`w-full h-9 px-3 text-xs font-bold bg-[#111928] border rounded-xl text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/50 cursor-pointer transition-all ${
                    hasAttemptedSubmit && errors.examCategoryId
                      ? "border-rose-500"
                      : "border-white/[0.1] focus:border-indigo-500"
                  }`}
                >
                  <option value="">Select Category (JEE, NEET, etc.)...</option>
                  {metadata.examCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.code})
                    </option>
                  ))}
                </select>
                {hasAttemptedSubmit && errors.examCategoryId && (
                  <span className="text-[9px] text-rose-400 font-bold block">{errors.examCategoryId}</span>
                )}
              </div>

              {/* Exam Subject Dropdown */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
                  Exam Subject
                </label>
                <select
                  value={examSubjectId}
                  onChange={(e) => setExamSubjectId(e.target.value)}
                  disabled={!examCategoryId}
                  className={`w-full h-9 px-3 text-xs font-bold bg-[#111928] border rounded-xl text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/50 cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                    hasAttemptedSubmit && errors.examSubjectId
                      ? "border-rose-500"
                      : "border-white/[0.1] focus:border-indigo-500"
                  }`}
                >
                  <option value="">
                    {!examCategoryId ? "Select Category first..." : "Select Subject..."}
                  </option>
                  {metadata.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
                {hasAttemptedSubmit && errors.examSubjectId && (
                  <span className="text-[9px] text-rose-400 font-bold block">{errors.examSubjectId}</span>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── GROUP C: SCORING SCHEME ──────────────────────────────────── */}
      <div className="space-y-2.5 p-3 rounded-2xl bg-white/[0.02] border border-white/[0.06]">
        <div className="flex items-center gap-1.5 pb-1 border-b border-white/[0.04]">
          <Award className="w-3 h-3 text-indigo-400" />
          <span className="text-[9px] font-black text-indigo-300 uppercase tracking-widest">
            Group C — Scoring Scheme
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[9px] font-semibold text-slate-400 block">Marks (+)</label>
            <input
              type="number"
              step="0.25"
              min="0.25"
              value={marks}
              onChange={e => setMarks(Number(e.target.value))}
              className="w-full h-9 px-3 bg-[#111928] border border-white/[0.1] rounded-xl text-xs font-bold text-white focus:outline-none focus:border-indigo-500 transition-all font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-semibold text-slate-400 block">Negative (−)</label>
            <input
              type="number"
              step="0.05"
              min="0"
              value={negativeMarks}
              onChange={e => setNegativeMarks(Number(e.target.value))}
              className="w-full h-9 px-3 bg-[#111928] border border-white/[0.1] rounded-xl text-xs font-bold text-white focus:outline-none focus:border-indigo-500 transition-all font-mono"
            />
          </div>
        </div>
      </div>

      {/* Done & Collapse action button */}
      <div className="pt-1">
        <button
          type="button"
          onClick={toggleCollapse}
          className="w-full h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white text-[11px] font-bold border border-white/[0.08] flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.99]"
        >
          <Check size={13} className="text-emerald-400" /> Save & Collapse Parameters
        </button>
      </div>

    </div>
  );
}
