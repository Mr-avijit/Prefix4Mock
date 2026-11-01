"use client";

import React, { useState } from "react";
import {
  HouseIcon,
  ShieldCheckIcon,
  BookOpenIcon,
  RouteIcon,
  ClipboardIcon,
  LayoutGridIcon,
  BookOpenTextIcon,
  AtomIcon,
  GlobeIcon,
  ChartBarBigIcon,
  StarIcon,
  LayersIcon,
} from "@animateicons/react/lucide";

export default function ExamExplorer() {
  const [activeTab, setActiveTab] = useState<"competitive" | "school">("competitive");

  return (
    <section id="exams" className="py-20 bg-white dark:bg-slate-950 transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row justify-between items-center md:items-end mb-12 gap-6">
          <div className="text-center md:text-left">
            <h2 className="text-indigo-600 dark:text-indigo-400 font-bold tracking-wide uppercase text-sm mb-3">
              Choose Your Goal
            </h2>
            <h3 className="text-3xl font-bold text-slate-900 dark:text-white">
              Prepare for <span className="text-slate-500 dark:text-slate-400">Board & Job Exams</span>
            </h3>
          </div>

          {/* Toggle Switch */}
          <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl inline-flex relative isolate shrink-0">
            {/* Gliding Background */}
            <div
              id="tab-glider"
              className="absolute top-1.5 left-1.5 w-[calc(50%-6px)] h-[calc(100%-12px)] bg-white dark:bg-slate-700 rounded-lg shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] z-0"
              style={{
                transform: activeTab === "competitive" ? "translateX(0)" : "translateX(100%)",
              }}
            />

            <button
              type="button"
              onClick={() => setActiveTab("competitive")}
              className={`relative z-10 px-8 py-2.5 rounded-lg text-sm transition-colors duration-300 w-40 cursor-pointer select-none ${
                activeTab === "competitive"
                  ? "font-bold text-slate-900 dark:text-white"
                  : "font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              Competitive
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("school")}
              className={`relative z-10 px-8 py-2.5 rounded-lg text-sm transition-colors duration-300 w-40 cursor-pointer select-none ${
                activeTab === "school"
                  ? "font-bold text-slate-900 dark:text-white"
                  : "font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              Class 5-12
            </button>
          </div>
        </div>

        {/* Categories Grid Container (Fixed Overlap Issue using Grid Stacking) */}
        <div className="grid grid-cols-1">
          {/* CONTENT: Competitive (Default Active) */}
          <div
            id="content-competitive"
            className={`col-start-1 row-start-1 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 transition-all duration-500 ease-out w-full ${
              activeTab === "competitive"
                ? "opacity-100 scale-100 z-10"
                : "opacity-0 scale-95 pointer-events-none z-0"
            }`}
          >
            {/* WBCS */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-indigo-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform duration-300">
                <HouseIcon size={22} />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">WBCS</h4>
              <p className="text-[10px] text-slate-500 mt-1">Prelims & Mains</p>
            </a>

            {/* Police */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-indigo-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform duration-300">
                <ShieldCheckIcon size={22} />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">WB Police</h4>
              <p className="text-[10px] text-slate-500 mt-1">SI & Constable</p>
            </a>

            {/* TET */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-indigo-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform duration-300">
                <BookOpenIcon size={22} />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">Primary TET</h4>
              <p className="text-[10px] text-slate-500 mt-1">Full Guidance</p>
            </a>

            {/* Rail */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-indigo-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform duration-300">
                <RouteIcon size={22} />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">Railways</h4>
              <p className="text-[10px] text-slate-500 mt-1">NTPC & Group D</p>
            </a>

            {/* Clerkship */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-indigo-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform duration-300">
                <ClipboardIcon size={22} />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">Clerkship</h4>
              <p className="text-[10px] text-slate-500 mt-1">PSC Exams</p>
            </a>

            {/* General */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-indigo-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-indigo-600 shadow-sm flex items-center justify-center text-white mb-3 group-hover:scale-110 transition-transform duration-300">
                <LayoutGridIcon size={22} />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">All Exams</h4>
              <p className="text-[10px] text-slate-500 mt-1">View Full List</p>
            </a>
          </div>

          {/* CONTENT: School (Hidden by Default) */}
          <div
            id="content-school"
            className={`col-start-1 row-start-1 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 transition-all duration-500 ease-out w-full ${
              activeTab === "school"
                ? "opacity-100 scale-100 z-10"
                : "opacity-0 scale-95 pointer-events-none z-0"
            }`}
          >
            {/* Class 10 */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-emerald-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-emerald-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform duration-300">
                <BookOpenTextIcon size={22} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">Class 10</h4>
              <p className="text-[10px] text-slate-500 mt-1">Madhyamik Prep</p>
            </a>

            {/* Class 12 Science */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-emerald-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-emerald-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-emerald-650 dark:text-emerald-400 group-hover:scale-110 transition-transform duration-300">
                <AtomIcon size={22} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">12 Science</h4>
              <p className="text-[10px] text-slate-500 mt-1">WBCHSE & JEE</p>
            </a>

            {/* Class 12 Arts */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-emerald-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-emerald-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-emerald-650 dark:text-emerald-400 group-hover:scale-110 transition-transform duration-300">
                <GlobeIcon size={22} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">12 Arts</h4>
              <p className="text-[10px] text-slate-500 mt-1">History, Geo, Pol</p>
            </a>

            {/* Class 12 Commerce */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-emerald-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-emerald-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-emerald-650 dark:text-emerald-400 group-hover:scale-110 transition-transform duration-300">
                <ChartBarBigIcon size={22} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">12 Commerce</h4>
              <p className="text-[10px] text-slate-500 mt-1">Accountancy</p>
            </a>

            {/* Scholarship */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-emerald-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-emerald-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mb-3 text-emerald-650 dark:text-emerald-400 group-hover:scale-110 transition-transform duration-300">
                <StarIcon size={22} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">Scholarship</h4>
              <p className="text-[10px] text-slate-500 mt-1">NMMS & More</p>
            </a>

            {/* All Classes */}
            <a
              href="#"
              className="group bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:border-emerald-500/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:shadow-emerald-500/10 transition-all duration-300 min-h-[120px]"
            >
              <div className="w-12 h-12 rounded-full bg-emerald-600 shadow-sm flex items-center justify-center text-white mb-3 group-hover:scale-110 transition-transform duration-300">
                <LayersIcon size={22} />
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">All Classes</h4>
              <p className="text-[10px] text-slate-500 mt-1">Class 5 to 12</p>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
