"use client";

import React from "react";
import { Search, RotateCcw, X, ChevronDown } from "lucide-react";

interface TaxonomyOption {
  id: string;
  name: string;
}

interface CreatorFilterOption {
  id: string;
  name: string;
  role: string;
}

interface SessionFilterToolbarProps {
  sessionTypeTab?: "all" | "mock" | "quiz";
  selectedSessionType?: "all" | "mock" | "quiz";
  onSessionTypeChange?: (val: "all" | "mock" | "quiz") => void;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedCreator: string;
  onCreatorChange: (val: string) => void;
  creatorsDB: CreatorFilterOption[];
  selectedStatus: string;
  onStatusChange: (val: string) => void;
  selectedClass: string;
  onClassChange: (val: string) => void;
  selectedSubject: string;
  onSubjectChange: (val: string) => void;
  selectedCategory: string;
  onCategoryChange: (val: string) => void;
  selectedAudience: string;
  onAudienceChange: (val: string) => void;
  selectedDate: string;
  onDateChange: (val: string) => void;
  onReset: () => void;
  classesDB: TaxonomyOption[];
  subjectsDB: TaxonomyOption[];
  categoriesDB: TaxonomyOption[];
}

const selectBaseClass =
  "w-full h-9 appearance-none pl-2.5 pr-6 rounded-lg text-xs font-medium bg-white dark:bg-[#0B1325] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500/60 transition-colors cursor-pointer truncate";

export default function SessionFilterToolbar({
  sessionTypeTab = "all",
  selectedSessionType = "all",
  onSessionTypeChange,
  searchQuery,
  onSearchChange,
  selectedCreator,
  onCreatorChange,
  creatorsDB,
  selectedStatus,
  onStatusChange,
  selectedClass,
  onClassChange,
  selectedSubject,
  onSubjectChange,
  selectedCategory,
  onCategoryChange,
  selectedAudience,
  onAudienceChange,
  selectedDate,
  onDateChange,
  onReset,
  classesDB,
  subjectsDB,
  categoriesDB,
}: SessionFilterToolbarProps) {
  const currentSessionType = selectedSessionType || (sessionTypeTab as "all" | "mock" | "quiz") || "all";
  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    currentSessionType !== "all" ||
    selectedCreator !== "mine" ||
    selectedStatus !== "all" ||
    selectedClass !== "all" ||
    selectedSubject !== "all" ||
    selectedCategory !== "all" ||
    selectedAudience !== "all" ||
    Boolean(selectedDate);

  return (
    <div
      data-testid="session-filter-toolbar"
      className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 w-full shrink-0"
    >
      {/* Search Input */}
      <div className="relative w-full sm:flex-1 sm:min-w-[190px] xl:min-w-[205px]">
        <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={
            currentSessionType === "quiz"
              ? "Search quiz title or session ID..."
              : currentSessionType === "mock"
              ? "Search mock title or session ID..."
              : "Search sessions by title or ID..."
          }
          aria-label="Search sessions by title or ID"
          className="w-full h-9 pl-8 pr-7 rounded-lg text-xs font-medium bg-white dark:bg-[#0B1325] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500/60 transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label="Clear search query"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Session Type Filter */}
      <div className="relative w-[calc(50%-3px)] sm:w-auto xl:w-[124px] shrink-0">
        <select
          data-testid="session-type-filter-select"
          value={currentSessionType}
          onChange={(e) => onSessionTypeChange?.(e.target.value as "all" | "mock" | "quiz")}
          aria-label="Filter by session type"
          className={selectBaseClass}
        >
          <option value="all">All Types</option>
          <option value="mock">Mock Sessions</option>
          <option value="quiz">Quiz Sessions</option>
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {/* Creator / Owner Scope Filter */}
      <div className="relative w-[calc(50%-3px)] sm:w-auto xl:w-[132px] shrink-0">
        <select
          data-testid="creator-filter-select"
          value={selectedCreator}
          onChange={(e) => onCreatorChange(e.target.value)}
          aria-label="Filter by creator or owner"
          className={selectBaseClass}
        >
          <option value="mine">My Sessions</option>
          <option value="all">All Creators</option>
          <option value="admin">All Admins</option>
          <option value="expert">All Experts</option>
          {creatorsDB.length > 0 && (
            <optgroup label="Specific Creators">
              {creatorsDB.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.role})
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {/* Status Filter */}
      <div className="relative w-[calc(50%-3px)] sm:w-auto xl:w-[106px] shrink-0">
        <select
          value={selectedStatus}
          onChange={(e) => onStatusChange(e.target.value)}
          aria-label="Filter by status"
          className={selectBaseClass}
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="pending_review">Under Review</option>
          <option value="approved">Approved</option>
          <option value="scheduled">Scheduled</option>
          <option value="live">Live</option>
          <option value="completed">Completed</option>
          <option value="rejected">Rejected</option>
          <option value="archived">Archived</option>
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {/* Class Filter */}
      <div className="relative w-[calc(50%-3px)] sm:w-auto xl:w-[100px] shrink-0">
        <select
          value={selectedClass}
          onChange={(e) => onClassChange(e.target.value)}
          aria-label="Filter by class"
          className={selectBaseClass}
        >
          <option value="all">All Classes</option>
          {classesDB.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {/* Subject Filter */}
      <div className="relative w-[calc(50%-3px)] sm:w-auto xl:w-[106px] shrink-0">
        <select
          value={selectedSubject}
          onChange={(e) => onSubjectChange(e.target.value)}
          aria-label="Filter by subject"
          className={selectBaseClass}
        >
          <option value="all">All Subjects</option>
          {subjectsDB.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {/* Exam Category Filter */}
      <div className="relative w-[calc(50%-3px)] sm:w-auto xl:w-[148px] shrink-0">
        <select
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          aria-label="Filter by exam category"
          className={selectBaseClass}
        >
          <option value="all">Exam Categories</option>
          {categoriesDB.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {/* Audience Filter */}
      <div className="relative w-[calc(50%-3px)] sm:w-auto xl:w-[124px] shrink-0">
        <select
          value={selectedAudience}
          onChange={(e) => onAudienceChange(e.target.value)}
          aria-label="Filter by target audience"
          className={selectBaseClass}
        >
          <option value="all">All Audiences</option>
          <option value="student">Students</option>
          <option value="aspirant">Aspirants</option>
          <option value="expert">Experts</option>
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {/* Date Filter */}
      <div className="w-[calc(50%-3px)] sm:w-auto xl:w-[126px] shrink-0">
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => onDateChange(e.target.value)}
          aria-label="Filter by scheduled date"
          className="w-full h-9 px-2.5 rounded-lg text-xs font-medium bg-white dark:bg-[#0B1325] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500/60 transition-colors cursor-pointer dark:[color-scheme:dark]"
        />
      </div>

      {/* Reset Button */}
      <button
        type="button"
        onClick={onReset}
        disabled={!hasActiveFilter}
        title={hasActiveFilter ? "Reset all filters" : "No active filters to reset"}
        className={`h-9 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 border transition-colors ${
          hasActiveFilter
            ? "bg-white hover:bg-slate-100 dark:bg-[#0E1629] dark:hover:bg-[#16223D] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/80 cursor-pointer"
            : "bg-slate-100/70 dark:bg-[#0B1325]/70 text-slate-400 dark:text-slate-500 border-slate-200/80 dark:border-slate-800/80 cursor-not-allowed"
        }`}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Reset</span>
      </button>
    </div>
  );
}
