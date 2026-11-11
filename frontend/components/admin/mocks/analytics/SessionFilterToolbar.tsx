"use client";

import React from "react";
import {
  Search,
  ChevronDown,
  RotateCcw,
  Calendar as CalendarIcon,
} from "lucide-react";

interface TaxonomyItem {
  id: string;
  name: string;
  code: string;
}

interface SessionFilterToolbarProps {
  sessionTypeTab: "mock" | "quiz";
  searchQuery: string;
  onSearchChange: (val: string) => void;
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
  classesDB: TaxonomyItem[];
  subjectsDB: TaxonomyItem[];
  categoriesDB: TaxonomyItem[];
}

export default function SessionFilterToolbar({
  sessionTypeTab,
  searchQuery,
  onSearchChange,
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
  return (
    <div className="flex flex-wrap items-center gap-2 transition-colors">
      {/* ── SEARCH INPUT ── */}
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={`Search ${
            sessionTypeTab === "mock" ? "Mock" : "Quiz"
          } title or session ID...`}
          className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800/80 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 dark:focus:border-blue-500 font-medium transition"
        />
      </div>

      {/* ── STATUS SELECT ── */}
      <div className="relative min-w-[115px]">
        <select
          value={selectedStatus}
          onChange={(e) => onStatusChange(e.target.value)}
          className="w-full appearance-none bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800/80 rounded-lg pl-3 pr-7 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer transition hover:border-slate-300 dark:hover:border-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="live">Live</option>
          <option value="scheduled">Scheduled</option>
          <option value="pending_review">Pending Review</option>
          <option value="completed">Completed</option>
          <option value="draft">Draft</option>
          <option value="rejected">Rejected</option>
          <option value="archived">Archived</option>
        </select>
        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
      </div>

      {/* ── CLASS SELECT ── */}
      <div className="relative min-w-[110px]">
        <select
          value={selectedClass}
          onChange={(e) => onClassChange(e.target.value)}
          className="w-full appearance-none bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800/80 rounded-lg pl-3 pr-7 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer transition hover:border-slate-300 dark:hover:border-slate-700"
        >
          <option value="all">All Classes</option>
          {classesDB.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
      </div>

      {/* ── SUBJECT SELECT ── */}
      <div className="relative min-w-[110px]">
        <select
          value={selectedSubject}
          onChange={(e) => onSubjectChange(e.target.value)}
          className="w-full appearance-none bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800/80 rounded-lg pl-3 pr-7 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer transition hover:border-slate-300 dark:hover:border-slate-700"
        >
          <option value="all">All Subjects</option>
          {subjectsDB.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.name}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
      </div>

      {/* ── EXAM CATEGORY SELECT ── */}
      <div className="relative min-w-[125px]">
        <select
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="w-full appearance-none bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800/80 rounded-lg pl-3 pr-7 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer transition hover:border-slate-300 dark:hover:border-slate-700"
        >
          <option value="all">Exam Categories</option>
          {categoriesDB.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
      </div>

      {/* ── AUDIENCE SELECT ── */}
      <div className="relative min-w-[115px]">
        <select
          value={selectedAudience}
          onChange={(e) => onAudienceChange(e.target.value)}
          className="w-full appearance-none bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800/80 rounded-lg pl-3 pr-7 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer transition hover:border-slate-300 dark:hover:border-slate-700"
        >
          <option value="all">All Audiences</option>
          <option value="student">Student</option>
          <option value="aspirant">Aspirant</option>
        </select>
        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
      </div>

      {/* ── DATE PICKER ── */}
      <div className="relative min-w-[120px]">
        <CalendarIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => onDateChange(e.target.value)}
          className="w-full pl-8 pr-2 py-1.5 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800/80 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer transition"
        />
      </div>

      {/* ── RESET FILTERS BUTTON ── */}
      <button
        onClick={onReset}
        className="px-3 py-1.5 bg-white dark:bg-[#0D1424] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800/80 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition cursor-pointer shadow-xs"
        title="Reset All Filters"
      >
        <RotateCcw className="w-3 h-3 text-slate-400" />
        <span>Reset</span>
      </button>
    </div>
  );
}
