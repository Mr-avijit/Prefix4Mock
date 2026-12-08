"use client";

import React, { Suspense, useState, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Handshake, GraduationCap } from "lucide-react";
import {
  ADMIN_MORE_SUBNAV_ITEMS,
  getNavigationConfig,
  isDashboardNavItemActive,
} from "../navigationConfig";
import SidebarNavItem from "./SidebarNavItem";
import { getUserUnreadAnnouncementCount } from "@/lib/actions/announcements";
import { useAuth } from "@/components/shared/AuthProvider";

interface SidebarNavigationProps {
  role: string;
  isCollapsed: boolean;
}

export function resolveSidebarNavigationSections(params: {
  role: string;
  isPartner?: boolean;
  partnerStatus?: string | null;
  partnerDashboardEligible?: boolean;
  availableDashboards?: string[];
  payoutCapabilities?: readonly string[] | null;
  isExpert?: boolean;
}) {
  const menuItems = getNavigationConfig(params.role);
  const normalizedRole = params.role.toLowerCase();
  const isEligiblePartner =
    params.partnerDashboardEligible === true ||
    params.availableDashboards?.includes("partner") ||
    (params.isPartner && params.partnerStatus === "active");
  const hasExpertAccess =
    params.isExpert === true || Boolean(params.availableDashboards?.includes("expert"));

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

  // Dual-Role Switcher: When an Expert + Partner inspects /partner, surface quick switch back to Expert Studio
  if (normalizedRole === "partner" && hasExpertAccess) {
    secondaryItems.push({
      label: "Expert Studio",
      href: "/expert/dashboard",
      icon: GraduationCap,
      roles: ["partner"],
      section: "secondary",
      badge: "Expert",
    });
  }

  // Admin Financial Ops & Partner KYC links removed from all Admin sidebars (P13 Gate 3).
  // Backend routes & direct-page authorization guards (/admin/financial-operations, /admin/partners/kyc) remain strictly enforced.

  return { mainItems, secondaryItems };
}

function SidebarQuerySync({ onChange }: { onChange: (query: string) => void }) {
  const searchParams = useSearchParams();
  const query = searchParams.toString();

  useEffect(() => {
    onChange(query);
  }, [query, onChange]);

  return null;
}

export default function SidebarNavigation({ role, isCollapsed }: SidebarNavigationProps) {
  const {
    isPartner,
    isExpert,
    partnerStatus,
    partnerDashboardEligible,
    availableDashboards,
    payoutCapabilities,
  } = useAuth();

  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>("");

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

  const { mainItems, secondaryItems } = resolveSidebarNavigationSections({
    role,
    isPartner,
    isExpert,
    partnerStatus,
    partnerDashboardEligible,
    availableDashboards,
    payoutCapabilities,
  });

  const getBadgeText = (item: any) => {
    if (item.label === "Announcements" || item.href.endsWith("/announcements")) {
      return unreadCount > 0 ? String(unreadCount) : item.badge;
    }
    return item.badge;
  };

  const isPartnerRole = role.toLowerCase() === "partner";

  return (
    <div className="flex-1 py-2 overflow-y-auto no-scrollbar">
      <Suspense fallback={null}>
        <SidebarQuerySync onChange={setSearchQuery} />
      </Suspense>

      {/* Main navigation */}
      <div>
        {isPartnerRole && (
          <div
            style={{
              opacity: isCollapsed ? 0 : 1,
              maxHeight: isCollapsed ? 0 : "28px",
              visibility: isCollapsed ? "hidden" : "visible",
              overflow: "hidden",
              transition: "opacity 150ms ease, max-height 200ms ease, visibility 150ms",
              transitionDelay: isCollapsed ? "0ms" : "40ms",
            }}
            className="text-[9px] font-bold text-slate-500 uppercase tracking-widest select-none pl-[76px] pt-1 pb-1"
          >
            Main
          </div>
        )}
        {mainItems.map((item) => {
          const isMoreGroup = item.href === "/admin/more";
          const isMoreActive =
            isMoreGroup &&
            isDashboardNavItemActive(pathname, searchQuery, item.href);

          return (
            <div key={item.label}>
              <SidebarNavItem
                label={item.label}
                href={item.href}
                icon={item.icon}
                badge={getBadgeText(item)}
                isCollapsed={isCollapsed}
                animateClass={item.animateClass}
                searchQuery={searchQuery}
              />
              {isMoreActive && !isCollapsed && (
                <div className="ml-8 mr-3 mb-2 pl-3 border-l border-border/40 space-y-1">
                  {ADMIN_MORE_SUBNAV_ITEMS.map((sub) => {
                    const SubIcon = sub.icon;
                    const isSubActive = isDashboardNavItemActive(
                      pathname,
                      searchQuery,
                      sub.href
                    );
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors no-underline hover:no-underline focus:no-underline focus-visible:no-underline active:no-underline visited:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50 ${
                          isSubActive
                            ? "bg-indigo-500/15 text-indigo-400"
                            : "text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        <SubIcon size={13} className="shrink-0" />
                        <span className="truncate">{sub.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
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
                searchQuery={searchQuery}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
