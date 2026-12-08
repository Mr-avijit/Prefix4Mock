"use client";

import React from "react";
import { HelpCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";

interface SidebarFooterProps {
  role: string;
  isCollapsed: boolean;
}

const labelStyle = (isCollapsed: boolean): React.CSSProperties => ({
  opacity: isCollapsed ? 0 : 1,
  transform: isCollapsed ? "translateX(-6px)" : "translateX(0)",
  visibility: isCollapsed ? "hidden" : "visible",
  transition: "opacity 150ms ease, transform 150ms ease, visibility 150ms",
  transitionDelay: isCollapsed ? "0ms" : "60ms",
  pointerEvents: "none",
});

const tooltipClass =
  "pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-border/80 text-slate-800 dark:text-white text-[10px] font-semibold tracking-wide opacity-0 invisible translate-x-[-8px] group-hover:opacity-100 group-hover:visible group-hover:translate-x-0 transition-all duration-200 whitespace-nowrap z-50 shadow-xl";

/**
 * Shared row — mirrors SidebarNavItem's structure.
 * Icon zone: w-[72px] h-[44px] shrink-0, centred — same column as nav icons.
 * Label zone: flex-1, fades/slides in when expanded.
 */
function FooterRow({
  icon,
  label,
  isCollapsed,
  tooltip,
  iconClassName,
  isActive,
}: {
  icon: React.ReactNode;
  label: string;
  isCollapsed: boolean;
  tooltip?: string;
  iconClassName?: string;
  isActive?: boolean;
}) {
  return (
    <>
      {/* ICON ZONE — identical to SidebarNavItem's icon zone */}
      <span className="w-[72px] h-[44px] shrink-0 flex items-center justify-center">
        <span
          className={`flex items-center justify-center w-10 h-10 transition-all duration-150 group-hover:scale-[1.08] ${
            isActive ? "opacity-100" : "opacity-75 group-hover:opacity-100"
          } ${iconClassName ?? ""}`}
        >
          {icon}
        </span>
      </span>

      {/* Label */}
      <span
        style={labelStyle(isCollapsed)}
        className="flex-1 truncate text-[13px] font-medium tracking-wide"
      >
        {label}
      </span>

      {/* Collapsed tooltip */}
      {isCollapsed && <div className={tooltipClass}>{tooltip ?? label}</div>}
    </>
  );
}

export default function SidebarFooter({ role, isCollapsed }: SidebarFooterProps) {
  const pathname = usePathname();
  const helpHref = role.toLowerCase() === "partner" ? "/help-and-support" : `/${role}/help`;
  const isHelpActive =
    pathname === helpHref ||
    pathname.startsWith(helpHref + "/") ||
    pathname === "/help-and-support";

  const rowBase =
    "group relative flex items-center w-full my-0.5 rounded-lg select-none transition-all duration-150 cursor-pointer no-underline hover:no-underline focus:no-underline focus-visible:no-underline active:no-underline visited:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 focus-visible:ring-inset";

  return (
    <div className="pb-3 border-t border-border/20">
      {/* ── Help & Support ─────────────────────────────────────────────── */}
      <Link
        href={helpHref}
        aria-label={isCollapsed ? "Help & Support" : undefined}
        className={`${rowBase} ${
          isHelpActive
            ? "text-sky-600 dark:text-sky-450 bg-sky-500/8 dark:bg-transparent font-medium"
            : "text-slate-600 dark:text-[#7A8EAC] hover:bg-slate-100 dark:hover:bg-white/[0.03] hover:text-slate-900 dark:hover:text-white"
        }`}
      >
        {/* Left Active Accent Indicator */}
        {isHelpActive && (
          <motion.div
            layoutId="sidebar-active-indicator"
            className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-sky-500 dark:bg-[#38BDF8] rounded-r-md"
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
          />
        )}

        <FooterRow
          isCollapsed={isCollapsed}
          label="Help & Support"
          isActive={isHelpActive}
          iconClassName="transition-transform duration-150 group-hover:scale-[1.08]"
          icon={<HelpCircle size={18} />}
        />
      </Link>

      {/* ── Back to Landing Page ───────────────────────────────────────── */}
      <Link
        href="/"
        aria-label={isCollapsed ? "Back to Landing Page" : undefined}
        className={`${rowBase} text-slate-600 dark:text-[#7A8EAC] hover:bg-slate-100 dark:hover:bg-white/[0.03] hover:text-sky-600 dark:hover:text-sky-400`}
      >
        <FooterRow
          isCollapsed={isCollapsed}
          label="Back to Landing Page"
          tooltip="Back to Landing Page"
          iconClassName="transition-all duration-150 group-hover:-translate-x-[3px] group-hover:scale-[1.06]"
          icon={<ArrowLeft size={18} />}
        />
      </Link>
    </div>
  );
}
