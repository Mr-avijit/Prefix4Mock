"use client";

import React, { useState, useEffect } from "react";
import {
  Shield,
  CloudCheck,
  Cloud,
  Sun,
  Moon,
  Maximize,
  Minimize,
  LogOut,
  Send,
  Loader2,
  AlertCircle,
  MoreVertical,
  ChevronDown
} from "lucide-react";
import { useTheme } from "@/components/shared/ThemeProvider";

interface AssessmentHeaderProps {
  title?: string;
  sessionType?: string;
  saveStatus: "saved" | "saving" | "offline";
  lastSavedAt?: Date | null;
  isSubmitting?: boolean;
  onExitClick: () => void;
  onSubmitClick: () => void;
}

export default function AssessmentHeader({
  title = "Live Assessment Session",
  sessionType = "Live Assessment",
  saveStatus,
  lastSavedAt,
  isSubmitting = false,
  onExitClick,
  onSubmitClick,
}: AssessmentHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  useEffect(() => {
    setMounted(true);
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (e) {
      console.warn("Fullscreen toggle error:", e);
    }
  };

  const formattedSavedTime = lastSavedAt
    ? lastSavedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <header className="border-b border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#070D1C] shrink-0 z-30 transition-colors">
      {/* ── MOBILE HEADER (< sm) ── */}
      <div className="sm:hidden flex flex-col w-full py-2 px-3.5 space-y-1.5 select-none">
        {/* Row 1: Brand, Divider, Theme Toggle, More Menu */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 via-purple-600 to-indigo-700 flex items-center justify-center shadow-md shadow-indigo-600/30">
              <svg
                className="w-4 h-4 text-white"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polygon points="12 2 2 7 12 12 22 7 12 2" />
                <polyline points="2 17 12 22 22 17" />
                <polyline points="2 12 12 17 22 12" />
              </svg>
            </div>
            <span className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white">
              Prefix<span className="text-purple-600 dark:text-purple-400">4</span>Mock
            </span>
            <div className="h-3.5 w-px bg-slate-300 dark:bg-[#1C2B4A] ml-0.5" />
          </div>

          <div className="flex items-center gap-2">
            {/* Theme Toggle Button */}
            {mounted && (
              <button
                onClick={toggleTheme}
                className="w-8 h-8 rounded-full border border-slate-200 dark:border-purple-500/30 bg-slate-100 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center transition-colors cursor-pointer shadow-xs"
                title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
                aria-label="Toggle Theme"
              >
                {theme === "dark" ? <Moon size={15} /> : <Sun size={15} className="text-amber-500" />}
              </button>
            )}

            {/* 3-Dots More Menu Button */}
            <div className="relative">
              <button
                onClick={() => setShowMobileMenu(!showMobileMenu)}
                className="w-8 h-8 rounded-full border border-slate-200 dark:border-[#1C2B4A] bg-slate-100 dark:bg-[#0A1022] text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
                title="More options"
                aria-label="More options"
              >
                <MoreVertical size={16} />
              </button>

              {/* Dropdown Menu */}
              {showMobileMenu && (
                <div className="absolute right-0 top-10 w-44 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0E1830] p-1.5 shadow-xl z-50 text-xs space-y-1">
                  <button
                    onClick={() => {
                      toggleFullscreen();
                      setShowMobileMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#15203A] cursor-pointer"
                  >
                    {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
                    <span>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
                  </button>

                  <button
                    onClick={() => {
                      onExitClick();
                      setShowMobileMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer font-semibold"
                  >
                    <LogOut size={14} />
                    <span>Exit Test</span>
                  </button>

                  <div className="pt-1 border-t border-slate-100 dark:border-[#1C2B4A]/60 px-2 py-1 text-[10px] text-slate-400">
                    {saveStatus === "saved"
                      ? `Auto-saved at ${formattedSavedTime}`
                      : saveStatus === "saving"
                      ? "Saving..."
                      : "Offline"}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Title with dropdown chevron + Live Status on left, Submit Test on right */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="min-w-0 pr-2">
            <div className="flex items-center gap-1">
              <h1 className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[190px] xs:max-w-[230px]">
                {title}
              </h1>
              <ChevronDown size={13} className="text-slate-400 shrink-0" />
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{sessionType}</span>
            </div>
          </div>

          <button
            onClick={onSubmitClick}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 text-white font-bold text-xs shadow-md shadow-rose-600/30 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            title="Submit Assessment"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={12} className="animate-spin text-white" />
                <span>Submitting...</span>
              </>
            ) : (
              <>
                <Send size={12} className="rotate-45" />
                <span>Submit Test</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── DESKTOP HEADER (sm:flex) — 100% Preserved ── */}
      <div className="hidden sm:flex h-[60px] sm:h-16 px-4 sm:px-6 items-center justify-between w-full">
        {/* Left: Brand, Divider, Title & Subtitles */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          {/* Brand Logo & Name */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 via-purple-600 to-indigo-700 flex items-center justify-center shadow-md shadow-indigo-600/30">
              <svg
                className="w-5 h-5 text-white"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polygon points="12 2 2 7 12 12 22 7 12 2" />
                <polyline points="2 17 12 22 22 17" />
                <polyline points="2 12 12 17 22 12" />
              </svg>
            </div>
            <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white hidden md:inline">
              Prefix<span className="text-purple-600 dark:text-purple-400">4</span>Mock
            </span>
          </div>

          {/* Vertical Divider */}
          <div className="h-6 w-px bg-slate-200 dark:bg-[#1C2B4A] shrink-0 hidden sm:block" />

          {/* Title & Metadata */}
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-[180px] sm:max-w-xs md:max-w-md lg:max-w-lg">
              {title}
            </h1>
            <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-medium">
              <span className="flex items-center gap-1">
                <Shield size={11} className="text-indigo-500 dark:text-indigo-400" />
                Secure Examination Console
              </span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {sessionType}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Autosave, Theme Toggle, Fullscreen, Exit, Submit */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Autosave Status Pill */}
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] text-[11px] select-none">
            {saveStatus === "saved" && (
              <>
                <div className="w-5 h-5 rounded-full bg-emerald-500/15 flex items-center justify-center text-emerald-500 dark:text-emerald-400">
                  <svg className="w-3.5 h-3.5 stroke-[2.5]" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="leading-tight">
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 block text-[10px]">Auto-saved</span>
                  <span className="text-[9px] text-slate-400">Last saved at {formattedSavedTime}</span>
                </div>
              </>
            )}
            {saveStatus === "saving" && (
              <>
                <Loader2 size={13} className="text-amber-500 animate-spin" />
                <div className="leading-tight">
                  <span className="font-bold text-amber-600 dark:text-amber-400 block text-[10px]">Saving...</span>
                  <span className="text-[9px] text-slate-400">Syncing with server</span>
                </div>
              </>
            )}
            {saveStatus === "offline" && (
              <>
                <AlertCircle size={13} className="text-rose-500" />
                <div className="leading-tight">
                  <span className="font-bold text-rose-600 dark:text-rose-400 block text-[10px]">Offline</span>
                  <span className="text-[9px] text-slate-400">Retrying sync</span>
                </div>
              </>
            )}
          </div>

          {/* Theme Toggle Pill Switch */}
          {mounted && (
            <button
              onClick={toggleTheme}
              className="flex items-center p-1 rounded-full border border-slate-200 dark:border-[#1C2B4A] bg-slate-100 dark:bg-[#0A1022] transition-colors cursor-pointer"
              title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
              aria-label="Toggle Theme"
            >
              <div
                className={`p-1 rounded-full transition-all ${
                  theme === "light"
                    ? "bg-amber-400 text-slate-900 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sun size={13} />
              </div>
              <div
                className={`p-1 rounded-full transition-all ${
                  theme === "dark"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Moon size={13} />
              </div>
            </button>
          )}

          {/* Fullscreen Button */}
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-600 dark:text-slate-300 transition-colors cursor-pointer hidden sm:flex items-center justify-center"
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
          </button>

          {/* Exit Test Button */}
          <button
            onClick={onExitClick}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors cursor-pointer"
            title="Exit Assessment"
          >
            <LogOut size={13} className="text-slate-500" />
            <span className="hidden sm:inline">Exit Test</span>
          </button>

          {/* Submit Test Button */}
          <button
            onClick={onSubmitClick}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-bold text-xs shadow-md shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            title="Submit Assessment Session"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={13} className="animate-spin text-white" />
                <span>Submitting...</span>
              </>
            ) : (
              <>
                <Send size={13} className="rotate-45" />
                <span>Submit Test</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

