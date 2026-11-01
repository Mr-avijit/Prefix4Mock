"use client";

import React from "react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthGate } from "@/hooks/useAuthGate";

export default function FinalCTA() {
  const { roles } = useAuth();
  const { handleProtectedAction } = useAuthGate();

  const handleGetStarted = () => {
    const primaryRole = roles.length > 0 ? roles[0].role_code : "student";
    handleProtectedAction(`/${primaryRole}/dashboard`, "signup");
  };

  const handleViewPricing = () => {
    const pricingSection = document.getElementById("pricing");
    if (pricingSection) {
      pricingSection.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section id="cta" className="py-24 relative overflow-hidden">
      {/* Background Container */}
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-700 dark:from-indigo-900 dark:via-slate-900 dark:to-violet-900">
        {/* Grid overlay */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff12_1px,transparent_1px),linear-gradient(to_bottom,#ffffff12_1px,transparent_1px)] bg-[size:32px_32px]" />
        {/* Constrained blobs — use % sizing to prevent mobile overflow */}
        <div className="absolute top-0 right-0 w-[40%] max-w-[420px] aspect-square bg-violet-500/25 rounded-full blur-[80px]" />
        <div className="absolute bottom-0 left-0 w-[40%] max-w-[420px] aspect-square bg-indigo-400/25 rounded-full blur-[80px]" />
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 relative z-10 text-center">
        {/* Eye-catching pill badge */}
        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 text-white text-xs font-bold uppercase tracking-wider mb-6">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-60" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
          </span>
          50,000+ Aspirants Already Joined
        </span>

        <h2 className="text-4xl md:text-5xl font-black text-white mb-5 leading-tight tracking-tight">
          Ready to top the{" "}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-yellow-200">
            leaderboard?
          </span>
        </h2>
        <p className="text-lg text-indigo-100 mb-10 max-w-2xl mx-auto leading-relaxed">
          Join students from across West Bengal who are already preparing smarter with Prefix4Mock&apos;s AI-powered mock tests and analytics.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={handleGetStarted}
            className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white text-indigo-700 font-black text-base hover:shadow-2xl hover:shadow-black/25 hover:-translate-y-1 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer border-0"
          >
            Get Started Free
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </button>
          <button
            onClick={handleViewPricing}
            className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white/10 backdrop-blur-sm text-white font-bold text-base border border-white/20 hover:bg-white/20 hover:border-white/30 active:scale-[0.98] transition-all cursor-pointer"
          >
            View Pricing Plans
          </button>
        </div>
        <p className="mt-6 text-sm text-indigo-200/80">
          No credit card required · Free mock tests available · Cancel anytime
        </p>
      </div>
    </section>
  );
}
