"use client";

import React, { useRef, useEffect, useState } from "react";
import { Bookmark, Target, ArrowRight, Flag } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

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
  const prevIdxRef = useRef(currentIdx);
  const [navDirection, setNavDirection] = useState<"forward" | "backward" | "none">("none");

  const totalQuestions = questions.length;
  const answeredCount = Object.values(answers).filter((a) => a && a.length > 0).length;
  const remainingCount = Math.max(0, totalQuestions - answeredCount);
  const percentComplete = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  // Track forward vs backward navigation direction for smooth motion transitions
  useEffect(() => {
    if (currentIdx > prevIdxRef.current) {
      setNavDirection("forward");
    } else if (currentIdx < prevIdxRef.current) {
      setNavDirection("backward");
    } else {
      setNavDirection("none");
    }
    prevIdxRef.current = currentIdx;
  }, [currentIdx]);

  const hasNextQuestion = currentIdx < totalQuestions - 1;
  const isFinalQuestion = currentIdx === totalQuestions - 1;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0E1830] p-4 sm:p-5 shadow-sm transition-colors">
      {/* Top Header Row — Preserved Progress Metrics */}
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

      {/* Centered Two-Question Journey: <Current Question> → <Next Question> */}
      <div className="pt-4 pb-1 flex items-center justify-center gap-5 sm:gap-7 select-none">
        {/* Left: Current Question Circle */}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={`current-${currentIdx}`}
            initial={{ opacity: 0, scale: 0.88, x: navDirection === "backward" ? -14 : 14 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.88, x: navDirection === "backward" ? 14 : -14 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
            className="flex flex-col items-center gap-1.5"
          >
            <div
              className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full aspect-square flex items-center justify-center text-xs sm:text-sm font-black bg-gradient-to-br from-purple-600 via-indigo-600 to-purple-700 text-white border-2 border-purple-300 shadow-[0_0_20px_rgba(168,85,247,0.55)] cursor-default select-none"
              title={`Current: Question ${currentIdx + 1}`}
            >
              Q{currentIdx + 1}
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
              Current
            </span>
          </motion.div>
        </AnimatePresence>

        {/* Center: Directional Connector Arrow */}
        {totalQuestions > 1 && (
          <motion.div
            animate={{
              x: navDirection === "forward" ? [0, 4, 0] : navDirection === "backward" ? [0, -4, 0] : [0, 3, 0],
            }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
            className="flex items-center justify-center px-0.5 mb-5"
          >
            <ArrowRight size={20} className="text-purple-500 dark:text-purple-400 stroke-[2.5]" />
          </motion.div>
        )}

        {/* Right: Next Question Circle or End Indicator */}
        {totalQuestions > 1 && (
          <AnimatePresence mode="popLayout" initial={false}>
            {hasNextQuestion ? (
              <motion.div
                key={`next-${currentIdx + 1}`}
                initial={{ opacity: 0, scale: 0.88, x: navDirection === "backward" ? -14 : 14 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.88, x: navDirection === "backward" ? 14 : -14 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="flex flex-col items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => onSelectQuestion(currentIdx + 1)}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-full aspect-square flex items-center justify-center text-xs sm:text-sm font-bold border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 hover:border-purple-400 hover:text-purple-500 dark:hover:text-purple-300 hover:bg-purple-500/5 transition-all cursor-pointer shadow-xs select-none"
                  title={`Jump to Next: Question ${currentIdx + 2}`}
                >
                  Q{currentIdx + 2}
                </button>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Next
                </span>
              </motion.div>
            ) : isFinalQuestion ? (
              <motion.div
                key="end-indicator"
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.88 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="flex flex-col items-center gap-1.5"
              >
                <div
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-full aspect-square flex items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500 cursor-default select-none shadow-xs"
                  title="Final question reached"
                >
                  <Flag size={16} className="text-slate-400 dark:text-slate-500" />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  End
                </span>
              </motion.div>
            ) : null}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
