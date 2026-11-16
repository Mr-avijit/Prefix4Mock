"use client";

import React, { useState, useEffect } from "react";
import {
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  BarChart2,
  Info,
  Check,
  Bookmark
} from "lucide-react";

interface QuestionPaletteProps {
  questions: Array<{ id: string }>;
  currentIdx: number;
  answers: Record<string, string[]>;
  markedForReview: Record<string, boolean>;
  visited: Record<string, boolean>;
  onSelectQuestion: (idx: number) => void;
  className?: string;
  isMobileSheet?: boolean;
}

type FilterTab = "all" | "answered" | "marked" | "not_answered";

const PAGE_SIZE = 20;

export default function QuestionPalette({
  questions,
  currentIdx,
  answers,
  markedForReview,
  visited,
  onSelectQuestion,
  className = "",
  isMobileSheet = false,
}: QuestionPaletteProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [showStatusGuide, setShowStatusGuide] = useState(false);

  const totalQuestions = questions.length;
  const answeredCount = Object.values(answers).filter((a) => a && a.length > 0).length;
  const markedCount = Object.values(markedForReview).filter(Boolean).length;
  const visitedCount = Object.keys(visited).length;
  const notAnsweredCount = Math.max(0, visitedCount - answeredCount);
  const unvisitedCount = Math.max(0, totalQuestions - visitedCount);

  // Filter questions based on selected tab
  const filteredIndices = questions
    .map((q, idx) => {
      const isAnswered = (answers[q.id] || []).length > 0;
      const isMarked = Boolean(markedForReview[q.id]);
      const isVisited = Boolean(visited[q.id]);
      const isNotAnswered = isVisited && !isAnswered;

      if (activeFilter === "answered") return isAnswered ? idx : null;
      if (activeFilter === "marked") return isMarked ? idx : null;
      if (activeFilter === "not_answered") return isNotAnswered ? idx : null;
      return idx;
    })
    .filter((idx): idx is number => idx !== null);

  const totalPages = Math.max(1, Math.ceil(filteredIndices.length / PAGE_SIZE));

  // Automatic Navigator Page Synchronization (PART C)
  // Whenever currentIdx changes, automatically switch to the page containing that question
  useEffect(() => {
    const pos = filteredIndices.indexOf(currentIdx);
    if (pos !== -1) {
      const targetPage = Math.floor(pos / PAGE_SIZE) + 1;
      if (targetPage !== currentPage) {
        setCurrentPage(targetPage);
      }
    } else {
      // If current question is filtered out, safely clamp to valid page range
      if (currentPage > totalPages) {
        setCurrentPage(totalPages);
      }
    }
  }, [currentIdx, filteredIndices, totalPages]);

  // Adjust page if filter change reduces totalPages
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  // Slice questions for active page (strictly 20 questions max per page)
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(filteredIndices.length, startIndex + PAGE_SIZE);
  const pageIndices = filteredIndices.slice(startIndex, endIndex);

  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0E1830] p-3.5 sm:p-4 shadow-sm flex flex-col min-h-0 h-auto shrink-0 max-h-full transition-all overflow-hidden ${className}`}
    >
      {/* ── 1. HEADER (shrink-0) ── */}
      <div className="shrink-0 flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-[#1C2B4A]/60">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-purple-500/10 border border-purple-500/25 flex items-center justify-center text-purple-600 dark:text-purple-400">
            <LayoutGrid size={14} />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Question Palette
            </h3>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
              {totalQuestions} Total Questions
            </span>
          </div>
        </div>

        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          title={isCollapsed ? "Expand Question Palette" : "Collapse Question Palette"}
          aria-label={isCollapsed ? "Expand Question Palette" : "Collapse Question Palette"}
        >
          {isCollapsed ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
        </button>
      </div>

      {isCollapsed ? (
        <div className="flex items-center justify-between pt-3 text-xs text-slate-500 dark:text-slate-400">
          <span>Palette collapsed</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            {answeredCount}/{totalQuestions} Answered
          </span>
        </div>
      ) : (
        <>
          {/* ── 2. FILTER SECTION (shrink-0, 2-Column on Mobile Sheet / Single-Row on Desktop) ── */}
          <div className="shrink-0 pt-2 pb-2 select-none border-b border-slate-100/80 dark:border-[#1C2B4A]/40">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block px-0.5 mb-1.5">
              Filter Questions
            </span>

            <div
              className={`${
                isMobileSheet
                  ? "grid grid-cols-2 gap-2"
                  : "grid grid-cols-2 lg:grid-cols-[0.68fr_1.16fr_0.94fr_1.56fr] gap-2 lg:gap-1"
              } w-full`}
            >
              {/* All */}
              <button
                type="button"
                onClick={() => {
                  setActiveFilter("all");
                  setCurrentPage(1);
                }}
                className={`w-full min-w-0 py-2 lg:py-1.5 px-3 lg:px-1 rounded-xl lg:rounded-lg text-xs lg:text-[9.5px] xl:text-[10.5px] font-bold transition-all cursor-pointer flex items-center justify-between lg:justify-center gap-1.5 lg:gap-1 border whitespace-nowrap ${
                  activeFilter === "all"
                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-purple-500 shadow-sm shadow-purple-600/30"
                    : "border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100 dark:hover:bg-[#121c38]"
                }`}
                title="All questions"
              >
                <span className="shrink-0">All</span>
                <span
                  className={`min-w-[16px] h-4.5 lg:h-4 px-1.5 lg:px-1 rounded-full text-[10px] lg:text-[9px] font-black leading-none shrink-0 flex items-center justify-center ${
                    activeFilter === "all"
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 dark:bg-[#141C33] text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {totalQuestions}
                </span>
              </button>

              {/* Answered */}
              <button
                type="button"
                onClick={() => {
                  setActiveFilter("answered");
                  setCurrentPage(1);
                }}
                className={`w-full min-w-0 py-2 lg:py-1.5 px-3 lg:px-1 rounded-xl lg:rounded-lg text-xs lg:text-[9.5px] xl:text-[10.5px] font-bold transition-all cursor-pointer flex items-center justify-between lg:justify-center gap-1.5 lg:gap-1 border whitespace-nowrap ${
                  activeFilter === "answered"
                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-purple-500 shadow-sm shadow-purple-600/30"
                    : "border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100 dark:hover:bg-[#121c38]"
                }`}
                title="Answered questions"
              >
                <span className="shrink-0">Answered</span>
                <span
                  className={`min-w-[16px] h-4.5 lg:h-4 px-1.5 lg:px-1 rounded-full text-[10px] lg:text-[9px] font-black leading-none shrink-0 flex items-center justify-center ${
                    activeFilter === "answered"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                  }`}
                >
                  {answeredCount}
                </span>
              </button>

              {/* Marked */}
              <button
                type="button"
                onClick={() => {
                  setActiveFilter("marked");
                  setCurrentPage(1);
                }}
                className={`w-full min-w-0 py-2 lg:py-1.5 px-3 lg:px-1 rounded-xl lg:rounded-lg text-xs lg:text-[9.5px] xl:text-[10.5px] font-bold transition-all cursor-pointer flex items-center justify-between lg:justify-center gap-1.5 lg:gap-1 border whitespace-nowrap ${
                  activeFilter === "marked"
                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-purple-500 shadow-sm shadow-purple-600/30"
                    : "border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100 dark:hover:bg-[#121c38]"
                }`}
                title="Marked for review"
              >
                <span className="shrink-0">Marked</span>
                <span
                  className={`min-w-[16px] h-4.5 lg:h-4 px-1.5 lg:px-1 rounded-full text-[10px] lg:text-[9px] font-black leading-none shrink-0 flex items-center justify-center ${
                    activeFilter === "marked"
                      ? "bg-white/20 text-white"
                      : "bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/20"
                  }`}
                >
                  {markedCount}
                </span>
              </button>

              {/* Not Answered */}
              <button
                type="button"
                onClick={() => {
                  setActiveFilter("not_answered");
                  setCurrentPage(1);
                }}
                className={`w-full min-w-0 py-2 lg:py-1.5 px-3 lg:px-1 rounded-xl lg:rounded-lg text-xs lg:text-[9.5px] xl:text-[10.5px] font-bold transition-all cursor-pointer flex items-center justify-between lg:justify-center gap-1.5 lg:gap-1 border whitespace-nowrap ${
                  activeFilter === "not_answered"
                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-purple-500 shadow-sm shadow-purple-600/30"
                    : "border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100 dark:hover:bg-[#121c38]"
                }`}
                title="Not answered questions"
              >
                <span className="shrink-0">Not Answered</span>
                <span
                  className={`min-w-[16px] h-4.5 lg:h-4 px-1.5 lg:px-1 rounded-full text-[10px] lg:text-[9px] font-black leading-none shrink-0 flex items-center justify-center ${
                    activeFilter === "not_answered"
                      ? "bg-white/20 text-white"
                      : "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                  }`}
                >
                  {notAnsweredCount}
                </span>
              </button>
            </div>
          </div>

          {/* ── 3. QUESTION NAVIGATOR (Max 20 Circular Buttons Per Page) ── */}
          <div className="shrink-0 pt-2.5 pb-2 flex flex-col">
            {/* Top Subtitle with Question Range Info */}
            <div className="flex items-center justify-between px-0.5 mb-2 select-none">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                Question Navigator
              </span>
              <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400">
                {filteredIndices.length === 0
                  ? "0 Questions"
                  : totalQuestions > PAGE_SIZE
                  ? `Questions ${startIndex + 1}–${endIndex} of ${filteredIndices.length}`
                  : `${filteredIndices.length} Questions`}
              </span>
            </div>

            {/* 5-Column Grid with Circular Buttons */}
            {filteredIndices.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500 font-medium">
                No questions match the selected filter.
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-2 py-1 select-none place-items-center">
                {pageIndices.map((idx) => {
                  const q = questions[idx];
                  const isCurrent = idx === currentIdx;
                  const isAnswered = (answers[q.id] || []).length > 0;
                  const isMarked = Boolean(markedForReview[q.id]);
                  const isVisited = Boolean(visited[q.id]);
                  const isNotAnswered = isVisited && !isAnswered;

                  // Circular Button Styling
                  let btnStyles =
                    "border border-slate-200 dark:border-[#1C2B4A] bg-slate-50/80 dark:bg-[#0A1022] text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100 dark:hover:bg-[#111A30]";

                  if (isCurrent) {
                    btnStyles =
                      "bg-gradient-to-br from-purple-600 via-indigo-600 to-purple-700 text-white font-extrabold ring-2 ring-purple-400/80 shadow-[0_0_14px_rgba(168,85,247,0.5)] scale-105 z-10 border border-purple-300/80";
                  } else if (isAnswered) {
                    btnStyles =
                      "bg-emerald-600 dark:bg-emerald-600 hover:bg-emerald-500 text-white font-bold border border-emerald-400/80 shadow-sm shadow-emerald-600/30";
                  } else if (isMarked) {
                    btnStyles =
                      "bg-purple-500/20 dark:bg-purple-950/40 hover:bg-purple-500/30 text-purple-600 dark:text-purple-300 font-bold border-2 border-purple-500 shadow-sm shadow-purple-500/20";
                  } else if (isNotAnswered) {
                    btnStyles =
                      "border-2 border-dashed border-amber-500/90 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold";
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onSelectQuestion(idx)}
                      className={`w-9.5 h-9.5 sm:w-10 sm:h-10 aspect-square rounded-full flex items-center justify-center text-xs font-bold transition-all duration-150 ease-out cursor-pointer relative select-none tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${btnStyles}`}
                      aria-label={`Question ${idx + 1}`}
                    >
                      <span>{idx + 1}</span>

                      {/* Status Indicators for Circular Buttons */}
                      {isAnswered && !isCurrent && (
                        <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border border-white dark:border-[#0E1830] flex items-center justify-center text-white">
                          <Check size={8} className="stroke-[3]" />
                        </span>
                      )}
                      {isMarked && !isCurrent && (
                        <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-purple-600 border border-white dark:border-[#0E1830] flex items-center justify-center">
                          <Bookmark size={8} className="fill-white text-white" />
                        </span>
                      )}
                      {isNotAnswered && !isCurrent && !isMarked && (
                        <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-amber-500 border border-white dark:border-[#0E1830] flex items-center justify-center text-[8px] font-black text-black">
                          !
                        </span>
                      )}
                      {isCurrent && (
                        <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-white shadow-sm" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Pagination Controls (PART B: shown when totalPages > 1) */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2.5 pb-0.5 border-t border-slate-100/80 dark:border-[#1C2B4A]/40 mt-1 select-none">
                {/* Prev Button */}
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#121c38] text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-semibold"
                  aria-label="Previous page"
                >
                  <ChevronLeft size={13} />
                  <span>Prev</span>
                </button>

                {/* Page Indicator & Dots */}
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400">
                    Page {currentPage} of {totalPages}
                  </span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }).map((_, pIdx) => {
                      const pageNum = pIdx + 1;
                      const isActive = pageNum === currentPage;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setCurrentPage(pageNum)}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            isActive
                              ? "w-3.5 bg-purple-600 dark:bg-purple-400"
                              : "w-1.5 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400"
                          }`}
                          title={`Go to page ${pageNum}`}
                          aria-label={`Page ${pageNum}`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Next Button */}
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#121c38] text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-semibold"
                  aria-label="Next page"
                >
                  <span>Next</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            )}
          </div>

          {/* ── 4. UNIFIED QUESTION STATUS (PART D: Merged Summary & Expandable Status Guide) ── */}
          <div className="shrink-0 pt-2 pb-1 border-t border-slate-100 dark:border-[#1C2B4A]/60">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <BarChart2 size={13} className="text-indigo-500" />
                <span>Question Status</span>
              </div>

              {/* Status Guide Info Toggle */}
              <button
                type="button"
                onClick={() => setShowStatusGuide(!showStatusGuide)}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors text-[10px] font-medium cursor-pointer"
                title={showStatusGuide ? "Hide status guide" : "Show status guide"}
              >
                <Info size={11} />
                <span>{showStatusGuide ? "Hide Guide" : "Status Guide"}</span>
              </button>
            </div>

            {/* Live Metrics Grid (Balanced 3+2 Grid) */}
            <div className="space-y-1.5 select-none">
              {/* Row 1: Total, Answered, Marked */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="p-1.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022]">
                  <div className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                    {totalQuestions}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                    Total
                  </div>
                </div>

                <div className="p-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10">
                  <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 leading-tight">
                    {answeredCount}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mt-0.5">
                    Answered
                  </div>
                </div>

                <div className="p-1.5 rounded-xl border border-purple-500/25 bg-purple-500/10">
                  <div className="text-sm font-black text-purple-600 dark:text-purple-400 leading-tight">
                    {markedCount}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 mt-0.5">
                    Marked
                  </div>
                </div>
              </div>

              {/* Row 2: Not Answered & Unvisited */}
              <div className="grid grid-cols-2 gap-1.5 text-center">
                <div className="p-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10">
                  <div className="text-sm font-black text-amber-600 dark:text-amber-400 leading-tight">
                    {notAnsweredCount}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mt-0.5">
                    Not Answered
                  </div>
                </div>

                <div className="p-1.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022]">
                  <div className="text-sm font-black text-slate-600 dark:text-slate-300 leading-tight">
                    {unvisitedCount}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                    Unvisited
                  </div>
                </div>
              </div>
            </div>

            {/* Expandable Status Guide Accordion (Zero permanent vertical space when collapsed) */}
            {showStatusGuide && (
              <div className="mt-2 p-2 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50/70 dark:bg-[#0A1022]/80 space-y-1.5 text-[10px] select-none">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 border border-purple-300 shrink-0" />
                  <span className="font-bold">Current:</span>
                  <span className="text-slate-400">Currently active on your screen</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 text-[8px] font-bold">
                    ✓
                  </span>
                  <span className="font-bold">Answered:</span>
                  <span className="text-slate-400">Response recorded and saved</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-3.5 h-3.5 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
                    <Bookmark size={7} className="fill-white" />
                  </span>
                  <span className="font-bold">Marked:</span>
                  <span className="text-slate-400">Flagged for review</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-3.5 h-3.5 rounded-full border border-dashed border-amber-500 bg-amber-500/10 flex items-center justify-center shrink-0 text-[7px] font-black text-amber-500">
                    !
                  </span>
                  <span className="font-bold">Not Answered:</span>
                  <span className="text-slate-400">Visited but skipped</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0" />
                  <span className="font-bold">Unvisited:</span>
                  <span className="text-slate-400">Not yet opened</span>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
