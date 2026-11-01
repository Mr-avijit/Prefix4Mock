"use client";

import React from "react";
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
        <Search className="h-3.5 w-3.5 text-slate-450 dark:text-slate-500" />
      </div>
      <input
        type="search"
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        className="w-full h-8 pl-8 pr-3 bg-slate-50/60 hover:bg-slate-100/60 focus:bg-white dark:bg-slate-900/40 dark:hover:bg-slate-900/65 dark:focus:bg-slate-950/80 border border-slate-200 dark:border-border/30 focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/10 text-xs text-slate-800 dark:text-slate-250 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg outline-none transition-all duration-150"
      />
    </div>
  );
}
