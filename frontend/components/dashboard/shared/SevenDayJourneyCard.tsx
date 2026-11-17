"use client";

import React, { useRef } from "react";
import { Check, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

export interface DayState {
  day: number;
  label?: string;
  weekday?: string;
  status: "completed" | "current" | "upcoming";
}

export interface JourneyData {
  accountCreatedAt?: string;
  totalDays?: number;
  currentDay?: number;
  elapsedDays?: number;
  isCompleted?: boolean;
  daysRemaining?: number;
  completedDays?: number;
  percentage?: number;
  dayStates?: DayState[];
}

interface SevenDayJourneyCardProps {
  journey?: JourneyData | null;
  className?: string;
}

export default function SevenDayJourneyCard({ journey, className = "" }: SevenDayJourneyCardProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Compute baseline values if not present in payload
  const totalDays = journey?.totalDays || 7;
  const currentDay = Math.min(totalDays, Math.max(1, journey?.currentDay || 1));
  const isCompleted = Boolean(journey?.isCompleted);

  // Derive account created date for fallback weekdays
  const createdDate = journey?.accountCreatedAt ? new Date(journey.accountCreatedAt) : new Date();

  const dayStates: DayState[] =
    journey?.dayStates && journey.dayStates.length === 7
      ? journey.dayStates
      : Array.from({ length: 7 }, (_, i) => {
          const dayNum = i + 1;
          const dayDate = new Date(createdDate.getTime() + i * 24 * 60 * 60 * 1000);
          const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(dayDate);
          let status: "completed" | "current" | "upcoming" = "upcoming";
          if (isCompleted || dayNum < currentDay) {
            status = "completed";
          } else if (dayNum === currentDay) {
            status = "current";
          }
          return {
            day: dayNum,
            label: `DAY 0${dayNum}`,
            weekday,
            status,
          };
        });

  // Count completed
  const completedCount =
    typeof journey?.completedDays === "number"
      ? journey.completedDays
      : isCompleted
      ? 7
      : dayStates.filter((d) => d.status === "completed").length;

  const percentage =
    typeof journey?.percentage === "number"
      ? journey.percentage
      : Math.round((completedCount / totalDays) * 100);

  const scrollLeft = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: -160, behavior: "smooth" });
    }
  };

  const scrollRight = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: 160, behavior: "smooth" });
    }
  };

  return (
    <div
      className={`w-full rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white dark:bg-[#0b1220]/60 p-4 sm:p-5 shadow-sm transition-all ${className}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        
        {/* ── Left: Induction Header & Context ── */}
        <div className="flex items-start justify-between lg:block shrink-0 lg:max-w-[210px]">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/40 text-indigo-650 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-800/40">
              <Sparkles size={10} className="text-indigo-600 dark:text-indigo-400" />
              FIRST-WEEK INDUCTION
            </span>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white mt-1.5 leading-snug">
              Your 7-day journey
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              {completedCount} of {totalDays} days completed
            </p>
          </div>

          {/* Mobile Right: Progress Badge */}
          <div className="lg:hidden text-right">
            <span className="text-sm font-black text-indigo-600 dark:text-indigo-400 tracking-tight">
              {percentage}%
            </span>
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase block">
              Completed
            </span>
          </div>
        </div>

        {/* ── Center: 7 Rounded Day Tiles Timeline ── */}
        <div className="relative flex-1 min-w-0">
          {/* Mobile Scroll Chevrons */}
          <button
            onClick={scrollLeft}
            type="button"
            aria-label="Scroll left"
            className="md:hidden absolute -left-2 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            onClick={scrollRight}
            type="button"
            aria-label="Scroll right"
            className="md:hidden absolute -right-2 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
          >
            <ChevronRight size={14} />
          </button>

          {/* Scrollable Track */}
          <div
            ref={scrollContainerRef}
            className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar scroll-smooth py-1 px-1"
          >
            {dayStates.map((st) => {
              const isDone = st.status === "completed";
              const isCurr = st.status === "current";

              return (
                <div
                  key={`journey-tile-${st.day}`}
                  className={`flex-1 min-w-[76px] sm:min-w-[84px] max-w-[110px] rounded-xl p-2.5 sm:p-3 flex flex-col items-center justify-between text-center select-none transition-all duration-200 ${
                    isDone
                      ? "bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-400"
                      : isCurr
                      ? "border-2 border-indigo-600 dark:border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 shadow-sm shadow-indigo-500/10"
                      : "bg-slate-50 dark:bg-slate-900/30 border border-slate-200/80 dark:border-slate-800/70 text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {/* Day Label (e.g. DAY 01 or D01) */}
                  <span
                    className={`text-[9px] sm:text-[10px] font-black uppercase tracking-wider block ${
                      isDone
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isCurr
                        ? "text-indigo-600 dark:text-indigo-400 font-extrabold"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {st.label || `DAY 0${st.day}`}
                  </span>

                  {/* Weekday (e.g. Tue) */}
                  <span
                    className={`text-[11px] sm:text-xs font-bold my-1 block ${
                      isDone
                        ? "text-emerald-800 dark:text-emerald-300"
                        : isCurr
                        ? "text-slate-900 dark:text-white font-extrabold"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {st.weekday || "Day"}
                  </span>

                  {/* Status Indicator Icon */}
                  <div className="mt-0.5">
                    {isDone ? (
                      <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[10px] font-black shadow-sm">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    ) : isCurr ? (
                      <span className="w-5 h-5 rounded-full border-2 border-indigo-600 dark:border-indigo-400 bg-white dark:bg-slate-900 flex items-center justify-center">
                        <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-indigo-400 animate-pulse" />
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 block" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Right: Desktop Progress Indicator ── */}
        <div className="hidden lg:flex flex-col items-end justify-center shrink-0 min-w-[130px] pl-2 border-l border-slate-200/60 dark:border-slate-800/60">
          <div className="text-right">
            <span className="text-xl font-black tracking-tight text-indigo-600 dark:text-indigo-400">
              {percentage}%
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
              Completed
            </span>
          </div>
          {/* Progress Bar */}
          <div className="w-28 bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden mt-2">
            <div
              className="bg-gradient-to-r from-indigo-500 to-emerald-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.max(4, Math.min(100, percentage))}%` }}
            />
          </div>
        </div>

      </div>
    </div>
  );
}

