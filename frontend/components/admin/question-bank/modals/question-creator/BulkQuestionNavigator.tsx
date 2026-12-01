"use client";

import React from "react";
import { Check, AlertCircle, Plus, Layers, Eye, FileText, ImageIcon, Sparkles } from "lucide-react";
import { BulkDraftQuestion, getBulkQuestionDetailedStatus } from "./bulk-types";

interface BulkQuestionNavigatorProps {
  questions: BulkDraftQuestion[];
  activeQuestionIndex: number;
  onSelectQuestion: (index: number) => void;
  onAddQuestion: () => void;
  onSwitchToPreview?: () => void;
  mode?: "editor" | "preview";
}

export default function BulkQuestionNavigator({
  questions,
  activeQuestionIndex,
  onSelectQuestion,
  onAddQuestion,
  onSwitchToPreview,
  mode = "editor"
}: BulkQuestionNavigatorProps) {
  const total = questions.length;
  const readyCount = questions.filter(q => getBulkQuestionDetailedStatus(q).isReady).length;
  const incompleteCount = total - readyCount;

  return (
    <div className="w-full bg-slate-50 dark:bg-[#0a1020] border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 select-none">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-2 text-xs tabular-nums">
          <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
            <Layers size={13} className="text-violet-600 dark:text-violet-400" />
            <span>Navigator</span>
            <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 font-mono">
              {total}
            </span>
          </div>

          <span className="text-slate-300 dark:text-slate-600">•</span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {readyCount} Ready
          </span>

          {incompleteCount > 0 && (
            <>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                {incompleteCount} Incomplete
              </span>
            </>
          )}
        </div>

        {/* Right: Quick actions */}
        <div className="flex items-center gap-1.5">
          {mode === "editor" && onSwitchToPreview && (
            <button
              type="button"
              onClick={onSwitchToPreview}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <Eye size={12} className="text-violet-600 dark:text-violet-400" />
              <span>Preview All</span>
            </button>
          )}

          {mode === "editor" && (
            <button
              type="button"
              onClick={onAddQuestion}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <Plus size={12} />
              <span>Add</span>
            </button>
          )}
        </div>
      </div>

      {/* Question Number Pills Navigation Strip */}
      <div className="flex items-center gap-1.5 pt-2 overflow-x-auto pb-0.5">
        {questions.map((q, idx) => {
          const status = getBulkQuestionDetailedStatus(q);
          const isSelected = activeQuestionIndex === idx;
          const format = q.content_format || "text";
          const formatLabel =
            format === "text" ? "Text Only" : format === "image" ? "Image Only" : "Text + Image";

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              title={`Question #${idx + 1} (${formatLabel}): ${status.statusLabel}`}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer shrink-0 border ${
                isSelected
                  ? "bg-violet-600 text-white border-violet-500"
                  : status.isReady
                  ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
                  : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20"
              }`}
            >
              <span>Q{idx + 1}</span>
              {format === "text" && (
                <FileText size={10} className={isSelected ? "text-white/80" : "text-slate-400"} />
              )}
              {format === "image" && (
                <ImageIcon size={10} className={isSelected ? "text-white/80" : "text-sky-500"} />
              )}
              {format === "mixed" && (
                <Sparkles size={10} className={isSelected ? "text-white/80" : "text-violet-500"} />
              )}
              {status.isReady ? (
                <Check
                  size={11}
                  className={isSelected ? "text-white" : "text-emerald-600 dark:text-emerald-400"}
                />
              ) : (
                <AlertCircle
                  size={11}
                  className={isSelected ? "text-white" : "text-amber-600 dark:text-amber-400"}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
