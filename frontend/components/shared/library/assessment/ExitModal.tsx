"use client";

import React from "react";
import { LogOut, AlertCircle, X } from "lucide-react";

interface ExitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmExit: () => void;
}

export default function ExitModal({
  isOpen,
  onClose,
  onConfirmExit,
}: ExitModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative max-w-sm w-full bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-2xl p-6 shadow-2xl z-10 space-y-5 animate-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
        >
          <X size={16} />
        </button>

        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-sm">
            <LogOut size={22} />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Exit Examination?
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Your saved answers will be preserved. You can resume this session from your dashboard before the timer expires.
          </p>
        </div>

        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer"
          >
            Stay & Continue
          </button>

          <button
            type="button"
            onClick={onConfirmExit}
            className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-md shadow-amber-600/30 transition-all cursor-pointer"
          >
            Exit to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

