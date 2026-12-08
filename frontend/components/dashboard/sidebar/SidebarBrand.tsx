"use client";

import React from "react";
import Link from "next/link";
import { Diamond } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

interface SidebarBrandProps {
  role: string;
  isCollapsed: boolean;
  onToggleCollapse?: () => void;
  sidebarState: "expanded" | "collapsed";
}

export default function SidebarBrand({
  role,
  isCollapsed,
  onToggleCollapse,
  sidebarState,
}: SidebarBrandProps) {
  const normalizedRole = role.toLowerCase();
  const dashboardHref = normalizedRole === "partner" ? "/partner" : `/${role}/dashboard`;

  const getRoleDisplayName = () => {
    switch (normalizedRole) {
      case "admin":    return "ADMIN";
      case "expert":   return "EXPERT";
      case "partner":  return "PARTNER";
      case "aspirant": return "ASPIRANT";
      default:         return "STUDENT";
    }
  };

  return (
    /*
     * ROOT FIX: Use w-full + flex, NOT a hardcoded 260px width.
     * When the sidebar is 72px wide (collapsed), this row is also 72px.
     * When it is 260px wide (expanded), this row is also 260px.
     * The 72px icon zone is a fixed-size child — it always sits at
     * position 0..72 of whatever the current sidebar width is.
     * This is the same coordinate that nav items use for their icons,
     * so all icons share exactly the same horizontal centre.
     */
    <div className="h-16 w-full flex items-center border-b border-border/30 select-none shrink-0 overflow-hidden">

      {/* ── Icon zone — FIXED 40×40 centred in 72px ─────────────────── */}
      {/*
       * w-[72px] shrink-0 — occupies the same 72px regardless of
       * expanded width, so the icon is always at x=36px (centre).
       */}
      <div className="w-[72px] shrink-0 flex items-center justify-center">
        {isCollapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800/60 focus:outline-none transition-all duration-150 hover:scale-105 cursor-pointer"
            aria-label="Expand sidebar"
            aria-expanded={false}
            title="Expand Sidebar"
          >
            <Diamond className="w-5 h-5 text-sky-500 dark:text-sky-400 fill-sky-500/10 dark:fill-sky-400/10 shrink-0" />
          </button>
        ) : (
          <Link
            href={dashboardHref}
            className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-sky-500/5 dark:hover:bg-sky-450/5 transition-colors no-underline hover:no-underline focus-visible:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
            title="Go to Dashboard"
          >
            <Diamond className="w-5 h-5 text-sky-500 dark:text-sky-400 fill-sky-500/10 dark:fill-sky-400/10 shrink-0" />
          </Link>
        )}
      </div>

      {/* ── Brand text — slides + fades in when expanded ─────────────── */}
      <div
        style={{
          opacity: isCollapsed ? 0 : 1,
          transform: isCollapsed ? "translateX(-8px)" : "translateX(0)",
          visibility: isCollapsed ? "hidden" : "visible",
          transition: "opacity 180ms ease, transform 180ms ease, visibility 180ms",
          transitionDelay: isCollapsed ? "0ms" : "65ms",
          pointerEvents: isCollapsed ? "none" : "auto",
        }}
        className="flex-1 flex flex-col leading-none min-w-0"
      >
        <Link
          href={dashboardHref}
          className="font-bold text-sm text-slate-800 dark:text-white tracking-wide hover:text-sky-500 dark:hover:text-sky-400 transition-colors leading-none truncate no-underline hover:no-underline focus-visible:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50 rounded"
        >
          Prefix
        </Link>
        <span className="text-[9px] font-bold text-slate-500 mt-[5px] uppercase tracking-wider truncate">
          {getRoleDisplayName() === "ADMIN" ? "ENTERPRISE ADMIN" : `${getRoleDisplayName()} APP`}
        </span>
      </div>

      {/* ── Red/Green collapse button — appears when expanded ────────── */}
      <AnimatePresence>
        {!isCollapsed && onToggleCollapse && (
          <motion.button
            key="collapse-btn"
            type="button"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.18 }}
            onClick={onToggleCollapse}
            whileTap={{ scale: 0.93 }}
            className="w-[18px] h-[18px] mr-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer border transition-all duration-300 focus:outline-none"
            style={{
              backgroundColor:
                sidebarState === "expanded"
                  ? "rgba(239, 68, 68, 0.12)"
                  : "rgba(16, 185, 129, 0.12)",
              borderColor:
                sidebarState === "expanded"
                  ? "rgba(239, 68, 68, 0.35)"
                  : "rgba(16, 185, 129, 0.35)",
            }}
            aria-label={sidebarState === "expanded" ? "Collapse sidebar" : "Expand sidebar"}
            aria-expanded={sidebarState === "expanded"}
            title={sidebarState === "expanded" ? "Collapse Sidebar" : "Expand Sidebar"}
          >
            <motion.div
              animate={{
                backgroundColor:
                  sidebarState === "expanded" ? "#EF4444" : "#10B981",
              }}
              transition={{ duration: 0.28 }}
              className="w-1.5 h-1.5 rounded-full"
            />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
