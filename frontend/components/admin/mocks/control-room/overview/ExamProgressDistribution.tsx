'use client';

import React, { useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { PieChart, AlertCircle, RotateCcw } from 'lucide-react';
import AnimatedNumber from '@/components/admin/mocks/analytics/AnimatedNumber';
import { ControlRoomProgressDistribution } from '@/types/mock';

interface ExamProgressDistributionProps {
  distribution: ControlRoomProgressDistribution | null;
  totalJoined: number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

const REFERENCE_COLORS = ['#8B5CF6', '#06B6D4', '#10B981', '#F59E0B'];

export default function ExamProgressDistribution({
  distribution,
  totalJoined,
  loading = false,
  error = null,
  onRetry,
}: ExamProgressDistributionProps) {
  const prefersReducedMotion = useReducedMotion();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const completedSigRef = useRef<string | null>(null);

  const donutTotal = distribution?.total ?? totalJoined;

  const segments = useMemo(() => {
    const raw = distribution?.segments ?? [
      { label: '0 - 25%', count: 0, pct: '0.0', color: REFERENCE_COLORS[0] },
      { label: '26 - 50%', count: 0, pct: '0.0', color: REFERENCE_COLORS[1] },
      { label: '51 - 75%', count: 0, pct: '0.0', color: REFERENCE_COLORS[2] },
      { label: '76 - 100%', count: 0, pct: '0.0', color: REFERENCE_COLORS[3] },
    ];
    return raw.map((seg, idx) => ({
      ...seg,
      color: REFERENCE_COLORS[idx] || seg.color,
    }));
  }, [distribution]);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  // StrictMode-safe animation key: only record completion once animation actually finishes
  const sig = `${donutTotal}:${segments.map((s) => s.count).join(',')}`;
  const shouldAnimateSweep =
    !prefersReducedMotion && donutTotal > 0 && completedSigRef.current !== sig;

  if (error || !distribution) {
    completedSigRef.current = null;
  }

  // Build cumulative arc geometry
  const arcs = useMemo(() => {
    const sumCounts = segments.reduce((acc, s) => acc + (s.count || 0), 0);
    if (sumCounts <= 0) return [];
    let cumulativeFraction = 0;
    return segments
      .map((seg, idx) => {
        const fraction = seg.count / sumCounts;
        const arcLength = Math.max(0, fraction * circumference);
        const offset = -cumulativeFraction * circumference;
        cumulativeFraction += fraction;
        return {
          ...seg,
          idx,
          arcLength,
          offset,
        };
      })
      .filter((a) => a.count > 0);
  }, [segments, circumference]);

  const hoveredSeg = hoveredIdx !== null ? segments[hoveredIdx] : null;

  return (
    <div className="rounded-2xl bg-[#0B1222]/90 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between shadow-[0_6px_24px_rgba(0,0,0,0.3)] min-h-[258px]">
      {/* Header */}
      <div className="flex items-center gap-2.5 mb-2">
        <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-500/25 flex items-center justify-center text-purple-400 shrink-0">
          <PieChart className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">
            Exam Progress Distribution
          </h3>
          <p className="text-[11px] text-slate-400">
            Candidates by completion range
          </p>
        </div>
      </div>

      {loading && !distribution ? (
        <div className="flex items-center justify-around gap-4 my-auto py-3">
          <div className="w-32 h-32 rounded-full bg-white/[0.06] animate-pulse shrink-0" />
          <div className="space-y-2.5 flex-1 max-w-[160px]">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-4 rounded bg-white/[0.06] animate-pulse" />
            ))}
          </div>
        </div>
      ) : error && !distribution ? (
        <div className="h-[185px] rounded-xl bg-rose-950/20 border border-rose-500/25 flex flex-col items-center justify-center gap-2 text-center p-4">
          <AlertCircle className="w-5 h-5 text-rose-400" />
          <p className="text-xs text-rose-200 font-medium">Unable to load progress distribution</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Retry
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 my-auto py-1">
          {/* Donut Chart */}
          <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90 overflow-visible">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="transparent"
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="13"
              />
              {arcs.map((arc) => {
                const isHovered = hoveredIdx === arc.idx;
                return (
                  <motion.circle
                    key={`${sig}-${arc.idx}`}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="transparent"
                    stroke={arc.color}
                    strokeWidth={isHovered ? 15 : 13}
                    strokeDashoffset={arc.offset}
                    strokeLinecap={arcs.length === 1 ? 'butt' : 'butt'}
                    initial={
                      shouldAnimateSweep
                        ? { strokeDasharray: `0 ${circumference}` }
                        : { strokeDasharray: `${arc.arcLength} ${circumference}` }
                    }
                    animate={{
                      strokeDasharray: `${arc.arcLength} ${circumference}`,
                    }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.75,
                      ease: 'easeOut',
                    }}
                    onAnimationComplete={() => {
                      completedSigRef.current = sig;
                    }}
                    className="cursor-pointer transition-[stroke-width] duration-150"
                    style={{
                      opacity: hoveredIdx !== null && !isHovered ? 0.5 : 1,
                    }}
                    onMouseEnter={() => setHoveredIdx(arc.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                );
              })}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
              <span className="text-2xl font-bold text-white font-sans tabular-nums leading-none">
                {hoveredSeg ? hoveredSeg.count : <AnimatedNumber value={donutTotal} />}
              </span>
              <span className="text-[9.5px] uppercase tracking-wider text-slate-400 font-semibold mt-1">
                {hoveredSeg ? hoveredSeg.label : 'Joined'}
              </span>
            </div>
          </div>

          {/* Segment Legend */}
          <div className="w-full flex-1 space-y-2 text-xs">
            {segments.map((seg, idx) => {
              const isHovered = hoveredIdx === idx;
              return (
                <div
                  key={seg.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg transition-colors cursor-default ${
                    isHovered ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="text-slate-300 font-mono text-[11px] whitespace-nowrap">
                      {seg.label}:
                    </span>
                  </div>
                  <span className="font-bold text-white font-mono text-[11px] whitespace-nowrap tabular-nums">
                    {seg.count}{' '}
                    <span className="text-slate-400 font-normal">({seg.pct}%)</span>
                  </span>
                </div>
              );
            })}
            {donutTotal === 0 && (
              <p className="text-[10.5px] text-slate-500 pt-1">
                No joined candidates yet to compute completion brackets.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
