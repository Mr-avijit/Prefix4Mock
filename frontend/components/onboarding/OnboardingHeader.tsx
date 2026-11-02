"use client";

import React from "react";
import { LogOut, HelpCircle, Layers } from "lucide-react";
import toast from "react-hot-toast";

interface OnboardingHeaderProps {
  onSignOut: () => void;
  portalTitle?: string;
}

export function OnboardingHeader({
  onSignOut,
  portalTitle = "Account Setup Portal",
}: OnboardingHeaderProps) {
  const handleHelpClick = () => {
    toast("Prefix4Mock Support: If you need assistance, please contact support@prefixmock.in", {
      icon: "ℹ️",
      duration: 4000,
    });
  };

  return (
    <header className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex items-center justify-between border-b border-[#E7E9F2]/80">
      {/* Brand Logo */}
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-[#6547F5] to-[#8B5CF6] flex items-center justify-center font-black text-white text-lg shadow-md shadow-[#6547F5]/20 select-none">
          P
        </div>
        <div className="flex items-baseline">
          <span className="font-extrabold text-xl sm:text-2xl text-[#151B36] tracking-tight">
            Prefix<span className="text-[#6547F5]">4</span>Mock
          </span>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Account Portal Badge */}
        <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E7E9F2] text-[#68718B] text-xs font-semibold shadow-xs">
          <Layers className="w-3.5 h-3.5 text-[#6547F5]" />
          <span>{portalTitle}</span>
        </div>

        {/* Help Circle Button */}
        <button
          type="button"
          onClick={handleHelpClick}
          aria-label="Need Help?"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white border border-[#E7E9F2] text-[#68718B] hover:text-[#151B36] hover:border-[#6547F5]/40 hover:bg-[#F8F9FE] flex items-center justify-center text-xs font-bold shadow-xs transition-colors cursor-pointer"
          title="Need Help?"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {/* Sign Out Button */}
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-white hover:bg-slate-50 border border-[#E7E9F2] hover:border-[#DC4545]/40 text-[#151B36] hover:text-[#DC4545] text-xs font-semibold shadow-xs transition-all cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-[#68718B] group-hover:text-[#DC4545]" />
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  );
}

