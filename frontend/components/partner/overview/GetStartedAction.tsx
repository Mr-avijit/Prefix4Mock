"use client";

import React from "react";
import { ArrowRight } from "lucide-react";

interface GetStartedActionProps {
  title: string;
  description: string;
  actionLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  disabled?: boolean;
  iconAccentClass?: string;
}

export default function GetStartedAction({
  title,
  description,
  actionLabel,
  icon: Icon,
  onClick,
  disabled = false,
  iconAccentClass = "bg-purple-50 border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF]",
}: GetStartedActionProps) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] hover:border-purple-400/60 dark:hover:border-[rgba(139,53,245,0.3)] bg-slate-50/70 dark:bg-[#12182A] p-3.5 flex flex-col min-[380px]:flex-row min-[380px]:items-center justify-between gap-3 transition-colors duration-200 motion-reduce:transition-none">
      <div className="flex items-center gap-3 min-w-0">
        <div
          aria-hidden="true"
          className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${iconAccentClass}`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-[#F4F5FA] leading-snug">
            {title}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-[#9AA6BF] mt-0.5 leading-snug">
            {description}
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[34px] rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-xs font-semibold text-purple-700 hover:text-purple-900 dark:bg-[rgba(139,53,245,0.14)] dark:hover:bg-[rgba(139,53,245,0.24)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] dark:hover:text-[#F4F5FA] disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150 motion-reduce:transition-none cursor-pointer shrink-0 whitespace-nowrap self-start min-[380px]:self-auto"
      >
        <span>{actionLabel}</span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      </button>
    </div>
  );
}
