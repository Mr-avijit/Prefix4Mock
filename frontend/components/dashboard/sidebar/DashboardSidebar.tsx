"use client";

import React, { useState, useRef, useEffect } from "react";
import SidebarBrand from "./SidebarBrand";
import SidebarNavigation from "./SidebarNavigation";
import SidebarFooter from "./SidebarFooter";
import { motion } from "framer-motion";

interface DashboardSidebarProps {
  role: string;
  sidebarState: "expanded" | "collapsed";
  onToggleCollapse: () => void;
}

export default function DashboardSidebar({
  role,
  sidebarState,
  onToggleCollapse,
}: DashboardSidebarProps) {
  const [isHovered, setIsHovered] = useState(false);
  const leaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Clear timers on component unmount to prevent leaks
  useEffect(() => {
    return () => {
      if (leaveTimeoutRef.current) {
        clearTimeout(leaveTimeoutRef.current);
      }
    };
  }, []);

  // Sync state if persistent state becomes expanded
  useEffect(() => {
    if (sidebarState === "expanded") {
      setIsHovered(false);
    }
  }, [sidebarState]);

  const handleMouseEnter = () => {
    if (typeof window !== "undefined" && !window.matchMedia("(hover: hover)").matches) {
      return;
    }
    if (sidebarState === "collapsed") {
      if (leaveTimeoutRef.current) {
        clearTimeout(leaveTimeoutRef.current);
      }
      setIsHovered(true);
    }
  };

  const handleMouseLeave = () => {
    if (typeof window !== "undefined" && !window.matchMedia("(hover: hover)").matches) {
      return;
    }
    if (sidebarState === "collapsed") {
      if (leaveTimeoutRef.current) {
        clearTimeout(leaveTimeoutRef.current);
      }
      leaveTimeoutRef.current = setTimeout(() => {
        setIsHovered(false);
      }, 180); // 180ms delay to prevent flickering
    }
  };

  const isDisplayedExpanded = sidebarState === "expanded" || isHovered;
  const visuallyCollapsed = !isDisplayedExpanded;

  return (
    <div
      style={{
        width: sidebarState === "expanded" ? "260px" : "72px",
        transition: "width 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className="hidden lg:block shrink-0 h-screen sticky top-0 z-30"
    >
      <motion.aside
        animate={{ width: isDisplayedExpanded ? "260px" : "72px" }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`absolute left-0 top-0 h-screen bg-sidebar-bg border-r flex flex-col overflow-hidden transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isHovered && sidebarState === "collapsed"
            ? "shadow-[0_12px_32px_rgba(0,0,0,0.4)] border-r-slate-800/80"
            : "border-r-border/30"
        }`}
      >
        <div className="flex flex-col h-full relative">
          {/* Brand */}
          <SidebarBrand
            role={role}
            isCollapsed={visuallyCollapsed}
            onToggleCollapse={onToggleCollapse}
            sidebarState={sidebarState}
          />

          {/* Navigation list */}
          <SidebarNavigation role={role} isCollapsed={visuallyCollapsed} />

          {/* Footer */}
          <SidebarFooter role={role} isCollapsed={visuallyCollapsed} />
        </div>
      </motion.aside>
    </div>
  );
}
