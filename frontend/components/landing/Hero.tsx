"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useAuthGate } from "@/hooks/useAuthGate";
import { getDashboardRoute } from "@/lib/auth/dashboardRoute";

export default function Hero() {
  const router = useRouter();
  const [seconds, setSeconds] = useState(25);
  const [minutes, setMinutes] = useState(4);
  const [mounted, setMounted] = useState(false);
  const {
    isAuthenticated,
    isRegistered,
    accountStatus,
    profile,
    roles,
    activeRole,
    defaultDashboard,
    isPartner,
    partnerDashboardEligible,
    isLoading,
  } = useAuth();
  const { handleProtectedAction } = useAuthGate();

  // Hydration safety: resolve client state after mount
  useEffect(() => {
    setMounted(true);
  }, []);

  // Countdown timer — single interval, stable reference
  useEffect(() => {
    const interval = setInterval(() => {
      setSeconds((prev) => {
        if (prev === 0) {
          setMinutes((min) => (min === 0 ? 4 : min - 1));
          return 59;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const isEligible =
    mounted &&
    !isLoading &&
    isAuthenticated &&
    isRegistered &&
    (accountStatus === "approved" || accountStatus === "active") &&
    profile?.onboarding_completed === true;

  const primaryRole =
    defaultDashboard ||
    (roles.length > 0 ? roles[0].role_code : null) ||
    activeRole ||
    (isPartner && partnerDashboardEligible ? "partner" : null);
  const dashboardRoute = getDashboardRoute(primaryRole);

  const handleBeginEvaluation = () => {
    if (isEligible && dashboardRoute) {
      router.push(dashboardRoute);
    } else {
      handleProtectedAction(dashboardRoute || "/student/dashboard");
    }
  };


  return (
    <section
      id="home"
      className="relative min-h-[90vh] flex items-center pt-32 pb-20 lg:pt-40 lg:pb-32 bg-white dark:bg-slate-950 transition-colors duration-300 overflow-x-clip"
    >
      {/* Background blobs + grid */}
      <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute top-[15%] right-[5%] w-[min(600px,85vw)] h-[min(600px,85vw)] bg-indigo-500/10 rounded-full blur-[100px] dark:bg-indigo-500/20 mix-blend-multiply dark:mix-blend-screen" />
        <div className="absolute bottom-[10%] left-[5%] w-[min(500px,85vw)] h-[min(500px,85vw)] bg-violet-500/10 rounded-full blur-[100px] dark:bg-violet-500/20 mix-blend-multiply dark:mix-blend-screen" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:32px_32px]" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full">
        <div className="flex flex-col lg:flex-row items-center gap-12 lg:gap-24">

          {/* ── LEFT: Content ─────────────────────────────── */}
          <div className="w-full lg:w-1/2 min-w-0 space-y-8 text-center lg:text-left">

            {/* Badge — delay 0 */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 backdrop-blur-sm shadow-sm animate-fade-up anim-delay-0">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500" />
              </span>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wide">
                #1 WB Exam Prep
              </span>
            </div>

            {/* Headline — delay 100 */}
            <h1 className="text-5xl lg:text-5xl font-outfit font-bold tracking-tight text-slate-900 dark:text-white leading-[1.1] animate-fade-up anim-delay-100">
              Master Exams with <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600">
                Smart Practice.
              </span>
            </h1>

            {/* Subheading — delay 200 */}
            <p className="text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto lg:mx-0 leading-relaxed animate-fade-up anim-delay-200">
              Join thousands of aspirants acing WBCS, Police, and TET exams. Get
              AI-driven analytics, adaptive mock tests, and real-time performance
              tracking.
            </p>

            {/* CTAs — delay 300 */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 animate-fade-up anim-delay-300">
              <button
                id="begin-evaluation-btn"
                type="button"
                onClick={handleBeginEvaluation}
                className="group w-full sm:w-auto px-8 py-4 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-lg transition-all hover:scale-105 hover:shadow-xl hover:shadow-indigo-500/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isEligible ? "Dashboard" : "Begin Evaluation"}</span>
                <svg className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </button>
              {/* "Explore Exams" — scrolls to #exams section */}
              <a
                href="#exams"
                className="group w-full sm:w-auto px-8 py-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-lg hover:border-indigo-500/30 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <svg
                  className="w-5 h-5 text-indigo-500 transition-transform group-hover:scale-110"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Explore Exams
              </a>
            </div>

            {/* Trust Strip — delay 400 */}
            <div className="pt-8 flex items-center justify-center lg:justify-start gap-8 animate-fade-up anim-delay-400">
              <div className="flex -space-x-3" aria-label="Trusted students">
                {[
                  { src: "https://i.pravatar.cc/100?img=11", alt: "Student 1" },
                  { src: "https://i.pravatar.cc/100?img=12", alt: "Student 2" },
                  { src: "https://i.pravatar.cc/100?img=33", alt: "Student 3" },
                ].map((av) => (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    key={av.alt}
                    className="w-10 h-10 rounded-full border-2 border-white dark:border-slate-950"
                    src={av.src}
                    alt={av.alt}
                    decoding="async"
                    loading="lazy"
                  />
                ))}
                <div className="w-10 h-10 rounded-full border-2 border-white dark:border-slate-950 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300" aria-hidden="true">
                  +2k
                </div>
              </div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Trusted by <span className="text-slate-900 dark:text-white font-bold">2,000+</span> aspirants
              </p>
            </div>
          </div>

          {/* ── RIGHT: Visual — delay 500 ─────────────────── */}
          <div className="w-full lg:w-1/2 min-w-0 relative animate-fade-up anim-delay-500">
            {/* Main Glass Card */}
            <div className="relative z-10 bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl shadow-indigo-500/10 border border-slate-200/60 dark:border-slate-800 p-2">
              <div className="bg-slate-50 dark:bg-slate-950 rounded-[2rem] overflow-hidden relative aspect-auto md:aspect-[4/3] border border-slate-100 dark:border-slate-800 flex flex-col justify-center pt-14">
                {/* Fake browser chrome */}
                <div className="absolute top-0 inset-x-0 h-14 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between px-6 z-20" aria-hidden="true">
                  <div className="flex gap-2">
                    <div className="w-3 h-3 rounded-full bg-slate-200 dark:bg-slate-700" />
                    <div className="w-3 h-3 rounded-full bg-slate-200 dark:bg-slate-700" />
                    <div className="w-3 h-3 rounded-full bg-slate-200 dark:bg-slate-700" />
                  </div>
                  <div className="h-2 w-24 bg-slate-100 dark:bg-slate-800 rounded-full" />
                </div>

                {/* Content grid */}
                <div className="p-4 md:p-6 grid grid-cols-2 gap-4 relative z-10 h-auto">
                  {/* Active Test Card */}
                  <button
                    type="button"
                    onClick={handleBeginEvaluation}
                    className="col-span-2 bg-indigo-50 dark:bg-slate-800/50 rounded-2xl border border-indigo-100 dark:border-slate-700/50 p-5 relative overflow-hidden group cursor-pointer text-left w-full"
                    aria-label="Join WBCS Prelims Full Mock"
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          WBCS Prelims Full Mock
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="flex h-2 w-2 relative" aria-hidden="true">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                          </span>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            1,248 Students Live
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-1 rounded-md bg-white dark:bg-slate-700 border border-indigo-100 dark:border-slate-600 text-rose-600 dark:text-rose-400 text-[10px] font-bold uppercase tracking-wide shadow-sm">
                        Ends in 2h
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 mb-2">
                      <div className="bg-gradient-to-r from-indigo-500 to-violet-500 h-1.5 rounded-full w-[45%] group-hover:w-[55%] transition-all duration-1000 ease-out" />
                    </div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <span>
                        Top Ranker: <span className="text-slate-900 dark:text-white">Avijit Bag</span>/1248 Aspirants
                      </span>
                      <span className="text-indigo-600 dark:text-indigo-400 group-hover:translate-x-1 transition-transform" aria-hidden="true">
                        Join Now →
                      </span>
                    </div>
                  </button>

                  {/* Exam Info Card */}
                  <div className="bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700/50 p-4 flex flex-col justify-between group hover:border-indigo-200 dark:hover:border-indigo-800 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <div className="w-8 h-8 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg flex items-center justify-center text-indigo-600 dark:text-indigo-400" aria-hidden="true">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                        </svg>
                      </div>
                      <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20 px-1.5 py-0.5 rounded">
                        Full Marks: 60
                      </span>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mb-0.5">
                        Total Questions
                      </div>
                      <div className="flex items-end gap-2">
                        <div className="text-xl font-bold text-slate-900 dark:text-white leading-none">60</div>
                        <div className="text-[10px] font-medium text-slate-400 flex items-center gap-1 mb-0.5">
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          60 Mins
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Timer Card */}
                  <div className="bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700/50 p-4 flex flex-col justify-between group hover:border-amber-200 dark:hover:border-amber-800 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <div className="w-8 h-8 bg-amber-100 dark:bg-amber-900/30 rounded-lg flex items-center justify-center text-amber-600 dark:text-amber-400" aria-hidden="true">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <span className="text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-900/20 px-1.5 py-0.5 rounded animate-pulse">
                        Starts Soon
                      </span>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mb-0.5">
                        Next Mock Session
                      </div>
                      <div className="text-xl font-mono font-bold text-slate-900 dark:text-white tracking-wider" aria-live="polite" aria-label={`${minutes} minutes ${seconds} seconds`}>
                        {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
                        <span className="text-xs text-slate-400 font-sans font-medium ml-1" aria-hidden="true">s</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Badge 1 — Accuracy */}
            <div
              className="hidden sm:block absolute -right-3 lg:-right-4 top-24 bg-white/90 dark:bg-slate-800/90 backdrop-blur-md p-3 lg:p-4 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 animate-float z-20"
              aria-hidden="true"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-green-500/30">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Accuracy</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white">98%</p>
                </div>
              </div>
            </div>

            {/* Floating Badge 2 — Daily Questions */}
            <div
              className="hidden sm:block absolute -left-3 lg:-left-4 bottom-20 bg-white/90 dark:bg-slate-800/90 backdrop-blur-md p-3 lg:p-4 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 animate-float-delayed z-20"
              aria-hidden="true"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-indigo-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-indigo-500/30">
                  <span className="font-bold text-sm">5k+</span>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Questions</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white">Daily</p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
