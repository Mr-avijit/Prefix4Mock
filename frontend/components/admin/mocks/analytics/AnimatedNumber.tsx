"use client";

import React, { useEffect, useRef, useState } from "react";

interface UseCountUpOptions {
  durationMs?: number;
  enabled?: boolean;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Smoothly interpolates an integer KPI or chart metric when real data loads or updates,
 * without restarting animations across unrelated React re-renders.
 */
export function useCountUp(
  target: number,
  { durationMs = 750, enabled = true }: UseCountUpOptions = {}
): number {
  const safeTarget = Number.isFinite(target) ? Math.round(target) : 0;
  const [displayValue, setDisplayValue] = useState<number>(() =>
    !enabled || prefersReducedMotion() ? safeTarget : 0
  );

  const displayedRef = useRef<number>(displayValue);
  const completedTargetRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    displayedRef.current = displayValue;
  }, [displayValue]);

  useEffect(() => {
    if (!enabled) return;

    if (prefersReducedMotion()) {
      completedTargetRef.current = safeTarget;
      displayedRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    // Only skip if animation for this exact target has already settled visually
    if (
      completedTargetRef.current === safeTarget &&
      displayedRef.current === safeTarget
    ) {
      return;
    }

    const from =
      completedTargetRef.current === null ? 0 : displayedRef.current;

    if (from === safeTarget) {
      completedTargetRef.current = safeTarget;
      displayedRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Smooth easeOutCubic deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(from + (safeTarget - from) * eased);

      if (nextVal !== displayedRef.current) {
        displayedRef.current = nextVal;
        setDisplayValue(nextVal);
      }

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        completedTargetRef.current = safeTarget;
        displayedRef.current = safeTarget;
        setDisplayValue(safeTarget);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [safeTarget, durationMs, enabled]);

  return displayValue;
}

interface AnimatedNumberProps {
  value: number;
  suffix?: string;
  durationMs?: number;
  enabled?: boolean;
  className?: string;
}

export default function AnimatedNumber({
  value,
  suffix = "",
  durationMs = 750,
  enabled = true,
  className,
}: AnimatedNumberProps) {
  const animated = useCountUp(value, { durationMs, enabled });
  return (
    <span className={className}>
      {animated}
      {suffix}
    </span>
  );
}

