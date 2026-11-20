"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Briefcase,
  Building2,
  MapPin,
  Calendar,
  Clock,
  Users,
  IndianRupee,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Bookmark,
  Download,
  Search,
  X,
  Filter,
  ChevronRight,
  ChevronLeft,
  FileText,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  Award,
  GraduationCap,
  Layers,
  ArrowUpDown,
} from "lucide-react";
import {
  CandidateOpportunityItem,
  CandidateJobFilters,
  CandidateJobHubResponse,
  OpportunityType,
  JobSector,
  JobFunctionalType,
  OpportunityDeadlineStatus,
} from "@/types/announcements";
import {
  getCandidateOpportunities,
  toggleAnnouncementBookmark,
  getAttachmentAccessUrl,
} from "@/lib/actions/announcements";
import toast from "react-hot-toast";

interface CandidateJobHubClientProps {
  role: "student" | "aspirant";
}

export default function CandidateJobHubClient({ role }: CandidateJobHubClientProps) {
  // Filter and pagination state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedType, setSelectedType] = useState<OpportunityType | "all">("all");
  const [selectedSector, setSelectedSector] = useState<JobSector | "all">("all");
  const [selectedFunctionalType, setSelectedFunctionalType] = useState<JobFunctionalType | "all">("all");
  const [locationFilter, setLocationFilter] = useState("");
  const [isVerifiedOnly, setIsVerifiedOnly] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<OpportunityDeadlineStatus | "all">("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"newest" | "deadline_asc" | "deadline_desc" | "verified_first">("newest");
  const [currentPage, setCurrentPage] = useState(1);

  // Data & loading state
  const [hubData, setHubData] = useState<CandidateJobHubResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOpportunity, setSelectedOpportunity] = useState<CandidateOpportunityItem | null>(null);
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<string | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Load opportunities
  const loadOpportunities = useCallback(async () => {
    setIsLoading(true);
    try {
      const filters: CandidateJobFilters = {
        search: debouncedSearch.trim() || undefined,
        opportunity_type: selectedType !== "all" ? selectedType : undefined,
        job_sector: selectedSector !== "all" ? selectedSector : undefined,
        job_type: selectedFunctionalType !== "all" ? selectedFunctionalType : undefined,
        location: locationFilter.trim() || undefined,
        is_verified: isVerifiedOnly ? true : undefined,
        status: selectedStatus !== "all" ? selectedStatus : undefined,
        saved_only: savedOnly ? true : undefined,
        sort_by: sortBy,
        page: currentPage,
        limit: 12,
      };

      const result = await getCandidateOpportunities(filters);
      setHubData(result);
    } catch (err: any) {
      toast.error(err.message || "Failed to load opportunities.");
    } finally {
      setIsLoading(false);
    }
  }, [
    debouncedSearch,
    selectedType,
    selectedSector,
    selectedFunctionalType,
    locationFilter,
    isVerifiedOnly,
    selectedStatus,
    savedOnly,
    sortBy,
    currentPage,
  ]);

  useEffect(() => {
    loadOpportunities();
  }, [loadOpportunities]);

  // Keyboard Escape listener for Detail Modal
  useEffect(() => {
    if (!selectedOpportunity) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedOpportunity(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedOpportunity]);

  // Bookmark Toggle
  const handleToggleBookmark = async (e: React.MouseEvent, item: CandidateOpportunityItem) => {
    e.stopPropagation();
    const nextState = !item.is_bookmarked;

    // Optimistic UI update
    setHubData((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        opportunities: prev.opportunities.map((o) =>
          o.id === item.id ? { ...o, is_bookmarked: nextState } : o
        ),
        summary: {
          ...prev.summary,
          total_saved: nextState ? prev.summary.total_saved + 1 : Math.max(0, prev.summary.total_saved - 1),
        },
      };
    });

    if (selectedOpportunity && selectedOpportunity.id === item.id) {
      setSelectedOpportunity((prev) => (prev ? { ...prev, is_bookmarked: nextState } : null));
    }

    try {
      await toggleAnnouncementBookmark(item.id);
      toast.success(nextState ? "Saved to your bookmarks" : "Removed from bookmarks");
      if (savedOnly && !nextState) {
        setHubData((prev) => (prev ? { ...prev, opportunities: prev.opportunities.filter((o) => o.id !== item.id) } : null));
      }
    } catch {
      // Revert optimistic update
      setHubData((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          opportunities: prev.opportunities.map((o) =>
            o.id === item.id ? { ...o, is_bookmarked: !nextState } : o
          ),
        };
      });
      toast.error("Failed to update bookmark.");
    }
  };

  // Secure Cloudflare R2 Download Handler
  const handleDownloadAttachment = async (attachment: { id?: string; file_path: string; file_name: string }) => {
    if (!attachment.id) {
      if (attachment.file_path.startsWith("http")) {
        window.open(attachment.file_path, "_blank", "noopener,noreferrer");
      } else {
        toast.error("Attachment unavailable.");
      }
      return;
    }

    setDownloadingAttachmentId(attachment.id);
    try {
      const res = await getAttachmentAccessUrl(attachment.id, true);
      if (res?.accessUrl) {
        window.open(res.accessUrl, "_blank", "noopener,noreferrer");
      } else {
        toast.error("Could not obtain secure download URL.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to download document.");
    } finally {
      setDownloadingAttachmentId(null);
    }
  };

  // Clear all filters
  const handleClearFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setSelectedType("all");
    setSelectedSector("all");
    setSelectedFunctionalType("all");
    setLocationFilter("");
    setIsVerifiedOnly(false);
    setSelectedStatus("all");
    setSavedOnly(false);
    setSortBy("newest");
    setCurrentPage(1);
  };

  const hasActiveFilters = useMemo(() => {
    return (
      debouncedSearch !== "" ||
      selectedType !== "all" ||
      selectedSector !== "all" ||
      selectedFunctionalType !== "all" ||
      locationFilter !== "" ||
      isVerifiedOnly ||
      selectedStatus !== "all" ||
      savedOnly ||
      sortBy !== "newest"
    );
  }, [
    debouncedSearch,
    selectedType,
    selectedSector,
    selectedFunctionalType,
    locationFilter,
    isVerifiedOnly,
    selectedStatus,
    savedOnly,
    sortBy,
  ]);

  // Helper for opportunity type badges with semantic colors and icons
  const renderOpportunityTypeBadge = (type: string) => {
    switch (type) {
      case "internship":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
            <GraduationCap className="w-3 h-3 text-purple-500" />
            <span>Internship</span>
          </span>
        );
      case "apprenticeship":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
            <Award className="w-3 h-3 text-amber-500" />
            <span>Apprenticeship</span>
          </span>
        );
      case "career_guidance":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">
            <Sparkles className="w-3 h-3 text-cyan-500" />
            <span>Career Guidance</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
            <Briefcase className="w-3 h-3 text-indigo-500" />
            <span>Job</span>
          </span>
        );
    }
  };

  // Helper for deadline countdown badge
  const renderDeadlineBadge = (item: CandidateOpportunityItem) => {
    if (item.computed_status === "expired") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Application Closed</span>
        </span>
      );
    }

    if (item.computed_status === "closing_soon") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 motion-safe:animate-pulse">
          <Clock className="w-3.5 h-3.5" />
          <span>Closing in {item.days_remaining} {item.days_remaining === 1 ? "day" : "days"}</span>
        </span>
      );
    }

    if (item.computed_status === "upcoming") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
          <Calendar className="w-3.5 h-3.5" />
          <span>Upcoming</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
        <Clock className="w-3.5 h-3.5" />
        <span>{item.days_remaining} days left</span>
      </span>
    );
  };

  return (
    <div className="w-full space-y-6 pb-12">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-900 via-indigo-800 to-slate-900 p-5 sm:p-7 text-white shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-semibold tracking-wide uppercase">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Career & Recruitment Portal</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Opportunities & Job Hub
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100/90 leading-relaxed">
              Explore verified government & private recruitment notifications, internships, and apprenticeships.
              Filter by sector, eligibility, and deadline with direct official application links.
            </p>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-center">
              <p className="text-xl sm:text-2xl font-black text-white">
                {hubData?.summary.total_active ?? "--"}
              </p>
              <p className="text-[10px] font-semibold text-indigo-200 uppercase tracking-wider">Active</p>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-center">
              <p className="text-xl sm:text-2xl font-black text-amber-400">
                {hubData?.summary.total_closing_soon ?? "--"}
              </p>
              <p className="text-[10px] font-semibold text-indigo-200 uppercase tracking-wider">Closing Soon</p>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-center">
              <p className="text-xl sm:text-2xl font-black text-emerald-400">
                {hubData?.summary.total_verified ?? "--"}
              </p>
              <p className="text-[10px] font-semibold text-indigo-200 uppercase tracking-wider">Verified</p>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-center">
              <p className="text-xl sm:text-2xl font-black text-indigo-200">
                {hubData?.summary.total_saved ?? "--"}
              </p>
              <p className="text-[10px] font-semibold text-indigo-200 uppercase tracking-wider">Saved</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search, Filter & Control Toolbar */}
      <div className="space-y-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs">
        {/* Search Input & Sort Selector */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by job title, organization, qualification, or keywords..."
              aria-label="Search opportunities by title, organization, or keywords"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-9 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Location input filter */}
          <div className="relative w-full md:w-56">
            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Filter location (e.g. Delhi, All India)..."
              aria-label="Filter opportunities by location"
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-8 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            />
            {locationFilter && (
              <button
                type="button"
                onClick={() => setLocationFilter("")}
                aria-label="Clear location filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Sorting Dropdown */}
          <div className="flex items-center gap-2">
            <div className="relative w-full md:w-48">
              <select
                value={sortBy}
                aria-label="Sort opportunities"
                onChange={(e) => {
                  setSortBy(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="w-full py-2.5 px-3 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="deadline_asc">Sort: Deadline (Soonest)</option>
                <option value="deadline_desc">Sort: Deadline (Latest)</option>
                <option value="verified_first">Sort: Verified First</option>
              </select>
            </div>
          </div>
        </div>

        {/* Opportunity Type Pills */}
        <div
          role="group"
          aria-label="Opportunity filters"
          className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800"
        >
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 mr-1">Type:</span>
          {(
            [
              { id: "all", label: "All Types" },
              { id: "job", label: "Jobs" },
              { id: "internship", label: "Internships" },
              { id: "apprenticeship", label: "Apprenticeships" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={selectedType === t.id}
              onClick={() => {
                setSelectedType(t.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                selectedType === t.id
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}

          {/* Sector Selector */}
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 ml-2 mr-1">Sector:</span>
          {(
            [
              { id: "all", label: "All Sectors" },
              { id: "government", label: "Government" },
              { id: "private", label: "Private" },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={selectedSector === s.id}
              onClick={() => {
                setSelectedSector(s.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                selectedSector === s.id
                  ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              {s.label}
            </button>
          ))}

          {/* Status / Saved Toggles */}
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {/* Verified Only Toggle */}
            <button
              type="button"
              aria-pressed={isVerifiedOnly}
              onClick={() => {
                setIsVerifiedOnly(!isVerifiedOnly);
                setCurrentPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                isVerifiedOnly
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
              }`}
            >
              <ShieldCheck className={`w-3.5 h-3.5 ${isVerifiedOnly ? "text-emerald-500" : ""}`} />
              <span>Verified Only</span>
            </button>

            {/* Saved Only Toggle */}
            <button
              type="button"
              aria-pressed={savedOnly}
              onClick={() => {
                setSavedOnly(!savedOnly);
                setCurrentPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                savedOnly
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${savedOnly ? "fill-current text-amber-500" : ""}`} />
              <span>Saved Only</span>
            </button>

            {/* Clear All Filters Button */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Opportunity Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="h-5 w-24 bg-slate-200 dark:bg-slate-800 rounded-md" />
                <div className="h-5 w-16 bg-slate-200 dark:bg-slate-800 rounded-md" />
              </div>
              <div className="h-6 w-3/4 bg-slate-200 dark:bg-slate-800 rounded-md" />
              <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-800 rounded-md" />
              <div className="space-y-2 pt-2">
                <div className="h-4 w-full bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-4 w-5/6 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between">
                <div className="h-8 w-24 bg-slate-200 dark:bg-slate-800 rounded-lg" />
                <div className="h-8 w-24 bg-slate-200 dark:bg-slate-800 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : hubData && hubData.opportunities.length > 0 ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {hubData.opportunities.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                aria-label={`Opportunity: ${item.job_title} at ${item.organization_name}`}
                onClick={() => setSelectedOpportunity(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedOpportunity(item);
                  }
                }}
                className="group relative flex flex-col justify-between p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-indigo-500/50 dark:hover:border-indigo-500/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-all duration-200 cursor-pointer"
              >
                {/* Top Badge Row */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {/* Sector Badge */}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider ${
                          item.job_sector === "government"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
                        }`}
                      >
                        {item.job_sector}
                      </span>

                      {/* Semantically Differentiated Opportunity Type Badge */}
                      {renderOpportunityTypeBadge(item.opportunity_type)}

                      {/* Verified Badge */}
                      {item.is_verified && (
                        <span
                          title="Verified by Prefix4Mock Admin"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Verified</span>
                        </span>
                      )}
                    </div>

                    {/* Bookmark action */}
                    <button
                      type="button"
                      onClick={(e) => handleToggleBookmark(e, item)}
                      title={item.is_bookmarked ? "Remove Bookmark" : "Save Opportunity"}
                      aria-label={item.is_bookmarked ? "Remove Bookmark" : "Save Opportunity"}
                      className={`p-1.5 rounded-lg border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        item.is_bookmarked
                          ? "bg-amber-500/15 text-amber-500 border-amber-500/30"
                          : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${item.is_bookmarked ? "fill-current" : ""}`} />
                    </button>
                  </div>

                  {/* Title & Organization */}
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-2">
                      {item.job_title}
                    </h3>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1 truncate">
                      <Building2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span>{item.organization_name}</span>
                    </p>
                  </div>

                  {/* Qualification & Highlights */}
                  <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80 space-y-1.5">
                    <p className="line-clamp-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Eligibility: </span>
                      {item.qualification_summary}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[120px]">{item.location}</span>
                      </span>

                      {item.total_vacancies !== null && item.total_vacancies !== undefined && (
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{item.total_vacancies} Posts</span>
                        </span>
                      )}

                      {item.salary_pay_scale && (
                        <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium truncate">
                          <IndianRupee className="w-3 h-3 text-emerald-500 shrink-0" />
                          <span className="truncate max-w-[140px]">{item.salary_pay_scale}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Bottom: Deadline & Action Buttons */}
                <div className="pt-4 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>{renderDeadlineBadge(item)}</div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOpportunity(item);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                      Details
                    </button>

                    {item.computed_status !== "expired" && item.official_application_url ? (
                      <a
                        href={item.official_application_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all"
                      >
                        <span>Apply</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : item.computed_status === "expired" ? (
                      <button
                        type="button"
                        disabled
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed"
                      >
                        Closed
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOpportunity(item);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <span>View PDF</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Controls */}
          {hubData.totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing page <span className="font-bold text-slate-700 dark:text-slate-300">{hubData.page}</span> of{" "}
                <span className="font-bold text-slate-700 dark:text-slate-300">{hubData.totalPages}</span> ({hubData.total} total opportunities)
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-1" role="navigation" aria-label="Pagination">
                  {Array.from({ length: hubData.totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      aria-label={`Page ${pageNum}`}
                      aria-current={currentPage === pageNum ? "page" : undefined}
                      onClick={() => setCurrentPage(pageNum)}
                      className={`w-7 h-7 rounded-lg text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        currentPage === pageNum
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  aria-label="Next page"
                  disabled={currentPage >= hubData.totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(hubData.totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Empty State */
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Briefcase className="w-8 h-8" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {savedOnly ? "No saved opportunities" : "No matching opportunities found"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {savedOnly
                ? "You haven't bookmarked any opportunities yet. Save opportunities to track their deadlines and requirements."
                : "Try adjusting your search query, sector, or removing active filters to discover more career opportunities."}
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all cursor-pointer"
            >
              Reset All Filters
            </button>
          )}
        </div>
      )}

      {/* Opportunity Detail Drawer / Modal */}
      {selectedOpportunity && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="opportunity-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${
                    selectedOpportunity.job_sector === "government"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                      : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
                  }`}
                >
                  {selectedOpportunity.job_sector}
                </span>

                {renderOpportunityTypeBadge(selectedOpportunity.opportunity_type)}

                {selectedOpportunity.is_verified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Verified Official Source</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => handleToggleBookmark(e, selectedOpportunity)}
                  className={`p-2 rounded-xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    selectedOpportunity.is_bookmarked
                      ? "bg-amber-500/15 text-amber-500 border-amber-500/30"
                      : "text-slate-400 hover:text-slate-700 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                  title={selectedOpportunity.is_bookmarked ? "Remove Bookmark" : "Save Opportunity"}
                  aria-label={selectedOpportunity.is_bookmarked ? "Remove Bookmark" : "Save Opportunity"}
                >
                  <Bookmark className={`w-4 h-4 ${selectedOpportunity.is_bookmarked ? "fill-current" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOpportunity(null)}
                  aria-label="Close opportunity modal"
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-800 dark:text-slate-200">
              {/* Main Title & Organization Header */}
              <div className="space-y-2 border-b border-slate-100 dark:border-slate-800 pb-4">
                <h2
                  id="opportunity-detail-title"
                  className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 leading-snug"
                >
                  {selectedOpportunity.job_title}
                </h2>
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      {selectedOpportunity.organization_name}
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{selectedOpportunity.location}</span>
                  </span>
                  <span>{renderDeadlineBadge(selectedOpportunity)}</span>
                </div>
              </div>

              {/* Key Summary Matrix */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Vacancies</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {selectedOpportunity.total_vacancies ? `${selectedOpportunity.total_vacancies} Posts` : "Not specified"}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Salary / Pay Scale</p>
                  <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                    {selectedOpportunity.salary_pay_scale || "As per norms"}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Application Mode</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 capitalize">
                    {selectedOpportunity.application_mode}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Application Deadline</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {new Date(selectedOpportunity.application_deadline).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </div>

              {/* Eligibility & Criteria */}
              <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-4 border border-slate-200 dark:border-slate-800">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 uppercase tracking-wider">
                  <GraduationCap className="w-4 h-4 text-indigo-500" />
                  <span>Educational Qualification & Criteria</span>
                </h4>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedOpportunity.qualification_summary}
                </p>
                {selectedOpportunity.age_limit && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Age Limit: </span>
                    {selectedOpportunity.age_limit}
                  </p>
                )}
              </div>

              {/* Job Description & Important Information */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 uppercase tracking-wider">
                  <FileText className="w-4 h-4 text-indigo-500" />
                  <span>Detailed Description & Instructions</span>
                </h4>
                <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap bg-white dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                  {selectedOpportunity.job_description}
                </div>
              </div>

              {/* Cloudflare R2 Document Attachments */}
              {selectedOpportunity.attachments && selectedOpportunity.attachments.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 uppercase tracking-wider">
                    <Download className="w-4 h-4 text-indigo-500" />
                    <span>Official Notification Documents ({selectedOpportunity.attachments.length})</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedOpportunity.attachments.map((att, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleDownloadAttachment(att)}
                        disabled={downloadingAttachmentId === att.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 flex items-center justify-between text-xs transition-all group cursor-pointer text-left w-full"
                      >
                        <div className="flex items-center gap-2 overflow-hidden">
                          <FileText className="w-4 h-4 text-indigo-500 group-hover:scale-110 transition-transform shrink-0" />
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {att.file_name}
                          </span>
                        </div>
                        <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold shrink-0 ml-2">
                          {downloadingAttachmentId === att.id ? "Opening..." : "Download PDF"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Source Verification Banner */}
              <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Official Source Reference: </span>
                  <a
                    href={selectedOpportunity.source_reference_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 dark:text-indigo-400 hover:underline break-all"
                  >
                    {selectedOpportunity.source_reference_url}
                  </a>
                  <p className="text-[11px] text-slate-400">
                    Always verify application requirements and guidelines from the official recruiting authority.
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Footer with Apply CTA */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedOpportunity(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
              >
                Close
              </button>

              <div className="flex items-center gap-3">
                {selectedOpportunity.computed_status === "expired" ? (
                  <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                    <AlertCircle className="w-4 h-4" />
                    <span>Application Period Ended</span>
                  </span>
                ) : selectedOpportunity.official_application_url ? (
                  <a
                    href={selectedOpportunity.official_application_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md hover:shadow-indigo-500/25 transition-all cursor-pointer"
                  >
                    <span>Apply on Official Portal</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : (
                  <span className="text-xs font-medium text-slate-500">
                    Check official notification document to apply
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
