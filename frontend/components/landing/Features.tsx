"use client";

import React from "react";
import {
  LayoutGridIcon,
  ShieldCheckIcon,
  ChartBarBigIcon,
  BookOpenIcon,
  LayersIcon,
  StarIcon,
} from "@animateicons/react/lucide";
import { useAuthGate } from "@/hooks/useAuthGate";

const FEATURES = [
  {
    icon: <ChartBarBigIcon size={24} />,
    title: "AI-Powered Scorecard",
    desc: "Get instant topic-wise accuracy, speed distribution, and a personalized improvement plan after every test.",
    accent: "indigo",
    tag: "Smart Analytics",
  },
  {
    icon: <LayoutGridIcon size={24} />,
    title: "3,000+ Practice Tests",
    desc: "Full-length, chapter-wise, and subject-specific mock tests crafted by veteran exam experts.",
    accent: "violet",
    tag: "Comprehensive Content",
  },
  {
    icon: <ShieldCheckIcon size={24} />,
    title: "Real Exam Conditions",
    desc: "Negative marking, strict time limits, syllabus-accurate questions — exactly like the actual exam.",
    accent: "indigo",
    tag: "Authentic Simulation",
  },
  {
    icon: <StarIcon size={24} />,
    title: "State-wide Leaderboard",
    desc: "Compete with thousands of aspirants across West Bengal and track your live rank after every mock.",
    accent: "violet",
    tag: "Competitive Edge",
  },
  {
    icon: <BookOpenIcon size={24} />,
    title: "Step-by-Step Solutions",
    desc: "Every question has a detailed written explanation with shortcuts and references — no confusion left behind.",
    accent: "indigo",
    tag: "Deep Learning",
  },
  {
    icon: <LayersIcon size={24} />,
    title: "Board + Job Exam Cover",
    desc: "One platform for Madhyamik, HS, WBCS, WB Police, Primary TET, and Clerkship — no switching apps.",
    accent: "violet",
    tag: "All-in-One",
  },
];

const STATS = [
  { value: "50,000+", label: "Active Learners" },
  { value: "3,000+", label: "Mock Tests" },
  { value: "98%", label: "Syllabus Coverage" },
  { value: "12+", label: "Exam Categories" },
];

export default function Features() {
  const { openAuthModal } = useAuthGate();

  return (
    <section id="features" className="py-24 bg-background text-foreground transition-colors duration-300 relative overflow-hidden">
      {/* Ambient background */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(99,102,241,0.07),transparent_55%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.07),transparent_55%)] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

        {/* Section Header */}
        <div className="flex flex-col lg:flex-row justify-between items-start gap-8 mb-16">
          <div className="max-w-xl">
            <p className="text-indigo-650 dark:text-indigo-400 font-bold tracking-wide uppercase text-xs sm:text-sm mb-3">
              Why Prefix4Mock?
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mb-4 font-heading leading-tight">
              Built for Aspirants{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-indigo-400 dark:to-violet-400">
                Who Want to Win
              </span>
            </h2>
            <p className="text-slate-600 dark:text-slate-400 text-base leading-relaxed">
              Every feature on Prefix4Mock is purpose-built around how West Bengal exams actually work — not generic quiz-app templates.
            </p>
          </div>

          {/* Stats strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-4 lg:shrink-0">
            {STATS.map((s) => (
              <div
                key={s.label}
                className="text-center px-5 py-4 rounded-2xl bg-slate-100/50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07] backdrop-blur-sm"
              >
                <div className="text-2xl font-black text-slate-900 dark:text-white mb-0.5">{s.value}</div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Feature Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((feat) => (
            <div
              key={feat.title}
              className="group relative bg-white dark:bg-slate-900/50 hover:bg-slate-50/50 dark:hover:bg-slate-900/80 border border-slate-200/80 dark:border-white/[0.06] hover:border-indigo-500/30 dark:hover:border-indigo-500/25 rounded-3xl p-6 transition-all duration-300 hover:-translate-y-1 overflow-hidden cursor-default shadow-sm hover:shadow-md"
            >
              {/* Hover glow */}
              <div className={`absolute -top-10 -right-10 w-32 h-32 rounded-full blur-2xl pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500 ${feat.accent === "violet" ? "bg-violet-500/12" : "bg-indigo-500/12"}`} />

              {/* Icon + tag row */}
              <div className="flex items-start justify-between mb-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border transition-all duration-300 group-hover:scale-105 ${feat.accent === "violet" ? "bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-500/20 text-violet-600 dark:text-violet-400" : "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400"}`}>
                  {feat.icon}
                </div>
                <span className={`text-[9px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full border ${feat.accent === "violet" ? "bg-violet-500/10 border-violet-500/20 text-violet-600 dark:text-violet-400" : "bg-indigo-500/10 border-indigo-500/20 text-indigo-600 dark:text-indigo-400"}`}>
                  {feat.tag}
                </span>
              </div>

              {/* Content */}
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors duration-300">
                {feat.title}
              </h3>
              <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                {feat.desc}
              </p>

              {/* Bottom accent line */}
              <div className={`absolute bottom-0 left-6 right-6 h-[1px] opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-gradient-to-r ${feat.accent === "violet" ? "from-violet-500/0 via-violet-500/50 to-violet-500/0" : "from-indigo-500/0 via-indigo-500/50 to-indigo-500/0"}`} />
            </div>
          ))}
        </div>

        {/* CTA row at the bottom */}
        <div className="mt-14 flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={() => openAuthModal("signup")}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white font-bold text-sm uppercase tracking-wide transition-all shadow-lg shadow-indigo-600/25 hover:shadow-xl hover:shadow-indigo-600/35 cursor-pointer"
          >
            Explore All Features
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </button>
          <a
            href="#pricing"
            className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-indigo-650 dark:hover:text-white font-semibold text-sm transition-colors"
          >
            View Pricing Plans →
          </a>
        </div>

      </div>
    </section>
  );
}
