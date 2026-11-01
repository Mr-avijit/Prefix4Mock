"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface PearlButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  className?: string;
}

export default function PearlButton({ children, className, ...props }: PearlButtonProps) {
  return (
    <button
      className={cn(
        // Core Layout and Sizing
        "relative inline-flex items-center justify-center rounded-full font-bold text-sm tracking-wide uppercase transition-all duration-300 select-none overflow-hidden outline-none",

        // Premium Dark Pearl Base Layer (Metallic Glass feeling)
        "bg-gradient-to-b from-slate-900 via-slate-950 to-indigo-950/40 text-white border border-white/10 dark:border-white/5",

        // Drop Shadows and Glow aura
        "shadow-md shadow-indigo-500/10 hover:shadow-xl hover:shadow-indigo-500/25 hover:border-white/20",

        // Glare & Gloss reflections
        "before:absolute before:inset-0 before:bg-gradient-to-b before:from-white/15 before:to-transparent before:opacity-100 before:transition-opacity",

        // Interaction transitions
        "hover:-translate-y-0.5 hover:scale-[1.02] active:translate-y-0 active:scale-[0.98] cursor-pointer",

        // Accessibility Focus State
        "focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950",

        className
      )}
      {...props}
    >
      {/* Upper glossy rim highlight */}
      <span className="absolute top-0 left-0 right-0 h-[35%] bg-gradient-to-b from-white/20 to-transparent pointer-events-none rounded-t-full" />

      {/* Ambient Inner Shadow Glow */}
      <span className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white/5 via-transparent to-black/25 pointer-events-none" />

      {/* Button content label wrapper */}
      <span className="relative z-10 flex items-center justify-center gap-1.5 drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.6)]">
        {children}
      </span>
    </button>
  );
}
