"use client";

import React, { useId } from "react";
import { Clock } from "lucide-react";

interface CircularTimerProps {
  timeRemainingSeconds: number;
  totalDurationSeconds?: number;
  compact?: boolean;
  className?: string;
}

export default function CircularTimer({
  timeRemainingSeconds,
  totalDurationSeconds = 3600,
  compact = false,
  className = "",
}: CircularTimerProps) {
  // Scoped unique SVG ID to prevent ID collision across multiple instances (desktop vs mobile sheet)
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, "_");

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
  const size = compact ? 136 : 180;
  const strokeWidth = compact ? 8.5 : 11;
  const radius = (size - strokeWidth * 2) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - ratio);
  const strokeDasharray = ratio > 0 ? `${circumference} ${circumference}` : `0 ${circumference}`;

  // Mathematical endpoint coordinates for the liquid droplet bead
  // 12 o'clock is at angle -pi/2. Arc sweeps clockwise by ratio * 2*pi.
  const arcAngle = -Math.PI / 2 + ratio * 2 * Math.PI;
  const dropletX = cx + radius * Math.cos(arcAngle);
  const dropletY = cy + radius * Math.sin(arcAngle);
  const showDroplet = ratio > 0.005;

  // Status thresholds: warning (< 15%), critical (< 5%)
  const isCritical = clampedTime <= duration * 0.05 || (duration >= 3600 && clampedTime <= 300);
  const isWarning = !isCritical && (clampedTime <= duration * 0.15 || (duration >= 3600 && clampedTime <= 900));

  // Gradient IDs
  const normalGradId = `${id}_ring_gradient_normal`;
  const warningGradId = `${id}_ring_gradient_warning`;
  const criticalGradId = `${id}_ring_gradient_critical`;
  const normalDropletId = `${id}_droplet_core_normal`;
  const warningDropletId = `${id}_droplet_core_warning`;
  const criticalDropletId = `${id}_droplet_core_critical`;
  const glowFilterId = `${id}_liquid_droplet_glow`;

  const activeRingGradient = isCritical
    ? `url(#${criticalGradId})`
    : isWarning
    ? `url(#${warningGradId})`
    : `url(#${normalGradId})`;

  const activeDropletGradient = isCritical
    ? `url(#${criticalDropletId})`
    : isWarning
    ? `url(#${warningDropletId})`
    : `url(#${normalDropletId})`;

  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0E1830] py-3.5 px-4 sm:py-4 sm:px-5 shadow-sm flex flex-col items-center justify-center relative transition-colors ${className}`}
    >
      <div
        className="relative flex items-center justify-center select-none"
        style={{ width: size, height: size }}
      >
        {/* SVG Container for Track, Remaining Arc, and Liquid Droplet */}
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="overflow-visible block"
          aria-label={`Time remaining: ${formatTime(clampedTime)}`}
          role="timer"
        >
          <defs>
            {/* Linear Gradients for Remaining Time Arc */}
            {/* Normal: Vibrant Purple to Indigo to Cyan Gradient */}
            <linearGradient id={normalGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#C084FC" />
              <stop offset="45%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>

            {/* Warning: Amber to Deep Orange Gradient */}
            <linearGradient id={warningGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>

            {/* Critical: Coral to Deep Red Gradient */}
            <linearGradient id={criticalGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F87171" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>

            {/* Radial Gradients for Liquid Droplet Bead (Center highlight to saturated outer) */}
            <radialGradient id={normalDropletId} cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="35%" stopColor="#E0E7FF" />
              <stop offset="75%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#6366F1" />
            </radialGradient>

            <radialGradient id={warningDropletId} cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="35%" stopColor="#FEF3C7" />
              <stop offset="75%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#D97706" />
            </radialGradient>

            <radialGradient id={criticalDropletId} cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="35%" stopColor="#FEE2E2" />
              <stop offset="75%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#B91C1C" />
            </radialGradient>

            {/* Droplet Ambient Glow Filter */}
            <filter id={glowFilterId} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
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
            className="text-slate-200/90 dark:text-[#141C33]"
          />

          {/* 2. Remaining Time Arc (starts at 12 o'clock, rotate -90deg) */}
          <g transform={`rotate(-90 ${cx} ${cy})`}>
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={activeRingGradient}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              style={{
                strokeDasharray,
                strokeDashoffset,
                filter: isCritical
                  ? "drop-shadow(0 0 8px rgba(239, 68, 68, 0.55))"
                  : isWarning
                  ? "drop-shadow(0 0 8px rgba(245, 158, 11, 0.5))"
                  : "drop-shadow(0 0 8px rgba(168, 85, 247, 0.55))",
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
                r={compact ? 8 : 11}
                fill={isCritical ? "#EF4444" : isWarning ? "#F59E0B" : "#818CF8"}
                opacity={0.38}
                style={{
                  transition: "cx 1s linear, cy 1s linear",
                }}
                className="motion-reduce:transition-none"
              />

              {/* Glowing Liquid Bead Core */}
              <circle
                cx={dropletX}
                cy={dropletY}
                r={compact ? 4.5 : 6}
                fill={activeDropletGradient}
                filter={`url(#${glowFilterId})`}
                style={{
                  transition: "cx 1s linear, cy 1s linear",
                }}
                className="motion-reduce:transition-none"
              />

              {/* Specular White Surface Highlight */}
              <circle
                cx={dropletX}
                cy={dropletY}
                r={compact ? 1.6 : 2.2}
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
            size={compact ? 14 : 17}
            className={`mb-0.5 sm:mb-1 transition-colors ${
              isCritical
                ? "text-rose-500 animate-pulse"
                : isWarning
                ? "text-amber-500"
                : "text-purple-600 dark:text-purple-400"
            }`}
          />
          <div
            className={`font-mono tabular-nums font-extrabold tracking-tight transition-colors ${
              compact ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl"
            } ${
              isCritical
                ? "text-rose-500"
                : isWarning
                ? "text-amber-500"
                : "text-slate-900 dark:text-white"
            }`}
          >
            {formatTime(clampedTime)}
          </div>
          <span
            className={`uppercase font-bold tracking-widest text-slate-400 mt-0.5 sm:mt-1 ${
              compact ? "text-[9px]" : "text-[10px] sm:text-[11px]"
            }`}
          >
            Time Remaining
          </span>
        </div>
      </div>
    </div>
  );
}
