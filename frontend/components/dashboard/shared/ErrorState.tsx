"use client";

import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

interface ErrorStateProps {
  title?: string;
  message: string;
  retryText?: string;
  onRetry?: () => void;
}

export default function ErrorState({
  title = "Failed to load data",
  message,
  retryText = "Try Again",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center p-8 md:p-12 text-center border border-red-100 dark:border-red-950/30 rounded-2xl bg-red-50/20 dark:bg-red-950/5 backdrop-blur-sm">
      <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-4 border border-red-100/50 dark:border-red-900/30">
        <AlertCircle size={24} />
      </div>
      <h3 className="text-base font-bold text-red-600 dark:text-red-400 tracking-tight mb-1">
        {title}
      </h3>
      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mb-5 leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 dark:text-slate-100 font-semibold text-xs sm:text-sm rounded-xl transition-all border border-slate-700 shadow-sm cursor-pointer gap-1.5"
        >
          <RotateCcw size={14} />
          <span>{retryText}</span>
        </button>
      )}
    </div>
  );
}
