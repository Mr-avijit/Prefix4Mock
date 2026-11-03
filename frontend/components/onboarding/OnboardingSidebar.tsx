"use client";

import React from "react";
import { Rocket, Check, ChevronRight, Headphones, ArrowRight } from "lucide-react";
import toast from "react-hot-toast";

interface OnboardingSidebarProps {
  step: 1 | 2 | 3;
  roleTitle?: string;
  role?: string;
}

export function OnboardingSidebar({
  step,
  roleTitle = "Set Up Your Academic Profile",
  role = "student",
}: OnboardingSidebarProps) {
  const handleSupportClick = () => {
    toast("Support Team: Reach out to support@prefixmock.in or WhatsApp 9635574040 for live assistance.", {
      icon: "💬",
      duration: 5000,
    });
  };

  return (
    <aside className="w-full lg:w-[350px] xl:w-[380px] shrink-0 space-y-4">
      {/* Main Sidebar Card */}
      <div className="bg-white dark:bg-[#0B0F19] rounded-3xl border border-[#E7E9F2] dark:border-slate-800 p-6 xl:p-7 shadow-xs space-y-5 text-left transition-colors">
        {/* Top Tag Pill */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0EEFF] dark:bg-indigo-950/60 border border-[#DDD6FE] dark:border-indigo-800/80 text-[#6547F5] dark:text-indigo-400 text-[11px] font-bold tracking-wide">
          <Rocket className="w-3.5 h-3.5" />
          <span>Account Onboarding</span>
        </div>

        {/* Headings */}
        <div>
          <h2 className="text-2xl xl:text-[26px] font-black text-[#151B36] dark:text-white tracking-tight leading-tight">
            {roleTitle}
          </h2>
          <p className="text-xs sm:text-[13px] text-[#68718B] dark:text-slate-400 mt-2 leading-relaxed">
            Complete a few quick steps to personalize your learning experience and unlock your dashboard.
          </p>
        </div>

        {/* 3D-styled Educational Visual Illustration */}
        <div className="py-2 flex items-center justify-center select-none">
          <div className="relative w-44 h-36 flex items-center justify-center">
            {/* Ambient soft glow */}
            <div className="absolute inset-0 bg-gradient-to-tr from-[#6547F5]/15 to-[#8B5CF6]/10 dark:from-indigo-600/10 dark:to-purple-600/10 rounded-full blur-2xl" />

            {/* Rendered 3D Book & Cap Stack SVG */}
            <svg
              className="relative w-full h-full drop-shadow-md"
              viewBox="0 0 200 160"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Bottom Book */}
              <g transform="translate(20, 95)">
                <path
                  d="M10 20 L80 35 L150 20 L150 30 L80 45 L10 30 Z"
                  fill="#4338CA"
                />
                <path
                  d="M10 10 L80 25 L150 10 L150 20 L80 35 L10 20 Z"
                  fill="#6366F1"
                />
                <path
                  d="M10 8 L80 23 L150 8 L80 0 Z"
                  fill="#818CF8"
                />
              </g>

              {/* Middle Book (Vibrant Blue/Cyan) */}
              <g transform="translate(25, 75)">
                <path
                  d="M10 18 L75 30 L140 18 L140 26 L75 38 L10 26 Z"
                  fill="#0369A1"
                />
                <path
                  d="M10 10 L75 22 L140 10 L140 18 L75 30 L10 18 Z"
                  fill="#0EA5E9"
                />
                <path
                  d="M10 8 L75 20 L140 8 L75 0 Z"
                  fill="#38BDF8"
                />
              </g>

              {/* Graduation Cap (Deep Royal Purple) */}
              <g transform="translate(32, 25)">
                {/* Cap base skull */}
                <path
                  d="M45 45 C45 55 90 55 90 45 L90 40 L45 40 Z"
                  fill="#312E81"
                />
                {/* Cap diamond board */}
                <path
                  d="M68 5 L132 25 L68 45 L4 25 Z"
                  fill="url(#capGradient)"
                />
                {/* Cap highlight border */}
                <path
                  d="M68 7 L128 25 L68 43 L8 25 Z"
                  fill="#4F46E5"
                />
                {/* Center button */}
                <circle cx="68" cy="25" r="4.5" fill="#C7D2FE" />
                {/* Tassel */}
                <path
                  d="M68 25 C60 25 35 32 30 52"
                  stroke="#F59E0B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <rect x="27" y="52" width="6" height="12" rx="2" fill="#F59E0B" />
              </g>

              {/* Sparkles */}
              <circle cx="28" cy="30" r="2.5" fill="#8B5CF6" />
              <circle cx="170" cy="50" r="2" fill="#38BDF8" />
              <circle cx="160" cy="110" r="2.5" fill="#F59E0B" />

              <defs>
                <linearGradient id="capGradient" x1="4" y1="5" x2="132" y2="45" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#6366F1" />
                  <stop offset="0.5" stopColor="#4F46E5" />
                  <stop offset="1" stopColor="#3730A3" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>

        {/* Stepper Navigation List */}
        <div className="space-y-2 pt-1 border-t border-[#E7E9F2]/70 dark:border-slate-800/70">
          {/* Step 1 Item */}
          {step > 1 ? (
            <div className="flex items-center gap-3 p-2.5 rounded-xl text-left">
              <div className="w-6 h-6 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800/60 text-[#16A36A] dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-200">
                Confirm Identity
              </span>
            </div>
          ) : (
            <div className="bg-[#F5F3FF] dark:bg-indigo-950/50 border border-[#DDD6FE] dark:border-indigo-800/80 text-[#6547F5] dark:text-indigo-300 p-2.5 rounded-xl flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-[#6547F5] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  1
                </div>
                <span className="text-xs sm:text-sm font-bold">
                  Confirm Identity
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#6547F5] dark:text-indigo-300" />
            </div>
          )}

          {/* Step 2 Item */}
          {step === 2 ? (
            <div className="bg-[#F5F3FF] dark:bg-indigo-950/50 border border-[#DDD6FE] dark:border-indigo-800/80 text-[#6547F5] dark:text-indigo-300 p-2.5 rounded-xl flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-[#6547F5] text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-sm shadow-[#6547F5]/30">
                  2
                </div>
                <span className="text-xs sm:text-sm font-bold">
                  Profile Details
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#6547F5] dark:text-indigo-300" />
            </div>
          ) : step > 2 ? (
            <div className="flex items-center gap-3 p-2.5 rounded-xl text-left">
              <div className="w-6 h-6 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800/60 text-[#16A36A] dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-200">
                Profile Details
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-2.5 rounded-xl text-left opacity-60">
              <div className="w-6 h-6 rounded-full border border-[#E7E9F2] dark:border-slate-800 text-[#8E95A9] dark:text-slate-500 flex items-center justify-center text-xs font-semibold shrink-0">
                2
              </div>
              <span className="text-xs sm:text-sm font-medium text-[#8E95A9] dark:text-slate-500">
                Profile Details
              </span>
            </div>
          )}

          {/* Step 3 Item */}
          {step === 3 ? (
            <div className="bg-[#F5F3FF] dark:bg-indigo-950/50 border border-[#DDD6FE] dark:border-indigo-800/80 text-[#6547F5] dark:text-indigo-300 p-2.5 rounded-xl flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-[#6547F5] text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-sm shadow-[#6547F5]/30">
                  3
                </div>
                <span className="text-xs sm:text-sm font-bold">
                  Launch Dashboard
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#6547F5] dark:text-indigo-300" />
            </div>
          ) : (
            <div className="flex items-center gap-3 p-2.5 rounded-xl text-left opacity-60">
              <div className="w-6 h-6 rounded-full border border-[#E7E9F2] dark:border-slate-800 text-[#8E95A9] dark:text-slate-500 flex items-center justify-center text-xs font-semibold shrink-0">
                3
              </div>
              <span className="text-xs sm:text-sm font-medium text-[#8E95A9] dark:text-slate-500">
                Launch Dashboard
              </span>
            </div>
          )}
        </div>

        {/* Support / Help Card */}
        <div className="p-4 rounded-2xl bg-[#F8F9FE] dark:bg-slate-900/60 border border-[#E7E9F2] dark:border-slate-800 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F0EEFF] dark:bg-indigo-950/60 text-[#6547F5] dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-bold text-[#151B36] dark:text-white">Need Help?</div>
              <div className="text-[11px] text-[#68718B] dark:text-slate-400">Our support team is here to guide you.</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSupportClick}
            className="text-xs font-semibold text-[#6547F5] dark:text-indigo-400 hover:text-[#5A3EE0] dark:hover:text-indigo-300 bg-white dark:bg-slate-900 border border-[#E7E9F2] dark:border-slate-700 hover:border-[#6547F5]/50 dark:hover:border-indigo-600 px-2.5 py-1.5 rounded-lg shadow-2xs whitespace-nowrap transition-all flex items-center gap-1 cursor-pointer"
          >
            <span>Get Support</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </aside>
  );
}

