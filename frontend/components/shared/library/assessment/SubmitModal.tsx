"use client";

import React from "react";
import { Send, HelpCircle, CheckCircle, AlertTriangle, X } from "lucide-react";

interface SubmitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  totalQuestions: number;
  attemptedCount: number;
  markedCount: number;
}

export default function SubmitModal({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  totalQuestions,
  attemptedCount,
  markedCount,
}: SubmitModalProps) {
  if (!isOpen) return null;

  const unattemptedCount = Math.max(0, totalQuestions - attemptedCount);

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={!isSubmitting ? onClose : undefined}
      />

      {/* Modal Dialog */}
      <div className="relative max-w-md w-full bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-2xl p-6 shadow-2xl z-10 space-y-6 animate-in zoom-in-95 duration-150">
        {/* Close Button */}
        {!isSubmitting && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
          >
            <X size={16} />
          </button>
        )}

        {/* Icon & Title */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-sm">
            <Send size={24} className="rotate-45" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Ready to submit your exam?
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
            Please review your attempt summary below. Once submitted, you cannot modify your answers.
          </p>
        </div>

        {/* Attempt Summary Cards */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total</span>
            <span className="text-lg font-black text-slate-900 dark:text-white">{totalQuestions}</span>
          </div>

          <div className="p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">Answered</span>
            <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">{attemptedCount}</span>
          </div>

          <div className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">Remaining</span>
            <span className="text-lg font-black text-amber-600 dark:text-amber-400">{unattemptedCount}</span>
          </div>
        </div>

        {markedCount > 0 && (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs text-purple-700 dark:text-purple-300">
            <AlertTriangle size={14} className="shrink-0 text-purple-500" />
            <span>You still have <strong>{markedCount}</strong> question(s) marked for review.</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer disabled:opacity-40"
          >
            Keep Writing
          </button>

          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-600/30 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Submitting...</span>
              </>
            ) : (
              <span>Submit Now</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

