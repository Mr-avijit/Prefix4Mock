'use client';

import React, { useId, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Activity, AlertCircle, RotateCcw } from 'lucide-react';
import { ControlRoomTrendPoint } from '@/types/mock';

interface LiveParticipationChartProps {
  trend: ControlRoomTrendPoint[] | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function getSplinePath(
  points: { x: number; y: number }[],
  minY: number,
  maxY: number
): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6, minY, maxY);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6, minY, maxY);

    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return path;
}

function computeNiceScale(highest: number): { maxVal: number; yTicks: number[] } {
  if (highest <= 4) return { maxVal: 4, yTicks: [0, 1, 2, 3, 4] };
  if (highest <= 10) return { maxVal: 10, yTicks: [0, 2, 4, 6, 8, 10] };
  if (highest <= 25) return { maxVal: 25, yTicks: [0, 5, 10, 15, 20, 25] };
  const rawStep = Math.ceil(highest / 5 / 5) * 5;
  const step = Math.max(5, rawStep);
  const computedMax = step * 5;
  return {
    maxVal: computedMax,
    yTicks: [0, step, step * 2, step * 3, step * 4, computedMax],
  };
}

export default function LiveParticipationChart({
  trend,
  loading = false,
  error = null,
  onRetry,
}: LiveParticipationChartProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReducedMotion = useReducedMotion();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chartData = useMemo(() => (Array.isArray(trend) ? trend : []), [trend]);
  const hasAnyParticipation = useMemo(
    () => chartData.some((pt) => pt.joined > 0 || pt.active > 0 || pt.completed > 0),
    [chartData]
  );

  const width = 460;
  const height = 195;
  const padLeft = 34;
  const padRight = 40;
  const padTop = 18;
  const padBottom = 26;
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;
  const baselineY = padTop + innerHeight;

  const peak = useMemo(
    () =>
      chartData.reduce(
        (m, p) => Math.max(m, p.joined || 0, p.active || 0, p.completed || 0),
        0
      ),
    [chartData]
  );

  const { maxVal, yTicks } = useMemo(() => computeNiceScale(peak), [peak]);

  const getX = (idx: number) =>
    chartData.length <= 1
      ? padLeft + innerWidth / 2
      : padLeft + (innerWidth / (chartData.length - 1)) * idx;

  const getY = (val: number) =>
    padTop + innerHeight * (1 - clamp(val, 0, maxVal) / maxVal);

  const joinedPts = useMemo(
    () => chartData.map((d, i) => ({ x: getX(i), y: getY(d.joined) })),
    [chartData, maxVal]
  );
  const activePts = useMemo(
    () => chartData.map((d, i) => ({ x: getX(i), y: getY(d.active) })),
    [chartData, maxVal]
  );
  const completedPts = useMemo(
    () => chartData.map((d, i) => ({ x: getX(i), y: getY(d.completed) })),
    [chartData, maxVal]
  );

  const buildAreaPath = (pts: { x: number; y: number }[], line: string) => {
    if (pts.length === 0) return '';
    return `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${baselineY} L ${pts[0].x.toFixed(1)} ${baselineY} Z`;
  };

  const joinedLine = getSplinePath(joinedPts, padTop, baselineY);
  const activeLine = getSplinePath(activePts, padTop, baselineY);
  const completedLine = getSplinePath(completedPts, padTop, baselineY);

  // Only re-animate entrance when data transitions from empty to populated
  const animKey = `${chartData.length}-${hasAnyParticipation ? 'live' : 'empty'}`;
  const activePoint = hoverIdx !== null ? chartData[hoverIdx] : null;
  const lastPoint = chartData.length > 0 ? chartData[chartData.length - 1] : null;

  return (
    <div className="rounded-2xl bg-[#0B1222]/90 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between shadow-[0_6px_24px_rgba(0,0,0,0.3)] min-h-[258px]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-400 shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Live Participation Trend
            </h3>
            <p className="text-[11px] text-slate-400">
              Real-time session activity across candidate timeline
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 text-[11px] font-medium pt-0.5">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            Joined
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Active
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-purple-400" />
            Completed
          </span>
        </div>
      </div>

      {/* Body */}
      {loading && chartData.length === 0 ? (
        <div className="h-[185px] rounded-xl bg-white/[0.02] border border-white/[0.05] animate-pulse flex items-center justify-center text-xs text-slate-500">
          Loading participation timeline...
        </div>
      ) : error && chartData.length === 0 ? (
        <div className="h-[185px] rounded-xl bg-rose-950/20 border border-rose-500/25 flex flex-col items-center justify-center gap-2 text-center p-4">
          <AlertCircle className="w-5 h-5 text-rose-400" />
          <p className="text-xs text-rose-200 font-medium">Unable to load participation trend</p>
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
      ) : chartData.length === 0 ? (
        <div className="h-[185px] rounded-xl bg-white/[0.02] border border-white/[0.05] flex items-center justify-center text-xs text-slate-400">
          No participation timeline data recorded yet.
        </div>
      ) : (
        <div className="relative w-full h-[188px]">
          {/* Tooltip */}
          {activePoint && hoverIdx !== null && (
            <div
              className="pointer-events-none absolute top-1 z-20 rounded-xl bg-[#070D1B]/95 border border-white/[0.12] px-3 py-2 shadow-xl text-[11px] space-y-1 backdrop-blur-md"
              style={{
                left:
                  hoverIdx >= chartData.length - 2
                    ? 'auto'
                    : `${Math.min(72, (getX(hoverIdx) / width) * 100)}%`,
                right: hoverIdx >= chartData.length - 2 ? '8%' : 'auto',
              }}
            >
              <div className="font-mono font-bold text-slate-200 border-b border-white/[0.08] pb-0.5">
                {activePoint.time} IST
              </div>
              <div className="flex items-center justify-between gap-4 text-sky-300 font-mono">
                <span>Joined</span>
                <span className="font-bold text-white">{activePoint.joined}</span>
              </div>
              <div className="flex items-center justify-between gap-4 text-emerald-300 font-mono">
                <span>Active</span>
                <span className="font-bold text-white">{activePoint.active}</span>
              </div>
              <div className="flex items-center justify-between gap-4 text-purple-300 font-mono">
                <span>Completed</span>
                <span className="font-bold text-white">{activePoint.completed}</span>
              </div>
            </div>
          )}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full overflow-visible select-none"
            onMouseLeave={() => setHoverIdx(null)}
            aria-label="Live Participation Trend Line Chart"
          >
            <defs>
              <linearGradient id={`joinedFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`activeFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`completedFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#A855F7" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Y Ticks */}
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="rgba(148,163,184,0.12)"
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 7}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 text-[9.5px] font-mono"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Subtle Gradient Area Fills */}
            {joinedPts.length > 0 && (
              <path d={buildAreaPath(joinedPts, joinedLine)} fill={`url(#joinedFill-${uid})`} />
            )}
            {activePts.length > 0 && (
              <path d={buildAreaPath(activePts, activeLine)} fill={`url(#activeFill-${uid})`} />
            )}
            {completedPts.length > 0 && (
              <path d={buildAreaPath(completedPts, completedLine)} fill={`url(#completedFill-${uid})`} />
            )}

            {/* Animated Lines */}
            <motion.path
              key={`j-${animKey}`}
              d={joinedLine}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.2"
              strokeLinecap="round"
              initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.7, ease: 'easeOut' }}
            />
            <motion.path
              key={`a-${animKey}`}
              d={activeLine}
              fill="none"
              stroke="#10B981"
              strokeWidth="2.2"
              strokeLinecap="round"
              initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.75, ease: 'easeOut' }}
            />
            <motion.path
              key={`c-${animKey}`}
              d={completedLine}
              fill="none"
              stroke="#A855F7"
              strokeWidth="2"
              strokeLinecap="round"
              initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.8, ease: 'easeOut' }}
            />

            {/* Data Point Nodes */}
            {chartData.map((_, i) => (
              <g key={`dots-${i}`}>
                <circle
                  cx={joinedPts[i].x}
                  cy={joinedPts[i].y}
                  r={hoverIdx === i ? 4 : 2.5}
                  fill="#0B1222"
                  stroke="#38BDF8"
                  strokeWidth="2"
                />
                <circle
                  cx={activePts[i].x}
                  cy={activePts[i].y}
                  r={hoverIdx === i ? 4 : 2.5}
                  fill="#0B1222"
                  stroke="#10B981"
                  strokeWidth="2"
                />
                <circle
                  cx={completedPts[i].x}
                  cy={completedPts[i].y}
                  r={hoverIdx === i ? 4 : 2.5}
                  fill="#0B1222"
                  stroke="#A855F7"
                  strokeWidth="2"
                />
              </g>
            ))}

            {/* Right-edge Latest Value Badges (sequentially spaced so identical values never overlap) */}
            {lastPoint && joinedPts.length > 0 && (() => {
              const rawBadges = [
                { val: lastPoint.joined, pt: joinedPts[joinedPts.length - 1], bg: '#0EA5E9' },
                { val: lastPoint.active, pt: activePts[activePts.length - 1], bg: '#10B981' },
                { val: lastPoint.completed, pt: completedPts[completedPts.length - 1], bg: '#9333EA' },
              ]
                .map((b, idx) => ({ ...b, idx, yPos: clamp(b.pt.y, padTop + 8, baselineY - 8) }))
                .sort((a, b) => a.yPos - b.yPos);

              for (let k = 1; k < rawBadges.length; k++) {
                if (rawBadges[k].yPos - rawBadges[k - 1].yPos < 18) {
                  rawBadges[k].yPos = rawBadges[k - 1].yPos + 18;
                }
              }
              // Pull back up cleanly if pushed past baseline
              for (let k = rawBadges.length - 1; k >= 0; k--) {
                const maxAllowed = baselineY - 4 - (rawBadges.length - 1 - k) * 18;
                if (rawBadges[k].yPos > maxAllowed) {
                  rawBadges[k].yPos = Math.max(padTop + 8, maxAllowed);
                }
              }

              return (
                <g>
                  {rawBadges.map((badge) => (
                    <g key={badge.idx} transform={`translate(${badge.pt.x + 8}, ${badge.yPos})`}>
                      <rect x="0" y="-8" width="26" height="15" rx="4" fill={badge.bg} fillOpacity="0.92" />
                      <text
                        x="13"
                        y="2.5"
                        textAnchor="middle"
                        className="fill-white text-[9px] font-bold font-mono"
                      >
                        {badge.val}
                      </text>
                    </g>
                  ))}
                </g>
              );
            })()}

            {/* Hover Vertical Guide Line */}
            {hoverIdx !== null && joinedPts[hoverIdx] && (
              <line
                x1={joinedPts[hoverIdx].x}
                y1={padTop}
                x2={joinedPts[hoverIdx].x}
                y2={baselineY}
                stroke="rgba(148,163,184,0.35)"
                strokeDasharray="3 3"
              />
            )}

            {/* X-Axis Timestamps */}
            {chartData.map((d, i) => (
              <text
                key={`${d.time}-${i}`}
                x={getX(i)}
                y={height - 5}
                textAnchor="middle"
                className="fill-slate-400 text-[9.5px] font-mono"
              >
                {d.time}
              </text>
            ))}

            {/* Invisible Interactive Hit Columns */}
            {chartData.map((_, i) => {
              const colWidth = innerWidth / Math.max(1, chartData.length - 1);
              return (
                <rect
                  key={`hit-${i}`}
                  x={getX(i) - colWidth / 2}
                  y={padTop}
                  width={colWidth}
                  height={innerHeight + 12}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(i)}
                />
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
