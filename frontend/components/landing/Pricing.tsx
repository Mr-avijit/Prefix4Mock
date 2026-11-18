"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthGate } from "@/hooks/useAuthGate";
import { CheckCircle2, Sparkles, ArrowRight } from "lucide-react";
import { CatalogPlanItem, PlanComparisonRow } from "@/types/user-subscription";

const PRICING_TENURE_DATA: Record<
  string,
  {
    price: string;
    text: string;
    period: string;
    rate: string;
    badge: string | null;
    badgeClass: string;
    note: string;
  }
> = {
  "1m": {
    price: "₹199",
    text: "1 Month",
    period: "/ 1 month",
    rate: "₹199/month",
    badge: null,
    badgeClass: "hidden",
    note: "1 Month",
  },
  "3m": {
    price: "₹299",
    text: "3 Months",
    period: "/ 3 months",
    rate: "Only ₹99/month",
    badge: "Save 50%",
    badgeClass:
      "px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 inline-block",
    note: "3 Months • Save 50%",
  },
  "6m": {
    price: "₹399",
    text: "6 Months",
    period: "/ 6 months",
    rate: "Only ₹66/month",
    badge: "Save 66%",
    badgeClass:
      "px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-purple-500/10 text-purple-650 dark:text-purple-400 border border-purple-500/20 inline-block",
    note: "6 Months • Save 66%",
  },
  "12m": {
    price: "₹499",
    text: "12 Months",
    period: "/ 12 months",
    rate: "Only ₹41/month • Best Value",
    badge: "⭐ Recommended • Save 80%",
    badgeClass:
      "px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-indigo-600 to-purple-600 text-white border border-purple-400/40 shadow-md animate-pulse inline-block",
    note: "🏆 Most Popular — 82% learners choose this plan",
  },
};

const indexMap: Record<string, number> = { "1m": 0, "3m": 1, "6m": 2, "12m": 3 };

export default function Pricing() {
  const [activeTab, setActiveTab] = useState<"student" | "aspirant" | "expert">("student");
  const [studentTenures, setStudentTenures] = useState<string[]>(["12m", "12m", "12m"]);
  const [aspirantTenure, setAspirantTenure] = useState<string>("12m");
  const [showMoreExams, setShowMoreExams] = useState(false);

  // Dynamic Catalog Data from Backend
  const [dynamicPlans, setDynamicPlans] = useState<CatalogPlanItem[]>([]);
  const [comparisonMatrix, setComparisonMatrix] = useState<PlanComparisonRow[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(false);

  useEffect(() => {
    async function loadCatalog() {
      setIsLoadingPlans(true);
      try {
        const res = await fetch("/api/subscription/catalog");
        if (res.ok) {
          const data = await res.json();
          if (data?.data?.plans) {
            setDynamicPlans(data.data.plans);
            setComparisonMatrix(data.data.comparisonMatrix || []);
          }
        }
      } catch (e) {
        console.error("Failed to load backend pricing catalog:", e);
      } finally {
        setIsLoadingPlans(false);
      }
    }
    loadCatalog();
  }, []);

  const { roles } = useAuth();
  const { handleProtectedAction } = useAuthGate();

  const handleStartPrep = (targetRole?: string) => {
    const roleToUse = typeof targetRole === "string" ? targetRole : (roles.length > 0 ? roles[0].role_code : "student");
    handleProtectedAction(`/${roleToUse}/billing`);
  };

  const onStartPrep = () => handleStartPrep();

  const getGliderStyle = (tenure: string) => {
    const idx = indexMap[tenure] ?? 3;
    return {
      left: `calc(${idx * 25}% + 2px)`,
      width: "calc(25% - 4px)",
    };
  };

  const currentTabPlans = dynamicPlans.filter((p) => {
    if (activeTab === "expert") return p.visibilityType === "expert";
    if (activeTab === "student") return p.visibilityType === "student" || p.visibilityType === "both";
    if (activeTab === "aspirant") return p.visibilityType === "aspirant" || p.visibilityType === "both";
    return true;
  });

  return (
    <section id="pricing" className="py-20 bg-slate-50 dark:bg-slate-950 transition-colors duration-300 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <div className="text-center mb-12">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 inline-block mb-3">
            Pricing Plans
          </span>
          <h2 className="text-4xl font-extrabold text-slate-900 dark:text-white font-outfit tracking-tight">
            Simple, Transparent Pricing
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-xl mx-auto">
            Choose the perfect plan to boost your learning. Start practicing today with mock evaluations.
          </p>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="flex justify-center mb-12">
          <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl inline-flex relative isolate shrink-0">
            {/* Glider */}
            <div
              id="pricing-tab-glider"
              className="absolute top-1.5 left-1.5 w-[calc(33.333%-4px)] h-[calc(100%-12px)] bg-white dark:bg-slate-700 rounded-lg shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] z-0"
              style={{
                transform:
                  activeTab === "student"
                    ? "translateX(0)"
                    : activeTab === "aspirant"
                    ? "translateX(100%)"
                    : "translateX(200%)",
              }}
            />

            <button
              type="button"
              id="pricing-btn-student"
              onClick={() => setActiveTab("student")}
              className={`relative z-10 px-5 py-2 rounded-lg text-sm transition-colors duration-300 w-28 sm:w-32 cursor-pointer select-none text-center ${
                activeTab === "student"
                  ? "font-bold text-slate-900 dark:text-white"
                  : "font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              School
            </button>
            <button
              type="button"
              id="pricing-btn-aspirant"
              onClick={() => setActiveTab("aspirant")}
              className={`relative z-10 px-5 py-2 rounded-lg text-sm transition-colors duration-300 w-28 sm:w-32 cursor-pointer select-none text-center ${
                activeTab === "aspirant"
                  ? "font-bold text-slate-900 dark:text-white"
                  : "font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              Aspirant
            </button>
            <button
              type="button"
              id="pricing-btn-expert"
              onClick={() => setActiveTab("expert")}
              className={`relative z-10 px-5 py-2 rounded-lg text-sm transition-colors duration-300 w-28 sm:w-32 cursor-pointer select-none text-center ${
                activeTab === "expert"
                  ? "font-bold text-slate-900 dark:text-white"
                  : "font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              Faculty
            </button>
          </div>
        </div>

        {/* Dynamic Backend Plans (When available from Catalog API) */}
        {currentTabPlans.length > 0 && (
          <div className="mb-14">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
              {currentTabPlans.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-2xl bg-white dark:bg-slate-900 border p-6 flex flex-col justify-between shadow-md relative transition-all duration-300 hover:shadow-xl ${
                    plan.isRecommended
                      ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-indigo-500/10"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {plan.isRecommended && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-[10px] font-black uppercase tracking-widest px-3 py-0.5 rounded-full shadow-xs">
                      Recommended
                    </div>
                  )}
                  {plan.isPopular && !plan.isRecommended && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-500 text-white text-[10px] font-black uppercase tracking-widest px-3 py-0.5 rounded-full shadow-xs">
                      Most Popular
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <h4 className="text-xl font-black text-slate-900 dark:text-white">
                        {plan.name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 min-h-[32px]">
                        {plan.description || "Official program subscription tier."}
                      </p>
                    </div>

                    <div className="py-3 border-y border-slate-100 dark:border-slate-800 flex items-baseline gap-1">
                      <span className="text-3xl font-black text-slate-900 dark:text-white font-mono">
                        ₹{plan.price}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">
                        / {plan.durationDays} days
                      </span>
                    </div>

                    <div className="space-y-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Included Entitlements:
                      </span>
                      <ul className="space-y-2 text-xs">
                        {Object.entries(plan.permissions || {}).map(([k, v], idx) => {
                          if (!v) return null;
                          return (
                            <li key={idx} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span className="capitalize">{k.replace(/_/g, " ")}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-6 mt-4 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleStartPrep(plan.visibilityType === "expert" ? "expert" : activeTab)}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                        plan.isRecommended
                          ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/20"
                          : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white"
                      }`}
                    >
                      <span>Choose {plan.name}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Content Area Stack (Grid Stacking for zero layout shift) */}
        <div className="grid grid-cols-1 items-start">

          {/* STUDENT TAB CONTENT */}
          <div
            id="pricing-content-student"
            className={`col-start-1 row-start-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start max-w-6xl mx-auto transition-all duration-500 ease-out w-full ${activeTab === "student"
                ? "opacity-100 scale-100 z-10"
                : "opacity-0 scale-95 pointer-events-none z-0"
              }`}
          >
            {/* Card 1: Foundation */}
            {[
              {
                index: 0,
                label: "Foundation",
                title: "Foundation",
                desc: "Interactive learning & fundamentals practice (Class 1-4).",
                features: ["Mock Tests", "Practice Questions", "Performance Analytics", "Mobile Access"],
              },
              {
                index: 1,
                label: "Class 5-10",
                title: "Madhyamik Prep",
                desc: "Complete Madhyamik & secondary prep.",
                features: ["Subject-wise Mock Tests", "Previous Year Questions", "AI Analytics", "Performance Dashboard"],
              },
              {
                index: 2,
                label: "Class 11-12",
                title: "Higher Secondary Prep",
                desc: "Advanced tests for WBCHSE & entrance.",
                features: ["Stream-wise Preparation", "Chapter Tests", "Full Mock Tests", "AI Performance Report"],
              },
            ].map((card) => {
              const tenure = studentTenures[card.index];
              const data = PRICING_TENURE_DATA[tenure] ?? PRICING_TENURE_DATA["12m"];
              const isRecommended = tenure === "12m";

              return (
                <div
                  key={card.index}
                  id={`student-card-container-${card.index}`}
                  className={`pricing-card group relative rounded-2xl p-5 hover:shadow-xl hover:shadow-indigo-500/10 hover:-translate-y-1 transition-all duration-300 flex flex-col backdrop-blur-xl w-full ${isRecommended
                      ? "bg-white/95 dark:bg-slate-900 border-2 border-purple-500/80 dark:border-purple-500/80 shadow-2xl shadow-purple-500/20 scale-[1.02]"
                      : "bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800"
                    }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-955/60 text-indigo-655 dark:text-indigo-400 border border-indigo-200/50 dark:border-indigo-800/50">
                      {card.label}
                    </span>
                    {data.badge ? (
                      <span className={data.badgeClass}>{data.badge}</span>
                    ) : (
                      <span className="hidden"></span>
                    )}
                  </div>
                  <h4 className="text-xl font-bold text-slate-900 dark:text-white mb-0.5">{card.title}</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{card.desc}</p>

                  {/* Plan Duration Selector */}
                  <div className="mt-3 mb-3">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      <span>Plan Duration</span>
                      <span className="text-[10px] font-medium text-slate-400">{data.note}</span>
                    </div>
                    <div className="relative p-1 bg-slate-100 dark:bg-slate-950 rounded-full border border-slate-200 dark:border-white/5 shadow-inner flex items-center">
                      <div
                        className="absolute top-1 bottom-1 rounded-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 shadow-md shadow-indigo-500/30 transition-all duration-300 pointer-events-none"
                        style={getGliderStyle(tenure)}
                      />
                      {["1m", "3m", "6m", "12m"].map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            const newTenures = [...studentTenures];
                            newTenures[card.index] = key;
                            setStudentTenures(newTenures);
                          }}
                          className={`relative z-10 w-1/4 py-1.5 text-[11px] font-bold rounded-full transition-colors duration-300 text-center cursor-pointer ${tenure === key
                              ? "text-white font-extrabold"
                              : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                            }`}
                        >
                          {key.toUpperCase()}
                          {key === "12m" ? " ⭐" : ""}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Prominent Price Display */}
                  <div className="mb-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-800/80">
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tight transition-all duration-200">
                        {data.price}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">{data.period}</span>
                    </div>
                    <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">{data.rate}</div>
                    <p className="text-[10px] font-medium text-slate-400">Including GST</p>
                  </div>

                  {/* Feature List */}
                  <ul className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-350">
                    {card.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0 font-bold text-[9px]">
                          ✓
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  {/* CTA Button */}
                  <button
                    type="button"
                    onClick={onStartPrep}
                    className="w-full mt-6 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-all duration-300 shadow-md shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:-translate-y-0.5 active:scale-95 flex items-center justify-center gap-1.5 group shrink-0 cursor-pointer"
                  >
                    <span>Start Learning</span>
                    <svg className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path>
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>

          {/* ASPIRANT TAB CONTENT */}
          <div
            id="pricing-content-aspirant"
            className={`col-start-1 row-start-1 transition-all duration-500 ease-out w-full ${activeTab === "aspirant"
                ? "opacity-100 scale-100 z-10"
                : "opacity-0 scale-95 pointer-events-none z-0"
              }`}
          >
            <div className="max-w-5xl mx-auto group relative bg-white/80 dark:bg-slate-900/90 rounded-[24px] p-5 sm:p-7 md:p-8 border border-[#6D5BFF]/30 dark:border-[#6D5BFF]/40 hover:border-[#6D5BFF]/60 shadow-2xl shadow-indigo-500/10 hover:shadow-purple-500/20 backdrop-blur-2xl transition-all duration-500 hover:-translate-y-1 overflow-hidden w-full">
              {/* Radial glow accent */}
              <div className="absolute -top-24 -right-24 w-80 h-80 bg-purple-500/15 dark:bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">

                {/* LEFT COLUMN (65%) */}
                <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-500/10 text-purple-650 dark:text-purple-400 border border-purple-500/20 mb-2">
                      <span>🏷</span>
                      <span>AI All-In-One Pass</span>
                    </div>
                    <h4 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-outfit tracking-tight">
                      Competitive Exams
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                      One subscription. Unlimited access to every competitive exam.
                    </p>
                  </div>

                  {/* Supported Exams pill cloud */}
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Supported Exams</div>
                    <div className="flex flex-wrap items-center gap-1.5 cursor-default">
                      {[
                        { label: "WBCS", emoji: "🏛" },
                        { label: "WB Police", emoji: "👮" },
                        { label: "Railway", emoji: "🚂" },
                        { label: "SSC", emoji: "📚" },
                        { label: "Banking", emoji: "🏦" },
                        { label: "PSC", emoji: "📝" },
                      ].map((item) => (
                        <span
                          key={item.label}
                          className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 text-slate-700 dark:text-slate-200 shadow-sm transition-all hover:scale-105 hover:border-purple-500/40 inline-flex items-center gap-1"
                        >
                          {item.emoji} {item.label}
                        </span>
                      ))}

                      {showMoreExams && (
                        <>
                          {[
                            { label: "Primary TET", emoji: "🎓" },
                            { label: "Upper Primary TET", emoji: "📚" },
                            { label: "Food SI", emoji: "🥣" },
                            { label: "Clerkship", emoji: "📄" },
                            { label: "ICDS", emoji: "👶" },
                            { label: "Miscellaneous", emoji: "📁" },
                          ].map((item) => (
                            <span
                              key={item.label}
                              className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 text-slate-700 dark:text-slate-200 shadow-sm transition-all hover:scale-105 hover:border-purple-500/40 inline-flex items-center gap-1"
                            >
                              {item.emoji} {item.label}
                            </span>
                          ))}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowMoreExams(!showMoreExams)}
                        className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-605 dark:text-indigo-400 border border-indigo-500/20 shadow-sm inline-flex items-center gap-1 hover:bg-indigo-500/20 hover:scale-105 transition-all cursor-pointer"
                      >
                        <span>{showMoreExams ? "Show Less" : "+12 More Exams"}</span>
                      </button>
                    </div>

                    {/* Tiny stats */}
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400 pt-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                        <strong className="text-slate-900 dark:text-slate-200">120+</strong> Live Mocks
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">•</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                        <strong className="text-slate-900 dark:text-slate-200">6000+</strong> Questions
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">•</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        <strong className="text-slate-900 dark:text-slate-200">Weekly</strong> New Exams
                      </span>
                    </div>
                  </div>

                  {/* Included features */}
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                      Included Features
                    </div>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                      {[
                        "Unlimited Mock Tests",
                        "Previous Year Questions",
                        "AI Performance Analytics",
                        "Leaderboards",
                        "Weekly New Exams",
                        "Performance Dashboard",
                        "Mobile App",
                        "Desktop Access",
                      ].map((feat) => (
                        <li key={feat} className="flex items-center gap-2">
                          <span className="w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0 font-bold text-[10px]">
                            ✓
                          </span>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* RIGHT COLUMN (35%) */}
                <div className="lg:col-span-5">
                  <div className="p-5 sm:p-6 rounded-2xl bg-slate-50/90 dark:bg-slate-950/80 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between h-full space-y-4 shadow-inner relative overflow-hidden">
                    {/* Tenure Selector */}
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        <span>Select Plan</span>
                        {PRICING_TENURE_DATA[aspirantTenure]?.badge ? (
                          <span className={PRICING_TENURE_DATA[aspirantTenure].badgeClass}>
                            {PRICING_TENURE_DATA[aspirantTenure].badge}
                          </span>
                        ) : (
                          <span className="hidden"></span>
                        )}
                      </div>
                      <div className="relative p-1 bg-slate-100 dark:bg-slate-950 rounded-full border border-slate-200 dark:border-white/5 shadow-inner flex items-center">
                        <div
                          className="absolute top-1 bottom-1 rounded-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 shadow-md shadow-indigo-500/30 transition-all duration-300 pointer-events-none"
                          style={getGliderStyle(aspirantTenure)}
                        />
                        {["1m", "3m", "6m", "12m"].map((key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setAspirantTenure(key)}
                            className={`relative z-10 w-1/4 py-1.5 text-[11px] font-bold rounded-full transition-colors duration-300 text-center cursor-pointer ${aspirantTenure === key
                                ? "text-white font-extrabold"
                                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                              }`}
                          >
                            {key.toUpperCase()}
                            {key === "12m" ? " ⭐" : ""}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Price display */}
                    <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight transition-transform duration-200">
                          {PRICING_TENURE_DATA[aspirantTenure].price}
                        </span>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-650 dark:text-purple-305 border border-purple-500/30 shrink-0">
                          ⚡ Limited Time Offer
                        </span>
                      </div>
                      <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {PRICING_TENURE_DATA[aspirantTenure].rate}
                      </div>
                      <p className="text-[10px] font-medium text-slate-400 mt-0.5">
                        Including GST • Cancel Anytime
                      </p>
                    </div>

                    {/* CTA Button */}
                    <div className="space-y-3 pt-1">
                      <button
                        type="button"
                        onClick={onStartPrep}
                        className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs sm:text-sm transition-all duration-300 shadow-xl shadow-indigo-500/25 hover:shadow-purple-500/40 hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-1.5 group cursor-pointer"
                      >
                        <span>Start Preparation</span>
                        <svg className="w-4 h-4 transition-transform group-hover:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 7l5 5m0 0l-5 5m5-5H6"></path>
                        </svg>
                      </button>

                      <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-medium text-slate-400 dark:text-slate-500 text-center">
                        <span className="inline-flex items-center gap-1">🔒 Secure Payment</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">⚡ Instant Activation</span>
                        <div className="w-full text-[9.5px] text-slate-405 dark:text-slate-500 mt-0.5">
                          💳 UPI • Cards • Net Banking
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* FEATURE COMPARISON MATRIX SECTION */}
        <div className="mt-14 sm:mt-16 pt-8 border-t border-slate-200/80 dark:border-slate-800/80 max-w-6xl mx-auto w-full">
          <div className="text-center mb-8">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 inline-block mb-2">
              Plan Comparison
            </span>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-outfit tracking-tight">
              Feature Comparison Matrix
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Compare plan features by subscription duration to unlock maximum value.
            </p>
          </div>

          <div className="grid grid-cols-1 items-start">

            {/* STUDENT MATRIX */}
            <div
              id="pricing-matrix-student"
              className={`col-start-1 row-start-1 transition-all duration-500 ease-out w-full ${activeTab === "student"
                  ? "opacity-100 scale-100 z-10"
                  : "opacity-0 scale-95 pointer-events-none z-0"
                }`}
            >
              {/* Desktop Table */}
              <div className="hidden md:block bg-white/80 dark:bg-slate-900/90 rounded-[20px] border border-slate-200/80 dark:border-slate-800 shadow-xl shadow-indigo-500/5 backdrop-blur-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100/90 dark:bg-slate-950/90 border-b border-slate-200/80 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 backdrop-blur-md sticky top-0 z-20">
                      <th scope="col" className="py-4 px-6 text-slate-900 dark:text-white font-extrabold text-sm w-1/3">
                        Features
                      </th>
                      <th scope="col" className="py-4 px-4 text-center w-1/6">1 Month</th>
                      <th scope="col" className="py-4 px-4 text-center w-1/6">3 Months</th>
                      <th scope="col" className="py-4 px-4 text-center w-1/6">6 Months</th>
                      <th scope="col" className="py-4 px-4 text-center w-1/6 bg-purple-500/15 dark:bg-purple-900/30 text-purple-655 dark:text-purple-300 border-x border-purple-500/30">
                        <span>12 Months</span>
                        <span className="block text-[9px] font-extrabold text-amber-500 dark:text-amber-400 uppercase tracking-wider mt-0.5 animate-pulse">
                          ⭐ Recommended
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {[
                      { name: "Unlimited Mock Tests", val: [true, true, true, true] },
                      { name: "Chapter Tests", val: [true, true, true, true] },
                      { name: "Subject Tests", val: [true, true, true, true] },
                      { name: "Performance Dashboard", val: [true, true, true, true] },
                      { name: "Previous Year Questions", val: [false, true, true, true] },
                      { name: "AI Analytics", val: [false, false, true, true] },
                      { name: "Rank Prediction", val: [false, false, true, true] },
                      { name: "Premium Reports", val: [false, false, true, true] },
                      { name: "Exclusive Test Series", val: [false, false, false, true] },
                      { name: "Mobile App", val: [true, true, true, true] },
                      { name: "Desktop Access", val: [true, true, true, true] },
                      { name: "Priority Support", val: [false, false, false, true] },
                      { name: "Certificates", val: [false, false, false, true] },
                    ].map((row) => (
                      <tr key={row.name} className="hover:bg-indigo-500/5 dark:hover:bg-indigo-500/10 transition-colors even:bg-slate-50/50 dark:even:bg-slate-900/40">
                        <td className="py-3.5 px-6 font-semibold text-slate-900 dark:text-slate-200">
                          {row.name}
                        </td>
                        {row.val.map((item, idx) => (
                          <td
                            key={idx}
                            className={`py-3.5 px-4 text-center ${idx === 3 ? "bg-purple-500/5 dark:bg-purple-900/20 border-x border-purple-500/20" : ""
                              }`}
                          >
                            {item ? (
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 font-bold text-xs">
                                ✓
                              </span>
                            ) : (
                              <span className="text-slate-400 font-bold text-sm">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Table */}
              <div className="block md:hidden space-y-4">
                {[
                  {
                    name: "1 Month Plan",
                    badge: "Standard",
                    badgeClass: "text-slate-500 bg-slate-500/10",
                    isRec: false,
                    list: [
                      { label: "Unlimited Mock Tests", inc: true },
                      { label: "Chapter & Subject Tests", inc: true },
                      { label: "Performance Dashboard", inc: true },
                      { label: "Previous Year Questions", inc: false },
                      { label: "AI Analytics", inc: false },
                      { label: "Exclusive Test Series", inc: false },
                      { label: "Priority Support & Certificates", inc: false },
                    ],
                  },
                  {
                    name: "3 Months Plan",
                    badge: "Save 50%",
                    badgeClass: "text-indigo-605 bg-indigo-500/10 dark:text-indigo-400",
                    isRec: false,
                    list: [
                      { label: "Unlimited Mock Tests", inc: true },
                      { label: "Chapter & Subject Tests", inc: true },
                      { label: "Performance Dashboard", inc: true },
                      { label: "Previous Year Questions", inc: true },
                      { label: "AI Analytics", inc: false },
                      { label: "Exclusive Test Series", inc: false },
                    ],
                  },
                  {
                    name: "6 Months Plan",
                    badge: "Save 66%",
                    badgeClass: "text-purple-605 bg-purple-500/10 dark:text-purple-400",
                    isRec: false,
                    list: [
                      { label: "Unlimited Mock Tests", inc: true },
                      { label: "AI Analytics & Rank Prediction", inc: true },
                      { label: "Premium Reports", inc: true },
                      { label: "Exclusive Test Series", inc: false },
                      { label: "Priority Support & Certificates", inc: false },
                    ],
                  },
                  {
                    name: "12 Months Plan",
                    badge: "⭐ Recommended",
                    badgeClass: "bg-gradient-to-r from-indigo-600 to-purple-600 text-white animate-pulse",
                    isRec: true,
                    list: [
                      { label: "Unlimited Mock Tests", inc: true },
                      { label: "AI Analytics & Rank Prediction", inc: true },
                      { label: "Exclusive Test Series", inc: true },
                      { label: "Mobile & Desktop Access", inc: true },
                      { label: "Priority Support", inc: true },
                      { label: "Certificates", inc: true },
                    ],
                  },
                ].map((card) => (
                  <div
                    key={card.name}
                    className={`bg-white/80 dark:bg-slate-900/90 rounded-2xl p-5 border shadow-md backdrop-blur-xl ${card.isRec
                        ? "border-2 border-purple-500/80 dark:border-purple-500/80 shadow-xl shadow-purple-500/15"
                        : "border-slate-200/80 dark:border-slate-800"
                      }`}
                  >
                    <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-3 flex items-center justify-between">
                      <span>{card.name}</span>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${card.badgeClass}`}>
                        {card.badge}
                      </span>
                    </h4>
                    <ul className="space-y-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {card.list.map((item) => (
                        <li
                          key={item.label}
                          className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-850 last:border-b-0"
                        >
                          <span>{item.label}</span>
                          {item.inc ? (
                            <span className="text-emerald-500 font-bold">✓ Included</span>
                          ) : (
                            <span className="text-slate-400">— Not Included</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* ASPIRANT MATRIX */}
            <div
              id="pricing-matrix-aspirant"
              className={`col-start-1 row-start-1 transition-all duration-500 ease-out w-full ${activeTab === "aspirant"
                  ? "opacity-100 scale-100 z-10"
                  : "opacity-0 scale-95 pointer-events-none z-0"
                }`}
            >
              {/* Desktop Table */}
              <div className="hidden md:block bg-white/80 dark:bg-slate-900/90 rounded-[20px] border border-slate-200/80 dark:border-slate-800 shadow-xl shadow-purple-500/5 backdrop-blur-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100/90 dark:bg-slate-950/90 border-b border-slate-200/80 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 backdrop-blur-md sticky top-0 z-20">
                      <th scope="col" className="py-4 px-6 text-slate-900 dark:text-white font-extrabold text-sm w-1/3">
                        Competitive Pass Features
                      </th>
                      <th scope="col" className="py-4 px-4 text-center w-1/6">1 Month</th>
                      <th scope="col" className="py-4 px-4 text-center w-1/6">3 Months</th>
                      <th scope="col" className="py-4 px-4 text-center w-1/6">6 Months</th>
                      <th scope="col" className="py-4 px-4 text-center w-1/6 bg-purple-500/15 dark:bg-purple-900/30 text-purple-655 dark:text-purple-300 border-x border-purple-500/30 shadow-inner">
                        <span>12 Months</span>
                        <span className="block text-[9px] font-extrabold text-amber-500 dark:text-amber-400 uppercase tracking-wider mt-0.5 animate-pulse">
                          ⭐ Recommended
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {[
                      { name: "Unlimited Mock Tests", val: [true, true, true, true] },
                      { name: "Previous Year Questions", val: [true, true, true, true] },
                      { name: "Live Mock Tests", val: [true, true, true, true] },
                      { name: "Daily Quiz", val: [true, true, true, true] },
                      { name: "Weekly New Exams", val: [false, true, true, true] },
                      { name: "AI Performance Analytics", val: [false, true, true, true] },
                      { name: "Leaderboards", val: [true, true, true, true] },
                      { name: "Premium Dashboard", val: [false, false, true, true] },
                      { name: "Rank Predictor", val: [false, true, true, true] },
                      { name: "Interview Preparation", val: [false, false, true, true] },
                      { name: "Exclusive Test Series", val: [false, false, true, true] },
                      { name: "Priority Support", val: [false, false, false, true] },
                      { name: "Exam Notifications", val: [true, true, true, true] },
                      { name: "Lifetime Updates", val: [false, false, false, true] },
                      { name: "Future Exams Included", val: [false, false, true, true] },
                    ].map((row) => (
                      <tr key={row.name} className="hover:bg-indigo-500/5 dark:hover:bg-indigo-500/10 transition-colors even:bg-slate-50/50 dark:even:bg-slate-900/40">
                        <td className="py-3.5 px-6 font-semibold text-slate-900 dark:text-slate-200">
                          {row.name}
                        </td>
                        {row.val.map((item, idx) => (
                          <td
                            key={idx}
                            className={`py-3.5 px-4 text-center ${idx === 3 ? "bg-purple-500/5 dark:bg-purple-900/20 border-x border-purple-500/20" : ""
                              }`}
                          >
                            {item ? (
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 font-bold text-xs">
                                ✓
                              </span>
                            ) : (
                              <span className="text-slate-400 font-bold text-sm">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Table */}
              <div className="block md:hidden space-y-4">
                {[
                  {
                    name: "1 Month Plan",
                    badge: "Basic Access",
                    badgeClass: "text-slate-500 bg-slate-500/10",
                    isRec: false,
                    list: [
                      { label: "Unlimited Mock Tests", inc: true },
                      { label: "Previous Year Questions", inc: true },
                      { label: "Live Mocks & Daily Quiz", inc: true },
                      { label: "Leaderboards & Notifications", inc: true },
                      { label: "AI Performance Analytics", inc: false },
                      { label: "Premium Dashboard & Prep", inc: false },
                      { label: "Lifetime Updates & Support", inc: false },
                    ],
                  },
                  {
                    name: "3 Months Plan",
                    badge: "Save 50%",
                    badgeClass: "text-indigo-650 bg-indigo-500/10 dark:text-indigo-400",
                    isRec: false,
                    list: [
                      { label: "Basic Plan Features", inc: true },
                      { label: "Weekly New Exams", inc: true },
                      { label: "AI Performance Analytics", inc: true },
                      { label: "Rank Predictor", inc: true },
                      { label: "Premium Dashboard", inc: false },
                      { label: "Interview Prep & Exclusive Tests", inc: false },
                    ],
                  },
                  {
                    name: "6 Months Plan",
                    badge: "Save 66%",
                    badgeClass: "text-purple-650 bg-purple-500/10 dark:text-purple-400",
                    isRec: false,
                    list: [
                      { label: "3 Months Plan Features", inc: true },
                      { label: "Premium Dashboard", inc: true },
                      { label: "Interview Preparation", inc: true },
                      { label: "Exclusive Test Series", inc: true },
                      { label: "Future Exams Included", inc: true },
                      { label: "Priority Support & Lifetime Updates", inc: false },
                    ],
                  },
                  {
                    name: "12 Months Plan",
                    badge: "⭐ Recommended • Save 80%",
                    badgeClass: "bg-gradient-to-r from-indigo-600 to-purple-600 text-white animate-pulse",
                    isRec: true,
                    list: [
                      { label: "Unlimited Mocks & PYQs", inc: true },
                      { label: "Live Mocks & Daily Quiz", inc: true },
                      { label: "Weekly Exams & Analytics", inc: true },
                      { label: "Rank Predictor & Leaderboards", inc: true },
                      { label: "Interview Prep & Exclusive Tests", inc: true },
                      { label: "Future Exams Included", inc: true },
                      { label: "Priority Support", inc: true },
                      { label: "Lifetime Updates", inc: true },
                    ],
                  },
                ].map((card) => (
                  <div
                    key={card.name}
                    className={`bg-white/80 dark:bg-slate-900/90 rounded-2xl p-5 border shadow-md backdrop-blur-xl ${card.isRec
                        ? "border-2 border-purple-500/80 dark:border-purple-500/80 shadow-xl shadow-purple-500/15"
                        : "border-slate-200/80 dark:border-slate-800"
                      }`}
                  >
                    <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-3 flex items-center justify-between">
                      <span>{card.name}</span>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${card.badgeClass}`}>
                        {card.badge}
                      </span>
                    </h4>
                    <ul className="space-y-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {card.list.map((item) => (
                        <li
                          key={item.label}
                          className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-850 last:border-b-0"
                        >
                          <span>{item.label}</span>
                          {item.inc ? (
                            <span className="text-emerald-500 font-bold">✓ Included</span>
                          ) : (
                            <span className="text-slate-400">— Not Included</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* Real Plan Comparison Matrix */}
          {comparisonMatrix.length > 0 && (
            <div className="mt-12 p-6 rounded-2xl bg-white/70 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-md">
              <div className="text-center mb-6">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  Cross-Program Feature Comparison
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Transparent breakdown of capabilities across School, Aspirant, and Faculty tiers.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-3 px-4">Feature / Track</th>
                      <th className="py-3 px-4">School Students</th>
                      <th className="py-3 px-4">Exam Aspirants</th>
                      <th className="py-3 px-4">Expert Faculty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {comparisonMatrix.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{row.feature}</td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{row.student}</td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{row.aspirant}</td>
                        <td className="py-3 px-4 font-mono font-medium text-indigo-600 dark:text-indigo-400">{row.expert}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CONVERSION TRUST STRIP */}
          <div className="mt-10 sm:mt-12 py-6 px-4 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 backdrop-blur-xl shadow-lg w-full">
            <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs sm:text-sm font-semibold text-slate-750 dark:text-slate-300 text-center">
              {[
                { emoji: "🔒", label: "Secure Payment" },
                { emoji: "⚡", label: "Instant Activation" },
                { emoji: "📱", label: "Mobile + Desktop" },
                { emoji: "🛡️", label: "7 Day Refund Policy" },
                { emoji: "💳", label: "No credit card hidden charges" },
              ].map((item, idx) => (
                <React.Fragment key={item.label}>
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-full bg-slate-500/10 text-slate-500 flex items-center justify-center font-bold text-xs">
                      {item.emoji}
                    </span>
                    <span>{item.label}</span>
                  </div>
                  {idx < 4 && <span className="hidden sm:inline text-slate-300 dark:text-slate-750"></span>}
                </React.Fragment>
              ))}
            </div>
          </div>

        </div>

      </div>
    </section>
  );
}
