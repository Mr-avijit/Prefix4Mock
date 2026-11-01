"use client";

import React from "react";
import { ShieldCheckIcon, AtomIcon } from "@animateicons/react/lucide";
import { useAuth } from "@/hooks/useAuth";
import { useAuthGate } from "@/hooks/useAuthGate";

const MOCK_CARDS = [
  {
    id: "wb-police-constable",
    icon: <ShieldCheckIcon size={26} />,
    series: "Mock Series",
    title: "WB Police Constable",
    subtitle: "Full Length Mock Test #04",
    questions: "85",
    duration: "60m",
    joined: "1.2k+",
    accentColor: "indigo",
    topPercent: 73,
  },
  {
    id: "class-10-science",
    icon: <AtomIcon size={26} />,
    series: "Chapter Test",
    title: "Class 10 Science",
    subtitle: "Chapter: Light & Physics",
    questions: "25",
    duration: "20m",
    joined: "850",
    accentColor: "violet",
    topPercent: 58,
  },
];

export default function LiveMocks() {
  const { roles } = useAuth();
  const { handleProtectedAction } = useAuthGate();

  const handleAttemptNow = () => {
    const primaryRole = roles.length > 0 ? roles[0].role_code : "student";
    handleProtectedAction(`/${primaryRole}/dashboard`);
  };

  return (
    <section id="live-mocks" className="py-24 bg-white dark:bg-slate-950 transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-12 text-center sm:text-left">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200/60 dark:border-rose-800/30 text-rose-600 dark:text-rose-400 text-[10px] font-extrabold uppercase tracking-wider">
              {/* Live pulse dot */}
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
              </span>
              Happening Now
            </span>
            <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              Live Mock Tests
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Join thousands of aspirants practising right now
            </p>
          </div>
          <a
            href="#"
            className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-semibold hover:gap-2.5 transition-all text-sm cursor-pointer group shrink-0"
          >
            View All Tests
            <svg className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </a>
        </div>

        {/* Cards Grid */}
        <div className="grid md:grid-cols-2 gap-6 lg:gap-8">
          {MOCK_CARDS.map((card) => (
            <div
              key={card.id}
              className="relative bg-white dark:bg-slate-900/80 backdrop-blur-xl rounded-3xl border border-slate-200/60 dark:border-white/[0.06] hover:border-indigo-500/30 dark:hover:border-indigo-500/25 hover:shadow-2xl hover:shadow-indigo-500/8 hover:-translate-y-1.5 transition-all duration-300 group overflow-hidden flex flex-col"
            >
              {/* Top accent gradient bar */}
              <div className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r ${card.accentColor === "violet" ? "from-violet-500/0 via-violet-500 to-violet-500/0" : "from-indigo-500/0 via-indigo-500 to-indigo-500/0"} opacity-0 group-hover:opacity-100 transition-opacity duration-500`} />

              {/* Subtle background glow */}
              <div className={`absolute -top-16 -right-16 w-48 h-48 rounded-full blur-3xl pointer-events-none transition-opacity duration-500 opacity-0 group-hover:opacity-100 ${card.accentColor === "violet" ? "bg-violet-500/6" : "bg-indigo-500/6"}`} />

              <div className="p-6 flex flex-col flex-1">

                {/* Status + Series Row */}
                <div className="flex items-center justify-between mb-5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/20 text-rose-500 text-[10px] font-bold uppercase tracking-wider">
                    <span className="flex h-1.5 w-1.5 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500" />
                    </span>
                    Live Now
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide border border-slate-200/60 dark:border-white/8 px-2.5 py-1 rounded-full">
                    {card.series}
                  </span>
                </div>

                {/* Icon + Title */}
                <div className="flex items-start gap-4 mb-5">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-300 border ${card.accentColor === "violet" ? "bg-violet-50/60 dark:bg-violet-950/30 border-violet-100/20 dark:border-violet-500/15 text-violet-600 dark:text-violet-400" : "bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-100/20 dark:border-indigo-500/15 text-indigo-600 dark:text-indigo-400"}`}>
                    {card.icon}
                  </div>
                  <div className="space-y-1 flex-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                      {card.title}
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">
                      {card.subtitle}
                    </p>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mb-5">
                  <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    <span>Seats Filled</span>
                    <span className={card.accentColor === "violet" ? "text-violet-500" : "text-indigo-500"}>{card.topPercent}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out bg-gradient-to-r ${card.accentColor === "violet" ? "from-violet-500 to-purple-500" : "from-indigo-500 to-violet-500"}`}
                      style={{ width: `${card.topPercent}%` }}
                    />
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-3 gap-3 mb-5">
                  {[
                    { label: "Questions", value: card.questions },
                    { label: "Duration", value: card.duration },
                    { label: "Joined", value: card.joined },
                  ].map(({ label, value }) => (
                    <div key={label} className="text-center p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100/80 dark:border-white/[0.04]">
                      <div className="text-[9px] uppercase text-slate-400 dark:text-slate-500 font-extrabold tracking-wider mb-1">{label}</div>
                      <div className={`text-base font-black ${card.accentColor === "violet" ? "text-violet-600 dark:text-violet-400" : "text-indigo-600 dark:text-indigo-400"}`}>{value}</div>
                    </div>
                  ))}
                </div>

                {/* CTA Button */}
                <button
                  onClick={handleAttemptNow}
                  className={`btn-glass-gloss-primary w-full py-3.5 rounded-2xl text-white font-black text-sm tracking-wide uppercase flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 bg-gradient-to-r ${card.accentColor === "violet" ? "from-violet-600 to-purple-600" : "from-indigo-600 to-indigo-500"}`}
                >
                  <span className="relative z-10">Attempt Now</span>
                  <svg className="w-4 h-4 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </button>

              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
