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
    <div className="py-4 px-6 flex items-center justify-between bg-white dark:bg-slate-950 shrink-0 select-none">
      <div className="flex items-center gap-3">
        <h3 className="text-sm font-black tracking-wider text-slate-800 dark:text-slate-200 uppercase">
          {mode === "create" ? "Create Question" : "Edit Question"}
        </h3>
        {mode === "edit" && questionCode && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-650 dark:text-indigo-400 border border-indigo-100/50 dark:border-indigo-900/30 font-mono">
            {questionCode}
          </span>
        )}
      </div>
      
      <motion.button
        type="button"
        onClick={onClose}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
        aria-label="Close modal"
      >
        <X className="w-4 h-4 stroke-[2.5]" />
      </motion.button>
    </div>
  );
}
