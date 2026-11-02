"use client";

import React, { useState, useRef, useEffect } from "react";
import { School, Search, Loader2, MapPin, X, Check } from "lucide-react";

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
  onSelectSchool?: (school: SchoolItem) => void;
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
  label = "School / College Name",
  required = false,
  value,
  onChange,
  onSelectSchool,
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

  // Click outside to close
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

  return (
    <div ref={dropdownRef} className={`space-y-1.5 w-full text-left relative ${containerClassName}`}>
      {label && (
        <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider transition-colors group-focus-within:text-slate-100">
          {label}
          {required && <span className="text-rose-400 font-bold ml-1">*</span>}
        </label>
      )}

      <div className="relative flex items-center group">
        <div className="absolute left-3.5 pointer-events-none text-slate-400 group-focus-within:text-blue-400 transition-colors duration-200 shrink-0">
          <School className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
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
          className={`w-full h-[48px] sm:h-[52px] pl-11 ${
            value ? "pr-10" : "pr-4"
          } bg-slate-950/70 border ${
            error
              ? "border-rose-500/80 bg-rose-500/5 focus:border-rose-500"
              : "border-slate-800/90 hover:border-slate-700/90 focus:border-blue-500/80 focus:ring-2 focus:ring-blue-500/20"
          } rounded-xl text-xs sm:text-sm font-medium text-slate-100 placeholder:text-slate-500 placeholder:font-normal focus:outline-none transition-all duration-200 ease-out shadow-inner`}
        />

        <div className="absolute right-3.5 flex items-center gap-1">
          {isLoading ? (
            <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
          ) : value ? (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setIsOpen(false);
              }}
              className="text-slate-400 hover:text-slate-200 transition-colors p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <Search className="w-4 h-4 text-slate-500 pointer-events-none" />
          )}
        </div>
      </div>

      {/* Suggestion Dropdown Panel */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-slate-950/95 border border-slate-800/90 rounded-2xl shadow-2xl z-[9999] overflow-hidden backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150">
          <div className="p-2 border-b border-slate-800/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between px-3">
            <span>Recognized Schools Database</span>
            <span>{suggestions.length} Results</span>
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {suggestions.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No matching school found. You can keep your custom entry: &quot;
                <span className="text-white font-semibold">{value}</span>&quot;
              </div>
            ) : (
              suggestions.map((school, index) => (
                <button
                  type="button"
                  key={school.id}
                  onClick={() => handleSelect(school)}
                  className={`w-full px-3.5 py-2.5 text-left transition-colors flex items-start justify-between cursor-pointer ${
                    selectedIndex === index || value.toLowerCase() === school.name.toLowerCase()
                      ? "bg-blue-600/20 text-white"
                      : "hover:bg-slate-900 text-slate-200"
                  }`}
                >
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="font-semibold text-xs text-white truncate flex items-center gap-1.5">
                      <School className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      {school.name}
                    </span>
                    <span className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
                      {school.district && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-500" />
                          {school.district}
                        </span>
                      )}
                      {school.block && <span>• Block: {school.block}</span>}
                      {school.pincode && <span>• PIN: {school.pincode}</span>}
                    </span>
                  </div>

                  {value.toLowerCase() === school.name.toLowerCase() && (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {error ? (
        <p className="text-[11px] font-medium text-rose-400">{error}</p>
      ) : (
        <p className="text-[11px] text-slate-400">{helperText}</p>
      )}
    </div>
  );
}
