"use client";

import React from "react";
import { Check } from "lucide-react";

interface WizardProgressProps {
  currentStep: number;
  totalSteps: number;
  steps: string[];
}

export default function WizardProgress({ currentStep, totalSteps, steps }: WizardProgressProps) {
  const activeIndex = currentStep - 1;

  return (
    <div className="w-full pb-4 mb-4 border-b border-border/60 dark:border-slate-800/40 select-none">
      {/* Desktop Stepper */}
      <div className="hidden sm:flex items-center justify-between w-full">
        {steps.map((step, idx) => {
          const isCompleted = idx < activeIndex;
          const isActive = idx === activeIndex;
          const isLast = idx === totalSteps - 1;

          return (
            <React.Fragment key={step}>
              <div className="flex items-center gap-2">
                {/* Circle */}
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs border transition-all duration-300 ${
                    isCompleted
                      ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                      : isActive
                      ? "bg-indigo-600/10 border-indigo-500 text-indigo-600 dark:text-indigo-400 font-extrabold"
                      : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                </div>
                {/* Label */}
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider transition-colors duration-300 ${
                    isActive
                      ? "text-indigo-600 dark:text-indigo-400"
                      : isCompleted
                      ? "text-text-primary dark:text-slate-300"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {step}
                </span>
              </div>
              {/* Connector line */}
              {!isLast && (
                <div
                  className={`flex-1 h-0.5 mx-4 rounded-full transition-all duration-300 ${
                    idx < activeIndex ? "bg-indigo-600" : "bg-slate-100 dark:bg-slate-900"
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Mobile Stepper */}
      <div className="sm:hidden flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none">
            Step {currentStep} of {totalSteps}
          </span>
          <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 mt-1 capitalize">
            {steps[activeIndex]}
          </span>
        </div>
        {/* Progress Bar indicator */}
        <div className="w-24 h-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800/30 rounded-full overflow-hidden shrink-0">
          <div
            className="h-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${(currentStep / totalSteps) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
