"use client";

import React from "react";

interface SkeletonBlockProps {
  className?: string;
}

/**
 * Decorative shimmer placeholder aligned with #111827 base and subtle 7% sweep.
 * Hidden from assistive technologies; parent container announces loading state.
 */
export function SkeletonBlock({ className = "" }: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={`partner-skeleton-shimmer ${className}`}
    />
  );
}
