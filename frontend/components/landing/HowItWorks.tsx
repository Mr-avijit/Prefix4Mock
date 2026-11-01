"use client";

import React from "react";
import {
  ShieldCheckIcon,
  BookOpenIcon,
  ClipboardIcon,
  ChartBarBigIcon,
} from "@animateicons/react/lucide";
import { useAuthGate } from "@/hooks/useAuthGate";

const STEPS = [
  {
    step: "01",
    icon: <ShieldCheckIcon size={28} />,
    title: "Create Your Free Account",
    desc: "Sign up in seconds — no credit card needed. Choose your role as an Aspirant or School Student.",
    accent: "indigo",
  },
  {
    step: "02",
    icon: <BookOpenIcon size={28} />,
    title: "Choose Your Target Exam",
    desc: "Pick from WBCS, WB Police, TET, Clerkship, Madhyamik, or HS. We tailor content to your syllabus.",
    accent: "violet",
  },
  {
    step: "03",
    icon: <ClipboardIcon size={28} />,
    title: "Attempt Live Mock Tests",
    desc: "Take timed full-length and chapter-wise tests under real exam conditions with negative marking.",
    accent: "indigo",
  },
  {
    step: "04",
    icon: <ChartBarBigIcon size={28} />,
    title: "Review & Improve",
    desc: "Get your AI-powered scorecard, topic-wise accuracy, rank prediction, and personalized next steps.",
    accent: "violet",
  },
];

export default function HowItWorks() {
  const { openAuthModal } = useAuthGate();

  return (
    <section id="how-it-works" className="py-24 bg-background text-foreground transition-colors duration-300 relative overflow-hidden">
      {/* Subtle background gradient */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.08),transparent_60%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:48px_48px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

        {/* Section Header */}
        <div className="text-center mb-16">
          <p className="text-indigo-650 dark:text-indigo-400 font-bold tracking-wide uppercase text-xs sm:text-sm mb-3">
            How It Works
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mb-4 font-heading">
            Your Journey to{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-indigo-400 dark:to-violet-400">
              Exam Success
            </span>
          </h2>
          <p className="text-slate-600 dark:text-slate-400 max-w-xl mx-auto text-sm sm:text-base">
            Four simple steps separate you from top leaderboard ranks and your dream career.
          </p>
        </div>

        {/* Steps */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8 relative">
          {/* Connector line — desktop only */}
          <div className="hidden lg:block absolute top-[44px] left-[calc(12.5%+28px)] right-[calc(12.5%+28px)] h-[2px]">
            <div className="w-full h-full bg-gradient-to-r from-indigo-500/0 via-indigo-500/40 to-violet-500/40 rounded-full" />
            {/* Dashes overlay */}
            <div className="absolute inset-0 w-full h-full bg-[repeating-linear-gradient(90deg,transparent,transparent_8px,rgba(99,102,241,0.5)_8px,rgba(99,102,241,0.5)_16px)] opacity-40" />
          </div>

          {STEPS.map((step, i) => (
            <div
              key={step.step}
              className="relative flex flex-col items-center text-center group"
            >
              {/* Step Number Badge */}
              <div className="relative mb-6">
                {/* Outer ring glow */}
                <div className={`absolute -inset-2 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-md ${step.accent === "violet" ? "bg-violet-50/20" : "bg-indigo-50/20"}`} />
                {/* Icon container */}
                <div className={`relative w-[88px] h-[88px] rounded-full flex items-center justify-center border-2 transition-all duration-300 group-hover:scale-105 ${step.accent === "violet" ? "bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-500/30 text-violet-600 dark:text-violet-400 group-hover:border-violet-500/60" : "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 group-hover:border-indigo-500/60"}`}>
                  {step.icon}
                  {/* Step number label */}
                  <span className={`absolute -top-2 -right-2 w-6 h-6 rounded-full text-[10px] font-black flex items-center justify-center border ${step.accent === "violet" ? "bg-violet-600 border-violet-700 text-white" : "bg-indigo-600 border-indigo-700 text-white"}`}>
                    {i + 1}
                  </span>
                </div>
              </div>

              {/* Content */}
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2 leading-snug">
                {step.title}
              </h3>
              <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed max-w-[220px]">
                {step.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Bottom CTA row */}
        <div className="mt-14 text-center">
          <button
            onClick={() => openAuthModal("signup")}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white font-bold text-sm uppercase tracking-wide transition-all shadow-lg shadow-indigo-600/25 hover:shadow-xl hover:shadow-indigo-600/35 cursor-pointer"
          >
            Start Free Today
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </button>
        </div>

      </div>
    </section>
  );
}
