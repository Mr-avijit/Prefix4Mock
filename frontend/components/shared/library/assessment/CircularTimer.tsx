"use client";

import React from "react";
import { Clock } from "lucide-react";

interface CircularTimerProps {
  timeRemainingSeconds: number;
  totalDurationSeconds?: number;
}

export default function CircularTimer({
  timeRemainingSeconds,
  totalDurationSeconds = 3600,
}: CircularTimerProps) {
  // Format MM:SS or HH:MM:SS
  const formatTime = (totalSec: number) => {
    const clamped = Math.max(0, Math.floor(totalSec));
    const h = Math.floor(clamped / 3600);
    const m = Math.floor((clamped % 3600) / 60);
    const s = clamped % 60;

    if (h > 0) {
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  // Authoritative duration and ratio
  const duration = totalDurationSeconds > 0 ? totalDurationSeconds : 3600;
  const clampedTime = Math.max(0, Math.min(duration, timeRemainingSeconds));
  const ratio = clampedTime / duration;

  // Geometry
  const size = 180;
  const strokeWidth = 10;
  const radius = (size - strokeWidth * 2) / 2; // 80px
  const cx = size / 2; // 90px
  const cy = size / 2; // 90px
  const circumference = 2 * Math.PI * radius; // ~502.6548px
  const strokeDashoffset = circumference * (1 - ratio);
  const strokeDasharray = ratio > 0 ? `${circumference} ${circumference}` : `0 ${circumference}`;

  // Mathematical endpoint coordinates for the liquid droplet bead
  // In standard screen coords: 12 o'clock is at angle -pi/2. Arc sweeps clockwise by ratio * 2*pi.
  const arcAngle = -Math.PI / 2 + ratio * 2 * Math.PI;
  const dropletX = cx + radius * Math.cos(arcAngle);
  const dropletY = cy + radius * Math.sin(arcAngle);
  const showDroplet = ratio > 0.005;

  // Status thresholds: warning (< 15%), critical (< 5%)
  const isCritical = clampedTime <= duration * 0.05 || (duration >= 3600 && clampedTime <= 300);
  const isWarning = !isCritical && (clampedTime <= duration * 0.15 || (duration >= 3600 && clampedTime <= 900));

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0E1830] py-3.5 px-4 sm:py-4 sm:px-5 shadow-sm flex flex-col items-center justify-center relative transition-colors">
      <div className="relative w-[180px] h-[180px] flex items-center justify-center">
        {/* SVG Container for Track, Remaining Arc, and Liquid Droplet */}
        <svg
          width={size}
          height={size}
          className="overflow-visible"
          aria-label={`Time remaining: ${formatTime(clampedTime)}`}
        >
          <defs>
            {/* Linear Gradients for Remaining Arc */}
            {/* Normal: Vibrant Purple to Blue Gradient */}
            <linearGradient id="timerRingGradientNormal" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#C084FC" />
              <stop offset="50%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>

            {/* Warning: Amber to Deep Orange Gradient */}
            <linearGradient id="timerRingGradientWarning" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>

            {/* Critical: Coral to Deep Red Gradient */}
            <linearGradient id="timerRingGradientCritical" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F87171" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>

            {/* Radial Gradients for Liquid Droplet Bead (Center highlight to saturated outer) */}
            <radialGradient id="dropletCoreNormal" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="40%" stopColor="#E0E7FF" />
              <stop offset="80%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#6366F1" />
            </radialGradient>

            <radialGradient id="dropletCoreWarning" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="40%" stopColor="#FEF3C7" />
              <stop offset="80%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#D97706" />
            </radialGradient>

            <radialGradient id="dropletCoreCritical" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="40%" stopColor="#FEE2E2" />
              <stop offset="80%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#B91C1C" />
            </radialGradient>

            {/* Droplet Ambient Glow Filter */}
            <filter id="liquidDropletGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 1. Full Background Track */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200/80 dark:text-[#141C33]"
          />

          {/* 2. Remaining Time Arc (starts at 12 o'clock, rotate -90deg) */}
          <g transform={`rotate(-90 ${cx} ${cy})`}>
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={
                isCritical
                  ? "url(#timerRingGradientCritical)"
                  : isWarning
                  ? "url(#timerRingGradientWarning)"
                  : "url(#timerRingGradientNormal)"
              }
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              style={{
                strokeDasharray,
                strokeDashoffset,
                filter: isCritical
                  ? "drop-shadow(0 0 8px rgba(239, 68, 68, 0.5))"
                  : isWarning
                  ? "drop-shadow(0 0 7px rgba(245, 158, 11, 0.45))"
                  : "drop-shadow(0 0 7px rgba(168, 85, 247, 0.45))",
                transition: "stroke-dashoffset 1s linear, stroke 0.5s ease",
              }}
              className="motion-reduce:transition-none"
            />
          </g>

          {/* 3. Liquid Droplet / Glowing Bead at Arc Leading Edge */}
          {showDroplet && (
            <g
              style={{
                opacity: showDroplet ? 1 : 0,
                transition: "opacity 0.3s ease",
              }}
            >
              {/* Soft Ambient Liquid Halo */}
              <circle
                cx={dropletX}
                cy={dropletY}
                r={10}
                fill={isCritical ? "#EF4444" : isWarning ? "#F59E0B" : "#A855F7"}
                opacity={0.35}
                style={{
                  transition: "cx 1s linear, cy 1s linear",
                }}
                className="motion-reduce:transition-none"
              />

              {/* Glowing Liquid Bead Core */}
              <circle
                cx={dropletX}
                cy={dropletY}
                r={5.5}
                fill={
                  isCritical
                    ? "url(#dropletCoreCritical)"
                    : isWarning
                    ? "url(#dropletCoreWarning)"
                    : "url(#dropletCoreNormal)"
                }
                filter="url(#liquidDropletGlow)"
                style={{
                  transition: "cx 1s linear, cy 1s linear",
                }}
                className="motion-reduce:transition-none"
              />

              {/* Specular White Surface Highlight */}
              <circle
                cx={dropletX}
                cy={dropletY}
                r={1.8}
                fill="#FFFFFF"
                opacity={0.95}
                style={{
                  transition: "cx 1s linear, cy 1s linear",
                }}
                className="motion-reduce:transition-none"
              />
            </g>
          )}
        </svg>

        {/* Center Content: Centered Clock Icon, Tabular Monospace Digits, and Label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none pointer-events-none">
          <Clock
            size={17}
            className={`mb-1 transition-colors ${
              isCritical
                ? "text-rose-500 animate-pulse"
                : isWarning
                ? "text-amber-500"
                : "text-purple-600 dark:text-purple-400"
            }`}
          />
          <div
            className={`font-mono tabular-nums text-3xl sm:text-4xl font-extrabold tracking-tight transition-colors ${
              isCritical
                ? "text-rose-500"
                : isWarning
                ? "text-amber-500"
                : "text-slate-900 dark:text-white"
            }`}
          >
            {formatTime(clampedTime)}
          </div>
          <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-widest text-slate-400 mt-1">
            Time Remaining
          </span>
        </div>
      </div>
    </div>
  );
}
