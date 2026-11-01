"use client";

import React from "react";
import { AlertTriangle, Trash2, Archive, CalendarX, X } from "lucide-react";

interface ConfirmationDialogProps {
  isOpen: boolean;
  type: "delete" | "archive" | "cancel_schedule";
  title: string;
  message: string;
  confirmLabel?: string;
  isProcessing?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export default function ConfirmationDialog({
  isOpen,
  type,
  title,
  message,
  confirmLabel,
  isProcessing = false,
  onConfirm,
  onClose,
}: ConfirmationDialogProps) {
  if (!isOpen) return null;

  const iconConfig = {
    delete: {
      icon: Trash2,
      bgColor: "bg-rose-500/10",
      textColor: "text-rose-600 dark:text-rose-400",
      borderColor: "border-rose-500/20",
      btnColor: "bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20",
      defaultConfirm: "Delete Announcement",
    },
    archive: {
      icon: Archive,
      bgColor: "bg-slate-500/10",
      textColor: "text-slate-700 dark:text-slate-300",
      borderColor: "border-slate-500/20",
      btnColor: "bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white",
      defaultConfirm: "Archive Announcement",
    },
    cancel_schedule: {
      icon: CalendarX,
      bgColor: "bg-amber-500/10",
      textColor: "text-amber-600 dark:text-amber-400",
      borderColor: "border-amber-500/20",
      btnColor: "bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20",
      defaultConfirm: "Cancel Schedule",
    },
  };

  const config = iconConfig[type];
  const IconComp = config.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden p-6 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className={`p-3 rounded-xl ${config.bgColor} ${config.textColor} ${config.borderColor} border shrink-0`}>
            <IconComp className="w-6 h-6" />
          </div>

          <div className="flex-1">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              {title}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={onClose}
            disabled={isProcessing}
            className="px-4 py-2 text-xs font-bold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isProcessing}
            className={`px-4 py-2 text-xs font-bold rounded-lg shadow-md transition-all active:scale-95 cursor-pointer ${config.btnColor}`}
          >
            {isProcessing ? "Processing..." : confirmLabel || config.defaultConfirm}
          </button>
        </div>
      </div>
    </div>
  );
}
