"use client";

import React from "react";
import { Library, BookOpen } from "lucide-react";

export default function UserLibraryClient({ role = "Student" }: { role?: string }) {
  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 rounded-xl">
            <Library className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Academic Resource Library
            </h1>
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-0.5">
              {role} Resources
            </p>
          </div>
        </div>
      </div>

      {/* Blank Section Wrapper */}
      <div className="min-h-[400px] border-2 border-dashed border-slate-200 dark:border-slate-800/80 rounded-2xl flex flex-col items-center justify-center p-8 text-center bg-slate-50/30 dark:bg-slate-900/10 backdrop-blur-sm transition-all duration-300">
        <div className="flex flex-col items-center max-w-sm space-y-4">
          <div className="p-4 bg-slate-100/50 dark:bg-slate-800/50 rounded-full text-slate-400 dark:text-slate-500">
            <BookOpen className="w-8 h-8" />
          </div>
          <div>
            <p className="text-slate-700 dark:text-slate-300 font-semibold text-base">Library Section</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-[280px] mx-auto leading-relaxed">
              This space is empty and ready for resource integration.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
