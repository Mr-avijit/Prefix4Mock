"use client";

import React, { useEffect, useState } from "react";
import ShortLogo from "@/components/shared/ShortLogo";

export default function GlobalLoader() {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    // Dismiss loader after the page has fully loaded + a short grace period.
    // This matches the legacy which hides the loader via DOMContentLoaded in main.js.
    const dismiss = () => {
      setFading(true);
      // Allow the opacity transition to finish before unmounting
      setTimeout(() => setVisible(false), 500);
    };

    if (document.readyState === "complete") {
      // Page already loaded (e.g. fast navigation cache)
      const t = setTimeout(dismiss, 300);
      return () => clearTimeout(t);
    }

    window.addEventListener("load", dismiss, { once: true });

    // Safety net: never block the page for more than 4 seconds
    const safetyTimer = setTimeout(dismiss, 4000);

    return () => {
      window.removeEventListener("load", dismiss);
      clearTimeout(safetyTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      id="global-loader"
      aria-hidden="true"
      className={`fixed inset-0 z-[9999] bg-white dark:bg-slate-950 flex flex-col items-center justify-center transition-opacity duration-500 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Spinner + Branding */}
      <div className="relative w-16 h-16 mb-4 flex items-center justify-center">
        {/* Outer static ring */}
        <div className="absolute inset-0 rounded-full border-4 border-slate-100 dark:border-slate-800" />
        {/* Animated indigo ring */}
        <div className="absolute inset-0 rounded-full border-4 border-indigo-600 border-t-transparent animate-spin" />
        {/* Center brand mark */}
        <ShortLogo className="absolute w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/50" iconClassName="w-[55%] h-[55%]" />
      </div>
      {/* Label */}
      <p className="text-xs font-black text-slate-500 dark:text-slate-400 animate-pulse tracking-[0.2em] uppercase">
        Initializing
      </p>
    </div>
  );
}
