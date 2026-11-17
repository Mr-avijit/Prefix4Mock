"use client";

import React from "react";
import { Skeleton } from "./DashboardSkeletons";

export default function ProfileSkeleton() {
  return (
    <div className="w-full space-y-6 pb-16 animate-fade-in" aria-busy="true">
      {/* ── 1. Hero Profile Banner Skeleton ── */}
      <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1329] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row items-center md:items-start justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
            {/* Avatar Skeleton */}
            <Skeleton className="w-20 h-20 rounded-2xl bg-slate-200 dark:bg-slate-800 shrink-0" />

            <div className="space-y-2">
              <Skeleton className="h-6 w-48 bg-slate-200 dark:bg-slate-800 mx-auto sm:mx-0" />
              <Skeleton className="h-4 w-64 bg-slate-200 dark:bg-slate-800/80 mx-auto sm:mx-0" />
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <Skeleton className="h-5 w-20 rounded-full bg-slate-200 dark:bg-slate-800/60" />
                <Skeleton className="h-5 w-24 rounded-full bg-slate-200 dark:bg-slate-800/60" />
                <Skeleton className="h-5 w-28 rounded-full bg-slate-200 dark:bg-slate-800/60" />
              </div>
            </div>
          </div>

          {/* Action Buttons Skeleton */}
          <div className="flex items-center gap-3 w-full sm:w-auto justify-center">
            <Skeleton className="h-10 w-32 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <Skeleton className="h-10 w-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      </div>

      {/* ── 2. Quick Stats Row Skeleton (6 cards) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1329] shadow-sm flex flex-col justify-between h-[95px]"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800/60" />
              <Skeleton className="h-5 w-10 bg-slate-200 dark:bg-slate-800" />
            </div>
            <div>
              <Skeleton className="h-3 w-16 bg-slate-200 dark:bg-slate-800/70" />
              <Skeleton className="h-2.5 w-20 bg-slate-200 dark:bg-slate-800/40 mt-1" />
            </div>
          </div>
        ))}
      </div>

      {/* ── 3. Two-Column Settings Grid Skeleton ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Sidebar Navigation Skeleton */}
        <div className="lg:col-span-4 space-y-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1329] p-3 shadow-sm space-y-1.5">
            <div className="px-3 py-1.5">
              <Skeleton className="h-3 w-20 bg-slate-200 dark:bg-slate-800/60" />
            </div>
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl">
                <Skeleton className="w-5 h-5 rounded-lg bg-slate-200 dark:bg-slate-800/60 shrink-0" />
                <Skeleton className="h-4 w-36 bg-slate-200 dark:bg-slate-800/50" />
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Tab Panel Content Skeleton */}
        <div className="lg:col-span-8">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1329] p-6 sm:p-8 shadow-sm space-y-6">
            {/* Section Header */}
            <div className="border-b border-slate-200 dark:border-slate-800 pb-4 space-y-1.5">
              <Skeleton className="h-6 w-44 bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-3.5 w-80 bg-slate-200 dark:bg-slate-800/60" />
            </div>

            {/* Form Fields Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-3 w-24 bg-slate-200 dark:bg-slate-800/60" />
                  <Skeleton className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800" />
                </div>
              ))}
            </div>

            {/* Extra details or text area */}
            <div className="space-y-1.5 pt-2">
              <Skeleton className="h-3 w-28 bg-slate-200 dark:bg-slate-800/60" />
              <Skeleton className="h-20 w-full rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800" />
            </div>

            {/* Save Button */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <Skeleton className="h-10 w-32 rounded-xl bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

