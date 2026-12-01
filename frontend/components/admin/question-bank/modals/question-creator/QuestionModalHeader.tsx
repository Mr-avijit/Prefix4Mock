"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { motion } from "framer-motion";

interface QuestionModalHeaderProps {
  onClose: () => void;
  mode: "create" | "edit";
  questionCode?: string | null;
}

export default function QuestionModalHeader({ onClose, mode, questionCode }: QuestionModalHeaderProps) {
  // Bind Escape key listener to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="py-4 px-6 flex items-center justify-between bg-slate-50/90 dark:bg-[#0a1020] border-b border-slate-200 dark:border-slate-800 shrink-0 select-none">
      <div className="flex items-center gap-3">
        <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
          {mode === "create" ? "Create Question" : "Edit Question"}
        </h3>
        {mode === "edit" && questionCode && (
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 font-mono">
            {questionCode}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onClose}
        className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        aria-label="Close modal"
      >
        <X className="w-4 h-4 stroke-[2.25]" />
      </button>
    </div>
  );
}
