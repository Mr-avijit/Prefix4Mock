export type DateRangePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "this_month"
  | "last_month"
  | "this_year"
  | "all"
  | "custom";

export type TrendGranularity = "hour" | "day" | "month";

export interface ResolvedDateRange {
  preset: DateRangePreset;
  timezone: string;
  label: string;
  startDate: string | null;
  endDate: string | null;
  startUtc: Date | null;
  endUtc: Date | null;
  granularity: TrendGranularity;
}

export class DateRangeValidationError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "DateRangeValidationError";
  }
}

export const APP_TIMEZONE = "Asia/Kolkata";
const APP_UTC_OFFSET = "+05:30";

const VALID_PRESETS = new Set<DateRangePreset>([
  "today",
  "yesterday",
  "7d",
  "30d",
  "90d",
  "this_month",
  "last_month",
  "this_year",
  "all",
  "custom",
]);

export function getAppDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  ymd: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");

  return { year, month, day, ymd: `${year}-${mm}-${dd}` };
}

export function isValidYmd(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [yStr, mStr, dStr] = ymd.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

export function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysInclusiveYmd(startYmd: string, endYmd: string): number {
  const [sy, sm, sd] = startYmd.split("-").map(Number);
  const [ey, em, ed] = endYmd.split("-").map(Number);
  const sMs = Date.UTC(sy, sm - 1, sd);
  const eMs = Date.UTC(ey, em - 1, ed);
  return Math.floor((eMs - sMs) / 86400000) + 1;
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function istStartOfDayUtc(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000${APP_UTC_OFFSET}`);
}

export function istEndOfDayUtc(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999${APP_UTC_OFFSET}`);
}

function formatYmd(year: number, month1To12: number, day: number): string {
  return `${year}-${String(month1To12).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function resolveDateRange(input?: {
  date_range?: string;
  start_date?: string;
  end_date?: string;
  defaultPreset?: DateRangePreset;
  now?: Date;
}): ResolvedDateRange {
  const rawPreset = (input?.date_range || "").trim().toLowerCase();
  const preset = (rawPreset || input?.defaultPreset || "all") as DateRangePreset;

  if (!VALID_PRESETS.has(preset)) {
    throw new DateRangeValidationError(
      `Invalid date_range "${input?.date_range}". Supported values: today, yesterday, 7d, 30d, 90d, this_month, last_month, this_year, all, custom.`
    );
  }

  const today = getAppDateParts(input?.now);

  switch (preset) {
    case "all":
      return {
        preset: "all",
        timezone: APP_TIMEZONE,
        label: "All Time",
        startDate: null,
        endDate: null,
        startUtc: null,
        endUtc: null,
        granularity: "month",
      };

    case "today":
      return {
        preset: "today",
        timezone: APP_TIMEZONE,
        label: "Today",
        startDate: today.ymd,
        endDate: today.ymd,
        startUtc: istStartOfDayUtc(today.ymd),
        endUtc: istEndOfDayUtc(today.ymd),
        granularity: "hour",
      };

    case "yesterday": {
      const yest = addDaysYmd(today.ymd, -1);
      return {
        preset: "yesterday",
        timezone: APP_TIMEZONE,
        label: "Yesterday",
        startDate: yest,
        endDate: yest,
        startUtc: istStartOfDayUtc(yest),
        endUtc: istEndOfDayUtc(yest),
        granularity: "hour",
      };
    }

    case "7d": {
      const start = addDaysYmd(today.ymd, -6);
      return {
        preset: "7d",
        timezone: APP_TIMEZONE,
        label: "Last 7 Days",
        startDate: start,
        endDate: today.ymd,
        startUtc: istStartOfDayUtc(start),
        endUtc: istEndOfDayUtc(today.ymd),
        granularity: "day",
      };
    }

    case "30d": {
      const start = addDaysYmd(today.ymd, -29);
      return {
        preset: "30d",
        timezone: APP_TIMEZONE,
        label: "Last 30 Days",
        startDate: start,
        endDate: today.ymd,
        startUtc: istStartOfDayUtc(start),
        endUtc: istEndOfDayUtc(today.ymd),
        granularity: "day",
      };
    }

    case "90d": {
      const start = addDaysYmd(today.ymd, -89);
      return {
        preset: "90d",
        timezone: APP_TIMEZONE,
        label: "Last 90 Days",
        startDate: start,
        endDate: today.ymd,
        startUtc: istStartOfDayUtc(start),
        endUtc: istEndOfDayUtc(today.ymd),
        granularity: "month",
      };
    }

    case "this_month": {
      const start = formatYmd(today.year, today.month, 1);
      const end = formatYmd(today.year, today.month, daysInMonth(today.year, today.month));
      return {
        preset: "this_month",
        timezone: APP_TIMEZONE,
        label: "This Month",
        startDate: start,
        endDate: end,
        startUtc: istStartOfDayUtc(start),
        endUtc: istEndOfDayUtc(end),
        granularity: "day",
      };
    }

    case "last_month": {
      const prevYear = today.month === 1 ? today.year - 1 : today.year;
      const prevMonth = today.month === 1 ? 12 : today.month - 1;
      const start = formatYmd(prevYear, prevMonth, 1);
      const end = formatYmd(prevYear, prevMonth, daysInMonth(prevYear, prevMonth));
      return {
        preset: "last_month",
        timezone: APP_TIMEZONE,
        label: "Last Month",
        startDate: start,
        endDate: end,
        startUtc: istStartOfDayUtc(start),
        endUtc: istEndOfDayUtc(end),
        granularity: "day",
      };
    }

    case "this_year": {
      const start = formatYmd(today.year, 1, 1);
      const end = formatYmd(today.year, 12, 31);
      return {
        preset: "this_year",
        timezone: APP_TIMEZONE,
        label: "This Year",
        startDate: start,
        endDate: end,
        startUtc: istStartOfDayUtc(start),
        endUtc: istEndOfDayUtc(end),
        granularity: "month",
      };
    }

    case "custom": {
      const startStr = (input?.start_date || "").trim();
      const endStr = (input?.end_date || "").trim();

      if (!startStr || !endStr) {
        throw new DateRangeValidationError(
          "Custom date range requires both start_date and end_date in YYYY-MM-DD format."
        );
      }
      if (!isValidYmd(startStr) || !isValidYmd(endStr)) {
        throw new DateRangeValidationError(
          "Invalid custom date format or calendar date. Use YYYY-MM-DD."
        );
      }
      if (startStr > endStr) {
        throw new DateRangeValidationError(
          "Invalid custom date range: start_date must be on or before end_date."
        );
      }

      const spanDays = diffDaysInclusiveYmd(startStr, endStr);
      const granularity: TrendGranularity =
        spanDays === 1 ? "hour" : spanDays <= 45 ? "day" : "month";

      return {
        preset: "custom",
        timezone: APP_TIMEZONE,
        label: `${startStr} – ${endStr}`,
        startDate: startStr,
        endDate: endStr,
        startUtc: istStartOfDayUtc(startStr),
        endUtc: istEndOfDayUtc(endStr),
        granularity,
      };
    }
  }
}

/**
 * Canonical effective-session timestamp predicate matching `COALESCE(scheduled_at, created_at)`.
 */
export function buildEffectiveSessionDateWhere(
  startUtc: Date | null,
  endUtc: Date | null
): Record<string, any> | null {
  if (!startUtc || !endUtc) return null;
  return {
    OR: [
      { scheduled_at: { gte: startUtc, lte: endUtc } },
      { scheduled_at: null, created_at: { gte: startUtc, lte: endUtc } },
    ],
  };
}

