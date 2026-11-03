"use client";

import React from "react";
import { Monitor, Zap, ShieldCheck, Layers } from "lucide-react";

export function OnboardingFooterPills() {
  const features = [
    {
      icon: Monitor,
      title: "Responsive Design",
      desc: "Works perfectly on desktop, tablet & mobile",
      iconBg: "bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400",
    },
    {
      icon: Zap,
      title: "Fast & Smooth",
      desc: "Real-time validation & auto-save",
      iconBg: "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400",
    },
    {
      icon: ShieldCheck,
      title: "Secure & Verified",
      desc: "Connected to trusted database",
      iconBg: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400",
    },
    {
      icon: Layers,
      title: "Modern Experience",
      desc: "Clean, intuitive & user-friendly onboarding",
      iconBg: "bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400",
    },
  ];

  return (
    <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-10">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {features.map((feat, idx) => {
          const Icon = feat.icon;
          return (
            <div
              key={idx}
              className="bg-white/80 hover:bg-white dark:bg-[#0B0F19]/80 dark:hover:bg-[#0B0F19] rounded-2xl border border-[#E7E9F2] dark:border-slate-800 p-4 flex items-center gap-3.5 shadow-2xs hover:shadow-xs transition-all text-left"
            >
              <div className={`w-10 h-10 rounded-xl ${feat.iconBg} flex items-center justify-center shrink-0`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-[#151B36] dark:text-slate-100 tracking-tight truncate">
                  {feat.title}
                </h4>
                <p className="text-[11px] text-[#68718B] dark:text-slate-400 truncate mt-0.5">
                  {feat.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="text-center text-xs text-[#8E95A9] dark:text-slate-500 mt-6">
        © {new Date().getFullYear()} Prefix4Mock Platform. Academic & Enterprise Mock Test Platform. All rights reserved.
      </div>
    </div>
  );
}

