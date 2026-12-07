"use client";

import React, { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Handshake, ShieldCheck, GraduationCap, Scale } from "lucide-react";
import { getNavigationConfig } from "../navigationConfig";
import SidebarNavItem from "./SidebarNavItem";
import { getUserUnreadAnnouncementCount } from "@/lib/actions/announcements";
import { useAuth } from "@/components/shared/AuthProvider";
import {
  hasAnyFinancialOpsPermission,
  hasPayoutKycViewPermission,
} from "@/lib/auth/payoutPermissions";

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

  // Strict PAYOUT capability gates: generic admin role does NOT grant Financial Ops or KYC nav visibility
  if (
    normalizedRole === "admin" &&
    hasAnyFinancialOpsPermission({ payoutCapabilities: params.payoutCapabilities })
  ) {
    secondaryItems.push({
      label: "Financial Ops",
      href: "/admin/financial-operations",
      icon: Scale,
      roles: ["admin"],
      section: "secondary",
      badge: "Read-Only",
    });
  }

  if (normalizedRole === "admin" && hasPayoutKycViewPermission({ payoutCapabilities: params.payoutCapabilities })) {
    secondaryItems.push({
      label: "Partner KYC",
      href: "/admin/partners/kyc",
      icon: ShieldCheck,
      roles: ["admin"],
      section: "secondary",
      badge: "Read-Only",
    });
  }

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

  return (
    <div className="flex-1 py-2 overflow-y-auto no-scrollbar">
      <Suspense fallback={null}>
        <SidebarQuerySync onChange={setSearchQuery} />
      </Suspense>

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
            searchQuery={searchQuery}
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
                searchQuery={searchQuery}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
