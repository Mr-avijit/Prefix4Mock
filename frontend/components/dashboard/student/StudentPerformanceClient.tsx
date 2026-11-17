"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Download,
  Award,
  BookOpen,
  Clock,
  Trophy,
  Activity,
  Bookmark,
  Search,
  ChevronDown,
  AlertCircle,
  Loader2,
  CheckCircle2
} from "lucide-react";
import PerformancePageSkeleton from "@/components/dashboard/performance/PerformancePageSkeleton";

export default function StudentPerformanceClient() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Raw history data
  const [summary, setSummary] = useState<any>(null);
  const [tests, setTests] = useState<any[]>([]);
  const [weeklyHours, setWeeklyHours] = useState<number[]>([0, 0, 0, 0]);

  // Master Filters
  const [timeframe, setTimeframe] = useState<string>("year"); // day | week | month | year | custom
  const [category, setCategory] = useState<"all" | "mock" | "quiz">("all");
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");

  // Calendar State
  const [calMonth, setCalMonth] = useState<number>(new Date().getMonth());
  const [calYear, setCalYear] = useState<number>(new Date().getFullYear());
  const [selectedCalDate, setSelectedCalDate] = useState<string | null>(null);
  const [calDateDetails, setCalDateDetails] = useState<any[]>([]);

  // Compare State
  const [comparePeriod, setComparePeriod] = useState<string>("mock_vs_quiz"); // mock_vs_quiz | day | week | month | year

  // Subject Table State
  const [subjectSearch, setSubjectSearch] = useState<string>("");
  const [subjectSortField, setSubjectSortField] = useState<string>("subject");
  const [subjectSortOrder, setSubjectSortOrder] = useState<"asc" | "desc">("asc");
  const [subjectPageSize, setSubjectPageSize] = useState<number>(5);
  const [subjectPage, setSubjectPage] = useState<number>(1);

  // Timeline State
  const [timelineSearch, setTimelineSearch] = useState<string>("");
  const [timelineMonth, setTimelineMonth] = useState<string>(""); // "" = All
  const [timelineYear, setTimelineYear] = useState<string>(""); // "" = All
  const [timelineSort, setTimelineSort] = useState<string>("newest"); // newest | oldest
  const [timelinePage, setTimelinePage] = useState<number>(1);
  const timelineLimit = 5;

  // Chart Refs
  const subjectChartRef = useRef<HTMLDivElement>(null);
  const accuracyTrendChartRef = useRef<HTMLDivElement>(null);
  const activeCharts = useRef<any>({});

  const fetchPerformanceData = () => {
    setLoading(true);
    setError(null);
    // Request a large limit to retrieve all attempts in a single roundtrip for in-memory computations
    fetch("/api/student/performance/history?limit=1000")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load performance metrics");
        return res.json();
      })
      .then((json) => {
        const payload = json?.data || json || {};
        if (json.status === "success" || json.success) {
          setSummary(payload.summary || null);
          setTests(payload.tests?.data || payload.tests || payload.sessions || []);
          setWeeklyHours(payload.weekly_hours || [0, 0, 0, 0]);
        } else {
          throw new Error(json.message || json.error || "Failed to load metrics");
        }
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || "Failed to initialize performance dashboard.");
        setLoading(false);
      });
  };

  // 1. Fetch Complete Dataset on mount
  useEffect(() => {
    fetchPerformanceData();
  }, []);

  // 2. Filter tests based on Master Category & Timeframe (Day, Week, Month, Year, Custom)
  const getFilteredData = () => {
    if (!tests || tests.length === 0) return [];
    
    let base = tests;
    if (category === "mock") {
      base = tests.filter((t) => t.category === "mock" || (t.mock_session_type !== "quiz" && !t.test_name.toLowerCase().includes("quiz")));
    } else if (category === "quiz") {
      base = tests.filter((t) => t.category === "quiz" || t.mock_session_type === "quiz" || t.test_name.toLowerCase().includes("quiz"));
    }

    if (!base || base.length === 0) return [];

    const now = new Date();
    let cutoff: Date | null = null;

    if (timeframe === "day") {
      cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    } else if (timeframe === "week") {
      cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (timeframe === "month") {
      cutoff = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
    } else if (timeframe === "year") {
      cutoff = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
    } else if (timeframe === "custom") {
      if (!customStart || !customEnd) return base;
      const sDate = new Date(customStart);
      sDate.setHours(0, 0, 0, 0);
      const eDate = new Date(customEnd);
      eDate.setHours(23, 59, 59, 999);
      return base.filter((t) => {
        const d = new Date(t.completed_at);
        return d >= sDate && d <= eDate;
      });
    }

    if (!cutoff) return base;
    return base.filter((t) => new Date(t.completed_at) >= cutoff);
  };

  const filteredTests = getFilteredData();

  // Dynamic KPI Card Calculations
  const calculatedKPIs = React.useMemo(() => {
    if (filteredTests.length === 0) {
      return { attempted: 0, completed: 0, score: "0%", accuracy: "0%", hours: "0.0 hrs", rank: "N/A" };
    }
    const attempted = filteredTests.length;
    const completed = filteredTests.filter((t) => t.status === "passed" || t.status === "completed").length;
    
    const sumScore = filteredTests.reduce((sum, t) => sum + Number(t.score_pct || 0), 0);
    const avgScore = Math.round(sumScore / attempted);

    const sumAccuracy = filteredTests.reduce((sum, t) => sum + Number(t.accuracy !== undefined ? t.accuracy : (t.score_pct || 0)), 0);
    const avgAccuracy = Math.round(sumAccuracy / attempted);

    // Sum mock duration (approximate study hours in selected timeframe)
    const sumMins = filteredTests.reduce((sum, t) => sum + Number(t.duration_mins || 0), 0);
    const hrs = (sumMins / 60).toFixed(1);

    // Get the estimated rank from the latest attempt or calculate it dynamically
    const estRanks = filteredTests.map((t) => t.estimated_rank).filter(r => r && r !== "N/A");
    const latestEstRank = estRanks.length > 0 ? estRanks[0] : (avgAccuracy > 0 ? `#${Math.max(1, Math.round(500 - (avgAccuracy * 4.9)))}` : "N/A");

    return {
      attempted,
      completed,
      score: `${avgScore}%`,
      accuracy: `${avgAccuracy}%`,
      hours: `${hrs} hrs`,
      rank: latestEstRank
    };
  }, [filteredTests]);

  // 3. Render Heatmap Calendar Days
  const getCalendarDays = () => {
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const firstDayIndex = new Date(calYear, calMonth, 1).getDay();
    const calendarDays = [];

    // Prior Month Fill
    const prevMonthDays = new Date(calYear, calMonth, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      calendarDays.push({ day: prevMonthDays - i, isCurrentMonth: false, dateStr: "" });
    }

    // Current Month Days
    for (let i = 1; i <= daysInMonth; i++) {
      const monthStr = String(calMonth + 1).padStart(2, "0");
      const dayStr = String(i).padStart(2, "0");
      const dateStr = `${calYear}-${monthStr}-${dayStr}`;
      calendarDays.push({ day: i, isCurrentMonth: true, dateStr });
    }

    // Next Month Fill
    const totalCells = calendarDays.length;
    const nextMonthCells = totalCells <= 35 ? 35 - totalCells : 42 - totalCells;
    for (let i = 1; i <= nextMonthCells; i++) {
      calendarDays.push({ day: i, isCurrentMonth: false, dateStr: "" });
    }

    return calendarDays;
  };

  const calendarDays = getCalendarDays();

  // Match test status and score range to Calendar Heat colors
  const getCalendarDayColor = (dateStr: string) => {
    if (!dateStr) return "bg-transparent pointer-events-none";
    const dayTests = tests.filter((t) => new Date(t.completed_at).toDateString() === new Date(dateStr).toDateString());
    if (dayTests.length === 0) {
      return "bg-slate-50 dark:bg-[#0b1220] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-500 dark:text-slate-400";
    }

    // Find highest score percentage for heatmap color coding
    const maxScore = Math.max(...dayTests.map((t) => Number(t.score_pct || 0)));
    if (maxScore >= 90) {
      return "bg-emerald-500/20 text-emerald-450 border border-emerald-500/50 hover:bg-emerald-500/35 shadow-[inset_0_0_6px_rgba(16,185,129,0.1)]";
    } else if (maxScore >= 75) {
      return "bg-indigo-500/20 text-indigo-400 border border-indigo-500/50 hover:bg-indigo-500/35 shadow-[inset_0_0_6px_rgba(99,102,241,0.1)]";
    } else if (maxScore >= 50) {
      return "bg-amber-500/20 text-amber-400 border border-amber-500/50 hover:bg-amber-500/35 shadow-[inset_0_0_6px_rgba(245,158,11,0.1)]";
    }
    return "bg-rose-500/20 text-rose-400 border border-rose-500/50 hover:bg-rose-500/35 shadow-[inset_0_0_6px_rgba(244,63,94,0.1)]";
  };

  const handleSelectCalDate = (dateStr: string) => {
    if (!dateStr) return;
    setSelectedCalDate(dateStr);
    const dayTests = tests.filter((t) => new Date(t.completed_at).toDateString() === new Date(dateStr).toDateString());
    setCalDateDetails(dayTests);
  };

  const navigateCalendarMonth = (direction: number) => {
    let nextMonth = calMonth + direction;
    let nextYear = calYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear--;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear++;
    }
    setCalMonth(nextMonth);
    setCalYear(nextYear);
  };

  // 4. Compare Section Metrics (Aggregations)
  const getCompareMetrics = () => {
    if (!tests || tests.length === 0) return { current: null, prior: null, currentLabel: "Current", priorLabel: "Prior" };

    const computeSet = (tList: any[]) => {
      if (tList.length === 0) return { count: 0, avgScore: 0, accuracy: 0, hours: 0 };
      const count = tList.length;
      const avgScore = Math.round(tList.reduce((sum, t) => sum + Number(t.score_pct || 0), 0) / count);
      const accuracy = avgScore; // Map score percentage as average correctness accuracy
      const hours = Math.round((tList.reduce((sum, t) => sum + Number(t.duration_mins || 0), 0) / 60) * 10) / 10;
      return { count, avgScore, accuracy, hours };
    };

    if (comparePeriod === "mock_vs_quiz") {
      const mockList = tests.filter((t) => t.category === "mock" || (t.mock_session_type !== "quiz" && !t.test_name.toLowerCase().includes("quiz")));
      const quizList = tests.filter((t) => t.category === "quiz" || t.mock_session_type === "quiz" || t.test_name.toLowerCase().includes("quiz"));
      return {
        current: computeSet(mockList),
        prior: computeSet(quizList),
        currentLabel: "Mock Sessions",
        priorLabel: "Quiz Sessions",
      };
    }

    const now = Date.now();
    let currentCutoff = 0, priorCutoff = 0, periodMs = 0;

    if (comparePeriod === "day") {
      periodMs = 24 * 60 * 60 * 1000;
    } else if (comparePeriod === "week") {
      periodMs = 7 * 24 * 60 * 60 * 1000;
    } else if (comparePeriod === "month") {
      periodMs = 30 * 24 * 60 * 60 * 1000;
    } else if (comparePeriod === "year") {
      periodMs = 365 * 24 * 60 * 60 * 1000;
    }

    currentCutoff = now - periodMs;
    priorCutoff = now - 2 * periodMs;

    const currentPeriodTests = tests.filter((t) => {
      const time = new Date(t.completed_at).getTime();
      return time >= currentCutoff && time <= now;
    });

    const priorPeriodTests = tests.filter((t) => {
      const time = new Date(t.completed_at).getTime();
      return time >= priorCutoff && time < currentCutoff;
    });

    return {
      current: computeSet(currentPeriodTests),
      prior: computeSet(priorPeriodTests),
      currentLabel: "Current Period",
      priorLabel: "Prior Period",
    };
  };

  const compareData = getCompareMetrics();

  // 5. Subject statistics aggregation
  const getSubjectStatistics = () => {
    if (filteredTests.length === 0) return [];
    const subjectsMap: Record<string, any> = {};

    filteredTests.forEach((t) => {
      const sub = t.subject || "Mathematics";
      if (!subjectsMap[sub]) {
        subjectsMap[sub] = { subject: sub, attempts: 0, totalScore: 0, highest: 0, lowest: 100, scores: [] };
      }
      const score = Number(t.score_pct || 0);
      subjectsMap[sub].attempts++;
      subjectsMap[sub].totalScore += score;
      if (score > subjectsMap[sub].highest) subjectsMap[sub].highest = score;
      if (score < subjectsMap[sub].lowest) subjectsMap[sub].lowest = score;
      subjectsMap[sub].scores.push(score);
    });

    const statsArray = Object.keys(subjectsMap).map((key) => {
      const s = subjectsMap[key];
      const avg_score = Math.round(s.totalScore / s.attempts);
      
      // Compute growth percentage (comparing the latest attempt to the first attempt)
      let growth = 0;
      if (s.scores.length >= 2) {
        growth = s.scores[0] - s.scores[s.scores.length - 1]; // reverse chronological
      }

      return {
        subject: s.subject,
        attempts: s.attempts,
        avg_score,
        highest: s.highest,
        lowest: s.lowest === 100 ? 0 : s.lowest,
        avg_accuracy: avg_score,
        growth: Math.round(growth)
      };
    });

    // Search Filter
    let result = statsArray;
    if (subjectSearch.trim() !== "") {
      result = result.filter((s) => s.subject.toLowerCase().includes(subjectSearch.toLowerCase()));
    }

    // Sort table rows
    result.sort((a: any, b: any) => {
      let valA = a[subjectSortField];
      let valB = b[subjectSortField];

      if (typeof valA === "string") {
        return subjectSortOrder === "asc"
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      }

      return subjectSortOrder === "asc" ? valA - valB : valB - valA;
    });

    return result;
  };

  const subjectStats = getSubjectStatistics();
  
  // Table Pagination
  const totalSubjectPages = Math.max(1, Math.ceil(subjectStats.length / subjectPageSize));
  const paginatedSubjectStats = subjectStats.slice(
    (subjectPage - 1) * subjectPageSize,
    subjectPage * subjectPageSize
  );

  const toggleSubjectSort = (field: string) => {
    if (subjectSortField === field) {
      setSubjectSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSubjectSortField(field);
      setSubjectSortOrder("asc");
    }
    setSubjectPage(1);
  };

  // 6. Timeline attempts list (filtered in memory)
  const getTimelineData = () => {
    let result = [...tests];

    // Search filter
    if (timelineSearch.trim() !== "") {
      result = result.filter((t) => t.test_name.toLowerCase().includes(timelineSearch.toLowerCase()));
    }

    // Month filter
    if (timelineMonth !== "") {
      result = result.filter((t) => {
        const d = new Date(t.completed_at);
        return String(d.getMonth() + 1) === timelineMonth;
      });
    }

    // Year filter
    if (timelineYear !== "") {
      result = result.filter((t) => {
        const d = new Date(t.completed_at);
        return String(d.getFullYear()) === timelineYear;
      });
    }

    // Sort order
    result.sort((a, b) => {
      const timeA = new Date(a.completed_at).getTime();
      const timeB = new Date(b.completed_at).getTime();
      return timelineSort === "newest" ? timeB - timeA : timeA - timeB;
    });

    return result;
  };

  const timelineTests = getTimelineData();
  const totalTimelinePages = Math.max(1, Math.ceil(timelineTests.length / timelineLimit));
  const paginatedTimeline = timelineTests.slice(
    (timelinePage - 1) * timelineLimit,
    timelinePage * timelineLimit
  );

  // Gather unique years from data for filters
  const uniqueAttemptYears = React.useMemo(() => {
    const years = tests.map((t) => new Date(t.completed_at).getFullYear());
    return Array.from(new Set(years)).sort((a, b) => b - a);
  }, [tests]);

  // 7. ApexCharts dynamic loaders (runs on client side)
  useEffect(() => {
    if (loading || tests.length === 0) return;

    // Load ApexCharts dynamically
    import("apexcharts").then((module) => {
      const ApexCharts = module.default;
      const isDark = document.documentElement.classList.contains("dark");
      const gridBorder = isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
      const textFill = isDark ? "#92adc9" : "#64748b";
      const themeMode = isDark ? "dark" : "light";

      // ── 7a. Subject performance analytics Bar Chart
      if (subjectChartRef.current) {
        // Prepare data for bar chart
        const stats = getSubjectStatistics().slice(0, 5);
        const categories = stats.map(s => s.subject.substring(0, 10));
        const avgScores = stats.map(s => s.avg_score);

        const barOptions: any = {
          series: [{ name: "Average Score", data: avgScores }],
          chart: { type: "bar", height: 220, toolbar: { show: false }, background: "transparent" },
          colors: ["#7C4DFF"],
          plotOptions: { bar: { borderRadius: 6, columnWidth: "40%", distributed: true } },
          grid: { borderColor: gridBorder },
          xaxis: { categories, labels: { style: { colors: textFill, fontSize: "9px" } } },
          yaxis: { max: 100, labels: { style: { colors: textFill, fontSize: "9px" }, formatter: (v: number) => `${v}%` } },
          legend: { show: false },
          tooltip: { theme: themeMode }
        };

        if (activeCharts.current.subject) {
          activeCharts.current.subject.destroy();
        }
        activeCharts.current.subject = new ApexCharts(subjectChartRef.current, barOptions);
        activeCharts.current.subject.render();
      }

      // ── 7b. Accuracy Trend Line Chart (Accuracy rate per attempt over time)
      if (accuracyTrendChartRef.current) {
        const sorted = [...filteredTests].sort((a, b) => new Date(a.completed_at).getTime() - new Date(b.completed_at).getTime());
        const labels = sorted.map((t, idx) => t.test_name ? t.test_name.substring(0, 8) + "..." : `Mock ${idx + 1}`);
        const accuracies = sorted.map(t => Math.round(Number(t.score_pct || 0)));

        const lineOptions: any = {
          series: [{ name: "Accuracy Rate", data: accuracies }],
          chart: { type: "line", height: 300, toolbar: { show: false }, background: "transparent" },
          colors: ["#10b981"],
          stroke: { curve: "smooth", width: 3 },
          grid: { borderColor: gridBorder },
          markers: { size: 4, colors: ["#10b981"], strokeColors: ["#fff"], strokeWidth: 2 },
          xaxis: { categories: labels, labels: { style: { colors: textFill, fontSize: "9px" } } },
          yaxis: { max: 100, min: 0, labels: { style: { colors: textFill, fontSize: "9px" }, formatter: (v: number) => `${v}%` } },
          tooltip: { theme: themeMode }
        };

        if (activeCharts.current.accuracy) {
          activeCharts.current.accuracy.destroy();
        }
        activeCharts.current.accuracy = new ApexCharts(accuracyTrendChartRef.current, lineOptions);
        activeCharts.current.accuracy.render();
      }
    });

    return () => {
      // Clean up charts on unmount
      Object.keys(activeCharts.current).forEach((key) => {
        if (activeCharts.current[key]) {
          try {
            activeCharts.current[key].destroy();
          } catch (e) {}
        }
      });
    };
  }, [loading, tests, timeframe, customStart, customEnd]);

  // Export PDF trigger (print standard layout styled clean)
  const handlePerformanceExport = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="p-6 md:p-8 w-full">
        <PerformancePageSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto text-center py-16 space-y-6 text-slate-200 border border-rose-500/20 bg-rose-500/5 p-8 rounded-2xl shadow-2xl backdrop-blur-xl my-12" aria-busy="false">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto animate-pulse" />
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-white uppercase tracking-wider">Unable to load performance data</h2>
          <p className="text-xs text-slate-400 leading-relaxed max-w-[280px] mx-auto">
            Something went wrong while loading your performance analytics. Please verify your connection or try again.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
          <button
            onClick={fetchPerformanceData}
            className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
          >
            Retry
          </button>
          <Link
            href="/student/mocks"
            className="w-full sm:w-auto text-center px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors shadow-lg shadow-indigo-650/20 cursor-pointer"
          >
            Execute Mock
          </Link>
        </div>
      </div>
    );
  }

  if (!tests || tests.length === 0) {
    return (
      <div className="max-w-md mx-auto text-center py-16 space-y-6 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/40 p-8 rounded-2xl shadow-xl backdrop-blur-xl my-12">
        <Bookmark className="w-12 h-12 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white uppercase tracking-wider">No Performance Data Yet</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-[280px] mx-auto">
            Complete your first mock test to populate your performance analytics.
          </p>
        </div>
        <Link
          href="/student/mocks"
          className="inline-block px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors shadow-lg shadow-indigo-650/20 cursor-pointer animate-pulse"
        >
          Execute Mock
        </Link>
      </div>
    );
  }

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  return (
    <div className="space-y-6 text-slate-800 dark:text-slate-200">
      
      {/* ── Title Header & Timeframe selectors ────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-none font-display">Performance Intelligence</h1>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-widest font-bold font-sans">
            Enterprise Analytics, Real-time Strengths, and Adaptive Goals
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 select-none">
          {/* Category Tabs: All, Mock, Quiz */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 gap-0.5">
            {[
              { id: "all", label: "All Sessions" },
              { id: "mock", label: "Mock Tests" },
              { id: "quiz", label: "Quizzes" },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setCategory(cat.id as any)}
                className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wide transition-all cursor-pointer ${
                  category === cat.id
                    ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/30"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Timeframe selector toggles */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 gap-0.5">
            {["day", "week", "month", "year", "custom"].map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wide transition-all cursor-pointer ${
                  timeframe === tf
                    ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/30"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Custom Date Pickers */}
          {timeframe === "custom" && (
            <div className="flex items-center gap-1.5 animate-scale-in">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-2.5 text-[10px] text-slate-800 dark:text-slate-300 font-bold focus:ring-1 focus:ring-indigo-500 outline-none transition-all cursor-pointer"
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-2.5 text-[10px] text-slate-800 dark:text-slate-300 font-bold focus:ring-1 focus:ring-indigo-500 outline-none transition-all cursor-pointer"
              />
            </div>
          )}

          {/* Export PDF Button */}
          <button
            onClick={handlePerformanceExport}
            className="cursor-pointer p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-all flex items-center gap-1.5 text-xs font-semibold select-none shadow-sm"
            aria-label="Export PDF"
          >
            <Download size={13} className="text-indigo-600 dark:text-indigo-400" />
            <span className="hidden sm:inline">Export PDF</span>
          </button>
        </div>
      </div>

      {/* ── KPI cards list (Row 1) ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* KPI 1: Attempted */}
        <div className="bg-white dark:bg-[#0b1220]/60 border border-slate-200 dark:border-slate-800/80 p-4 rounded-2xl relative overflow-hidden group hover:border-indigo-500/40 transition-all shadow-sm min-w-0">
          <div className="absolute -right-3 -top-3 w-16 h-16 bg-indigo-500/5 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
            <BookOpen className="w-8 h-8 text-indigo-500/20" />
          </div>
          <p className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none">Total Attempts</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">{calculatedKPIs.attempted}</span>
          </div>
          <p className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wide">
            {category === "mock" ? "Mock Tests" : category === "quiz" ? "Quizzes" : "All Sessions"}
          </p>
        </div>

        {/* KPI 2: Completed Assessments */}
        <div className="bg-white dark:bg-[#0b1220]/60 border border-slate-200 dark:border-slate-800/80 p-4 rounded-2xl relative overflow-hidden group hover:border-teal-500/40 transition-all shadow-sm min-w-0">
          <div className="absolute -right-3 -top-3 w-16 h-16 bg-teal-500/5 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
            <CheckCircle2 className="w-8 h-8 text-teal-500/20" />
          </div>
          <p className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none">Completed</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">{calculatedKPIs.completed}</span>
          </div>
          <p className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wide">Sessions Finalized</p>
        </div>

        {/* KPI 3: Average Score */}
        <div className="bg-white dark:bg-[#0b1220]/60 border border-slate-200 dark:border-slate-800/80 p-4 rounded-2xl relative overflow-hidden group hover:border-blue-500/40 transition-all shadow-sm min-w-0">
          <div className="absolute -right-3 -top-3 w-16 h-16 bg-blue-500/5 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
            <Award className="w-8 h-8 text-blue-500/20" />
          </div>
          <p className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none">Average Score</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">{calculatedKPIs.score}</span>
          </div>
          <p className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wide">Mean Score %</p>
        </div>

        {/* KPI 4: Average Accuracy */}
        <div className="bg-white dark:bg-[#0b1220]/60 border border-slate-200 dark:border-slate-800/80 p-4 rounded-2xl relative overflow-hidden group hover:border-emerald-500/40 transition-all shadow-sm min-w-0">
          <div className="absolute -right-3 -top-3 w-16 h-16 bg-emerald-500/5 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
            <Award className="w-8 h-8 text-emerald-500/20" />
          </div>
          <p className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none">Average Accuracy</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">{calculatedKPIs.accuracy}</span>
          </div>
          <p className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wide">Target 85%+</p>
        </div>

        {/* KPI 5: Total Study Time */}
        <div className="bg-white dark:bg-[#0b1220]/60 border border-slate-200 dark:border-slate-800/80 p-4 rounded-2xl relative overflow-hidden group hover:border-purple-500/40 transition-all shadow-sm min-w-0">
          <div className="absolute -right-3 -top-3 w-16 h-16 bg-purple-500/5 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
            <Clock className="w-8 h-8 text-purple-500/20" />
          </div>
          <p className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none">Total Study Time</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">{calculatedKPIs.hours}</span>
          </div>
          <p className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wide">Logged Hours</p>
        </div>
      </div>

      {/* ── Calendar & Compare widgets (Row 2) ───────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        
        {/* Performance Calendar Widget */}
        <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 flex items-center justify-between">
            <div className="flex items-center gap-2 select-none">
              <CalendarIcon className="text-indigo-600 dark:text-indigo-400 w-4 h-4" />
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Performance Calendar</h3>
            </div>
            <div className="flex items-center gap-1.5 select-none">
              <button
                onClick={() => navigateCalendarMonth(-1)}
                className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ChevronLeft size={12} />
              </button>
              <span className="text-[10px] font-black text-slate-900 dark:text-white px-2 uppercase tracking-wider">
                {monthNames[calMonth]} {calYear}
              </span>
              <button
                onClick={() => navigateCalendarMonth(1)}
                className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ChevronRight size={12} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 flex-1 min-h-0">
            {/* Heat map grid */}
            <div className="sm:col-span-8 p-4 flex flex-col justify-between space-y-3">
              <div className="grid grid-cols-7 text-center text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest border-b border-slate-200 dark:border-slate-800 pb-2">
                <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
              </div>
              <div className="grid grid-cols-7 gap-1.5 flex-1 min-h-[200px]">
                {calendarDays.map((cell, idx) => (
                  <button
                    key={idx}
                    disabled={!cell.isCurrentMonth}
                    onClick={() => handleSelectCalDate(cell.dateStr)}
                    className={`h-8 w-full rounded-lg text-xs font-bold flex items-center justify-center transition-all ${
                      cell.isCurrentMonth
                        ? `${getCalendarDayColor(cell.dateStr)} cursor-pointer`
                        : "bg-transparent text-slate-300 dark:text-slate-800 pointer-events-none"
                    } ${selectedCalDate === cell.dateStr ? "ring-2 ring-indigo-500" : ""}`}
                  >
                    {cell.day}
                  </button>
                ))}
              </div>
              {/* Legend scale */}
              <div className="flex items-center justify-start gap-3.5 pt-3 border-t border-slate-200 dark:border-slate-800 flex-wrap text-[8px] font-black text-slate-500 dark:text-slate-400 select-none">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-emerald-500/20 border border-emerald-500/40"></span>
                  <span>90-100%</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-indigo-500/20 border border-indigo-500/40"></span>
                  <span>75-89%</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-amber-500/20 border border-amber-500/40"></span>
                  <span>50-74%</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-rose-500/20 border border-rose-500/40"></span>
                  <span>&lt;50%</span>
                </div>
              </div>
            </div>

            {/* Agenda Panel details */}
            <div className="sm:col-span-4 p-4 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/5 flex flex-col justify-between">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
                <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest block">Selected Date</span>
                <h4 className="text-xs font-black text-slate-900 dark:text-white mt-0.5 leading-none">
                  {selectedCalDate ? new Date(selectedCalDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Click a date"}
                </h4>
              </div>

              <div className="flex-1 mt-3 space-y-2 overflow-y-auto max-h-[190px] pr-0.5 no-scrollbar">
                {selectedCalDate ? (
                  calDateDetails.length > 0 ? (
                    calDateDetails.map((t, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 flex flex-col gap-1 shadow-sm">
                        <p className="text-[10px] font-extrabold text-slate-900 dark:text-white truncate leading-none">{t.test_name}</p>
                        <div className="flex justify-between items-center text-[9px] font-bold text-slate-600 dark:text-slate-400 mt-1">
                          <span>Accuracy: {t.score_pct}%</span>
                          <span className={`px-1.5 py-0.5 rounded text-[8px] uppercase font-black ${
                            t.status === "passed" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450" : "bg-rose-500/10 text-rose-600 dark:text-rose-450"
                          }`}>{t.status}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 italic py-4">No attempts recorded on this date.</p>
                  )
                ) : (
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 italic py-4">Select a date highlighted in the heatmap calendar.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Compare Performance Widget */}
        <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-sm flex flex-col space-y-4 p-4 justify-between">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 flex-wrap gap-2 select-none">
            <div className="flex items-center gap-2">
              <TrendingUp className="text-indigo-600 dark:text-indigo-400 w-4 h-4" />
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Compare Performance</h3>
            </div>
            <div className="relative">
              <select
                value={comparePeriod}
                onChange={(e) => setComparePeriod(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-1 px-2.5 text-[9px] text-slate-700 dark:text-slate-300 font-bold outline-none cursor-pointer appearance-none pr-6"
              >
                <option value="mock_vs_quiz">Mock Sessions vs Quiz Sessions</option>
                <option value="day">Today vs Yesterday</option>
                <option value="week">This Week vs Last Week</option>
                <option value="month">This Month vs Last Month</option>
                <option value="year">This Year vs Last Year</option>
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 w-3 h-3 pointer-events-none" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 flex-1">
            {/* Current / Mode 1 Summary */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/10 space-y-3 flex flex-col justify-between min-w-0 shadow-sm">
              <div>
                <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 tracking-wider truncate block">{compareData.currentLabel}</span>
                <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{compareData.current?.count || 0}</p>
                <p className="text-[9px] text-slate-500 dark:text-slate-400 mt-1 uppercase font-semibold">Sessions Completed</p>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                <p className="flex justify-between"><span>Avg Score:</span><span className="text-slate-900 dark:text-white font-extrabold">{compareData.current?.avgScore}%</span></p>
                <p className="flex justify-between"><span>Accuracy:</span><span className="text-slate-900 dark:text-white font-extrabold">{compareData.current?.accuracy}%</span></p>
                <p className="flex justify-between"><span>Study Hrs:</span><span className="text-slate-900 dark:text-white font-extrabold">{compareData.current?.hours}h</span></p>
              </div>
            </div>

            {/* Prior / Mode 2 Summary */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/10 space-y-3 flex flex-col justify-between min-w-0 shadow-sm">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider truncate block">{compareData.priorLabel}</span>
                <p className="text-2xl font-black text-slate-700 dark:text-slate-300 mt-1 leading-none">{compareData.prior?.count || 0}</p>
                <p className="text-[9px] text-slate-500 dark:text-slate-400 mt-1 uppercase font-semibold">Sessions Completed</p>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                <p className="flex justify-between"><span>Avg Score:</span><span className="text-slate-700 dark:text-slate-300 font-extrabold">{compareData.prior?.avgScore}%</span></p>
                <p className="flex justify-between"><span>Accuracy:</span><span className="text-slate-700 dark:text-slate-300 font-extrabold">{compareData.prior?.accuracy}%</span></p>
                <p className="flex justify-between"><span>Study Hrs:</span><span className="text-slate-700 dark:text-slate-300 font-extrabold">{compareData.prior?.hours}h</span></p>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* ── Subject Performance Analytics (Row 3) ────────────────── */}
      <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-6 flex flex-col shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 flex-wrap gap-3 select-none">
          <div className="flex items-center gap-2">
            <Activity className="text-indigo-600 dark:text-indigo-400 w-4 h-4" />
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Subject Performance Analytics</h3>
          </div>
        </div>
        
        {/* Bar Chart */}
        <div className="relative h-[220px] w-full min-h-0">
          <div ref={subjectChartRef} className="w-full h-full"></div>
        </div>

        {/* Statistical Table details */}
        <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex-grow">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h4 className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">Subject Statistics</h4>
            <div className="relative w-full sm:w-64 select-text">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 w-3.5 h-3.5" />
              <input
                type="text"
                value={subjectSearch}
                onChange={(e) => { setSubjectSearch(e.target.value); setSubjectPage(1); }}
                placeholder="Search subject..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:border-indigo-600 outline-none transition-all placeholder-slate-400 dark:placeholder-slate-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto w-full relative">
            <table className="w-full text-left border-collapse min-w-[600px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest bg-slate-50 dark:bg-slate-950/20 select-none">
                  {["subject", "attempts", "avg_score", "highest", "lowest", "avg_accuracy", "growth"].map((field) => {
                    const labelMap: Record<string, string> = {
                      subject: "Subject",
                      attempts: "Attempts",
                      avg_score: "Avg Score",
                      highest: "Highest",
                      lowest: "Lowest",
                      avg_accuracy: "Accuracy",
                      growth: "Trend"
                    };
                    return (
                      <th
                        key={field}
                        onClick={() => toggleSubjectSort(field)}
                        className={`py-3 px-4 cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors ${field !== "subject" ? "text-center" : ""}`}
                      >
                        {labelMap[field]}{" "}
                        <span className="text-[8px] text-slate-400 dark:text-slate-600 font-normal">
                          {subjectSortField === field ? (subjectSortOrder === "asc" ? "▲" : "▼") : "↕"}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {paginatedSubjectStats.length > 0 ? (
                  paginatedSubjectStats.map((s, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-900/20 text-slate-700 dark:text-slate-300 font-medium">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{s.subject}</td>
                      <td className="py-3 px-4 text-center">{s.attempts}</td>
                      <td className="py-3 px-4 text-center">{s.avg_score}%</td>
                      <td className="py-3 px-4 text-center">{s.highest}%</td>
                      <td className="py-3 px-4 text-center">{s.lowest}%</td>
                      <td className="py-3 px-4 text-center">{s.avg_accuracy}%</td>
                      <td className={`py-3 px-4 text-center font-bold ${s.growth >= 0 ? "text-emerald-600 dark:text-emerald-450" : "text-rose-600 dark:text-rose-450"}`}>
                        {s.growth >= 0 ? `+${s.growth}%` : `${s.growth}%`}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500 dark:text-slate-400 italic">No subject matches found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Table Pagination */}
          <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-800 flex-wrap gap-2 text-xs select-none">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-500 dark:text-slate-400">Page {subjectPage} of {totalSubjectPages}</span>
              <div className="relative">
                <select
                  value={subjectPageSize}
                  onChange={(e) => { setSubjectPageSize(Number(e.target.value)); setSubjectPage(1); }}
                  className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[9px] font-bold text-slate-700 dark:text-slate-400 rounded p-1 appearance-none pr-6 cursor-pointer"
                >
                  <option value={5}>5 Rows</option>
                  <option value={10}>10 Rows</option>
                  <option value={20}>20 Rows</option>
                </select>
                <ChevronDown className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 w-2.5 h-2.5 pointer-events-none" />
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                disabled={subjectPage === 1}
                onClick={() => setSubjectPage(p => p - 1)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                Prev
              </button>
              <button
                disabled={subjectPage === totalSubjectPages}
                onClick={() => setSubjectPage(p => p + 1)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Performance Timeline and Accuracy Trend (Row 4) ──────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Performance Timeline (attempts history paginated) */}
        <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 lg:col-span-7 flex flex-col space-y-6 shadow-sm">
          <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="space-y-0.5 select-none">
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Performance Timeline</h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">History of mock attempts with Pagination, Search, and Sort Filters.</p>
            </div>
            <div className="relative w-full sm:w-56 select-text">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 w-3.5 h-3.5" />
              <input
                type="text"
                value={timelineSearch}
                onChange={(e) => { setTimelineSearch(e.target.value); setTimelinePage(1); }}
                placeholder="Search mock test..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:border-indigo-600 outline-none transition-all placeholder-slate-400 dark:placeholder-slate-600"
              />
            </div>
          </div>

          {/* Filters Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-950/20 p-4 rounded-xl border border-slate-200 dark:border-slate-800 select-none">
            <div className="space-y-1">
              <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block">Month</label>
              <div className="relative">
                <select
                  value={timelineMonth}
                  onChange={(e) => { setTimelineMonth(e.target.value); setTimelinePage(1); }}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs font-bold text-slate-900 dark:text-white outline-none cursor-pointer appearance-none pr-8"
                >
                  <option value="">All Months</option>
                  {monthNames.map((m, idx) => (
                    <option key={idx} value={String(idx + 1)}>{m.substring(0, 3)}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3 h-3 pointer-events-none" />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block">Year</label>
              <div className="relative">
                <select
                  value={timelineYear}
                  onChange={(e) => { setTimelineYear(e.target.value); setTimelinePage(1); }}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs font-bold text-slate-900 dark:text-white outline-none cursor-pointer appearance-none pr-8"
                >
                  <option value="">All Years</option>
                  {uniqueAttemptYears.map((yr) => (
                    <option key={yr} value={String(yr)}>{yr}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3 h-3 pointer-events-none" />
              </div>
            </div>

            <div className="space-y-1 col-span-2 sm:col-span-1">
              <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block">Sort Order</label>
              <div className="relative">
                <select
                  value={timelineSort}
                  onChange={(e) => { setTimelineSort(e.target.value); setTimelinePage(1); }}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs font-bold text-slate-900 dark:text-white outline-none cursor-pointer appearance-none pr-8"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3 h-3 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Timeline List cards */}
          <div className="space-y-3 overflow-y-auto max-h-[360px] pr-0.5 no-scrollbar">
            {paginatedTimeline.length > 0 ? (
              paginatedTimeline.map((item, idx) => (
                <div key={idx} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-850 bg-slate-50/70 dark:bg-slate-900/10 hover:border-indigo-500/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.test_name}</p>
                    <p className="text-[9px] text-slate-500 dark:text-slate-400">
                      {new Date(item.completed_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} · {item.subject}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 select-none">
                    <span className="text-xs font-black text-slate-900 dark:text-white">{Math.round(item.score_pct)}%</span>
                    <span className={`px-2 py-1 rounded-lg text-[9px] font-extrabold uppercase ${
                      item.status === "passed"
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 border border-emerald-500/20"
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-455 border border-rose-500/20"
                    }`}>{item.status}</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 italic py-6 text-center">No tests match timeline criteria.</p>
            )}
          </div>

          {/* Timeline Pagination footer */}
          <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-850 select-none">
            <button
              disabled={timelinePage === 1}
              onClick={() => setTimelinePage(p => p - 1)}
              className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-350 disabled:opacity-30 disabled:pointer-events-none text-[10px] font-extrabold uppercase transition-all cursor-pointer"
            >
              Prev
            </button>
            <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">
              Page {timelinePage} of {totalTimelinePages}
            </span>
            <button
              disabled={timelinePage === totalTimelinePages}
              onClick={() => setTimelinePage(p => p + 1)}
              className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-350 disabled:opacity-30 disabled:pointer-events-none text-[10px] font-extrabold uppercase transition-all cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>

        {/* Accuracy Trend (lg:col-span-5) */}
        <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 lg:col-span-5 flex flex-col space-y-6 shadow-sm h-full justify-between">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3 select-none">
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider leading-none">Accuracy Trend</h3>
            <p className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-1 uppercase font-semibold">Mock test accuracy progression (%)</p>
          </div>

          <div className="relative h-[300px] w-full min-h-0">
            <div ref={accuracyTrendChartRef} className="w-full h-full"></div>
          </div>
        </div>

      </div>

    </div>
  );
}
