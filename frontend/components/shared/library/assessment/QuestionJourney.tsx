"use client";

import React, { useRef, useEffect } from "react";
import { Bookmark, Target, Check, ArrowRight } from "lucide-react";

interface QuestionJourneyProps {
  questions: Array<{ id: string }>;
  currentIdx: number;
  answers: Record<string, string[]>;
  markedForReview: Record<string, boolean>;
  visited: Record<string, boolean>;
  onSelectQuestion: (idx: number) => void;
}

export default function QuestionJourney({
  questions,
  currentIdx,
  answers,
  markedForReview,
  visited,
  onSelectQuestion,
}: QuestionJourneyProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeNodeRef = useRef<HTMLButtonElement>(null);

  const totalQuestions = questions.length;
  const answeredCount = Object.values(answers).filter((a) => a && a.length > 0).length;
  const remainingCount = Math.max(0, totalQuestions - answeredCount);
  const percentComplete = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  // Auto-scroll to current node when currentIdx changes
  useEffect(() => {
    if (activeNodeRef.current && containerRef.current) {
      const container = containerRef.current;
      const node = activeNodeRef.current;
      const containerRect = container.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();

      if (nodeRect.left < containerRect.left || nodeRect.right > containerRect.right) {
        node.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    }
  }, [currentIdx]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0E1830] p-4 sm:p-5 shadow-sm transition-colors">
      {/* Top Header Row */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#1C2B4A]/60 gap-2 flex-wrap">
        {/* Left: Progress Label, Badge & Percent */}
        <div className="flex items-center gap-2.5">
          <Bookmark size={15} className="text-purple-600 dark:text-purple-400 fill-purple-600/20" />
          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            Question Progress
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-600 dark:text-purple-300 text-[11px] font-bold">
            Q{currentIdx + 1} of {totalQuestions}
          </span>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {percentComplete}% Complete
          </span>
        </div>

        {/* Right: Target Bullseye & Summary Counts */}
        <div className="flex items-center gap-2 text-xs">
          <div className="w-6 h-6 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500">
            <Target size={13} />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              Answered {answeredCount}/{totalQuestions}
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Remaining {remainingCount}
            </span>
          </div>
        </div>
      </div>

      {/* Horizontal Journey Nodes & Connectors */}
      <div
        ref={containerRef}
        className="pt-4 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1 px-1"
        style={{ scrollbarWidth: "none" }}
      >
        {questions.map((q, idx) => {
          const isCurrent = idx === currentIdx;
          const isAnswered = (answers[q.id] || []).length > 0;
          const isMarked = Boolean(markedForReview[q.id]);
          const isVisited = Boolean(visited[q.id]);
          const isNotAnswered = isVisited && !isAnswered;

          // Determine node styling
          let nodeContent: React.ReactNode = idx + 1;
          let nodeClasses = "border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 hover:border-slate-400";
          let connectorActive = false;

          if (isCurrent) {
            nodeClasses =
              "bg-purple-600 text-white font-extrabold border-2 border-purple-400 ring-4 ring-purple-500/30 shadow-[0_0_15px_rgba(168,85,247,0.45)] scale-105 z-10";
            connectorActive = true;
          } else if (isAnswered) {
            nodeClasses =
              "bg-emerald-500 dark:bg-emerald-600 text-white font-bold border-2 border-emerald-400 dark:border-emerald-500 shadow-sm shadow-emerald-500/20";
            nodeContent = <Check size={14} className="stroke-[3]" />;
            connectorActive = true;
          } else if (isMarked) {
            nodeClasses =
              "bg-purple-500/20 dark:bg-purple-600/25 border-2 border-purple-500 text-purple-600 dark:text-purple-300 font-bold";
            nodeContent = <Bookmark size={13} className="fill-purple-500" />;
          } else if (isNotAnswered) {
            nodeClasses =
              "border-2 border-dashed border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold";
          }

          return (
            <React.Fragment key={q.id}>
              {/* Question Node */}
              <button
                ref={isCurrent ? activeNodeRef : null}
                onClick={() => onSelectQuestion(idx)}
                title={`Question ${idx + 1}${
                  isAnswered
                    ? " (Answered)"
                    : isMarked
                    ? " (Marked for Review)"
                    : isNotAnswered
                    ? " (Skipped / Not Answered)"
                    : " (Unvisited)"
                }`}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs shrink-0 transition-all cursor-pointer select-none ${nodeClasses}`}
              >
                {nodeContent}
              </button>

              {/* Directional Connector Arrow (between nodes) */}
              {idx < totalQuestions - 1 && (
                <div className="shrink-0 flex items-center justify-center px-0.5">
                  <ArrowRight
                    size={12}
                    className={`transition-colors ${
                      connectorActive
                        ? "text-purple-500 dark:text-purple-400"
                        : isAnswered
                        ? "text-emerald-500/70"
                        : "text-slate-300 dark:text-slate-700"
                    }`}
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

