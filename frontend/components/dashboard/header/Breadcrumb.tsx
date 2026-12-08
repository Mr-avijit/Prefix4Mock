"use client";

import React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

interface BreadcrumbProps {
  role: string;
}

const ADMIN_MORE_SUBROUTES = new Set([
  "coupons",
  "subscriptions",
  "content",
  "drivers",
  "wallet",
  "partners",
  "roadmaps",
  "taxonomy",
  "financial-operations",
]);

export default function Breadcrumb({ role }: BreadcrumbProps) {
  return (
    <React.Suspense
      fallback={
        <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[#7A8EAC] select-none tracking-wide capitalize">
          {role}
        </div>
      }
    >
      <BreadcrumbInner role={role} />
    </React.Suspense>
  );
}

function BreadcrumbInner({ role }: BreadcrumbProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const getBreadcrumbs = () => {
    const paths = pathname.split("/").filter(Boolean);
    const filteredPaths: string[] = [];

    paths.forEach((path) => {
      const lowerPath = path.toLowerCase();
      const lowerRole = role.toLowerCase();
      // Skip the role path segment to avoid duplication (e.g. ADMIN > ADMIN)
      if (lowerPath === lowerRole) {
        return;
      }
      filteredPaths.push(path);
    });

    const list = filteredPaths.map((path, index) => {
      const origIndex = paths.indexOf(path);
      const href = "/" + paths.slice(0, origIndex + 1).join("/");
      const label = path.toLowerCase() === "users" 
        ? "User Management" 
        : path
            .replace(/-/g, " ")
            .replace(/\b\w/g, (char) => char.toUpperCase());

      const isLast = index === filteredPaths.length - 1;

      return { label, href, isLast };
    });

    // Check if we are on one of the 'More' sub-modules
    const currentSubRoute = paths[1]; // e.g. "coupons", "content", "wallet", "partners"
    
    if (
      paths[0]?.toLowerCase() === "admin" && 
      currentSubRoute && 
      ADMIN_MORE_SUBROUTES.has(currentSubRoute.toLowerCase())
    ) {
      // Insert 'More' before the sub-module crumbs (e.g. ADMIN > MORE > WALLET)
      const moreCrumb = {
        label: "More",
        href: "/admin/more",
        isLast: false,
      };
      if (list.length > 0) {
        list.splice(0, 0, moreCrumb);
      }
    }

    // Handle /admin/more?tab=... query tabs in breadcrumb
    const activeTab = searchParams?.get("tab") || searchParams?.get("view");
    if (
      paths[0]?.toLowerCase() === "admin" &&
      currentSubRoute?.toLowerCase() === "more" &&
      activeTab &&
      list.length > 0
    ) {
      list[list.length - 1].isLast = false;
      const tabLabel = activeTab
        .replace(/-/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
      list.push({
        label: tabLabel,
        href: `/admin/more?tab=${encodeURIComponent(activeTab)}`,
        isLast: true,
      });
    }

    return list;
  };

  const breadcrumbs = getBreadcrumbs();

  if (role.toLowerCase() === "partner") {
    const rawTab = (searchParams?.get("tab") || "overview").toLowerCase().trim();
    const partnerTabLabels: Record<string, string> = {
      overview: "Overview",
      referrals: "Referrals",
      coupons: "Coupons",
      performance: "Performance",
      earnings: "Earnings Ledger",
      profile: "Profile & Security",
    };
    const activeLabel = partnerTabLabels[rawTab] || "Overview";
    const activeHref =
      rawTab === "overview" ? "/partner" : `/partner?tab=${encodeURIComponent(rawTab)}`;

    return (
      <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[#7A8EAC] select-none tracking-wide">
        <Link
          href="/partner"
          className="hover:text-slate-900 dark:hover:text-white transition-colors font-semibold text-slate-500 dark:text-[#7A8EAC] capitalize no-underline hover:no-underline focus-visible:no-underline"
        >
          Partner
        </Link>
        <span className="text-slate-400 dark:text-slate-600 mx-0.5">›</span>
        <Link
          href={activeHref}
          className="text-slate-900 dark:text-white font-semibold truncate max-w-[160px] tracking-wide hover:text-slate-900 dark:hover:text-white transition-colors no-underline hover:no-underline focus-visible:no-underline"
        >
          {activeLabel}
        </Link>
      </div>
    );
  }

  return (
    <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[#7A8EAC] select-none tracking-wide">
      <Link href={`/${role.toLowerCase()}`} className="hover:text-slate-900 dark:hover:text-white transition-colors font-semibold text-slate-500 dark:text-[#7A8EAC] capitalize">
        {role}
      </Link>
      {breadcrumbs.length > 0 && <span className="text-slate-400 dark:text-slate-600 mx-0.5">›</span>}
      {breadcrumbs.map((crumb, index) => (
        <React.Fragment key={crumb.href}>
          {index > 0 && <span className="text-slate-400 dark:text-slate-600 mx-0.5">›</span>}
          {crumb.isLast ? (
            <Link
              href={crumb.href}
              className="text-slate-900 dark:text-white font-semibold truncate max-w-[140px] tracking-wide hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {crumb.label}
            </Link>
          ) : (
            <Link
              href={crumb.href}
              className="hover:text-slate-900 dark:hover:text-white transition-colors truncate max-w-[140px]"
            >
              {crumb.label}
            </Link>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}
