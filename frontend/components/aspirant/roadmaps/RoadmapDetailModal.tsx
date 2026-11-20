"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Compass,
  Calendar,
  Clock,
  BookOpen,
  CheckCircle2,
  Circle,
  Lock,
  ChevronDown,
  ChevronRight,
  FileText,
  Eye,
  Download,
  AlertCircle,
  Loader2,
  GraduationCap,
  Sparkles,
  ArrowRight,
  Check,
  ShieldCheck,
} from "lucide-react";
import {
  RoadmapClientService,
  RoadmapDetails,
  RoadmapTask,
  RoadmapPhase,
  RoadmapMilestone,
} from "@/lib/services/roadmap.service";
import ResourcePreviewModal from "@/components/shared/library/ResourcePreviewModal";

interface RoadmapDetailModalProps {
  roadmapId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onEnrollmentChanged?: () => void;
}

export default function RoadmapDetailModal({
  roadmapId,
  isOpen,
  onClose,
  onEnrollmentChanged,
}: RoadmapDetailModalProps) {
  const [details, setDetails] = useState<RoadmapDetails | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState<boolean>(false);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [previewResource, setPreviewResource] = useState<any | null>(null);
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen && roadmapId) {
      setLoading(true);
      setError(null);
      RoadmapClientService.getRoadmapDetails(roadmapId)
        .then((data) => {
          setDetails(data.roadmap);
          // Expand first phase by default
          if (data.roadmap.phases && data.roadmap.phases.length > 0) {
            setExpandedPhases({ [data.roadmap.phases[0].id]: true });
          }
        })
        .catch((err) => setError(err.message || "Failed to load roadmap details."))
        .finally(() => setLoading(false));
    } else {
      setDetails(null);
      setError(null);
    }
  }, [isOpen, roadmapId]);

  if (!isOpen || !roadmapId) return null;

  const togglePhase = (phaseId: string) => {
    setExpandedPhases((prev) => ({ ...prev, [phaseId]: !prev[phaseId] }));
  };

  const handleEnroll = async () => {
    if (!details) return;
    try {
      setEnrolling(true);
      await RoadmapClientService.enroll(details.id);
      // Refresh details to update enrollment state
      const refreshed = await RoadmapClientService.getRoadmapDetails(details.id);
      setDetails(refreshed.roadmap);
      if (onEnrollmentChanged) onEnrollmentChanged();
    } catch (err: any) {
      alert(err.message || "Enrollment failed. Please check your subscription status.");
    } finally {
      setEnrolling(false);
    }
  };

  const handleToggleTask = async (task: RoadmapTask) => {
    if (!details || !details.is_enrolled) return;
    try {
      setUpdatingTaskId(task.id);
      const newStatus = task.is_completed ? "in_progress" : "completed";
      await RoadmapClientService.updateTaskProgress(task.id, newStatus);
      // Refresh details
      const refreshed = await RoadmapClientService.getRoadmapDetails(details.id);
      setDetails(refreshed.roadmap);
      if (onEnrollmentChanged) onEnrollmentChanged();
    } catch (err: any) {
      alert(err.message || "Failed to update task progress.");
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Exam Preparation Roadmap
              </h2>
              <p className="text-xs text-slate-500">
                Structured Study Plan & Milestones
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <p className="text-xs text-slate-500">Loading structured roadmap trajectory...</p>
            </div>
          ) : error ? (
            <div className="p-8 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Failed to Load Roadmap</h4>
              <p className="text-xs text-slate-500">{error}</p>
            </div>
          ) : details ? (
            <>
              {/* Roadmap Header Summary */}
              <div className="space-y-3 bg-gradient-to-r from-blue-50/60 via-indigo-50/40 to-transparent dark:from-blue-950/20 dark:via-indigo-950/10 p-5 rounded-2xl border border-blue-100 dark:border-blue-900/30">
                <div className="flex flex-wrap items-center gap-2">
                  {details.exam_name && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide bg-blue-600 text-white shadow-sm">
                      {details.exam_name}
                    </span>
                  )}

                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {details.difficulty_level}
                  </span>

                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> {details.target_duration_weeks} Weeks
                  </span>

                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> ~{details.estimated_total_hours} Hours Total
                  </span>

                  {details.access_type === "subscription_protected" ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20">
                      <Lock className="w-2.5 h-2.5" /> Premium Roadmap
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                      <CheckCircle2 className="w-2.5 h-2.5" /> Free Access
                    </span>
                  )}
                </div>

                <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {details.title}
                </h1>

                {details.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                    {details.description}
                  </p>
                )}

                {/* Progress / Enrollment Strip */}
                <div className="pt-3 border-t border-blue-100 dark:border-blue-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {details.is_enrolled ? (
                    <div className="space-y-1.5 flex-1 max-w-md">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Preparation Progress: {details.progress_percentage}%
                        </span>
                        <span>
                          {details.completed_tasks} / {details.total_tasks} Tasks
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                          style={{ width: `${details.progress_percentage}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Sparkles className="w-4 h-4 text-blue-500" />
                      <span>Enroll in this guided roadmap to track study progress and check off milestones.</span>
                    </div>
                  )}

                  {!details.is_enrolled && (
                    <button
                      onClick={handleEnroll}
                      disabled={enrolling}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition shadow-sm disabled:opacity-50 whitespace-nowrap"
                    >
                      {enrolling ? <Loader2 className="w-4 h-4 animate-spin" /> : <GraduationCap className="w-4 h-4" />}
                      Enroll in Roadmap
                    </button>
                  )}
                </div>
              </div>

              {/* Next Recommended Task Callout (if enrolled) */}
              {details.is_enrolled && details.next_task && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2 rounded-xl bg-emerald-600 text-white font-bold">
                      <ArrowRight className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400">
                        Next Recommended Study Task
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {details.next_task.title}
                      </div>
                    </div>
                  </div>

                  {details.next_task.resource && details.next_task.resource.is_available && (
                    <button
                      onClick={() => setPreviewResource(details.next_task?.resource)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-xs transition whitespace-nowrap shadow-sm"
                    >
                      Open Attached Material
                    </button>
                  )}
                </div>
              )}

              {/* Structured Phases Accordion */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Preparation Phases & Milestones
                </h3>

                {details.phases.map((phase, pIdx) => {
                  const isExpanded = Boolean(expandedPhases[phase.id]);

                  return (
                    <div
                      key={phase.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm bg-white dark:bg-slate-900"
                    >
                      {/* Phase Header Accordion Toggle */}
                      <button
                        onClick={() => togglePhase(phase.id)}
                        className="w-full p-4 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 font-bold text-xs flex items-center justify-center">
                            {pIdx + 1}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <span>{phase.title}</span>
                              <span className="text-[10px] font-normal text-slate-400">
                                (Weeks {phase.target_week_start}–{phase.target_week_end})
                              </span>
                            </div>
                            {phase.description && (
                              <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                                {phase.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs text-slate-400 font-medium">
                            {phase.completed_tasks}/{phase.total_tasks} tasks
                          </span>
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {/* Phase Content (Milestones & Tasks) */}
                      {isExpanded && (
                        <div className="p-4 space-y-5 bg-white dark:bg-slate-900">
                          {phase.milestones.map((milestone) => (
                            <div key={milestone.id} className="space-y-2.5">
                              {/* Milestone Header */}
                              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                                <span className="flex items-center gap-1.5">
                                  <GraduationCap className="w-3.5 h-3.5 text-blue-600" />
                                  {milestone.title}
                                </span>
                                <span className="text-[10px] text-slate-400 font-normal">
                                  {milestone.completed_tasks}/{milestone.total_tasks} complete
                                </span>
                              </div>

                              {/* Tasks List */}
                              <div className="space-y-2 pl-2">
                                {milestone.tasks.map((task) => {
                                  const isUpdating = updatingTaskId === task.id;

                                  return (
                                    <div
                                      key={task.id}
                                      className={`p-3 rounded-xl border text-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                        task.is_completed
                                          ? "bg-emerald-50/40 dark:bg-emerald-950/10 border-emerald-200/60 dark:border-emerald-900/30"
                                          : "bg-slate-50/50 dark:bg-slate-800/30 border-slate-200/60 dark:border-slate-800 hover:border-blue-400"
                                      }`}
                                    >
                                      {/* Task Title & Details */}
                                      <div className="flex items-start gap-2.5 flex-1">
                                        {details.is_enrolled ? (
                                          <button
                                            onClick={() => handleToggleTask(task)}
                                            disabled={isUpdating}
                                            className={`p-1 rounded-lg transition mt-0.5 ${
                                              task.is_completed
                                                ? "text-emerald-600 bg-emerald-100 dark:bg-emerald-950/50"
                                                : "text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                                            }`}
                                            title={task.is_completed ? "Completed" : "Mark Complete"}
                                          >
                                            {isUpdating ? (
                                              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                                            ) : task.is_completed ? (
                                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                            ) : (
                                              <Circle className="w-4 h-4" />
                                            )}
                                          </button>
                                        ) : (
                                          <Circle className="w-4 h-4 text-slate-300 mt-0.5" />
                                        )}

                                        <div>
                                          <div
                                            className={`font-semibold ${
                                              task.is_completed
                                                ? "line-through text-slate-400 dark:text-slate-500"
                                                : "text-slate-900 dark:text-white"
                                            }`}
                                          >
                                            {task.title}
                                          </div>
                                          {task.description && (
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                              {task.description}
                                            </p>
                                          )}
                                          <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400 font-medium">
                                            <span className="capitalize">{task.task_type.replace(/_/g, " ")}</span>
                                            <span>•</span>
                                            <span>~{task.estimated_minutes} mins</span>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Attached Smart Library Resource */}
                                      {task.resource && (
                                        <div className="flex items-center gap-2 sm:self-center">
                                          {task.resource.is_available ? (
                                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm text-[11px]">
                                              <FileText className="w-3.5 h-3.5 text-blue-600" />
                                              <span className="max-w-[120px] sm:max-w-[150px] truncate font-medium text-slate-700 dark:text-slate-300">
                                                {task.resource.title}
                                              </span>
                                              <button
                                                onClick={() => setPreviewResource(task.resource)}
                                                className="ml-1 p-1 text-blue-600 hover:text-blue-800 dark:text-blue-400 rounded hover:bg-blue-50 dark:hover:bg-blue-950/50"
                                                title="Preview Document"
                                              >
                                                <Eye className="w-3 h-3" />
                                              </button>
                                            </div>
                                          ) : (
                                            <span className="text-[10px] text-slate-400 italic">
                                              (Resource unavailable)
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between text-xs text-slate-500">
          <div>
            Roadmap ID: <span className="font-mono text-[10px]">{roadmapId}</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl transition"
          >
            Close
          </button>
        </div>
      </div>

      {/* Embedded Document Preview Modal for Attached Resources */}
      <ResourcePreviewModal
        resource={previewResource}
        isOpen={Boolean(previewResource)}
        onClose={() => setPreviewResource(null)}
        billingHref="/aspirant/billing"
      />
    </div>
  );
}
