'use client';

import React from 'react';
import { Layers, Zap, Check, ChevronRight } from 'lucide-react';
import { SessionType } from './types';

export type BuilderStepId = 1 | 2 | 3;

interface BuilderHeaderAndStepperProps {
  sessionMode: SessionType;
  onSessionModeChange: (mode: SessionType) => void;
  activeStep: BuilderStepId;
  onStepChange: (step: BuilderStepId) => void;
  role?: 'admin' | 'expert';
  sessionStatusLabel?: string | null;
  typeLocked?: boolean;
}

const STEPS: Array<{ id: BuilderStepId; title: string; subtitle: string }> = [
  { id: 1, title: 'Configure Session', subtitle: 'Set basic parameters' },
  { id: 2, title: 'Add Questions', subtitle: 'Select from bank or create new' },
  { id: 3, title: 'Schedule & Publish', subtitle: 'Set details, review and publish' },
];

export default function BuilderHeaderAndStepper({
  sessionMode,
  onSessionModeChange,
  activeStep,
  onStepChange,
  role = 'admin',
  sessionStatusLabel,
  typeLocked = false,
}: BuilderHeaderAndStepperProps) {
  const isQuiz = sessionMode === 'quiz';

  return (
    <div className="relative overflow-hidden rounded-t-xl border-b border-slate-200 dark:border-[#18233C] bg-white/95 dark:bg-[#080E1E]">
      {/* Subtle restrained ambient gradient aligned with selected session type */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-20 right-0 h-44 w-96 blur-3xl opacity-35 dark:opacity-45 transition-colors duration-300 motion-reduce:transition-none ${
          isQuiz
            ? 'bg-gradient-to-br from-purple-500/30 via-fuchsia-500/10 to-transparent'
            : 'bg-gradient-to-br from-blue-500/30 via-cyan-500/10 to-transparent'
        }`}
      />

      {/* Row 1: Builder Title + Mock/Quiz Visual Switch */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 sm:px-5 pt-3.5 pb-3 border-b border-slate-200/80 dark:border-[#141E36]">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors duration-200 motion-reduce:transition-none ${
              isQuiz
                ? 'bg-purple-50 dark:bg-[#1B1234] border-purple-200 dark:border-purple-500/35 text-purple-600 dark:text-purple-400'
                : 'bg-blue-50 dark:bg-[#0E1E3F] border-blue-200 dark:border-blue-500/35 text-blue-600 dark:text-[#4C8DFF]'
            }`}
          >
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-[21px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                Universal Session Builder
              </h1>
              <span
                data-testid="builder-mode-pill"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                  isQuiz
                    ? 'bg-purple-500/10 text-purple-600 dark:text-purple-300 border-purple-500/25'
                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-300 border-blue-500/25'
                }`}
              >
                {isQuiz ? 'Quiz Mode' : 'Mock Mode'}
              </span>
              {role === 'expert' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/25">
                  {isQuiz ? 'Expert Direct Quiz' : 'Expert Mock (Admin Review)'}
                </span>
              )}
              {sessionStatusLabel && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-[#131E38] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#243459]">
                  {sessionStatusLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-[#8899B8] mt-0.5 truncate">
              Create, configure, and schedule Mock or Quiz sessions with flexible question management.
            </p>
          </div>
        </div>

        {/* Mock Session / Quiz Session Visual Switch */}
        <div
          role="group"
          aria-label="Session Type Switch"
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0C1427] border border-slate-200 dark:border-[#1E2B48] shrink-0 self-start md:self-auto"
        >
          <button
            type="button"
            data-testid="switch-mock-session"
            aria-pressed={!isQuiz}
            disabled={typeLocked && isQuiz}
            onClick={() => onSessionModeChange('mock')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-200 motion-reduce:transition-none whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
              typeLocked && isQuiz ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            } ${
              !isQuiz
                ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_0_18px_-4px_rgba(37,99,235,0.6)] border border-blue-400/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Mock Session</span>
          </button>
          <button
            type="button"
            data-testid="switch-quiz-session"
            aria-pressed={isQuiz}
            disabled={typeLocked && !isQuiz}
            onClick={() => onSessionModeChange('quiz')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-200 motion-reduce:transition-none whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 ${
              typeLocked && !isQuiz ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            } ${
              isQuiz
                ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white shadow-[0_0_18px_-4px_rgba(124,58,237,0.65)] border border-purple-400/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Quiz Session</span>
          </button>
        </div>
      </div>

      {/* Row 2: Three-Step Horizontal Progress Indicator */}
      <nav
        aria-label="Session builder steps"
        className="relative z-10 px-4 sm:px-5 bg-slate-50/70 dark:bg-[#070C1A]/90"
      >
        <div className="flex items-stretch justify-between max-w-4xl mx-auto overflow-x-auto scrollbar-none gap-2 sm:gap-4">
          {STEPS.map((step, index) => {
            const isCompleted = step.id < activeStep;
            const isActive = step.id === activeStep;

            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  data-testid={`stepper-step-${step.id}`}
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => onStepChange(step.id)}
                  className="relative flex items-center gap-2.5 py-2.5 px-2 text-left shrink-0 cursor-pointer group focus-visible:outline-2 focus-visible:outline-blue-500 rounded-md"
                >
                  {/* Step Circle */}
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors duration-200 motion-reduce:transition-none ${
                      isCompleted
                        ? 'bg-emerald-500/90 text-white shadow-[0_0_12px_-3px_rgba(16,185,129,0.55)]'
                        : isActive
                        ? isQuiz
                          ? 'bg-[#7C3AED] text-white shadow-[0_0_14px_-2px_rgba(124,58,237,0.65)]'
                          : 'bg-[#2563EB] text-white shadow-[0_0_14px_-2px_rgba(37,99,235,0.65)]'
                        : 'bg-slate-200 dark:bg-[#131C31] border border-slate-300 dark:border-[#243252] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : step.id}
                  </span>

                  {/* Step Copy */}
                  <span className="min-w-0">
                    <span
                      className={`block text-xs font-semibold leading-tight transition-colors ${
                        isActive
                          ? 'text-slate-900 dark:text-white'
                          : isCompleted
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300'
                      }`}
                    >
                      {step.title}
                    </span>
                    <span className="block text-[10px] text-slate-500 dark:text-[#6F82A6] leading-tight mt-0.5">
                      {step.subtitle}
                    </span>
                  </span>

                  {/* Active bottom bar accent */}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-0 left-1 right-1 h-[2px] rounded-full ${
                        isQuiz ? 'bg-[#7C3AED]' : 'bg-[#2563EB]'
                      }`}
                    />
                  )}
                </button>

                {index < STEPS.length - 1 && (
                  <div className="flex items-center shrink-0 text-slate-300 dark:text-[#233252]">
                    <ChevronRight className="w-4 h-4" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

