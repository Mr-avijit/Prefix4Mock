"use client";

import React, { useState } from "react";
import {
  Layers,
  ChevronDown,
  Target,
  Clock,
  Bookmark,
  Info,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  X
} from "lucide-react";

interface Option {
  id: string;
  option_key: string;
  option_text: string;
}

interface Question {
  id: string;
  question_order: number;
  question_code: string;
  statement: string;
  question_type: string;
  marks: number;
  negative_marks: number;
  options: Option[];
}

interface QuestionCardProps {
  question: Question;
  questionNumber: number;
  totalQuestions: number;
  sectionName?: string;
  selectedOptionIds: string[];
  isMarkedForReview: boolean;
  timeSpentSeconds?: number;
  onSelectOption: (optionId: string) => void;
  onToggleReview: () => void;
  onClearResponse: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSaveAndNext: () => void;
  onSkip: () => void;
  isFirstQuestion: boolean;
  isLastQuestion: boolean;
}

// Subtle architectural landmark silhouettes inspired by reference design
const LandmarkWatermark = ({ index }: { index: number }) => {
  // 0: Gateway of India, 1: India Gate, 2: Howrah Bridge, 3: Temple Gopuram
  switch (index % 4) {
    case 0:
      return (
        <svg
          className="w-16 h-10 text-slate-400 dark:text-slate-600 opacity-20 dark:opacity-30 shrink-0 pointer-events-none"
          viewBox="0 0 80 50"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <path d="M10 45V15h8v-5h4v5h8V5h10v5h8V5h10v5h8v5h4v-5h8v30" />
          <path d="M30 45V25c0-5 5-9 10-9s10 4 10 9v20" />
          <path d="M18 45V30c0-3 3-5 6-5s6 2 6 5v15" />
          <path d="M50 45V30c0-3 3-5 6-5s6 2 6 5v15" />
          <line x1="5" y1="45" x2="75" y2="45" />
        </svg>
      );
    case 1:
      return (
        <svg
          className="w-16 h-10 text-slate-400 dark:text-slate-600 opacity-20 dark:opacity-30 shrink-0 pointer-events-none"
          viewBox="0 0 80 50"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <path d="M20 45V15h40v30" />
          <path d="M15 15h50V10H15v5z" />
          <path d="M30 45V24c0-5 4-8 10-8s10 3 10 8v21" />
          <path d="M25 8h30V5H25v3z" />
          <line x1="10" y1="45" x2="70" y2="45" />
        </svg>
      );
    case 2:
      return (
        <svg
          className="w-20 h-10 text-slate-400 dark:text-slate-600 opacity-20 dark:opacity-30 shrink-0 pointer-events-none"
          viewBox="0 0 100 50"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <path d="M10 45L25 10l10 35M90 45L75 10l-10 35" />
          <line x1="25" y1="10" x2="75" y2="10" />
          <line x1="5" y1="35" x2="95" y2="35" />
          <line x1="5" y1="45" x2="95" y2="45" />
          <path d="M25 10L65 35M75 10L35 35" strokeDasharray="2 2" />
        </svg>
      );
    case 3:
    default:
      return (
        <svg
          className="w-16 h-10 text-slate-400 dark:text-slate-600 opacity-20 dark:opacity-30 shrink-0 pointer-events-none"
          viewBox="0 0 80 50"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <path d="M38 5l2-3 2 3h4l2 5h-16l2-5h4z" />
          <path d="M28 15h24l-2 8H30l-2-8z" />
          <path d="M24 23h32l-2 9H26l-2-9z" />
          <path d="M20 32h40l-2 13H22l-2-13z" />
          <path d="M35 45V36c0-3 2-4 5-4s5 1 5 4v9" />
          <line x1="12" y1="45" x2="68" y2="45" />
        </svg>
      );
  }
};

export default function QuestionCard({
  question,
  questionNumber,
  totalQuestions,
  sectionName = "General Awareness",
  selectedOptionIds,
  isMarkedForReview,
  timeSpentSeconds = 0,
  onSelectOption,
  onToggleReview,
  onClearResponse,
  onPrev,
  onNext,
  onSaveAndNext,
  onSkip,
  isFirstQuestion,
  isLastQuestion,
}: QuestionCardProps) {
  // Font scale toggle: "normal" | "large" | "xlarge"
  const [fontScale, setFontScale] = useState<"normal" | "large" | "xlarge">("normal");
  const [showInfo, setShowInfo] = useState(false);

  const cycleFontScale = () => {
    if (fontScale === "normal") setFontScale("large");
    else if (fontScale === "large") setFontScale("xlarge");
    else setFontScale("normal");
  };

  const getStatementFontSize = () => {
    switch (fontScale) {
      case "large":
        return "text-lg sm:text-xl";
      case "xlarge":
        return "text-xl sm:text-2xl";
      case "normal":
      default:
        return "text-base sm:text-lg";
    }
  };

  const formattedTimeSpent = () => {
    const m = Math.floor(timeSpentSeconds / 60);
    const s = timeSpentSeconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const hasSelectedOption = selectedOptionIds.length > 0;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0E1830] p-5 sm:p-6 shadow-sm flex flex-col justify-between transition-colors flex-1 min-h-0">
      <div className="space-y-6">
        {/* Top Metadata Row */}
        <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-100 dark:border-[#1C2B4A]/60 pb-4">
          {/* Left Metadata Badges */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Category / Section Dropdown */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Layers size={13} className="text-purple-600 dark:text-purple-400" />
              <span>{sectionName}</span>
              <ChevronDown size={12} className="text-slate-400" />
            </div>

            {/* Question Type */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <Target size={12} className="text-indigo-500" />
              <span>
                {question.question_type === "multiple_choice"
                  ? "Multiple Choice"
                  : question.question_type === "true_false"
                  ? "True / False"
                  : "Single Choice"}
              </span>
            </div>

            {/* Positive Marks Badge */}
            <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
              +{question.marks.toFixed(2)} Mark
            </span>

            {/* Negative Marks Badge */}
            {question.negative_marks > 0 && (
              <span className="px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold">
                -{question.negative_marks.toFixed(2)} Negative
              </span>
            )}

            {/* Average / Time Spent on Question */}
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <Clock size={11} className="text-slate-400" />
              <span>Time: {formattedTimeSpent()}</span>
            </div>
          </div>

          {/* Right Action Icons: Bookmark, Font Scale, Info */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Bookmark button */}
            <button
              onClick={onToggleReview}
              title={isMarkedForReview ? "Remove bookmark" : "Bookmark this question"}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                isMarkedForReview
                  ? "border-purple-500 bg-purple-500/20 text-purple-600 dark:text-purple-300"
                  : "border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Bookmark size={15} className={isMarkedForReview ? "fill-current" : ""} />
            </button>

            {/* Font Size button */}
            <button
              onClick={cycleFontScale}
              title={`Adjust text size (${fontScale})`}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#111A30] font-bold text-xs transition-colors cursor-pointer"
            >
              Aa
            </button>

            {/* Info button */}
            <button
              onClick={() => setShowInfo(!showInfo)}
              title="Question details & guidelines"
              className="p-2 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <Info size={15} />
            </button>
          </div>
        </div>

        {/* Info Banner Dropdown (if toggled) */}
        {showInfo && (
          <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-700 dark:text-indigo-300 leading-relaxed space-y-1">
            <p className="font-bold">Marking Scheme & Rules:</p>
            <p>
              • Correct Answer: +{question.marks} marks | Incorrect: -{question.negative_marks} marks
            </p>
            <p>• You may mark questions for review and revisit them prior to final submission.</p>
          </div>
        )}

        {/* Question Statement Header */}
        <div className="flex items-start gap-3 pt-1">
          {/* Question Number Badge */}
          <div className="px-3 py-1.5 rounded-xl bg-purple-600/15 border border-purple-500/40 text-purple-600 dark:text-purple-300 font-extrabold text-sm sm:text-base shrink-0">
            Q{questionNumber}
          </div>

          {/* Vertical Purple Bar */}
          <div className="w-1 self-stretch rounded-full bg-purple-600 shrink-0 hidden sm:block" />

          {/* Statement Text */}
          <h2
            className={`font-semibold text-slate-900 dark:text-white leading-relaxed ${getStatementFontSize()}`}
          >
            {question.statement}
          </h2>
        </div>

        {/* Answer Options Grid: 2 Columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2">
          {question.options.map((opt, idx) => {
            const isSelected = selectedOptionIds.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectOption(opt.id)}
                className={`p-4 rounded-xl border transition-all flex items-center justify-between text-left cursor-pointer relative overflow-hidden group min-h-[72px] sm:min-h-[80px] ${
                  isSelected
                    ? "border-purple-500 bg-purple-500/10 dark:bg-purple-950/30 text-purple-950 dark:text-white shadow-[0_0_20px_rgba(168,85,247,0.18)] ring-1 ring-purple-500"
                    : "border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0A1022] text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#10182E]"
                }`}
              >
                {/* Left: Circle Letter + Option Text */}
                <div className="flex items-center gap-3.5 z-10 min-w-0 pr-3">
                  <span
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 transition-all ${
                      isSelected
                        ? "bg-purple-600 text-white shadow-sm"
                        : "border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 group-hover:border-slate-400"
                    }`}
                  >
                    {opt.option_key || String.fromCharCode(65 + idx)}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold leading-snug break-words">
                    {opt.option_text}
                  </span>
                </div>

                {/* Right: Architectural Landmark Silhouette & Selected Checkmark */}
                <div className="flex items-center gap-2 shrink-0 z-10">
                  <LandmarkWatermark index={idx} />
                  {isSelected && (
                    <div className="w-6 h-6 rounded-full bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-600/40">
                      <Check size={14} className="stroke-[3]" />
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex items-center justify-between gap-3 pt-6 sm:pt-8 border-t border-slate-100 dark:border-[#1C2B4A]/80 mt-6 flex-wrap">
        {/* Left: Previous & Save & Next */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={isFirstQuestion}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          >
            <ChevronLeft size={14} />
            <span>Previous</span>
          </button>

          <button
            type="button"
            onClick={onSaveAndNext}
            className="flex items-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
          >
            <span>Save & Next</span>
            <ChevronRight size={15} />
          </button>
        </div>

        {/* Vertical divider */}
        <div className="h-6 w-px bg-slate-200 dark:bg-[#1C2B4A] hidden md:block" />

        {/* Right: Mark for Review & Next, Clear Response, Skip */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              onToggleReview();
              if (!isLastQuestion) onNext();
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-purple-50 dark:hover:bg-purple-950/30 text-purple-700 dark:text-purple-300 font-semibold text-xs transition-colors cursor-pointer"
          >
            <Bookmark size={13} className="text-purple-500" />
            <span>Mark for Review & Next</span>
          </button>

          <button
            type="button"
            onClick={onClearResponse}
            disabled={!hasSelectedOption}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-600 dark:text-slate-400 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          >
            <X size={13} />
            <span>Clear Response</span>
          </button>

          <button
            type="button"
            onClick={onSkip}
            disabled={isLastQuestion}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          >
            <span>Skip</span>
            <ChevronsRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

