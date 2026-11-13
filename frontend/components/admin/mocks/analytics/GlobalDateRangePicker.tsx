"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar as CalendarIcon, Check, ChevronDown } from "lucide-react";
import { DateRangePreset } from "@/types/mock";

export interface GlobalDatePresetOption {
  id: Exclude<DateRangePreset, "custom">;
  label: string;
}

export const GLOBAL_DATE_PRESETS: GlobalDatePresetOption[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 Days" },
  { id: "30d", label: "Last 30 Days" },
  { id: "90d", label: "Last 90 Days" },
  { id: "this_month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "this_year", label: "This Year" },
  { id: "all", label: "All Time" },
];

const APP_TIMEZONE = "Asia/Kolkata";

function getTodayIstYmd(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

function isValidYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yStr, mStr, dStr] = value.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

function formatShortYmd(ymd: string): string {
  if (!isValidYmd(ymd)) return ymd;
  const [yStr, mStr, dStr] = ymd.split("-");
  const dt = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  return dt.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatGlobalDateRangeLabel(
  preset: DateRangePreset,
  customStartDate?: string,
  customEndDate?: string,
  appliedLabel?: string
): string {
  if (appliedLabel) return appliedLabel;
  if (preset === "custom") {
    if (customStartDate && customEndDate) {
      return `${formatShortYmd(customStartDate)} – ${formatShortYmd(customEndDate)}`;
    }
    return "Custom Date Range";
  }
  return GLOBAL_DATE_PRESETS.find((p) => p.id === preset)?.label ?? "Last 7 Days";
}

interface GlobalDateRangePickerProps {
  preset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;
  appliedLabel?: string;
  loading?: boolean;
  onApplyPreset: (preset: Exclude<DateRangePreset, "custom">) => void;
  onApplyCustomRange: (startDate: string, endDate: string) => void;
}

export default function GlobalDateRangePicker({
  preset,
  customStartDate,
  customEndDate,
  appliedLabel,
  loading = false,
  onApplyPreset,
  onApplyCustomRange,
}: GlobalDateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const defaultEnd = useMemo(() => getTodayIstYmd(), []);
  const [draftStart, setDraftStart] = useState<string>(customStartDate || defaultEnd);
  const [draftEnd, setDraftEnd] = useState<string>(customEndDate || defaultEnd);
  const [validationError, setValidationError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (customStartDate) setDraftStart(customStartDate);
    if (customEndDate) setDraftEnd(customEndDate);
  }, [customStartDate, customEndDate]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setValidationError(null);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setValidationError(null);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const activeTriggerLabel = useMemo(() => {
    if (preset === "custom" && customStartDate && customEndDate) {
      return `${formatShortYmd(customStartDate)} – ${formatShortYmd(customEndDate)}`;
    }
    if (appliedLabel && preset !== "custom") {
      return appliedLabel;
    }
    return GLOBAL_DATE_PRESETS.find((p) => p.id === preset)?.label ?? "Last 7 Days";
  }, [preset, customStartDate, customEndDate, appliedLabel]);

  const handlePresetClick = (nextPreset: Exclude<DateRangePreset, "custom">) => {
    setValidationError(null);
    onApplyPreset(nextPreset);
    setOpen(false);
  };

  const handleCustomApply = (e: React.FormEvent) => {
    e.preventDefault();
    const start = draftStart.trim();
    const end = draftEnd.trim();

    if (!start || !end) {
      setValidationError("Both start date and end date are required.");
      return;
    }
    if (!isValidYmd(start) || !isValidYmd(end)) {
      setValidationError("Please enter valid calendar dates.");
      return;
    }
    if (start > end) {
      setValidationError("Start date cannot be after end date.");
      return;
    }

    const startUtc = Date.parse(`${start}T00:00:00Z`);
    const endUtc = Date.parse(`${end}T00:00:00Z`);
    const diffDays = Math.round((endUtc - startUtc) / (24 * 60 * 60 * 1000)) + 1;
    if (diffDays > 3660) {
      setValidationError("Custom range cannot exceed 10 years.");
      return;
    }

    setValidationError(null);
    onApplyCustomRange(start, end);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="global-date-range-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-100 text-xs font-medium inline-flex items-center gap-2 transition-colors shadow-xs whitespace-nowrap"
      >
        <CalendarIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
        <span className="truncate max-w-[190px] sm:max-w-[230px]">
          {activeTriggerLabel}
        </span>
        {loading && (
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse shrink-0"
          />
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          data-testid="global-date-range-popover"
          role="dialog"
          aria-label="Global date range filter"
          className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-[296px] sm:w-[320px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1527] shadow-xl z-50 p-3 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Date Range Filter
            </span>
            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
              IST (UTC+05:30)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {GLOBAL_DATE_PRESETS.map((item) => {
              const isSelected = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-date-preset={item.id}
                  onClick={() => handlePresetClick(item.id)}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition-colors ${
                    item.id === "all" ? "col-span-2" : ""
                  } ${
                    isSelected
                      ? "bg-blue-600 text-white border-blue-600 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-500/40"
                      : "bg-slate-50/70 hover:bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-[#111B33] dark:hover:bg-[#162240] dark:text-slate-300 dark:border-slate-800"
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5">
            <form onSubmit={handleCustomApply} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Custom Date Range
                </span>
                {preset === "custom" && (
                  <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                    Active
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">
                    Start Date
                  </span>
                  <input
                    type="date"
                    data-testid="custom-date-start"
                    aria-label="Start Date"
                    value={draftStart}
                    onChange={(e) => {
                      setDraftStart(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#111B33] text-slate-800 dark:text-slate-100 text-[11px] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">
                    End Date
                  </span>
                  <input
                    type="date"
                    data-testid="custom-date-end"
                    aria-label="End Date"
                    value={draftEnd}
                    onChange={(e) => {
                      setDraftEnd(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#111B33] text-slate-800 dark:text-slate-100 text-[11px] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </label>
              </div>

              {validationError && (
                <p
                  data-testid="custom-date-error"
                  role="alert"
                  className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                >
                  {validationError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setValidationError(null);
                  }}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="apply-custom-date-range"
                  className="px-3 py-1 rounded-md text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                >
                  Apply Range
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

