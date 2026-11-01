"use client";

import React from "react";

interface ShortLogoProps {
  className?: string;
  iconClassName?: string;
}

export default function ShortLogo({ className = "w-10 h-10" }: ShortLogoProps) {
  return (
    <div className={`relative flex items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-purple-600 shadow-md shadow-indigo-500/25 transition-all duration-300 select-none overflow-hidden ${className}`}>
      <img
        src="/brand/prefix4mock-icon.png"
        alt="Prefix4Mock Icon"
        className="w-full h-full object-cover"
      />
      {/* Glowing aura effect */}
      <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 blur-[8px] opacity-0 hover:opacity-30 transition-opacity duration-300 -z-10" />
    </div>
  );
}
