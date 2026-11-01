"use client";

import React, { useState, useEffect } from "react";

const TESTIMONIALS = [
  {
    id: "t1",
    name: "Arpita Mondal",
    role: "WBCS Aspirant",
    exam: "WBCS Executive",
    rank: "AIR 12",
    quote:
      "Prefix4Mock's full-length mocks were spot-on for the actual WBCS Prelims pattern. The AI scorecard showed exactly where I was losing marks — I fixed those in 3 weeks.",
    stars: 5,
    location: "Kolkata",
  },
  {
    id: "t2",
    name: "Sourav Banerjee",
    role: "WB Police Constable",
    exam: "WB Police Constable",
    rank: "Cleared Written",
    quote:
      "I attempted 40+ mocks in 2 months. The leaderboard pushed me to compete every day. I cleared the written round with 78 out of 85.",
    stars: 5,
    location: "Burdwan",
  },
  {
    id: "t3",
    name: "Priyanka Das",
    role: "Class 10 Student",
    exam: "Madhyamik 2024",
    rank: "90% Score",
    quote:
      "The chapter-wise tests for Madhyamik are incredibly detailed. The step-by-step solutions helped me understand concepts I'd been skipping for months.",
    stars: 5,
    location: "Durgapur",
  },
  {
    id: "t4",
    name: "Rajesh Sharma",
    role: "Primary TET Aspirant",
    exam: "Primary TET",
    rank: "Passed TET",
    quote:
      "The TET mock series covered child development, Bengali literature, and mathematics — all in one platform. I passed in my first attempt.",
    stars: 5,
    location: "Siliguri",
  },
];

function StarIcon() {
  return (
    <svg className="w-4 h-4 fill-amber-400" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
    </svg>
  );
}

export default function Testimonials() {
  const [activeIdx, setActiveIdx] = useState(0);

  // Auto-cycle every 5 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const active = TESTIMONIALS[activeIdx];

  return (
    <section id="testimonials" className="py-24 bg-white dark:bg-slate-950 transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="text-center mb-12">
          <p className="text-indigo-600 dark:text-indigo-400 font-bold tracking-wide uppercase text-xs sm:text-sm mb-3">
            Student Success Stories
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mb-4 font-heading">
            Results Speak for Themselves
          </h2>
          <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto text-sm sm:text-base">
            Thousands of aspirants and students have cleared their exams with Prefix4Mock.
          </p>
        </div>

        {/* Main testimonial display */}
        <div className="max-w-4xl mx-auto">
          <div className="relative bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/60 dark:border-white/[0.06] shadow-xl shadow-slate-200/50 dark:shadow-none p-8 sm:p-10">

            {/* Large quote mark */}
            <div className="absolute top-6 left-8 text-indigo-100 dark:text-indigo-950 text-[120px] font-serif leading-none select-none pointer-events-none" aria-hidden="true">
              &ldquo;
            </div>

            <div className="relative z-10">
              {/* Stars */}
              <div className="flex gap-1 mb-4">
                {Array.from({ length: active.stars }).map((_, i) => (
                  <StarIcon key={i} />
                ))}
              </div>

              {/* Quote */}
              <p className="text-slate-700 dark:text-slate-200 text-lg sm:text-xl leading-relaxed font-medium mb-8">
                &ldquo;{active.quote}&rdquo;
              </p>

              {/* Author row */}
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-4">
                  {/* Avatar initial */}
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-black text-lg shrink-0 shadow-md shadow-indigo-500/30">
                    {active.name[0]}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{active.name}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{active.role} · {active.location}</p>
                  </div>
                </div>
                {/* Exam tag */}
                <div className="flex flex-col items-end gap-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {active.exam}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/30 text-emerald-700 dark:text-emerald-400 text-xs font-bold">
                    {active.rank}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Dot navigation */}
          <div className="flex justify-center gap-2.5 mt-8">
            {TESTIMONIALS.map((t, idx) => (
              <button
                key={t.id}
                onClick={() => setActiveIdx(idx)}
                className={`rounded-full transition-all duration-300 cursor-pointer ${
                  activeIdx === idx
                    ? "w-8 h-2 bg-indigo-600"
                    : "w-2 h-2 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600"
                }`}
                aria-label={`View testimonial from ${t.name}`}
              />
            ))}
          </div>

          {/* Thumbnail grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-8">
            {TESTIMONIALS.map((t, idx) => (
              <button
                key={t.id}
                onClick={() => setActiveIdx(idx)}
                className={`text-left p-3 rounded-2xl border transition-all duration-300 cursor-pointer ${
                  activeIdx === idx
                    ? "border-indigo-300 dark:border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30"
                    : "border-slate-200/60 dark:border-white/[0.06] bg-white dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-white/10"
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-bold text-[10px] shrink-0">
                    {t.name[0]}
                  </div>
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">{t.name}</span>
                </div>
                <p className="text-[9px] text-slate-400 dark:text-slate-500 uppercase tracking-wide truncate">{t.exam}</p>
              </button>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
}
