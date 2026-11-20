"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Compass,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Layers,
  GraduationCap,
  BookOpen,
  FileText,
  Clock,
  CheckCircle2,
  Save,
  Loader2,
  AlertCircle,
  Eye,
  Sparkles,
} from "lucide-react";
import {
  RoadmapClientService,
  RoadmapDetails,
  RoadmapPhase,
  RoadmapMilestone,
  RoadmapTask,
} from "@/lib/services/roadmap.service";
import { LibraryClientService, LibraryResource } from "@/lib/services/library.service";
import RoadmapDetailModal from "@/components/aspirant/roadmaps/RoadmapDetailModal";

interface AdminRoadmapStructureModalProps {
  roadmapId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onStructureSaved?: () => void;
}

export default function AdminRoadmapStructureModal({
  roadmapId,
  isOpen,
  onClose,
  onStructureSaved,
}: AdminRoadmapStructureModalProps) {
  const [details, setDetails] = useState<RoadmapDetails | null>(null);
  const [phases, setPhases] = useState<any[]>([]);
  const [availableResources, setAvailableResources] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({});
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && roadmapId) {
      setLoading(true);
      setError(null);
      setSuccessMsg(null);

      Promise.all([
        RoadmapClientService.getRoadmapDetails(roadmapId),
        LibraryClientService.getAdminCatalog({ limit: 100 }),
      ])
        .then(([rmData, resData]) => {
          setDetails(rmData.roadmap);
          const initialPhases = (rmData.roadmap.phases || []).map((p: any) => ({
            ...p,
            milestones: (p.milestones || []).map((m: any) => ({
              ...m,
              tasks: (m.tasks || []).map((t: any) => ({
                id: t.id,
                title: t.title,
                description: t.description || "",
                task_type: t.task_type || "read_resource",
                estimated_minutes: t.estimated_minutes || 45,
                order_index: t.order_index,
                is_mandatory: t.is_mandatory !== false,
                resource_id: t.resource?.id || (t as any).resource_id || "",
              })),
            })),
          }));
          setPhases(initialPhases);

          // Expand all phases initially
          const exp: Record<string, boolean> = {};
          initialPhases.forEach((p: any, idx: number) => {
            exp[p.id || `phase-${idx}`] = true;
          });
          setExpandedPhases(exp);

          setAvailableResources((resData as any)?.items || []);
        })
        .catch((err) => setError(err.message || "Failed to load roadmap structure."))
        .finally(() => setLoading(false));
    } else {
      setDetails(null);
      setPhases([]);
      setError(null);
    }
  }, [isOpen, roadmapId]);

  if (!isOpen || !roadmapId) return null;

  const togglePhase = (key: string) => {
    setExpandedPhases((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Phase Operations
  const handleAddPhase = () => {
    const nextOrder = phases.length + 1;
    const startWeek = phases.length > 0 ? (phases[phases.length - 1].target_week_end || 0) + 1 : 1;
    const endWeek = startWeek + 3;

    const newPhase = {
      id: undefined,
      title: `Phase ${nextOrder}: Focus Area`,
      description: "",
      order_index: nextOrder,
      target_week_start: startWeek,
      target_week_end: endWeek,
      milestones: [
        {
          id: undefined,
          title: `Milestone 1: Foundation Concepts`,
          description: "",
          order_index: 1,
          tasks: [
            {
              id: undefined,
              title: "Read Key Theory & Formula Notes",
              description: "Complete reading and note-making for fundamentals.",
              task_type: "read_resource",
              estimated_minutes: 45,
              order_index: 1,
              is_mandatory: true,
              resource_id: "",
            },
          ],
        },
      ],
    };

    setPhases([...phases, newPhase]);
    setExpandedPhases((prev) => ({ ...prev, [`phase-${phases.length}`]: true }));
  };

  const handleRemovePhase = (phaseIdx: number) => {
    if (!confirm("Remove this preparation phase and all contained milestones and tasks?")) return;
    const updated = phases.filter((_, idx) => idx !== phaseIdx);
    setPhases(updated);
  };

  const handleUpdatePhase = (phaseIdx: number, field: string, value: any) => {
    const updated = [...phases];
    updated[phaseIdx] = { ...updated[phaseIdx], [field]: value };
    setPhases(updated);
  };

  // Milestone Operations
  const handleAddMilestone = (phaseIdx: number) => {
    const phase = phases[phaseIdx];
    const nextOrder = (phase.milestones || []).length + 1;
    const newMilestone = {
      id: undefined,
      title: `Milestone ${nextOrder}: Practice & PYQ Analysis`,
      description: "",
      order_index: nextOrder,
      tasks: [],
    };

    const updated = [...phases];
    updated[phaseIdx] = {
      ...phase,
      milestones: [...(phase.milestones || []), newMilestone],
    };
    setPhases(updated);
  };

  const handleRemoveMilestone = (phaseIdx: number, mIdx: number) => {
    const updated = [...phases];
    const phase = updated[phaseIdx];
    phase.milestones = phase.milestones.filter((_: any, idx: number) => idx !== mIdx);
    setPhases(updated);
  };

  const handleUpdateMilestone = (phaseIdx: number, mIdx: number, field: string, value: any) => {
    const updated = [...phases];
    updated[phaseIdx].milestones[mIdx] = {
      ...updated[phaseIdx].milestones[mIdx],
      [field]: value,
    };
    setPhases(updated);
  };

  // Task Operations
  const handleAddTask = (phaseIdx: number, mIdx: number) => {
    const milestone = phases[phaseIdx].milestones[mIdx];
    const nextOrder = (milestone.tasks || []).length + 1;
    const newTask = {
      id: undefined,
      title: "Solve Targeted PYQ Question Set",
      description: "Review detailed solutions for past 5-year exam trends.",
      task_type: "analyze_pyq",
      estimated_minutes: 60,
      order_index: nextOrder,
      is_mandatory: true,
      resource_id: "",
    };

    const updated = [...phases];
    updated[phaseIdx].milestones[mIdx].tasks = [...(milestone.tasks || []), newTask];
    setPhases(updated);
  };

  const handleRemoveTask = (phaseIdx: number, mIdx: number, tIdx: number) => {
    const updated = [...phases];
    updated[phaseIdx].milestones[mIdx].tasks = updated[phaseIdx].milestones[mIdx].tasks.filter(
      (_: any, idx: number) => idx !== tIdx
    );
    setPhases(updated);
  };

  const handleUpdateTask = (
    phaseIdx: number,
    mIdx: number,
    tIdx: number,
    field: string,
    value: any
  ) => {
    const updated = [...phases];
    updated[phaseIdx].milestones[mIdx].tasks[tIdx] = {
      ...updated[phaseIdx].milestones[mIdx].tasks[tIdx],
      [field]: value,
    };
    setPhases(updated);
  };

  // Save Structure
  const handleSaveStructure = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccessMsg(null);

      // Validation
      if (phases.length === 0) {
        alert("Please create at least one preparation phase before saving.");
        return;
      }

      for (let pIdx = 0; pIdx < phases.length; pIdx++) {
        const p = phases[pIdx];
        if (!p.title.trim()) {
          alert(`Phase ${pIdx + 1} requires a title.`);
          return;
        }
        for (let mIdx = 0; mIdx < (p.milestones || []).length; mIdx++) {
          const m = p.milestones[mIdx];
          if (!m.title.trim()) {
            alert(`Milestone ${mIdx + 1} in Phase ${pIdx + 1} requires a title.`);
            return;
          }
          for (let tIdx = 0; tIdx < (m.tasks || []).length; tIdx++) {
            const t = m.tasks[tIdx];
            if (!t.title.trim()) {
              alert(`Task ${tIdx + 1} in ${m.title} requires a title.`);
              return;
            }
          }
        }
      }

      const res = await RoadmapClientService.adminSaveStructure(roadmapId, phases);
      setDetails(res.roadmap);
      setSuccessMsg("Roadmap structure and attached resources saved successfully!");
      if (onStructureSaved) onStructureSaved();
    } catch (err: any) {
      setError(err.message || "Failed to save roadmap structure.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden max-h-[94vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Roadmap Curriculum & Structure Builder
              </h2>
              <p className="text-xs text-slate-500">
                {details?.title || "Configure Phases, Milestones & Smart Library Resource Attachments"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPreviewOpen(true)}
              disabled={loading || phases.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-40"
              title="Preview how aspirants will see this roadmap"
            >
              <Eye className="w-3.5 h-3.5 text-blue-600" /> Preview Candidate View
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
              <p className="text-xs text-slate-400">Loading structured hierarchy...</p>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-4 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl flex items-center gap-3 text-red-700 dark:text-red-400">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <div>
                    <div className="font-bold">Structure Error</div>
                    <div>{error}</div>
                  </div>
                </div>
              )}

              {successMsg && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                  <div className="font-bold">{successMsg}</div>
                </div>
              )}

              {/* Phases List */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Compass className="w-4 h-4 text-indigo-600" />
                    Preparation Phases ({phases.length})
                  </div>

                  <button
                    onClick={handleAddPhase}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 font-bold rounded-xl transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add New Phase
                  </button>
                </div>

                {phases.length === 0 ? (
                  <div className="p-12 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 space-y-3">
                    <Layers className="w-8 h-8 mx-auto text-slate-300" />
                    <div>No preparation phases defined yet.</div>
                    <button
                      onClick={handleAddPhase}
                      className="px-4 py-2 bg-indigo-600 text-white font-bold rounded-xl shadow-sm"
                    >
                      Create First Phase
                    </button>
                  </div>
                ) : (
                  phases.map((phase, pIdx) => {
                    const phaseKey = phase.id || `phase-${pIdx}`;
                    const isExpanded = Boolean(expandedPhases[phaseKey]);

                    return (
                      <div
                        key={phaseKey}
                        className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/30 dark:bg-slate-900/50 overflow-hidden shadow-sm"
                      >
                        {/* Phase Header */}
                        <div className="p-4 bg-slate-100/70 dark:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 flex-1">
                            <button
                              onClick={() => togglePhase(phaseKey)}
                              className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-500"
                            >
                              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                            </button>

                            <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-xs flex-shrink-0">
                              {pIdx + 1}
                            </span>

                            <input
                              type="text"
                              value={phase.title}
                              onChange={(e) => handleUpdatePhase(pIdx, "title", e.target.value)}
                              placeholder="Phase Title (e.g. Foundation & Concept Building)"
                              className="font-bold text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl flex-1 max-w-sm"
                            />

                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                              <span>Weeks</span>
                              <input
                                type="number"
                                min={1}
                                max={52}
                                value={phase.target_week_start || 1}
                                onChange={(e) =>
                                  handleUpdatePhase(pIdx, "target_week_start", Number(e.target.value))
                                }
                                className="w-12 px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-center"
                              />
                              <span>to</span>
                              <input
                                type="number"
                                min={1}
                                max={52}
                                value={phase.target_week_end || 4}
                                onChange={(e) =>
                                  handleUpdatePhase(pIdx, "target_week_end", Number(e.target.value))
                                }
                                className="w-12 px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-center"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-end sm:self-auto">
                            <button
                              onClick={() => handleAddMilestone(pIdx)}
                              className="px-2.5 py-1 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-semibold rounded-lg hover:bg-blue-100 flex items-center gap-1"
                              title="Add Milestone"
                            >
                              <Plus className="w-3 h-3" /> Milestone
                            </button>

                            <button
                              onClick={() => handleRemovePhase(pIdx)}
                              className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition"
                              title="Remove Phase"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Phase Milestones & Tasks */}
                        {isExpanded && (
                          <div className="p-4 space-y-4">
                            {/* Phase Description */}
                            <input
                              type="text"
                              value={phase.description || ""}
                              onChange={(e) => handleUpdatePhase(pIdx, "description", e.target.value)}
                              placeholder="Phase summary & study advice (optional)"
                              className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300"
                            />

                            {/* Milestones */}
                            {(phase.milestones || []).map((milestone: any, mIdx: number) => (
                              <div
                                key={milestone.id || `m-${mIdx}`}
                                className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2 flex-1">
                                    <GraduationCap className="w-4 h-4 text-blue-600 flex-shrink-0" />
                                    <input
                                      type="text"
                                      value={milestone.title}
                                      onChange={(e) =>
                                        handleUpdateMilestone(pIdx, mIdx, "title", e.target.value)
                                      }
                                      placeholder="Milestone Title (e.g. Master Quantitative Arithmetic)"
                                      className="font-semibold text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl flex-1 max-w-md"
                                    />
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <button
                                      onClick={() => handleAddTask(pIdx, mIdx)}
                                      className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-semibold rounded-lg hover:bg-emerald-100 flex items-center gap-1"
                                      title="Add Actionable Task"
                                    >
                                      <Plus className="w-3 h-3" /> Task
                                    </button>

                                    <button
                                      onClick={() => handleRemoveMilestone(pIdx, mIdx)}
                                      className="p-1 text-slate-400 hover:text-red-500 rounded"
                                      title="Remove Milestone"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* Tasks Inside Milestone */}
                                <div className="space-y-2 pl-3 border-l-2 border-indigo-100 dark:border-indigo-900/40">
                                  {(milestone.tasks || []).map((task: any, tIdx: number) => (
                                    <div
                                      key={task.id || `t-${tIdx}`}
                                      className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 rounded-xl space-y-2"
                                    >
                                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <input
                                          type="text"
                                          value={task.title}
                                          onChange={(e) =>
                                            handleUpdateTask(pIdx, mIdx, tIdx, "title", e.target.value)
                                          }
                                          placeholder="Task Title (e.g. Solve Percentages & Ratio PYQs)"
                                          className="font-medium text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg flex-1"
                                        />

                                        <div className="flex items-center gap-2">
                                          {/* Task Type */}
                                          <select
                                            value={task.task_type}
                                            onChange={(e) =>
                                              handleUpdateTask(pIdx, mIdx, tIdx, "task_type", e.target.value)
                                            }
                                            className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px]"
                                          >
                                            <option value="read_resource">Read Resource</option>
                                            <option value="practice_questions">Practice Questions</option>
                                            <option value="revision">Revision</option>
                                            <option value="take_mock">Take Mock</option>
                                            <option value="analyze_pyq">Analyze PYQ</option>
                                          </select>

                                          {/* Estimated Minutes */}
                                          <div className="flex items-center gap-1 text-[11px] text-slate-400">
                                            <Clock className="w-3 h-3" />
                                            <input
                                              type="number"
                                              min={5}
                                              max={300}
                                              value={task.estimated_minutes}
                                              onChange={(e) =>
                                                handleUpdateTask(
                                                  pIdx,
                                                  mIdx,
                                                  tIdx,
                                                  "estimated_minutes",
                                                  Number(e.target.value)
                                                )
                                              }
                                              className="w-12 px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded text-center text-xs"
                                            />
                                            <span>m</span>
                                          </div>

                                          <button
                                            onClick={() => handleRemoveTask(pIdx, mIdx, tIdx)}
                                            className="p-1 text-slate-400 hover:text-red-500 rounded"
                                            title="Delete Task"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </div>

                                      {/* Task Description & Attached Resource Picker */}
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
                                        <input
                                          type="text"
                                          value={task.description || ""}
                                          onChange={(e) =>
                                            handleUpdateTask(pIdx, mIdx, tIdx, "description", e.target.value)
                                          }
                                          placeholder="Task instructions or notes (optional)"
                                          className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-600 dark:text-slate-300"
                                        />

                                        {/* Smart Library Resource Attachment */}
                                        <div className="flex items-center gap-1.5">
                                          <FileText className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                                          <select
                                            value={task.resource_id || ""}
                                            onChange={(e) =>
                                              handleUpdateTask(
                                                pIdx,
                                                mIdx,
                                                tIdx,
                                                "resource_id",
                                                e.target.value || null
                                              )
                                            }
                                            className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px]"
                                          >
                                            <option value="">No Resource Attached</option>
                                            {availableResources.map((res) => (
                                              <option key={res.id} value={res.id}>
                                                [{res.resource_type?.toUpperCase() || "DOC"}] {res.title}{" "}
                                                ({res.access_type === "subscription_protected" ? "Premium" : "Free"})
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between">
          <div className="text-xs text-slate-400">
            Total Phases: <strong className="text-slate-700 dark:text-slate-300">{phases.length}</strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 border rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
            >
              Cancel
            </button>

            <button
              onClick={handleSaveStructure}
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm disabled:opacity-50 transition"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Roadmap Structure
            </button>
          </div>
        </div>
      </div>

      {/* Candidate View Preview Modal */}
      <RoadmapDetailModal
        roadmapId={roadmapId}
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
