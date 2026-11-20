"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Compass,
  Search,
  Filter,
  Calendar,
  Clock,
  BookOpen,
  CheckCircle2,
  Lock,
  ArrowRight,
  GraduationCap,
  Sparkles,
  Layers,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Loader2,
  Trophy,
} from "lucide-react";
import {
  Roadmap,
  RoadmapEnrollment,
  RoadmapClientService,
} from "@/lib/services/roadmap.service";
import RoadmapDetailModal from "./RoadmapDetailModal";

export default function AspirantRoadmapsClient() {
  const [roadmaps, setRoadmaps] = useState<Roadmap[]>([]);
  const [myEnrollments, setMyEnrollments] = useState<RoadmapEnrollment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Tabs: 'browse' vs 'my_roadmaps'
  const [viewTab, setViewTab] = useState<"browse" | "my_roadmaps">("browse");

  // Filters
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [selectedExamId, setSelectedExamId] = useState<string>("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>("all");
  const [selectedAccessType, setSelectedAccessType] = useState<string>("all");
  const [selectedSort, setSelectedSort] = useState<string>("recent");

  // Pagination
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Modal
  const [selectedRoadmapId, setSelectedRoadmapId] = useState<string | null>(null);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch published roadmaps
  const fetchRoadmaps = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params: Record<string, string> = {
        page: String(page),
        limit: "12",
        sort: selectedSort,
      };

      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (selectedExamId !== "all") params.exam_id = selectedExamId;
      if (selectedDifficulty !== "all") params.difficulty = selectedDifficulty;
      if (selectedAccessType !== "all") params.access_type = selectedAccessType;

      const data = await RoadmapClientService.listRoadmaps(params);
      setRoadmaps(data.items || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotalCount(data.pagination?.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load examination roadmaps.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, selectedExamId, selectedDifficulty, selectedAccessType, selectedSort, page]);

  // Fetch user's enrollments
  const fetchMyEnrollments = useCallback(async () => {
    try {
      const data = await RoadmapClientService.getMyEnrollments();
      setMyEnrollments(data.items || []);
    } catch (err) {
      // Ignored for unauthenticated or first load
    }
  }, []);

  useEffect(() => {
    fetchRoadmaps();
    fetchMyEnrollments();
  }, [fetchRoadmaps, fetchMyEnrollments]);

  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setSelectedExamId("all");
    setSelectedDifficulty("all");
    setSelectedAccessType("all");
    setSelectedSort("recent");
    setPage(1);
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    selectedExamId !== "all" ||
    selectedDifficulty !== "all" ||
    selectedAccessType !== "all" ||
    selectedSort !== "recent";

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Academic Hero Banner */}
      <div className="relative overflow-hidden p-6 sm:p-8 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 rounded-3xl text-white shadow-xl">
        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-white/10 backdrop-blur-md rounded-full text-blue-200 text-xs font-semibold">
            <Compass className="w-3.5 h-3.5 text-blue-400" />
            Competitive Exam Trajectories & Guided Study Plans
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Target Exam Preparation Roadmaps
          </h1>

          <p className="text-xs sm:text-sm text-blue-100/80 leading-relaxed max-w-2xl">
            Structured study roadmaps divided into foundational phases, weekly milestones, and actionable tasks. Follow a proven sequence with attached verified Smart Library materials.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-5 text-xs text-blue-200/90 font-medium">
            <div className="flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-blue-400" />
              <span>
                <strong className="text-white font-bold">{totalCount}</strong> Roadmaps Available
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-emerald-400" />
              <span>
                <strong className="text-white font-bold">{myEnrollments.length}</strong> Enrolled Roadmaps
              </span>
            </div>
          </div>
        </div>

        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none translate-x-8 translate-y-8">
          <Trophy className="w-72 h-72 text-white" />
        </div>
      </div>

      {/* 2. Primary Tabs: Browse vs My Enrolled Roadmaps */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1 text-xs font-semibold">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewTab("browse")}
            className={`px-4 py-2.5 rounded-xl transition flex items-center gap-2 ${
              viewTab === "browse"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Browse Roadmaps ({totalCount})
          </button>

          <button
            onClick={() => setViewTab("my_roadmaps")}
            className={`px-4 py-2.5 rounded-xl transition flex items-center gap-2 ${
              viewTab === "my_roadmaps"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            My Active Roadmaps ({myEnrollments.length})
          </button>
        </div>
      </div>

      {/* 3. Browse View Content */}
      {viewTab === "browse" && (
        <div className="space-y-6">
          {/* Search & Filters Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search roadmaps by exam, subject, or keywords..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs"
                >
                  ×
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Difficulty */}
              <select
                value={selectedDifficulty}
                onChange={(e) => {
                  setSelectedDifficulty(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 dark:text-slate-300"
              >
                <option value="all">All Difficulties</option>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
                <option value="comprehensive">Comprehensive</option>
              </select>

              {/* Access Type */}
              <select
                value={selectedAccessType}
                onChange={(e) => {
                  setSelectedAccessType(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 dark:text-slate-300"
              >
                <option value="all">Access: All</option>
                <option value="free">Free Roadmaps Only</option>
                <option value="subscription_protected">Premium Roadmaps</option>
              </select>

              {/* Sort */}
              <select
                value={selectedSort}
                onChange={(e) => {
                  setSelectedSort(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 dark:text-slate-300"
              >
                <option value="recent">Recently Added</option>
                <option value="popular">Most Enrolled</option>
                <option value="duration">Shortest Duration</option>
                <option value="title">Title (A-Z)</option>
              </select>

              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="Reset Filters"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Roadmaps Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl animate-pulse space-y-4 shadow-sm"
                >
                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                  <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-4/5" />
                  <div className="h-14 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="p-8 text-center text-red-600 text-xs bg-red-50 dark:bg-red-950/20 rounded-2xl border border-red-200 dark:border-red-900/50 space-y-2">
              <p className="font-semibold">{error}</p>
              <button
                onClick={() => fetchRoadmaps()}
                className="px-4 py-1.5 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-700 transition"
              >
                Retry
              </button>
            </div>
          ) : roadmaps.length === 0 ? (
            <div className="p-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl text-center space-y-4 shadow-sm">
              <Compass className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No Preparation Roadmaps Found
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                No published study trajectories match your active filters. Try broadening your keywords or resetting filters.
              </p>
              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition shadow-sm"
                >
                  Reset All Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {roadmaps.map((rm) => (
                <div
                  key={rm.id}
                  onClick={() => setSelectedRoadmapId(rm.id)}
                  className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm flex flex-col justify-between hover:border-blue-500/50 transition cursor-pointer group hover:shadow-md"
                >
                  <div className="space-y-3">
                    {/* Top Badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
                        {rm.exam_name || "Competitive Exam"}
                      </span>

                      {rm.access_type === "subscription_protected" ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600">
                          <Lock className="w-2.5 h-2.5" /> Premium
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Free
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-2 group-hover:text-blue-600 transition">
                      {rm.title}
                    </h3>

                    {/* Description */}
                    {rm.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {rm.description}
                      </p>
                    )}

                    {/* Metrics Strip */}
                    <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-blue-500" />
                        {rm.target_duration_weeks} Weeks
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-purple-500" />
                        ~{rm.estimated_total_hours}h
                      </span>
                      <span>•</span>
                      <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                        {rm.difficulty_level}
                      </span>
                    </div>

                    {/* Phases & Tasks Counts */}
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl text-xs flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span>{rm.phase_count || 0} Phases</span>
                      <span>•</span>
                      <span>{rm.milestone_count || 0} Milestones</span>
                      <span>•</span>
                      <span className="font-semibold text-blue-600 dark:text-blue-400">
                        {rm.task_count || 0} Actionable Tasks
                      </span>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 font-medium">
                      {rm.enrollment_count || 0} Candidates Enrolled
                    </span>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRoadmapId(rm.id);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm ${
                        rm.is_enrolled
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                          : "bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white"
                      }`}
                    >
                      {rm.is_enrolled ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Continue
                        </>
                      ) : (
                        <>
                          Explore & Enroll <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="pt-4 flex items-center justify-between text-xs text-slate-500 border-t border-slate-200 dark:border-slate-800">
              <div>
                Showing Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} items)
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="p-2 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 font-semibold text-slate-700 dark:text-slate-300">
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="p-2 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. My Enrolled Roadmaps View Content */}
      {viewTab === "my_roadmaps" && (
        <div className="space-y-6">
          {myEnrollments.length === 0 ? (
            <div className="p-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl text-center space-y-4 shadow-sm">
              <GraduationCap className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No Active Roadmaps Yet
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                You haven&apos;t enrolled in any exam preparation roadmaps yet. Browse published roadmaps and enroll to start your structured study trajectory.
              </p>
              <button
                onClick={() => setViewTab("browse")}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition shadow-sm"
              >
                Browse Roadmaps
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {myEnrollments.map((en) => (
                <div
                  key={en.enrollment_id}
                  onClick={() => setSelectedRoadmapId(en.roadmap_id)}
                  className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm flex flex-col justify-between hover:border-blue-500/50 transition cursor-pointer group hover:shadow-md"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
                        {en.exam_name || "Competitive Exam"}
                      </span>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${
                          en.enrollment_status === "completed"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {en.enrollment_status}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-2 group-hover:text-blue-600 transition">
                      {en.title}
                    </h3>

                    {/* Progress Bar */}
                    <div className="space-y-1.5 pt-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span>Progress</span>
                        <span>{en.progress_percentage}%</span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                          style={{ width: `${en.progress_percentage}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-slate-400 text-right">
                        {en.completed_tasks} of {en.total_tasks} Tasks Completed
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-400 text-[11px]">
                      Goal: ~{en.daily_study_goal_minutes} mins/day
                    </span>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRoadmapId(en.roadmap_id);
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition shadow-sm flex items-center gap-1"
                    >
                      Continue <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Interactive Roadmap Detail Modal */}
      <RoadmapDetailModal
        roadmapId={selectedRoadmapId}
        isOpen={Boolean(selectedRoadmapId)}
        onClose={() => setSelectedRoadmapId(null)}
        onEnrollmentChanged={() => {
          fetchRoadmaps();
          fetchMyEnrollments();
        }}
      />
    </div>
  );
}
