"use client";

import React, { useState } from "react";
import {
  Sliders,
  ChevronUp,
  Edit3,
  Check,
  Sparkles,
  GraduationCap,
  Target,
  Languages as LangIcon,
  FileQuestion,
  Layers,
  Gauge,
  BookOpen,
  Award,
  Tags,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  getSubjectsForClass,
  getSubjectsForExamCategory,
  getTopicsForSubject,
  type ClassSubjectMappingDto,
  type ExamCategorySubjectMappingDto,
} from "@/lib/api/taxonomy";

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
  topicId?: string;
  setTopicId?: (id: string) => void;
  metadata: {
    languages: Array<{ id: string; name: string; code: string }>;
    difficulties?: Array<{ id: string; name: string; code: string; weight?: number }>;
    classes: Array<{ id: string; name: string; code: string }>;
    examCategories: Array<{
      id: string;
      name: string;
      code: string;
      exam_id: string;
      exams?: any;
    }>;
    subjects: Array<{
      id: string;
      name: string;
      code: string;
      class_ids?: string[];
      exam_category_ids?: string[];
    }>;
    topics?: Array<{ id: string; name: string; parent_id: string | null; subject_id: string }>;
    classSubjects?: ClassSubjectMappingDto[];
    examCategorySubjects?: ExamCategorySubjectMappingDto[];
    mocks?: Array<{
      id: string;
      title: string;
      mock_code: string;
      scheduled_at?: string;
      starts_at?: string;
      status?: string;
    }>;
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
  topicId = "",
  setTopicId,
  metadata,
  errors,
  hasAttemptedSubmit,
  marks,
  setMarks,
  negativeMarks,
  setNegativeMarks,
  isCollapsed = false,
  setIsCollapsed,
  isLoadingMetadata = false,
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

  const activeSubjectId = audience === "student" ? subjectId : examSubjectId;

  const studentScopedSubjects = getSubjectsForClass(
    metadata.subjects,
    metadata.classSubjects,
    classId
  );
  const legacyStudentSubject =
    audience === "student" &&
    subjectId &&
    !studentScopedSubjects.some((s) => s.id === subjectId)
      ? metadata.subjects.find((s) => s.id === subjectId)
      : undefined;

  const aspirantScopedSubjects = getSubjectsForExamCategory(
    metadata.subjects,
    metadata.examCategorySubjects,
    examCategoryId
  );
  const legacyAspirantSubject =
    audience === "aspirant" &&
    examSubjectId &&
    !aspirantScopedSubjects.some((s) => s.id === examSubjectId)
      ? metadata.subjects.find((s) => s.id === examSubjectId)
      : undefined;

  const availableTopics = getTopicsForSubject(metadata.topics || [], activeSubjectId);
  const legacySelectedTopic =
    topicId && !availableTopics.some((t) => t.id === topicId)
      ? (metadata.topics || []).find((t) => t.id === topicId)
      : undefined;

  const selectedLang =
    metadata.languages.find((l) => l.id === languageId)?.name || "Not Selected";
  const selectedDiff = (metadata.difficulties || []).find((d) => d.id === difficultyId);
  const selectedClass = metadata.classes.find((c) => c.id === classId)?.name;
  const selectedExamCat = metadata.examCategories.find((c) => c.id === examCategoryId)?.name;
  const selectedSub = metadata.subjects.find((s) => s.id === activeSubjectId)?.name;
  const selectedTopic = (metadata.topics || []).find((t) => t.id === topicId)?.name;
  const selectedMock = (metadata.mocks || []).find((m) => m.id === mockId);

  const selectClass =
    "w-full h-9 px-3 text-xs font-semibold bg-white dark:bg-[#0d1527] border rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 cursor-pointer transition-colors";

  // Collapsed summary view
  if (collapsed) {
    return (
      <div className="p-4 bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl m-3 space-y-3 transition-colors shadow-sm">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Parameters Configured
            </span>
          </div>
          <button
            type="button"
            onClick={toggleCollapse}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 border border-violet-500/25 text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <Edit3 size={12} />
            Edit Parameters
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Session
            </span>
            <span className="font-bold text-slate-900 dark:text-white text-[11px]">
              {sessionType === "mock" ? "Mock Test" : "Quiz Session"}
            </span>
          </div>

          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Difficulty
            </span>
            <span
              className={`font-bold text-[11px] capitalize ${
                selectedDiff?.code?.toLowerCase() === "easy"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : selectedDiff?.code?.toLowerCase() === "hard"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            >
              {selectedDiff?.name || "Medium"}
            </span>
          </div>

          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Language
            </span>
            <span className="font-bold text-slate-900 dark:text-white text-[11px]">
              {selectedLang}
            </span>
          </div>

          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Scoring
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-[11px] tabular-nums">
              +{marks} / -{negativeMarks}
            </span>
          </div>

          {sessionType === "mock" && selectedMock && (
            <div className="p-2 rounded-xl bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/20 col-span-2">
              <span className="text-[9px] font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wider block">
                Mock Queue
              </span>
              <span
                className="font-bold text-slate-900 dark:text-white text-[11px] truncate block"
                title={selectedMock.title}
              >
                {selectedMock.title} ({selectedMock.mock_code})
              </span>
            </div>
          )}

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 col-span-2">
            <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Target Mapping
            </span>
            <span className="font-semibold text-violet-700 dark:text-violet-300 text-[11px]">
              {audience === "student"
                ? `Student • ${selectedClass || "Class"} • ${selectedSub || "Subject"}${selectedTopic ? ` • ${selectedTopic}` : ""}`
                : `Aspirant • ${selectedExamCat || "Category"} • ${selectedSub || "Subject"}${selectedTopic ? ` • ${selectedTopic}` : ""}`}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-4 p-4 select-none">
      {/* Title block */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-violet-500/10 border border-violet-500/25 flex items-center justify-center text-violet-600 dark:text-violet-400">
            <Sliders className="w-3.5 h-3.5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider leading-none">
              Parameters
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Classification &amp; Taxonomy
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleCollapse}
          className="flex items-center gap-1 text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
        >
          Collapse <ChevronUp size={12} className={collapsed ? "rotate-180" : ""} />
        </button>
      </div>

      {/* Group A */}
      <div className="space-y-3.5 p-3 rounded-2xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1.5 pb-1.5 border-b border-slate-200/80 dark:border-slate-800">
          <Sparkles className="w-3 h-3 text-violet-600 dark:text-violet-400" />
          <span className="text-[10px] font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wider">
            Assessment Config
          </span>
        </div>

        {/* Session Type */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            Session Type
          </label>
          <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 gap-1">
            <button
              type="button"
              onClick={() => setSessionType("quiz")}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                sessionType === "quiz"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <FileQuestion className="w-3.5 h-3.5" />
                <span>Quiz Session</span>
              </div>
              <span className="text-[9px] opacity-80">Self-paced</span>
            </button>

            <button
              type="button"
              onClick={() => setSessionType("mock")}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                sessionType === "mock"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>Mock Test</span>
              </div>
              <span className="text-[9px] opacity-80">Timed exam</span>
            </button>
          </div>
        </div>

        {/* Mock Queue Selector */}
        {sessionType === "mock" && (
          <div className="space-y-1.5 p-2.5 rounded-xl bg-violet-50/70 dark:bg-violet-500/[0.08] border border-violet-200 dark:border-violet-500/20">
            <label className="text-[10px] font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Layers className="w-3 h-3" />
                Target Mock Bucket
              </span>
              <span className="text-[9px] font-mono">Queue</span>
            </label>
            <select
              value={mockId || ""}
              onChange={(e) => setMockId && setMockId(e.target.value)}
              className="w-full h-8 px-2.5 text-xs font-semibold bg-white dark:bg-[#0d1527] border border-violet-300 dark:border-violet-500/30 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 cursor-pointer"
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

        {/* Language Selector */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <LangIcon className="w-3 h-3 text-violet-600 dark:text-violet-400" />
              Language
            </span>
          </label>

          {isLoadingMetadata || metadata.languages.length === 0 ? (
            <div className="flex gap-2">
              <div className="h-8 flex-1 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-8 flex-1 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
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
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-colors border cursor-pointer ${
                      active
                        ? "bg-violet-600 border-violet-600 text-white"
                        : "bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {lang.name}
                  </button>
                );
              })}
            </div>
          )}

          {hasAttemptedSubmit && errors.languageId && (
            <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold block pt-0.5">
              {errors.languageId}
            </span>
          )}
        </div>

        {/* Difficulty Level */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Gauge className="w-3 h-3 text-violet-600 dark:text-violet-400" />
            Difficulty Level
          </label>

          <div className="grid grid-cols-3 gap-1.5 pt-0.5">
            {(metadata.difficulties && metadata.difficulties.length > 0
              ? metadata.difficulties
              : [
                  { id: "11a3e821-5a6b-4c2d-9a8b-1b2c3d4e5f11", code: "easy", name: "Easy" },
                  { id: "22b3e822-6b7c-5d3e-0b9c-2c3d4e5f6a22", code: "medium", name: "Medium" },
                  { id: "33c3e823-7c8d-6e4f-1c0d-3d4e5f6a7b33", code: "hard", name: "Hard" },
                ]
            ).map((diff) => {
              const active = difficultyId === diff.id;
              const code = diff.code?.toLowerCase();
              const isEasy = code === "easy";
              const isHard = code === "hard";

              const activeClass = isEasy
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40"
                : isHard
                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40"
                : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40";

              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => setDifficultyId(diff.id)}
                  className={`py-2 px-1 rounded-xl text-center font-semibold transition-colors border cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                    active
                      ? activeClass
                      : "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="text-[11px] uppercase tracking-wider">{diff.name}</span>
                  <span className="text-[9px] opacity-75 font-mono">
                    {isEasy ? "Level 1" : isHard ? "Level 3" : "Level 2"}
                  </span>
                </button>
              );
            })}
          </div>

          {hasAttemptedSubmit && errors.difficultyId && (
            <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold block pt-0.5">
              {errors.difficultyId}
            </span>
          )}
        </div>
      </div>

      {/* Group B: Target Audience & Taxonomy */}
      <div className="space-y-3.5 p-3 rounded-2xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1.5 pb-1.5 border-b border-slate-200/80 dark:border-slate-800">
          <BookOpen className="w-3 h-3 text-violet-600 dark:text-violet-400" />
          <span className="text-[10px] font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wider">
            Audience &amp; Taxonomy
          </span>
        </div>

        <div className="space-y-1.5">
          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            Target Audience
          </label>
          <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 gap-1">
            <button
              type="button"
              onClick={() => {
                setAudience("student");
                setTopicId?.("");
              }}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                audience === "student"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <GraduationCap size={14} /> Student
            </button>
            <button
              type="button"
              onClick={() => {
                setAudience("aspirant");
                setTopicId?.("");
              }}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                audience === "aspirant"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Target size={14} /> Aspirant
            </button>
          </div>
        </div>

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
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  Academic Class
                </label>
                <select
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSubjectId("");
                    setTopicId?.("");
                  }}
                  className={`${selectClass} ${
                    hasAttemptedSubmit && errors.classId
                      ? "border-rose-500"
                      : "border-slate-200 dark:border-slate-700 focus:border-violet-500"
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
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold block">
                    {errors.classId}
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  Subject
                </label>
                <select
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setTopicId?.("");
                  }}
                  disabled={!classId || (studentScopedSubjects.length === 0 && !legacyStudentSubject)}
                  className={`${selectClass} disabled:opacity-40 disabled:cursor-not-allowed ${
                    hasAttemptedSubmit && errors.subjectId
                      ? "border-rose-500"
                      : "border-slate-200 dark:border-slate-700 focus:border-violet-500"
                  }`}
                >
                  <option value="">
                    {!classId
                      ? "Select Academic Class first..."
                      : studentScopedSubjects.length === 0 && !legacyStudentSubject
                        ? "No subjects mapped to this Class yet"
                        : "Select Subject..."}
                  </option>
                  {studentScopedSubjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                  {legacyStudentSubject && (
                    <option value={legacyStudentSubject.id}>
                      {legacyStudentSubject.name} (Legacy Unmapped)
                    </option>
                  )}
                </select>
                {classId && studentScopedSubjects.length === 0 && !legacyStudentSubject && (
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 block">
                    No subjects are linked to this Class yet. Map subjects inside Manage Taxonomy.
                  </span>
                )}
                {hasAttemptedSubmit && errors.subjectId && (
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold block">
                    {errors.subjectId}
                  </span>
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
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  Competitive Exam Category
                </label>
                <select
                  value={examCategoryId}
                  onChange={(e) => {
                    setExamCategoryId(e.target.value);
                    setExamSubjectId("");
                    setTopicId?.("");
                  }}
                  className={`${selectClass} ${
                    hasAttemptedSubmit && errors.examCategoryId
                      ? "border-rose-500"
                      : "border-slate-200 dark:border-slate-700 focus:border-violet-500"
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
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold block">
                    {errors.examCategoryId}
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  Exam Subject
                </label>
                <select
                  value={examSubjectId}
                  onChange={(e) => {
                    setExamSubjectId(e.target.value);
                    setTopicId?.("");
                  }}
                  disabled={!examCategoryId || (aspirantScopedSubjects.length === 0 && !legacyAspirantSubject)}
                  className={`${selectClass} disabled:opacity-40 disabled:cursor-not-allowed ${
                    hasAttemptedSubmit && errors.examSubjectId
                      ? "border-rose-500"
                      : "border-slate-200 dark:border-slate-700 focus:border-violet-500"
                  }`}
                >
                  <option value="">
                    {!examCategoryId
                      ? "Select Category first..."
                      : aspirantScopedSubjects.length === 0 && !legacyAspirantSubject
                        ? "No subjects mapped to this Category yet"
                        : "Select Subject..."}
                  </option>
                  {aspirantScopedSubjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                  {legacyAspirantSubject && (
                    <option value={legacyAspirantSubject.id}>
                      {legacyAspirantSubject.name} (Legacy Unmapped)
                    </option>
                  )}
                </select>
                {examCategoryId && aspirantScopedSubjects.length === 0 && !legacyAspirantSubject && (
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 block">
                    No subjects are linked to this Exam Category yet. Map subjects inside Manage Taxonomy.
                  </span>
                )}
                {hasAttemptedSubmit && errors.examSubjectId && (
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold block">
                    {errors.examSubjectId}
                  </span>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hierarchical Topic Selector (scoped strictly to selected Subject) */}
        {setTopicId && (
          <div className="space-y-1 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
            <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Tags className="w-3 h-3 text-violet-600 dark:text-violet-400" />
              Topic <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              disabled={!activeSubjectId || (availableTopics.length === 0 && !legacySelectedTopic)}
              className={`${selectClass} disabled:opacity-40 disabled:cursor-not-allowed ${
                hasAttemptedSubmit && errors.topicId
                  ? "border-rose-500"
                  : "border-slate-200 dark:border-slate-700 focus:border-violet-500"
              }`}
            >
              <option value="">
                {!activeSubjectId
                  ? "Select Subject first..."
                  : availableTopics.length === 0 && !legacySelectedTopic
                    ? "No topics defined for this Subject"
                    : "All / General Topic"}
              </option>
              {availableTopics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.name}
                </option>
              ))}
              {legacySelectedTopic && (
                <option value={legacySelectedTopic.id}>
                  {legacySelectedTopic.name} (Legacy Mismatched)
                </option>
              )}
            </select>
          </div>
        )}
      </div>

      {/* Group C: Scoring Scheme */}
      <div className="space-y-2.5 p-3 rounded-2xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1.5 pb-1.5 border-b border-slate-200/80 dark:border-slate-800">
          <Award className="w-3 h-3 text-violet-600 dark:text-violet-400" />
          <span className="text-[10px] font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wider">
            Scoring Scheme
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block">
              Marks (+)
            </label>
            <input
              type="number"
              step="0.25"
              min="0.25"
              value={marks}
              onChange={(e) => setMarks(Number(e.target.value))}
              className="w-full h-9 px-3 bg-slate-50 dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 transition-colors font-mono tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block">
              Negative (−)
            </label>
            <input
              type="number"
              step="0.05"
              min="0"
              value={negativeMarks}
              onChange={(e) => setNegativeMarks(Number(e.target.value))}
              className="w-full h-9 px-3 bg-slate-50 dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 transition-colors font-mono tabular-nums"
            />
          </div>
        </div>
      </div>

      <div className="pt-1">
        <button
          type="button"
          onClick={toggleCollapse}
          className="w-full h-9 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Check size={13} className="text-emerald-600 dark:text-emerald-400" /> Save &amp; Collapse
        </button>
      </div>
    </div>
  );
}
