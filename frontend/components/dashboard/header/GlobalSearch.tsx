"use client";

import React, { useEffect, useRef } from "react";
import { Search } from "lucide-react";

interface GlobalSearchProps {
  placeholder?: string;
  onSearch?: (value: string) => void;
}

export default function GlobalSearch({
  placeholder = "Search database...",
  onSearch,
}: GlobalSearchProps) {
  const [value, setValue] = React.useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setValue(val);
    if (onSearch) {
      onSearch(val);
    }
  };

  return (
    <div className="relative w-full max-w-[320px] shrink-0">
      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
        <Search className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
      </div>
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full h-8 pl-8 pr-12 bg-slate-50/80 hover:bg-slate-100/80 focus:bg-white dark:bg-slate-900/50 dark:hover:bg-slate-900/75 dark:focus:bg-slate-950/80 border border-slate-200 dark:border-border/60 focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/15 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg outline-none transition-all duration-150"
      />
      <div
        aria-hidden="true"
        className="hidden sm:flex items-center gap-0.5 absolute inset-y-0 right-2 my-auto h-5 px-1.5 rounded bg-slate-200/70 dark:bg-slate-800/80 border border-slate-300/60 dark:border-slate-700/60 text-[10px] font-medium text-slate-500 dark:text-slate-400 pointer-events-none"
      >
        <span>⌘ K</span>
      </div>
    </div>
  );
}
