"use client";

import React, { useState, useEffect } from "react";
import {
  Compass,
  ArrowRight,
  CheckCircle2,
  Calendar,
  Clock,
  Sparkles,
  BookOpen,
  Eye,
  Loader2,
} from "lucide-react";
import { RoadmapClientService, RoadmapDetails } from "@/lib/services/roadmap.service";
import ResourcePreviewModal from "@/components/shared/library/ResourcePreviewModal";

export default function DashboardRoadmapWidget() {
  const [activeRoadmap, setActiveRoadmap] = useState<RoadmapDetails | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [previewResource, setPreviewResource] = useState<any | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadWidget() {
      try {
        setLoading(true);
        const data = await RoadmapClientService.getDashboardWidget();
        if (isMounted && data?.roadmap) {
          setActiveRoadmap(data.roadmap);
        }
      } catch (err) {
        // Fallback for unauthenticated or no enrollments
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadWidget();
    return () => {
      isMounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl animate-pulse space-y-3 shadow-sm">
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
        <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
        <div className="h-8 bg-slate-100 dark:bg-slate-800/40 rounded-xl" />
      </div>
    );
  }

  if (!activeRoadmap) {
    return (
      <div className="p-5 bg-gradient-to-r from-blue-50/80 to-indigo-50/60 dark:from-slate-900 dark:to-indigo-950/20 border border-blue-100 dark:border-blue-900/40 rounded-3xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-blue-600 text-white shadow-md">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Target Exam Preparation Roadmaps
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Follow structured trajectories with weekly milestones and attached Smart Library materials.
            </p>
          </div>
        </div>

        <a
          href="/aspirant/roadmaps"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition shadow-sm whitespace-nowrap self-start sm:self-auto"
        >
          Explore Roadmaps <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400">
          <Compass className="w-4 h-4" />
          <span>Active Preparation Roadmap</span>
        </div>

        <a
          href="/aspirant/roadmaps"
          className="text-xs text-slate-500 hover:text-blue-600 font-semibold flex items-center gap-1 transition"
        >
          View Roadmap <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Roadmap Title & Progress */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {activeRoadmap.exam_name && (
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-600">
                {activeRoadmap.exam_name}
              </span>
            )}
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500">
              {activeRoadmap.target_duration_weeks} Weeks
            </span>
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {activeRoadmap.title}
          </h2>
        </div>

        {/* Progress Circle / Bar */}
        <div className="sm:text-right space-y-1">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
            {activeRoadmap.progress_percentage}% Completed
          </div>
          <div className="w-36 bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${activeRoadmap.progress_percentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Next Task Highlight */}
      {activeRoadmap.next_task && (
        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 font-bold">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                Up Next:
              </span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {activeRoadmap.next_task.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeRoadmap.next_task.resource && activeRoadmap.next_task.resource.is_available && (
              <button
                onClick={() => setPreviewResource(activeRoadmap?.next_task?.resource)}
                className="px-3 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-blue-600 transition flex items-center gap-1 shadow-sm"
              >
                <Eye className="w-3 h-3" /> Study Material
              </button>
            )}

            <a
              href="/aspirant/roadmaps"
              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition shadow-sm"
            >
              Continue
            </a>
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      <ResourcePreviewModal
        resource={previewResource}
        isOpen={Boolean(previewResource)}
        onClose={() => setPreviewResource(null)}
        billingHref="/aspirant/billing"
      />
    </div>
  );
}
