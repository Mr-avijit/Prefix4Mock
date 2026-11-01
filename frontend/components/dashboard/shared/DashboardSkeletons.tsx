"use client";

import React from "react";

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`bg-shimmer animate-shimmer rounded-md ${className}`}
      {...props}
    />
  );
}

export function CardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {/* Card 1: TOTAL USERS (Split) */}
      <div className="p-5 rounded-xl border border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-6 w-10" />
        </div>
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-2.5 w-10" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        </div>
      </div>

      {/* Card 2: TOTAL QUESTIONS (Single) */}
      <div className="p-5 rounded-xl border border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-3.5 w-10" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-16" />
        </div>
      </div>

      {/* Card 3: PENDING APPROVALS (Split) */}
      <div className="p-5 rounded-xl border border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-6 w-10" />
        </div>
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-2.5 w-10" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        </div>
      </div>

      {/* Card 4: ACTIVE EXAMS (Single) */}
      <div className="p-5 rounded-xl border border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-3.5 w-10" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-12" />
          <Skeleton className="h-2.5 w-28" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton() {
  return (
    <div className="border border-slate-200/80 dark:border-slate-800/60 rounded-2xl overflow-hidden bg-white dark:bg-slate-900/40">
      <div className="p-4 border-b border-slate-200/80 dark:border-slate-800/60 bg-slate-50/55 dark:bg-slate-900/20 flex items-center justify-between">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
      <div className="p-4 space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800/40 last:border-0">
            <div className="flex items-center space-x-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-6 w-12 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="p-6 border border-slate-200/80 dark:border-slate-800/60 rounded-2xl bg-white dark:bg-slate-900/40 space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-48" />
        </div>
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
      {/* Visual Chart Shimmer mock */}
      <div className="h-60 flex items-end justify-between gap-2 pt-4">
        {Array.from({ length: 12 }).map((_, i) => {
          // Variable heights to make it look like a real chart
          const heights = ["h-1/4", "h-2/5", "h-1/2", "h-3/5", "h-2/3", "h-4/5", "h-3/4", "h-1/2", "h-2/3", "h-3/5", "h-1/3", "h-3/4"];
          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
              <Skeleton className={`w-full ${heights[i]} rounded-t-lg bg-indigo-200/50 dark:bg-indigo-950/20`} />
              <Skeleton className="h-3 w-8" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ContentSkeleton() {
  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      {/* Stats row */}
      <CardSkeleton />
      {/* Main grids */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ChartSkeleton />
        </div>
        <div>
          <TableSkeleton />
        </div>
      </div>
    </div>
  );
}

export function FullPageSkeleton() {
  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Sidebar Layout placeholder */}
      <div className="hidden lg:flex w-64 flex-col border-r border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 p-5 space-y-6 shrink-0">
        <div className="flex items-center space-x-2">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-5 w-28" />
        </div>
        <div className="space-y-4 pt-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center space-x-3 py-1">
              <Skeleton className="h-5 w-5 rounded-md" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
      </div>

      {/* Header & Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Header bar placeholder */}
        <div className="h-16 border-b border-slate-200/80 dark:border-slate-800/60 bg-white/60 dark:bg-slate-900/20 backdrop-blur-md px-6 flex items-center justify-between">
          <Skeleton className="h-5 w-32" />
          <div className="flex items-center space-x-4">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="flex items-center space-x-2">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="hidden sm:block space-y-1">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-2 w-10" />
              </div>
            </div>
          </div>
        </div>

        {/* Content area placeholder */}
        <main className="flex-1 p-6 md:p-8 w-full">
          <ContentSkeleton />
        </main>
      </div>
    </div>
  );
}
