"use client";

import React, { useState } from "react";
import { BarChart2, TrendingUp } from "lucide-react";

interface GrowthPoint {
  name: string;
  Experts: number;
  Aspirants: number;
}

interface AdminPlatformVelocityChartProps {
  growthData: GrowthPoint[];
  dateRange: "7d" | "30d" | "90d";
  onDateRangeChange: (range: "7d" | "30d" | "90d") => void;
}

export default function AdminPlatformVelocityChart({
  growthData,
  dateRange,
  onDateRangeChange,
}: AdminPlatformVelocityChartProps) {
  const [metricFilter, setMetricFilter] = useState<"all" | "experts" | "aspirants">("all");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // SVG coordinate dimensions
  const svgW = 720;
  const svgH = 240;
  const padL = 36;
  const padR = 24;
  const padT = 20;
  const padB = 36;

  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  // Maximum metric value for scaling
  const maxVal = Math.max(
    5,
    ...growthData.map((d) => {
      if (metricFilter === "experts") return d.Experts;
      if (metricFilter === "aspirants") return d.Aspirants;
      return Math.max(d.Experts, d.Aspirants);
    })
  );

  // Compute coordinate points
  const pointsExperts = growthData.map((d, i) => {
    const x = padL + (i / Math.max(1, growthData.length - 1)) * chartW;
    const y = padT + chartH - (d.Experts / maxVal) * chartH;
    return { x, y, value: d.Experts, name: d.name };
  });

  const pointsAspirants = growthData.map((d, i) => {
    const x = padL + (i / Math.max(1, growthData.length - 1)) * chartW;
    const y = padT + chartH - (d.Aspirants / maxVal) * chartH;
    return { x, y, value: d.Aspirants, name: d.name };
  });

  const pathExperts =
    pointsExperts.length > 0
      ? `M ${pointsExperts[0].x} ${pointsExperts[0].y} ` +
        pointsExperts.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
      : "";

  const pathAspirants =
    pointsAspirants.length > 0
      ? `M ${pointsAspirants[0].x} ${pointsAspirants[0].y} ` +
        pointsAspirants.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
      : "";

  const areaExperts =
    pointsExperts.length > 0
      ? `${pathExperts} L ${pointsExperts[pointsExperts.length - 1].x} ${padT + chartH} L ${pointsExperts[0].x} ${padT + chartH} Z`
      : "";

  const areaAspirants =
    pointsAspirants.length > 0
      ? `${pathAspirants} L ${pointsAspirants[pointsAspirants.length - 1].x} ${padT + chartH} L ${pointsAspirants[0].x} ${padT + chartH} Z`
      : "";

  // Summary rollups for period
  const totalExpertsInPeriod = growthData.reduce((acc, curr) => acc + curr.Experts, 0);
  const totalAspirantsInPeriod = growthData.reduce((acc, curr) => acc + curr.Aspirants, 0);
  const totalRegistrations = totalExpertsInPeriod + totalAspirantsInPeriod;
  const dailyAverage =
    growthData.length > 0 ? (totalRegistrations / growthData.length).toFixed(1) : "0";

  // Dynamic step for X-axis labels to avoid crowding on 30d and 90d
  const labelInterval = growthData.length > 35 ? 7 : growthData.length > 14 ? 3 : 1;

  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] shadow-xs flex flex-col justify-between min-h-[380px]">
      {/* Header and Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Registration Velocity
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-[#10192e] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              {growthData.length} Days
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cohort onboarding rate across educators and aspirants
          </p>
        </div>

        {/* Series Filter Tabs */}
        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setMetricFilter("all")}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                metricFilter === "all"
                  ? "bg-white dark:bg-[#0d1527] text-blue-600 dark:text-blue-400 font-semibold shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Combined
            </button>
            <button
              type="button"
              onClick={() => setMetricFilter("experts")}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                metricFilter === "experts"
                  ? "bg-white dark:bg-[#0d1527] text-blue-600 dark:text-blue-400 font-semibold shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
              Experts
            </button>
            <button
              type="button"
              onClick={() => setMetricFilter("aspirants")}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                metricFilter === "aspirants"
                  ? "bg-white dark:bg-[#0d1527] text-slate-900 dark:text-slate-100 font-semibold shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
              Aspirants
            </button>
          </div>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-3 gap-3 py-3">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/80 dark:border-slate-800/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Period Total
          </span>
          <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {totalRegistrations} users
          </span>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/80 dark:border-slate-800/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Daily Average
          </span>
          <span className="text-base sm:text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            {dailyAverage} / day
          </span>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200/80 dark:border-slate-800/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Ratio (Asp : Exp)
          </span>
          <span className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-200 tabular-nums">
            {totalExpertsInPeriod > 0
              ? `${(totalAspirantsInPeriod / totalExpertsInPeriod).toFixed(1)} : 1`
              : `${totalAspirantsInPeriod} : 0`}
          </span>
        </div>
      </div>

      {/* SVG Precision Chart Area */}
      <div className="flex-1 relative w-full min-h-[200px] pt-2">
        {growthData.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-xs text-slate-500">
            <BarChart2 className="w-8 h-8 text-slate-400 mb-1" />
            <span>No velocity telemetry available for this window</span>
          </div>
        ) : (
          <>
            <svg
              className="w-full h-full overflow-visible"
              viewBox={`0 0 ${svgW} ${svgH}`}
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="expVelocityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.00" />
                </linearGradient>
                <linearGradient id="aspVelocityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#64748b" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#64748b" stopOpacity="0.00" />
                </linearGradient>
              </defs>

              {/* Muted Horizontal Grid Lines with mono labels */}
              {Array.from({ length: 5 }).map((_, idx) => {
                const y = padT + (idx / 4) * chartH;
                const val = Math.round(maxVal - (idx / 4) * maxVal);
                return (
                  <g key={idx}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      className="font-mono text-[10px] text-slate-400 dark:text-slate-500 text-right fill-slate-400 dark:fill-slate-500"
                      textAnchor="end"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Area Fills */}
              {(metricFilter === "all" || metricFilter === "experts") && (
                <path d={areaExperts} fill="url(#expVelocityGrad)" />
              )}
              {(metricFilter === "all" || metricFilter === "aspirants") && (
                <path d={areaAspirants} fill="url(#aspVelocityGrad)" />
              )}

              {/* Stroke Lines */}
              {(metricFilter === "all" || metricFilter === "aspirants") && (
                <path
                  d={pathAspirants}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {(metricFilter === "all" || metricFilter === "experts") && (
                <path
                  d={pathExperts}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Vertical Crosshair Line */}
              {hoveredIdx !== null && pointsExperts[hoveredIdx] && (
                <line
                  x1={pointsExperts[hoveredIdx].x}
                  y1={padT}
                  x2={pointsExperts[hoveredIdx].x}
                  y2={padT + chartH}
                  stroke="currentColor"
                  className="text-slate-300 dark:text-slate-700"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
              )}

              {/* Data points and hover zones */}
              {pointsExperts.map((p, idx) => {
                const showLabel = idx % labelInterval === 0 || idx === pointsExperts.length - 1;
                return (
                  <g key={idx}>
                    {/* Hover hitbox */}
                    <rect
                      x={p.x - 15}
                      y={padT}
                      width={30}
                      height={chartH + padB}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />

                    {/* Experts dot */}
                    {(metricFilter === "all" || metricFilter === "experts") && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={hoveredIdx === idx ? 4.5 : 2.5}
                        fill="#2563eb"
                        stroke="#ffffff"
                        strokeWidth="1.5"
                        className="transition-all"
                      />
                    )}

                    {/* Aspirants dot */}
                    {(metricFilter === "all" || metricFilter === "aspirants") && (
                      <circle
                        cx={pointsAspirants[idx].x}
                        cy={pointsAspirants[idx].y}
                        r={hoveredIdx === idx ? 4.5 : 2.5}
                        fill="#64748b"
                        stroke="#ffffff"
                        strokeWidth="1.5"
                        className="transition-all"
                      />
                    )}

                    {/* X-Axis Day Label */}
                    {showLabel && (
                      <text
                        x={p.x}
                        y={padT + chartH + 18}
                        className="font-mono text-[10px] text-slate-500 dark:text-slate-400 fill-slate-500 dark:fill-slate-400"
                        textAnchor="middle"
                      >
                        {p.name}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Interactive Tooltip Card */}
            {hoveredIdx !== null && pointsExperts[hoveredIdx] && (
              <div
                className="absolute bg-slate-900 dark:bg-slate-950 border border-slate-700/80 p-3 rounded-lg text-xs text-white shadow-lg pointer-events-none z-30 space-y-1.5"
                style={{
                  left: `${Math.min(
                    70,
                    Math.max(6, ((pointsExperts[hoveredIdx].x - padL) / chartW) * 85)
                  )}%`,
                  top: "10px",
                }}
              >
                <div className="font-semibold border-b border-slate-800 pb-1 text-slate-300 flex items-center justify-between gap-4">
                  <span>Day: {pointsExperts[hoveredIdx].name}</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Total: {pointsExperts[hoveredIdx].value + pointsAspirants[hoveredIdx].value}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-blue-300">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    Experts:
                  </span>
                  <span className="font-mono font-bold">{pointsExperts[hoveredIdx].value}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    Aspirants:
                  </span>
                  <span className="font-mono font-bold">{pointsAspirants[hoveredIdx].value}</span>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
