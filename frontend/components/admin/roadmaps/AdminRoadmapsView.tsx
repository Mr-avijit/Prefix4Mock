"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Compass,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Lock,
  Calendar,
  Clock,
  Trash2,
  Edit,
  Eye,
  Layers,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Loader2,
  FileText,
  X,
  GraduationCap,
} from "lucide-react";
import {
  Roadmap,
  RoadmapDetails,
  AdminRoadmapAnalytics,
  RoadmapClientService,
} from "@/lib/services/roadmap.service";
import { LibraryClientService } from "@/lib/services/library.service";
import AdminRoadmapStructureModal from "./AdminRoadmapStructureModal";

export default function AdminRoadmapsView() {
  const [roadmaps, setRoadmaps] = useState<Roadmap[]>([]);
  const [analytics, setAnalytics] = useState<AdminRoadmapAnalytics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState<string>("");
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [structureRoadmapId, setStructureRoadmapId] = useState<string | null>(null);
  const [creating, setCreating] = useState<boolean>(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // New Roadmap Form State
  const [newTitle, setNewTitle] = useState<string>("");
  const [newDesc, setNewDesc] = useState<string>("");
  const [newExamId, setNewExamId] = useState<string>("");
  const [newDuration, setNewDuration] = useState<number>(12);
  const [newHours, setNewHours] = useState<number>(120);
  const [newDifficulty, setNewDifficulty] = useState<string>("intermediate");
  const [newAccessType, setNewAccessType] = useState<string>("free");

  // Available Exams for dropdown
  const [availableExams, setAvailableExams] = useState<Array<{ id: string; name: string }>>([]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [listData, analyticsData, summaryData] = await Promise.all([
        RoadmapClientService.adminListRoadmaps({
          search,
          difficulty: selectedDifficulty,
          status: selectedStatus,
          page,
          limit: 20,
        }),
        RoadmapClientService.adminGetAnalytics().catch(() => null),
        LibraryClientService.getAspirantSummary().catch(() => null),
      ]);

      setRoadmaps(listData.items || []);
      setTotalPages(listData.pagination?.totalPages || 1);
      if (analyticsData) setAnalytics(analyticsData);
      if (summaryData?.exams) {
        setAvailableExams(summaryData.exams);
        if (summaryData.exams.length > 0 && !newExamId) {
          setNewExamId(summaryData.exams[0].id);
        }
      }
    } catch (err: any) {
      setError(err.message || "Failed to load administrative roadmap data.");
    } finally {
      setLoading(false);
    }
  }, [search, selectedDifficulty, selectedStatus, page, newExamId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreateRoadmap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newExamId) {
      alert("Please enter title and select an examination.");
      return;
    }

    try {
      setCreating(true);
      await RoadmapClientService.adminCreateRoadmap({
        title: newTitle.trim(),
        description: newDesc.trim(),
        exam_id: newExamId,
        target_duration_weeks: Number(newDuration),
        estimated_total_hours: Number(newHours),
        difficulty_level: newDifficulty as any,
        access_type: newAccessType as any,
        status: "published",
      });

      setIsCreateModalOpen(false);
      setNewTitle("");
      setNewDesc("");
      fetchData();
    } catch (err: any) {
      alert(err.message || "Failed to create roadmap.");
    } finally {
      setCreating(false);
    }
  };

  const handleTogglePublish = async (rm: Roadmap) => {
    try {
      setActionLoadingId(rm.id);
      const isCurrentlyPublished = rm.status === "published";
      await RoadmapClientService.adminSetPublishStatus(rm.id, !isCurrentlyPublished);
      fetchData();
    } catch (err: any) {
      alert(err.message || "Failed to update publish state.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleArchiveRoadmap = async (rm: Roadmap) => {
    if (!confirm(`Archive "${rm.title}"? It will be retired from discovery while keeping candidate study progress intact.`)) return;
    try {
      setActionLoadingId(rm.id);
      await RoadmapClientService.adminArchiveRoadmap(rm.id);
      fetchData();
    } catch (err: any) {
      alert(err.message || "Failed to archive roadmap.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUnarchiveRoadmap = async (rm: Roadmap) => {
    try {
      setActionLoadingId(rm.id);
      await RoadmapClientService.adminUnarchiveRoadmap(rm.id);
      fetchData();
    } catch (err: any) {
      alert(err.message || "Failed to restore roadmap.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteRoadmap = async (id: string) => {
    if (!confirm("Are you sure you want to permanently delete this preparation roadmap? Note: Roadmaps with active enrollments cannot be deleted.")) return;
    try {
      setActionLoadingId(id);
      await RoadmapClientService.adminDeleteRoadmap(id);
      fetchData();
    } catch (err: any) {
      alert(err.message || "Failed to delete roadmap.");
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Quick Analytics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-indigo-600" />
            Competitive Exam Roadmaps Management
          </h2>
          <p className="text-xs text-slate-500">
            Author and orchestrate guided study trajectories with phases, milestones, and attached Smart Library materials.
          </p>
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Create New Roadmap
        </button>
      </div>

      {/* Analytics Cards */}
      {analytics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
            <div className="text-xs text-slate-500 font-medium">Total Roadmaps</div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
              {analytics.total_roadmaps}
            </div>
            <div className="text-[11px] text-emerald-600 mt-0.5">
              {analytics.published_roadmaps} Live
            </div>
          </div>

          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
            <div className="text-xs text-slate-500 font-medium">Draft Roadmaps</div>
            <div className="text-xl font-extrabold text-amber-600 mt-1">
              {analytics.draft_roadmaps}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Under Construction</div>
          </div>

          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
            <div className="text-xs text-slate-500 font-medium">Total Enrollments</div>
            <div className="text-xl font-extrabold text-indigo-600 mt-1">
              {analytics.total_enrollments}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Aspirant Candidates</div>
          </div>

          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
            <div className="text-xs text-slate-500 font-medium">Completion Rate</div>
            <div className="text-xl font-extrabold text-emerald-600 mt-1">
              {analytics.completion_rate_percentage}%
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {analytics.completed_enrollments} Graduated
            </div>
          </div>
        </div>
      )}

      {/* 2. Roadmaps Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Filter roadmaps..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              <option value="all">All Statuses</option>
              <option value="published">Published</option>
              <option value="draft">Drafts</option>
              <option value="archived">Archived</option>
            </select>

            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              <option value="all">All Difficulties</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
              <option value="comprehensive">Comprehensive</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
            <p className="text-xs text-slate-400">Loading roadmaps...</p>
          </div>
        ) : error ? (
          <div className="p-6 text-center text-xs text-red-600">{error}</div>
        ) : roadmaps.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            No roadmaps match your criteria. Click &quot;Create New Roadmap&quot; to begin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-400">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 uppercase font-semibold text-[10px]">
                <tr>
                  <th className="px-5 py-3">Title & Exam</th>
                  <th className="px-5 py-3">Duration & Level</th>
                  <th className="px-5 py-3">Access</th>
                  <th className="px-5 py-3">Structure</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {roadmaps.map((rm) => (
                  <tr key={rm.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-4">
                      <div className="font-bold text-slate-900 dark:text-white">{rm.title}</div>
                      <div className="text-[11px] text-indigo-600 font-semibold mt-0.5">
                        {rm.exam_name || "Competitive Exam"}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div>{rm.target_duration_weeks} Weeks (~{rm.estimated_total_hours}h)</div>
                      <div className="capitalize text-slate-400 text-[11px]">{rm.difficulty_level}</div>
                    </td>

                    <td className="px-5 py-4">
                      {rm.access_type === "subscription_protected" ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600">
                          <Lock className="w-2.5 h-2.5" /> Premium
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Free
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <div>{rm.phase_count || 0} Phases • {rm.task_count || 0} Tasks</div>
                      <div className="text-[11px] text-slate-400">
                        {rm.enrollment_count || 0} Candidates
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${
                          rm.status === "published"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : rm.status === "archived"
                            ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        {rm.status}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setStructureRoadmapId(rm.id)}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 flex items-center gap-1 transition"
                          title="Open Structure & Resource Editor"
                        >
                          <Layers className="w-3 h-3" /> Structure
                        </button>

                        {rm.status !== "archived" && (
                          <button
                            onClick={() => handleTogglePublish(rm)}
                            disabled={actionLoadingId === rm.id}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                          >
                            {rm.status === "published" ? "Unpublish" : "Publish"}
                          </button>
                        )}

                        {rm.status === "archived" ? (
                          <button
                            onClick={() => handleUnarchiveRoadmap(rm)}
                            disabled={actionLoadingId === rm.id}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 hover:bg-blue-100 transition"
                            title="Restore Roadmap to Draft"
                          >
                            Restore
                          </button>
                        ) : (
                          <button
                            onClick={() => handleArchiveRoadmap(rm)}
                            disabled={actionLoadingId === rm.id}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            title="Archive Roadmap"
                          >
                            Archive
                          </button>
                        )}

                        <button
                          onClick={() => handleDeleteRoadmap(rm.id)}
                          disabled={actionLoadingId === rm.id}
                          className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition"
                          title="Delete Roadmap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Create Roadmap Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-indigo-600" /> Create Preparation Roadmap
              </h3>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRoadmap} className="space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Roadmap Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SSC CGL 2025 Comprehensive 90-Day Roadmap"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Target Competitive Examination *
                </label>
                <select
                  value={newExamId}
                  onChange={(e) => setNewExamId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                >
                  {availableExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Duration (Weeks)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={52}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Estimated Study Hours
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={newHours}
                    onChange={(e) => setNewHours(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Difficulty Level
                  </label>
                  <select
                    value={newDifficulty}
                    onChange={(e) => setNewDifficulty(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                    <option value="comprehensive">Comprehensive</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Access Type
                  </label>
                  <select
                    value={newAccessType}
                    onChange={(e) => setNewAccessType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    <option value="free">Free Access</option>
                    <option value="subscription_protected">Subscription Protected</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Outline what candidate will achieve and weekly preparation focus..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 border rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Save Roadmap"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Interactive Structure Editor Modal */}
      <AdminRoadmapStructureModal
        roadmapId={structureRoadmapId}
        isOpen={Boolean(structureRoadmapId)}
        onClose={() => setStructureRoadmapId(null)}
        onStructureSaved={fetchData}
      />
    </div>
  );
}
