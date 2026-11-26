"use client";

import React, { useState } from "react";
import { TrendingUp, Users, GraduationCap, Calendar, BarChart2 } from "lucide-react";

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

  // SVG dimensions
  const svgW = 680;
  const svgH = 220;
  const padL = 40;
  const padR = 20;
  const padT = 20;
  const padB = 35;

  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  // Compute maximum metric value
  const maxVal = Math.max(
    10,
    ...growthData.map((d) => {
      if (metricFilter === "experts") return d.Experts;
      if (metricFilter === "aspirants") return d.Aspirants;
      return Math.max(d.Experts, d.Aspirants);
    })
  );

  // Calculate points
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

  const pathExpr =
    pointsExperts.length > 0
      ? `M ${pointsExperts[0].x} ${pointsExperts[0].y} ` +
        pointsExperts.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
      : "";

  const pathAsp =
    pointsAspirants.length > 0
      ? `M ${pointsAspirants[0].x} ${pointsAspirants[0].y} ` +
        pointsAspirants.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
      : "";

  const areaExpr =
    pointsExperts.length > 0
      ? `${pathExpr} L ${pointsExperts[pointsExperts.length - 1].x} ${padT + chartH} L ${pointsExperts[0].x} ${padT + chartH} Z`
      : "";

  const areaAsp =
    pointsAspirants.length > 0
      ? `${pathAsp} L ${pointsAspirants[pointsAspirants.length - 1].x} ${padT + chartH} L ${pointsAspirants[0].x} ${padT + chartH} Z`
      : "";

  // Summary rollups for period
  const totalExpertsInPeriod = growthData.reduce((acc, curr) => acc + curr.Experts, 0);
  const totalAspirantsInPeriod = growthData.reduce((acc, curr) => acc + curr.Aspirants, 0);
  const totalRegistrations = totalExpertsInPeriod + totalAspirantsInPeriod;
  const dailyAverage = growthData.length > 0 ? (totalRegistrations / growthData.length).toFixed(1) : "0";

  return (
    <div className="p-5 rounded-xl border border-border bg-card/90 dark:bg-card/60 shadow-xs flex flex-col justify-between h-[360px]">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">
              Platform Registration Velocity
            </h2>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {growthData.length} Days Sampled
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cohort onboarding rate across academic stakeholders
          </p>
        </div>

        {/* Metric Filter Tabs */}
        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-border text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setMetricFilter("all")}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                metricFilter === "all"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
              }`}
            >
              Combined
            </button>
            <button
              type="button"
              onClick={() => setMetricFilter("experts")}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                metricFilter === "experts"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
              Experts
            </button>
            <button
              type="button"
              onClick={() => setMetricFilter("aspirants")}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                metricFilter === "aspirants"
                  ? "bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              Aspirants
            </button>
          </div>
        </div>
      </div>

      {/* Metric summary pills */}
      <div className="grid grid-cols-3 gap-2 py-2">
        <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40 text-left">
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block truncate">
            Period Total
          </span>
          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
            {totalRegistrations} users
          </span>
        </div>
        <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40 text-left">
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block truncate">
            Daily Average
          </span>
          <span className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
            {dailyAverage} / day
          </span>
        </div>
        <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/40 text-left">
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block truncate">
            Ratio (Asp / Exp)
          </span>
          <span className="text-sm font-extrabold text-sky-600 dark:text-sky-400">
            {totalExpertsInPeriod > 0
              ? `${(totalAspirantsInPeriod / totalExpertsInPeriod).toFixed(1)} : 1`
              : `${totalAspirantsInPeriod} : 0`}
          </span>
        </div>
      </div>

      {/* SVG Chart Container */}
      <div className="flex-1 relative w-full min-h-0 pt-2">
        {growthData.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-xs text-slate-500">
            <BarChart2 className="w-8 h-8 text-slate-400 mb-1" />
            <span>No velocity telemetry available for this window.</span>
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
                  <stop offset="0%" stopColor="#6366F1" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#6366F1" stopOpacity="0.00" />
                </linearGradient>
                <linearGradient id="aspVelocityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284c7" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#0284c7" stopOpacity="0.00" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid lines */}
              {Array.from({ length: 5 }).map((_, idx) => {
                const y = padT + (idx / 4) * chartH;
                const val = Math.round(maxVal - (idx / 4) * maxVal);
                return (
                  <g key={idx} className="opacity-40">
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200/80 dark:text-slate-800/40"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      className="text-[9px] font-bold text-slate-400 dark:text-slate-500 text-right fill-slate-400 dark:fill-slate-500"
                      textAnchor="end"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Shading below lines */}
              {(metricFilter === "all" || metricFilter === "experts") && (
                <path d={areaExpr} fill="url(#expVelocityGrad)" />
              )}
              {(metricFilter === "all" || metricFilter === "aspirants") && (
                <path d={areaAsp} fill="url(#aspVelocityGrad)" />
              )}

              {/* Stroke Lines */}
              {(metricFilter === "all" || metricFilter === "experts") && (
                <path
                  d={pathExpr}
                  fill="none"
                  stroke="#6366F1"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {(metricFilter === "all" || metricFilter === "aspirants") && (
                <path
                  d={pathAsp}
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Crosshair on hover */}
              {hoveredIdx !== null && pointsExperts[hoveredIdx] && (
                <line
                  x1={pointsExperts[hoveredIdx].x}
                  y1={padT}
                  x2={pointsExperts[hoveredIdx].x}
                  y2={padT + chartH}
                  stroke="currentColor"
                  className="text-slate-300 dark:text-slate-700"
                  strokeWidth="1.5"
                  strokeDasharray="2 2"
                />
              )}

              {/* Data points & hover triggers */}
              {pointsExperts.map((p, idx) => (
                <g key={idx}>
                  {/* Invisible wide hover bar */}
                  <rect
                    x={p.x - 20}
                    y={padT}
                    width={40}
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
                      r={hoveredIdx === idx ? 5 : 3}
                      fill="#6366F1"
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
                      r={hoveredIdx === idx ? 5 : 3}
                      fill="#0284c7"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                      className="transition-all"
                    />
                  )}

                  {/* X Axis Label */}
                  <text
                    x={p.x}
                    y={padT + chartH + 16}
                    className="text-[10px] font-bold text-slate-500 dark:text-slate-400 fill-slate-500 dark:fill-slate-400"
                    textAnchor="middle"
                  >
                    {p.name}
                  </text>
                </g>
              ))}
            </svg>

            {/* Dynamic floating glass tooltip */}
            {hoveredIdx !== null && pointsExperts[hoveredIdx] && (
              <div
                className="absolute bg-slate-900/95 dark:bg-slate-950/95 border border-slate-700/80 p-2.5 rounded-lg text-[11px] text-white shadow-xl pointer-events-none backdrop-blur-md z-30 space-y-1"
                style={{
                  left: `${Math.min(
                    75,
                    Math.max(5, ((pointsExperts[hoveredIdx].x - padL) / chartW) * 85)
                  )}%`,
                  top: "15px",
                }}
              >
                <div className="font-bold border-b border-slate-800 pb-1 text-slate-400 flex items-center justify-between gap-4">
                  <span>Day: {pointsExperts[hoveredIdx].name}</span>
                  <span className="text-[10px] text-slate-300">
                    Total: {pointsExperts[hoveredIdx].value + pointsAspirants[hoveredIdx].value}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-indigo-300">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    Experts:
                  </span>
                  <span className="font-extrabold">{pointsExperts[hoveredIdx].value}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-sky-300">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-sky-500" />
                    Aspirants:
                  </span>
                  <span className="font-extrabold">{pointsAspirants[hoveredIdx].value}</span>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
