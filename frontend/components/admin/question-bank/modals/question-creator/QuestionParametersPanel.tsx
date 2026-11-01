"use client";

import React, { useState, useEffect } from "react";
import { Sliders } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface QuestionParametersPanelProps {
  languageId: string;
  setLanguageId: (id: string) => void;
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
    classes: Array<{ id: string; name: string; code: string }>;
    examCategories: Array<{ id: string; name: string; code: string; exam_id: string }>;
    subjects: Array<{ id: string; name: string; code: string }>;
  };
  errors: Record<string, string>;
  hasAttemptedSubmit: boolean;
  marks: number;
  setMarks: (v: number) => void;
  negativeMarks: number;
  setNegativeMarks: (v: number) => void;
}

export default function QuestionParametersPanel({
  languageId,
  setLanguageId,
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
}: QuestionParametersPanelProps) {
  // Local list states for filtered subjects
  const [classSubjects, setClassSubjects] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [examSubjects, setExamSubjects] = useState<Array<{ id: string; name: string; code: string }>>([]);
  
  const [isClassSubjectsLoading, setIsClassSubjectsLoading] = useState(false);
  const [isExamSubjectsLoading, setIsExamSubjectsLoading] = useState(false);

  // Load Class subjects on selection change
  useEffect(() => {
    if (!classId) {
      setClassSubjects([]);
      return;
    }

    setIsClassSubjectsLoading(true);
    const timer = setTimeout(() => {
      const key = `linked_subjects_class_${classId}`;
      const saved = localStorage.getItem(key);
      if (saved) {
        try {
          const ids: string[] = JSON.parse(saved);
          const matched = ids.map(id => metadata.subjects.find(s => s.id === id)).filter(Boolean) as any[];
          setClassSubjects(matched.length > 0 ? matched : metadata.subjects);
        } catch {
          setClassSubjects(metadata.subjects);
        }
      } else {
        setClassSubjects(metadata.subjects);
      }
      setIsClassSubjectsLoading(false);
    }, 120);

    return () => clearTimeout(timer);
  }, [classId, metadata.subjects]);

  // Load Exam Category subjects on selection change
  useEffect(() => {
    if (!examCategoryId) {
      setExamSubjects([]);
      return;
    }

    setIsExamSubjectsLoading(true);
    const timer = setTimeout(() => {
      const key = `linked_subjects_category_${examCategoryId}`;
      const saved = localStorage.getItem(key);
      if (saved) {
        try {
          const ids: string[] = JSON.parse(saved);
          const matched = ids.map(id => metadata.subjects.find(s => s.id === id)).filter(Boolean) as any[];
          setExamSubjects(matched.length > 0 ? matched : metadata.subjects);
        } catch {
          setExamSubjects(metadata.subjects);
        }
      } else {
        setExamSubjects(metadata.subjects);
      }
      setIsExamSubjectsLoading(false);
    }, 120);

    return () => clearTimeout(timer);
  }, [examCategoryId, metadata.subjects]);

  return (
    <div className="flex flex-col space-y-4 p-4 select-none">
      
      {/* Title block */}
      <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <motion.div
          whileHover={{ rotate: 45 }}
          transition={{ type: "spring", stiffness: 200 }}
        >
          <Sliders className="w-3.5 h-3.5 text-indigo-500 cursor-pointer" />
        </motion.div>
        <span className="text-[10px] font-black text-slate-500 dark:text-slate-405 uppercase tracking-widest leading-none">
          Parameters
        </span>
      </div>

      {/* LANGUAGE SELECT (Rendered as tactile buttons rather than select box) */}
      <div className="space-y-1">
        <label className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
          Language
        </label>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {metadata.languages.map((lang) => {
            const active = languageId === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => setLanguageId(lang.id)}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border cursor-pointer ${
                  active
                    ? "bg-indigo-600 border-indigo-555 text-white shadow-xs"
                    : "bg-white dark:bg-slate-950 text-slate-555 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800"
                }`}
              >
                {lang.name}
              </button>
            );
          })}
        </div>
        {hasAttemptedSubmit && errors.languageId && (
          <span className="text-[8.5px] text-rose-500 font-bold block leading-none pt-0.5">{errors.languageId}</span>
        )}
      </div>

      {/* AUDIENCE SEGMENTED BUTTONS */}
      <div className="space-y-1">
        <label className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
          Audience
        </label>
        <div className="grid grid-cols-2 p-0.5 bg-slate-100 dark:bg-slate-800/50 rounded-lg border border-slate-200/40 dark:border-slate-700/40">
          <button
            type="button"
            onClick={() => setAudience("student")}
            className={`py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
              audience === "student"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200 dark:border-slate-700"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Student
          </button>
          <button
            type="button"
            onClick={() => setAudience("aspirant")}
            className={`py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
              audience === "aspirant"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200 dark:border-slate-700"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Aspirant
          </button>
        </div>
      </div>

      {/* CONDITIONAL SUB-PANELS WITH FLUID HEIGHTS */}
      <div className="relative overflow-hidden pt-1">
        <AnimatePresence mode="wait">
          {audience === "student" ? (
            <motion.div
              key="student-subpanel"
              initial={{ opacity: 0, height: 0, y: -5 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -5 }}
              transition={{ duration: 0.15 }}
              className="space-y-3"
            >
              {/* Class Dropdown */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider block">
                  Class
                </label>
                <select
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSubjectId("");
                  }}
                  className={`w-full h-8 px-2.5 text-xs font-bold bg-white dark:bg-slate-900 border rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 cursor-pointer transition-all ${
                    hasAttemptedSubmit && errors.classId ? "border-rose-500 focus:ring-rose-500/50" : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <option value="">Select Class...</option>
                  {metadata.classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
                {hasAttemptedSubmit && errors.classId && (
                  <span className="text-[8.5px] text-rose-500 font-bold block leading-none">{errors.classId}</span>
                )}
              </div>

              {/* Subject Dropdown */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider block">
                  Subject
                </label>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  disabled={!classId || isClassSubjectsLoading}
                  className={`w-full h-8 px-2.5 text-xs font-bold bg-white dark:bg-slate-900 border rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                    hasAttemptedSubmit && errors.subjectId ? "border-rose-500 focus:ring-rose-500/50" : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {isClassSubjectsLoading ? (
                    <option value="">Loading...</option>
                  ) : !classId ? (
                    <option value="">Select Class first...</option>
                  ) : (
                    <>
                      <option value="">Select Subject...</option>
                      {classSubjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                {hasAttemptedSubmit && errors.subjectId && (
                  <span className="text-[8.5px] text-rose-500 font-bold block leading-none">{errors.subjectId}</span>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="aspirant-subpanel"
              initial={{ opacity: 0, height: 0, y: -5 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -5 }}
              transition={{ duration: 0.15 }}
              className="space-y-3"
            >
              {/* Exam Category Dropdown */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider block">
                  Exam Category
                </label>
                <select
                  value={examCategoryId}
                  onChange={(e) => {
                    setExamCategoryId(e.target.value);
                    setExamSubjectId("");
                  }}
                  className={`w-full h-8 px-2.5 text-xs font-bold bg-white dark:bg-slate-900 border rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 cursor-pointer transition-all ${
                    hasAttemptedSubmit && errors.examCategoryId ? "border-rose-500 focus:ring-rose-500/50" : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <option value="">Select Category...</option>
                  {metadata.examCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {hasAttemptedSubmit && errors.examCategoryId && (
                  <span className="text-[8.5px] text-rose-500 font-bold block leading-none">{errors.examCategoryId}</span>
                )}
              </div>

              {/* Exam Subject Dropdown */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider block">
                  Exam Subject
                </label>
                <select
                  value={examSubjectId}
                  onChange={(e) => setExamSubjectId(e.target.value)}
                  disabled={!examCategoryId || isExamSubjectsLoading}
                  className={`w-full h-8 px-2.5 text-xs font-bold bg-white dark:bg-slate-900 border rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                    hasAttemptedSubmit && errors.examSubjectId ? "border-rose-500 focus:ring-rose-500/50" : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {isExamSubjectsLoading ? (
                    <option value="">Loading...</option>
                  ) : !examCategoryId ? (
                    <option value="">Select Category first...</option>
                  ) : (
                    <>
                      <option value="">Select Subject...</option>
                      {examSubjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                {hasAttemptedSubmit && errors.examSubjectId && (
                  <span className="text-[8.5px] text-rose-500 font-bold block leading-none">{errors.examSubjectId}</span>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Marks ─────────────────────────────────────────────── */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
        <label className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
          Scoring
        </label>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[9px] font-semibold text-slate-400 dark:text-slate-600 block">Marks (+)</label>
            <input
              type="number"
              step="0.25"
              min="0.25"
              value={marks}
              onChange={e => setMarks(Number(e.target.value))}
              className="w-full h-8 px-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-semibold text-slate-400 dark:text-slate-600 block">Negative (−)</label>
            <input
              type="number"
              step="0.05"
              min="0"
              value={negativeMarks}
              onChange={e => setNegativeMarks(Number(e.target.value))}
              className="w-full h-8 px-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all"
            />
          </div>
        </div>
      </div>

    </div>
  );
}
