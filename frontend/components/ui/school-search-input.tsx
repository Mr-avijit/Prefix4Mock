"use client";

import React, { useState, useRef, useEffect } from "react";
import { School, Search, Loader2, MapPin, X, Check, Building2 } from "lucide-react";
import { searchSchoolsAction } from "@/lib/auth/onboardingActions";

export interface SchoolItem {
  id: string;
  name: string;
  district?: string;
  block?: string;
  pincode?: string;
  state?: string;
}

interface SchoolSearchInputProps {
  label?: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  onSelectSchool?: (school: SchoolItem | null) => void;
  selectedSchool?: SchoolItem | null;
  placeholder?: string;
  error?: string;
  helperText?: string;
  containerClassName?: string;
  district?: string;
  state?: string;
  block?: string;
  pinCode?: string;
}

export function SchoolSearchInput({
  label = "School / Institution Name",
  required = false,
  value,
  onChange,
  onSelectSchool,
  selectedSchool,
  placeholder = "Search school by name, district, or block...",
  error,
  helperText = "Type to search from recognized institution database",
  containerClassName = "",
  district,
  state,
  block,
  pinCode,
}: SchoolSearchInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<SchoolItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchSchools = async (query: string) => {
    setIsLoading(true);
    try {
      const res = await searchSchoolsAction(query, { district, state, block, pinCode });
      if (res.success && res.schools) {
        setSuggestions(res.schools);
        setIsOpen(res.schools.length > 0);
      } else {
        setSuggestions([]);
      }
    } catch (err) {
      console.error("School search error:", err);
      setSuggestions([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSchools(value);
    }, 300);

    return () => clearTimeout(timer);
  }, [value, district, state, block, pinCode]);

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Enter" && selectedIndex >= 0) {
      e.preventDefault();
      handleSelect(suggestions[selectedIndex]);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const handleSelect = (school: SchoolItem) => {
    onChange(school.name);
    if (onSelectSchool) onSelectSchool(school);
    setIsOpen(false);
    setSelectedIndex(-1);
  };

  const handleClear = () => {
    onChange("");
    if (onSelectSchool) onSelectSchool(null);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={dropdownRef} className={`space-y-1.5 w-full text-left relative ${containerClassName}`}>
      {label && (
        <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
          {label}
          {required && <span className="text-red-500 font-bold ml-1">*</span>}
        </label>
      )}

      {/* Input Field */}
      <div className="relative flex items-center group">
        <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] group-focus-within:text-[#6547F5] dark:group-focus-within:text-indigo-400 transition-colors shrink-0">
          <Search className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </div>

        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            setIsOpen(true);
            fetchSchools(value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full h-[48px] sm:h-[50px] pl-11 ${
            value ? "pr-10" : "pr-4"
          } bg-white dark:bg-[#0E1322] border ${
            error
              ? "border-[#DC4545] bg-red-50/20 dark:bg-red-950/20 focus:border-[#DC4545] focus:ring-2 focus:ring-[#DC4545]/20"
              : "border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20"
          } rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 placeholder:text-[#8E95A9] dark:placeholder:text-slate-500 placeholder:font-normal focus:outline-none transition-all shadow-xs`}
        />

        <div className="absolute right-3.5 flex items-center gap-1">
          {isLoading ? (
            <Loader2 className="w-4 h-4 text-[#6547F5] dark:text-indigo-400 animate-spin" />
          ) : value ? (
            <button
              type="button"
              onClick={handleClear}
              className="text-[#8E95A9] dark:text-slate-400 hover:text-[#151B36] dark:hover:text-slate-200 transition-colors p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Clear input"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Suggestion Dropdown Panel */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-[#0B0F19] border border-[#E7E9F2] dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden text-[#151B36] dark:text-slate-100">
          <div className="p-2.5 bg-[#F8F9FE] dark:bg-slate-900 border-b border-[#E7E9F2] dark:border-slate-800 text-[10px] font-bold text-[#68718B] dark:text-slate-400 uppercase tracking-wider flex items-center justify-between px-3.5">
            <span>Recognized Schools Database</span>
            <span>{suggestions.length} Results</span>
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {suggestions.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#68718B] dark:text-slate-400">
                {isLoading ? (
                  <span>Searching recognized schools...</span>
                ) : (
                  <span>
                    No matching school found. You can keep your custom entry: &quot;
                    <span className="text-[#151B36] dark:text-slate-200 font-bold">{value}</span>&quot;
                  </span>
                )}
              </div>
            ) : (
              suggestions.map((school, index) => (
                <button
                  type="button"
                  key={school.id}
                  onClick={() => handleSelect(school)}
                  className={`w-full px-3.5 py-3 text-left transition-colors flex items-start justify-between cursor-pointer border-b border-[#E7E9F2]/50 dark:border-slate-800/50 last:border-b-0 ${
                    selectedIndex === index || value.toLowerCase() === school.name.toLowerCase()
                      ? "bg-[#F5F3FF] dark:bg-indigo-950/60 text-[#6547F5] dark:text-indigo-300"
                      : "hover:bg-[#F8F9FE] dark:hover:bg-slate-800/60 text-[#151B36] dark:text-slate-100"
                  }`}
                >
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="font-bold text-xs sm:text-sm text-[#151B36] dark:text-slate-100 truncate flex items-center gap-1.5">
                      <School className="w-3.5 h-3.5 text-[#6547F5] dark:text-indigo-400 shrink-0" />
                      {school.name}
                    </span>
                    <span className="text-[11px] text-[#68718B] dark:text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                      <MapPin className="w-3 h-3 text-[#8E95A9] dark:text-slate-500 shrink-0" />
                      {school.district || district || "District"} • Block: {school.block || "General"}
                      {school.pincode && ` • PIN: ${school.pincode}`}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-[#16A36A] dark:text-emerald-400 bg-[#ECFDF5] dark:bg-emerald-950/50 border border-[#A7F3D0] dark:border-emerald-800 px-2 py-0.5 rounded-full shrink-0 mt-1">
                    Verified
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Selected Verified School Card */}
      {selectedSchool && (
        <div className="mt-3 p-4 rounded-2xl bg-[#F0FDF4] dark:bg-emerald-950/25 border border-[#BBF7D0] dark:border-emerald-900/50 flex items-center justify-between text-left transition-all">
          <div className="flex items-center gap-3 min-w-0 pr-2">
            <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] dark:bg-emerald-950/60 text-[#16A36A] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-[#151B36] dark:text-slate-100 tracking-tight truncate">
                {selectedSchool.name}
              </h4>
              <p className="text-[11px] sm:text-xs text-[#68718B] dark:text-slate-400 mt-0.5 truncate">
                {selectedSchool.district || district || "HOWRAH"}
                {selectedSchool.block ? ` • Block: ${selectedSchool.block}` : ""}
                {selectedSchool.pincode ? ` • PIN: ${selectedSchool.pincode}` : ""}
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#16A36A] text-white text-[11px] font-bold shadow-xs shrink-0">
            <Check className="w-3 h-3 stroke-[3]" />
            <span>Verified</span>
          </div>
        </div>
      )}

      {error ? (
        <p className="text-xs font-medium text-[#DC4545] dark:text-red-400">{error}</p>
      ) : helperText && !selectedSchool ? (
        <p className="text-[11px] text-[#8E95A9] dark:text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
}
