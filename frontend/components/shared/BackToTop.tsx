"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { ArrowUp } from "lucide-react";

/* SVG ring geometry */
const RADIUS = 23.5;                          // px
const CIRCUMFERENCE = 2 * Math.PI * RADIUS; // ≈ 147.65

export default function BackToTop() {
  const [visible, setVisible] = useState(false);
  const circleRef = useRef<SVGCircleElement>(null);
  const ticking = useRef(false);

  /* ─── Detect reduced-motion preference ─────────────────────────────── */
  const prefersReducedMotion =
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

  /* ─── Scroll handler (throttled with rAF) ───────────────────────────── */
  const onScroll = useCallback(() => {
    if (!ticking.current) {
      window.requestAnimationFrame(() => {
        try {
          /* Robust scroll position extraction across browsers/containers */
          const scrollTop =
            window.pageYOffset ||
            window.scrollY ||
            document.documentElement.scrollTop ||
            document.body.scrollTop ||
            0;

          const scrollHeight = Math.max(
            document.documentElement.scrollHeight,
            document.body.scrollHeight,
            document.documentElement.clientHeight
          );

          const clientHeight =
            window.innerHeight ||
            document.documentElement.clientHeight ||
            document.body.clientHeight;

          const docHeight = scrollHeight - clientHeight;
          const progress = docHeight > 0 ? Math.min(scrollTop / docHeight, 1) : 0;

          /* Direct DOM mutation — zero React overhead */
          if (circleRef.current) {
            circleRef.current.style.strokeDashoffset = String(
              CIRCUMFERENCE * (1 - progress)
            );
            /* Dial up the ring opacity slightly as progress increases */
            const ringOpacity = 0.25 + progress * 0.55; // 0.25 → 0.80
            circleRef.current.style.opacity = String(ringOpacity);
          }

          /* React state updated only when threshold actually flips */
          setVisible((prev) => {
            const next = scrollTop > 300;
            return prev !== next ? next : prev;
          });
        } catch (err) {
          console.error("BackToTop scroll calculation error:", err);
        } finally {
          ticking.current = false;
        }
      });
      ticking.current = true;
    }
  }, []);

  useEffect(() => {
    /* Use capture: true to capture scroll events on any custom inner scroll container if they exist */
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll, { passive: true });
    
    // Defer initial execution to avoid synchronous setState inside effect body
    const timeoutId = setTimeout(onScroll, 0);

    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      clearTimeout(timeoutId);
    };
  }, [onScroll]);

  /* ─── Scroll to top ─────────────────────────────────────────────────── */
  const scrollToTop = () => {
    const scrollContainer =
      document.documentElement.scrollTop > 0
        ? document.documentElement
        : document.body;

    if (prefersReducedMotion) {
      window.scrollTo({ top: 0 });
      scrollContainer.scrollTop = 0;
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
      /* Extra safety fallback in case documentElement scrolling needs manual reset */
      try {
        scrollContainer.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        scrollContainer.scrollTop = 0;
      }
    }
  };

  /* ─── Reveal / hide transitions ─────────────────────────────────────── */
  const revealStyle: React.CSSProperties = {
    opacity:       visible ? 1 : 0,
    transform:     visible ? "scale(1) translateY(0)" : "scale(0.92) translateY(8px)",
    visibility:    visible ? "visible" : "hidden",
    pointerEvents: visible ? "auto" : "none",
    transition: prefersReducedMotion
      ? "none"
      : "opacity 400ms cubic-bezier(0.22,1,0.36,1), transform 400ms cubic-bezier(0.22,1,0.36,1), visibility 400ms",
  };

  return (
    <div
      className="fixed right-4 bottom-4 sm:right-6 sm:bottom-6 z-[150]"
      style={revealStyle}
    >
      {/* ── Ambient glow behind the orb ─────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          inset: "-40%",
          background:
            "radial-gradient(circle, rgba(99,102,241,0.18) 0%, transparent 70%)",
        }}
      />

      {/* ── Outer ring container (52 × 52 desktop / 48 × 48 mobile) ─── */}
      <div className="relative w-12 h-12 sm:w-[52px] sm:h-[52px]">

        {/* SVG progress ring */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 52 52"
          aria-hidden="true"
          style={{
            transform: "rotate(-90deg)", // start at 12-o'clock
          }}
        >
          <defs>
            <linearGradient id="bttRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%"   stopColor="#818cf8" /> {/* indigo-400 */}
              <stop offset="100%" stopColor="#a78bfa" /> {/* violet-400 */}
            </linearGradient>
          </defs>

          {/* Static track ring */}
          <circle
            cx="26" cy="26" r={RADIUS}
            fill="none"
            stroke="rgba(99,102,241,0.08)"
            strokeWidth="1.5"
          />

          {/* Dynamic progress ring — updated via direct DOM ref */}
          <circle
            ref={circleRef}
            cx="26" cy="26" r={RADIUS}
            fill="none"
            stroke="url(#bttRingGrad)"
            strokeWidth="1.5"
            strokeLinecap="round"
            style={{
              strokeDasharray:  CIRCUMFERENCE,
              strokeDashoffset: CIRCUMFERENCE, // 0% on mount
              opacity: 0.25,
              transition: prefersReducedMotion
                ? "none"
                : "stroke-dashoffset 120ms ease, opacity 300ms ease",
            }}
          />
        </svg>

        {/* ── Glass button (sits inside the ring, responsive inset) ── */}
        <button
          onClick={scrollToTop}
          aria-label="Back to top"
          title="Back to top"
          className="btt-orb-gloss group/btt absolute rounded-full flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 focus-visible:ring-offset-background hover:scale-[1.04] active:scale-[0.96] bg-card/85 backdrop-blur-md border border-border text-slate-600 dark:text-slate-300 hover:text-indigo-650 dark:hover:text-indigo-400 hover:border-indigo-500/40 shadow-lg inset-[5px] sm:inset-[6px]"
          style={{
            transition: prefersReducedMotion
              ? "none"
              : "transform 200ms cubic-bezier(0.16, 1, 0.3, 1), background-color 200ms, border-color 200ms",
          }}
        >
          <ArrowUp
            size={17}
            strokeWidth={2.5}
            className="text-current relative z-10 transition-all duration-300 ease-out group-hover/btt:-translate-y-[2px] block"
            aria-hidden="true"
          />
        </button>

      </div>
    </div>
  );
}
