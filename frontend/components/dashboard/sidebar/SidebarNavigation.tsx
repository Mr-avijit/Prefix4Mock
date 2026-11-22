"use client";

import React, { useState, useEffect } from "react";
import { Handshake } from "lucide-react";
import { getNavigationConfig } from "../navigationConfig";
import SidebarNavItem from "./SidebarNavItem";
import { getUserUnreadAnnouncementCount } from "@/lib/actions/announcements";
import { useAuth } from "@/components/shared/AuthProvider";

interface SidebarNavigationProps {
  role: string;
  isCollapsed: boolean;
}

export default function SidebarNavigation({ role, isCollapsed }: SidebarNavigationProps) {
  const {
    isPartner,
    partnerStatus,
    partnerDashboardEligible,
    availableDashboards,
  } = useAuth();

  const menuItems = getNavigationConfig(role);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    let isMounted = true;
    async function fetchUnread() {
      try {
        const count = await getUserUnreadAnnouncementCount();
        if (isMounted) setUnreadCount(count);
      } catch (err) {
        // Fallback for offline or unauthenticated
      }
    }
    fetchUnread();
    return () => {
      isMounted = false;
    };
  }, [role]);

  const normalizedRole = role.toLowerCase();
  const isEligiblePartner =
    partnerDashboardEligible === true ||
    availableDashboards?.includes("partner") ||
    (isPartner && partnerStatus === "active");

  const mainItems = menuItems.filter((item) => item.section === "main");
  const secondaryItems = [...menuItems.filter((item) => item.section === "secondary")];

  // Zero-Trace Conditional Rule: Append Partner Workspace ONLY for verified active Expert Partners
  if (normalizedRole === "expert" && isEligiblePartner) {
    secondaryItems.push({
      label: "Partner Workspace",
      href: "/expert/partner",
      icon: Handshake,
      roles: ["expert"],
      section: "secondary",
      badge: "Partner",
    });
  }

  const getBadgeText = (item: any) => {
    if (item.label === "Announcements" || item.href.endsWith("/announcements")) {
      return unreadCount > 0 ? String(unreadCount) : item.badge;
    }
    return item.badge;
  };

  return (
    <div className="flex-1 py-2 overflow-y-auto no-scrollbar">

      {/* Main navigation */}
      <div>
        {mainItems.map((item) => (
          <SidebarNavItem
            key={item.label}
            label={item.label}
            href={item.href}
            icon={item.icon}
            badge={getBadgeText(item)}
            isCollapsed={isCollapsed}
            animateClass={item.animateClass}
          />
        ))}
      </div>

      {/* Secondary / Management navigation */}
      {secondaryItems.length > 0 && (
        <div className="mt-2 pt-2 border-t border-border/20">
          <div
            style={{
              opacity: isCollapsed ? 0 : 1,
              maxHeight: isCollapsed ? 0 : "28px",
              visibility: isCollapsed ? "hidden" : "visible",
              overflow: "hidden",
              transition: "opacity 150ms ease, max-height 200ms ease, visibility 150ms",
              transitionDelay: isCollapsed ? "0ms" : "40ms",
            }}
            className="text-[9px] font-bold text-slate-500 uppercase tracking-widest select-none pl-[76px] pb-1"
          >
            Management
          </div>
          <div>
            {secondaryItems.map((item) => (
              <SidebarNavItem
                key={item.label}
                label={item.label}
                href={item.href}
                icon={item.icon}
                badge={getBadgeText(item)}
                isCollapsed={isCollapsed}
                animateClass={item.animateClass}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
