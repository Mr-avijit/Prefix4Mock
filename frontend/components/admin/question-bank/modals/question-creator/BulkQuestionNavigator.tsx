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
    <div className="w-full bg-slate-950/70 border-b border-white/[0.08] px-4 py-2.5 shrink-0 select-none backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-300">
            <Layers size={13} className="text-indigo-400" />
            <span>Navigator</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 font-mono">
              {total}
            </span>
          </div>

          <span className="text-slate-600">•</span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            {readyCount} Ready
          </span>

          {incompleteCount > 0 && (
            <>
              <span className="text-slate-600">•</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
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
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white border border-white/[0.08] text-[11px] font-semibold transition-all cursor-pointer"
            >
              <Eye size={12} className="text-indigo-400" />
              <span>Preview All</span>
            </button>
          )}

          {mode === "editor" && (
            <button
              type="button"
              onClick={onAddQuestion}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-white text-[11px] font-bold shadow-sm shadow-indigo-500/20 transition-all cursor-pointer"
            >
              <Plus size={12} />
              <span>Add</span>
            </button>
          )}
        </div>

      </div>

      {/* Question Number Pills Navigation Strip */}
      <div className="flex items-center gap-1.5 pt-2 overflow-x-auto pb-0.5 no-scrollbar">
        {questions.map((q, idx) => {
          const status = getBulkQuestionDetailedStatus(q);
          const isSelected = activeQuestionIndex === idx;
          const format = q.content_format || "text";
          const formatLabel = format === "text" ? "Text Only" : format === "image" ? "Image Only" : "Text + Image";

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              title={`Question #${idx + 1} (${formatLabel}): ${status.statusLabel}`}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer shrink-0 border ${
                isSelected
                  ? "bg-indigo-600 text-white border-indigo-400/50 shadow-md shadow-indigo-500/25 ring-2 ring-indigo-500/30"
                  : status.isReady
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20"
                  : "bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20"
              }`}
            >
              <span>Q{idx + 1}</span>
              {format === "text" && <FileText size={10} className={isSelected ? "text-white/80" : "text-slate-400"} />}
              {format === "image" && <ImageIcon size={10} className={isSelected ? "text-white/80" : "text-sky-400"} />}
              {format === "mixed" && <Sparkles size={10} className={isSelected ? "text-white/80" : "text-purple-400"} />}
              {status.isReady ? (
                <Check size={11} className={isSelected ? "text-white" : "text-emerald-400"} />
              ) : (
                <AlertCircle size={11} className={isSelected ? "text-white" : "text-amber-400"} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
