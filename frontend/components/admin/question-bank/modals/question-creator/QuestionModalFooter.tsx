"use client";

import React from "react";
import { AlertCircle, Lock, Loader2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

interface QuestionModalFooterProps {
  validationMessage: string | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
  mode: "create" | "edit";
}

export default function QuestionModalFooter({
  validationMessage,
  isSubmitting,
  onCancel,
  onSubmit,
  mode
}: QuestionModalFooterProps) {
  return (
    <div className="py-4 px-6 bg-slate-50/90 dark:bg-[#0a1020] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 select-none z-10">
      {/* Inline indicator feedback */}
      <div className="flex-1 min-w-0 pr-4">
        {validationMessage ? (
          <div className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 font-semibold">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{validationMessage}</span>
          </div>
        ) : (
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 font-medium">
            <Lock className="w-3 h-3" />
            <span>Form configuration complete</span>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-3 shrink-0">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
          className="font-semibold cursor-pointer text-xs h-9"
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting || !!validationMessage}
          className="bg-violet-600 hover:bg-violet-500 text-white font-semibold cursor-pointer min-w-[140px] text-xs h-9 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5 mr-1.5" />
              {mode === "create" ? "Create Question" : "Save Changes"}
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
