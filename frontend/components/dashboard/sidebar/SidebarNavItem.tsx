"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { isDashboardNavItemActive } from "../navigationConfig";

interface SidebarNavItemProps {
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  badge?: string;
  isCollapsed: boolean;
  animateClass?: string;
  searchQuery?: string;
}

export default function SidebarNavItem({
  label,
  href,
  icon: Icon,
  badge,
  isCollapsed,
  animateClass,
  searchQuery = "",
}: SidebarNavItemProps) {
  const pathname = usePathname();
  const isActive = isDashboardNavItemActive(pathname, searchQuery, href);

  return (
    <Link
      href={href}
      className={`group relative flex items-center w-full my-0.5 rounded-lg text-[13px] font-medium tracking-wide select-none cursor-pointer transition-all duration-150 no-underline hover:no-underline focus:no-underline focus-visible:no-underline active:no-underline visited:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 focus-visible:ring-inset ${
        isActive
          ? "text-blue-600 dark:text-white bg-blue-500/10 dark:bg-[#112447]/70"
          : "text-slate-600 dark:text-[#7A8EAC] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.03]"
      }`}
    >
      {/*
       * Left active accent bar.
       * position: absolute, left: 0 — does NOT participate in flex layout.
       * The icon remains centered regardless of whether this bar is present.
       */}
      {isActive && (
        <motion.div
          layoutId="sidebar-active-indicator"
          className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-sky-500 dark:bg-[#38BDF8] rounded-r-md"
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
        />
      )}

      {/*
       * ICON ZONE — fixed w-[72px] h-[44px], always centred.
       * Matches SidebarBrand's icon zone exactly (w-[72px] shrink-0).
       * No padding, no margin, no translate — pure flexbox centering.
       */}
      <span className="w-[72px] h-[44px] shrink-0 flex items-center justify-center">
        <span
          className={`flex items-center justify-center w-10 h-10 transition-all duration-150 group-hover:scale-[1.08] ${animateClass || ""} ${
            isActive ? "opacity-100" : "opacity-75 group-hover:opacity-100"
          }`}
        >
          <Icon size={18} />
        </span>
      </span>

      {/* Label + badge — fade/slide in when expanded */}
      <div
        style={{
          opacity: isCollapsed ? 0 : 1,
          transform: isCollapsed ? "translateX(-6px)" : "translateX(0)",
          visibility: isCollapsed ? "hidden" : "visible",
          transition: "opacity 160ms ease, transform 160ms ease, visibility 160ms",
          transitionDelay: isCollapsed ? "0ms" : "55ms",
          pointerEvents: isCollapsed ? "none" : "auto",
        }}
        className="flex-1 flex items-center justify-between min-w-0 pr-4 py-3"
      >
        <span className="truncate">{label}</span>
        {badge && (
          <span
            className={`px-1.5 py-0.5 rounded text-[8px] font-bold tracking-wider shrink-0 uppercase ${
              isActive
                ? "bg-sky-500/10 text-sky-600 dark:text-[#38BDF8] border border-sky-500/20"
                : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-border/20"
            }`}
          >
            {badge}
          </span>
        )}
      </div>

      {/* Tooltip — collapsed only, appears to the right of the sidebar */}
      {isCollapsed && (
        <div className="pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-border/80 text-slate-800 dark:text-white text-[10px] font-semibold tracking-wide opacity-0 invisible translate-x-[-8px] group-hover:opacity-100 group-hover:visible group-hover:translate-x-0 transition-all duration-200 whitespace-nowrap z-50 shadow-xl">
          <span>{label}</span>
          {badge && (
            <span className="ml-1.5 px-1 bg-sky-500 dark:bg-[#38BDF8] text-white dark:text-slate-950 text-[8px] rounded font-bold">
              {badge}
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
