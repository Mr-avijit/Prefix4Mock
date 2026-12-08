"use client";

import React, { useState, useEffect, Suspense } from "react";
import DashboardSidebar from "../sidebar/DashboardSidebar";
import DashboardWorkspace from "./DashboardWorkspace";
import DashboardHeader from "../header/DashboardHeader";
import MainContent from "./MainContent";
import ShortLogo from "@/components/shared/ShortLogo";
import { ADMIN_MORE_SUBNAV_ITEMS, isDashboardNavItemActive } from "../navigationConfig";
import { resolveSidebarNavigationSections } from "../sidebar/SidebarNavigation";
import { useAuth } from "@/components/shared/AuthProvider";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import TrialExpiryModal from "@/components/subscription/TrialExpiryModal";
import { UserWallet } from "@/lib/services/wallet.service";

function SearchQuerySync({ onChange }: { onChange: (q: string) => void }) {
  const sp = useSearchParams();
  const str = sp.toString();
  useEffect(() => {
    onChange(str);
  }, [str, onChange]);
  return null;
}

interface DashboardShellProps {
  role: "student" | "aspirant" | "expert" | "admin" | "partner";
  children: React.ReactNode;
  initialWallet?: UserWallet | null;
}

export default function DashboardShell({ role, children, initialWallet = null }: DashboardShellProps) {
  const [sidebarState, setSidebarState] = useState<"expanded" | "collapsed">("expanded");
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [showTrialExpiryModal, setShowTrialExpiryModal] = useState(false);
  const [isQuotaLocked, setIsQuotaLocked] = useState(false);
  const [searchQueryString, setSearchQueryString] = useState("");
  const pathname = usePathname();
  const {
    isPartner,
    isExpert,
    partnerStatus,
    partnerDashboardEligible,
    availableDashboards,
    payoutCapabilities,
  } = useAuth();
  const { mainItems, secondaryItems } = resolveSidebarNavigationSections({
    role,
    isPartner,
    isExpert,
    partnerStatus,
    partnerDashboardEligible,
    availableDashboards,
    payoutCapabilities,
  });
  const menuItems = [...mainItems, ...secondaryItems];
  const isPartnerRole = role.toLowerCase() === "partner";
  const mobileHelpHref = isPartnerRole ? "/help-and-support" : `/${role}/help`;
  const mobileProfileHref = isPartnerRole ? "/partner?tab=profile" : `/${role}/profile`;

  // Check trial expiration state for students and aspirants
  useEffect(() => {
    if (role !== "student" && role !== "aspirant") return;

    try {
      if (typeof window !== "undefined") {
        const isDismissed = sessionStorage.getItem("prefix4mock_trial_expiry_dismissed");
        if (isDismissed) return;
      }
    } catch (_) {}

    fetch("/api/subscription/details")
      .then((res) => (res.ok ? res.json() : null))
      .then((resData) => {
        if (!resData || !resData.data) return;
        const details = resData.data;
        const isTimeExpired =
          details.lifecycleStatus === "trial_expired" ||
          details.trial?.isTimeExpired ||
          details.entitlement?.rejectionReasonCode === "TRIAL_TIME_EXPIRED";
        const isQuotaExhausted =
          details.lifecycleStatus === "trial_exhausted" ||
          details.trial?.isQuotaLocked ||
          details.entitlement?.rejectionReasonCode === "TRIAL_QUOTA_LOCKED";

        if (isTimeExpired || isQuotaExhausted) {
          setIsQuotaLocked(isQuotaExhausted && !isTimeExpired);
          setShowTrialExpiryModal(true);
        }
      })
      .catch(() => {});
  }, [role]);

  // Load sidebar collapse preference safely after mounting
  useEffect(() => {
    try {
      const saved = localStorage.getItem("dashboard-sidebar-state");
      if (saved === "collapsed") {
        setSidebarState("collapsed");
      }
    } catch (_) {}
  }, []);

  const handleToggleCollapse = () => {
    setSidebarState((prev) => {
      const next = prev === "expanded" ? "collapsed" : "expanded";
      try {
        localStorage.setItem("dashboard-sidebar-state", next);
      } catch (_) {}
      return next;
    });
  };

  // Close mobile menu on path changes
  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

  // Support keyboard escape key to close mobile drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileOpen(false);
      }
    };
    if (isMobileOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileOpen]);

  // Prevent background scrolling while drawer is open
  useEffect(() => {
    if (isMobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileOpen]);

  return (
    <div className="min-h-screen flex bg-dashboard-bg text-text-primary transition-colors duration-300">
      <Suspense fallback={null}>
        <SearchQuerySync onChange={setSearchQueryString} />
      </Suspense>
      {/* 1. Desktop Sidebar */}
      <DashboardSidebar
        role={role}
        sidebarState={sidebarState}
        onToggleCollapse={handleToggleCollapse}
      />

      {/* 2. Workspace container */}
      <DashboardWorkspace>
        {/* Top Navbar */}
        <DashboardHeader
          role={role}
          onMobileMenuOpen={() => setIsMobileOpen(true)}
          initialWallet={initialWallet}
        />

        {/* Content Pane */}
        <MainContent>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="w-full h-full flex flex-col"
          >
            {children}
          </motion.div>
        </MainContent>
      </DashboardWorkspace>

      {/* 3. Mobile Slide-Over Menu Drawer */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm cursor-default"
            />

            {/* Panel */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="relative w-72 max-w-[85vw] h-full overflow-visible z-50 text-white flex"
            >
              {/* Inner content container */}
              <div className="flex-1 h-full bg-slate-950/85 backdrop-blur-xl border-r border-border/10 flex flex-col p-5 shadow-2xl overflow-y-auto no-scrollbar relative rounded-r-2xl">
                {/* Header */}
                <div className="flex items-center justify-between pb-5 border-b border-border/10 mb-6">
                  <div className="flex items-center gap-2.5">
                    <ShortLogo className="w-8 h-8 rounded-lg shrink-0" />
                    <div className="flex flex-col leading-none">
                      <span className="font-bold text-sm tracking-tight text-white select-none">
                        Prefix{!isPartnerRole && <><span className="text-indigo-400">4</span>Mock</>}
                      </span>
                      {isPartnerRole && (
                        <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mt-1">
                          PARTNER APP
                        </span>
                      )}
                    </div>
                  </div>
                  {/* Spacer placeholder to keep layout balance */}
                  <div className="w-9 h-9 pointer-events-none" />
                </div>

                {/* Navigation list */}
                <div className="flex-1 space-y-1">
                  {menuItems.map((item) => {
                    const isActive = isDashboardNavItemActive(pathname, searchQueryString, item.href);
                    const Icon = item.icon;

                    return (
                      <div key={item.label} className="space-y-1">
                        <Link
                          href={item.href}
                          onClick={() => setIsMobileOpen(false)}
                          className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all cursor-pointer no-underline hover:no-underline focus:no-underline focus-visible:no-underline active:no-underline visited:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 ${
                            isActive
                              ? "bg-[#112447]/90 text-white border-l-2 border-[#38BDF8]"
                              : "text-[#7A8EAC] hover:bg-white/[0.04] hover:text-white"
                          }`}
                        >
                          <Icon
                            size={16}
                            className={`shrink-0 ${
                              isActive ? "text-[#38BDF8]" : "text-slate-500"
                            }`}
                          />
                          <span className="flex-1">{item.label}</span>
                          {item.badge && (
                            <span className={`px-1.5 py-0.5 rounded text-[8px] font-black shrink-0 ${
                              isActive ? "bg-white/20 text-white" : "bg-indigo-950 text-indigo-400 border border-indigo-850"
                            }`}>
                              {item.badge}
                            </span>
                          )}
                        </Link>
                        {item.href === "/admin/more" && isActive && (
                          <div className="ml-6 pl-3 border-l border-slate-800 space-y-1">
                            {ADMIN_MORE_SUBNAV_ITEMS.map((sub) => {
                              const SubIcon = sub.icon;
                              const isSubActive = isDashboardNavItemActive(
                                pathname,
                                searchQueryString,
                                sub.href
                              );
                              return (
                                <Link
                                  key={sub.href}
                                  href={sub.href}
                                  onClick={() => setIsMobileOpen(false)}
                                  className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                                    isSubActive
                                      ? "bg-indigo-500/15 text-indigo-300"
                                      : "text-slate-400 hover:bg-slate-900 hover:text-white"
                                  }`}
                                >
                                  <SubIcon size={13} className="shrink-0" />
                                  <span>{sub.label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Footer / Mobile Support Links */}
                <div className="border-t border-border/10 pt-4 mt-6 space-y-1">
                  <Link
                    href={mobileHelpHref}
                    onClick={() => setIsMobileOpen(false)}
                    className={`flex items-center gap-3.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all no-underline hover:no-underline focus-visible:no-underline visited:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 ${
                      pathname === mobileHelpHref ||
                      pathname.startsWith(mobileHelpHref + "/") ||
                      pathname === "/help-and-support"
                        ? "text-sky-400 bg-sky-500/10 font-bold border border-sky-500/20"
                        : "text-slate-400 hover:bg-slate-900 hover:text-white"
                    }`}
                  >
                    <span>Help & Support</span>
                  </Link>
                  <Link
                    href={mobileProfileHref}
                    onClick={() => setIsMobileOpen(false)}
                    className="flex items-center gap-3.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-900 hover:text-white transition-all no-underline hover:no-underline focus-visible:no-underline visited:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
                  >
                    <span>Settings</span>
                  </Link>
                </div>
              </div>

              {/* Close Button on the Edge - 50% inside, 50% outside */}
              <motion.button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="absolute top-6 right-0 translate-x-1/2 w-9 h-9 flex items-center justify-center rounded-full bg-[#0d1527]/90 hover:bg-[#0d1527] border border-slate-800/80 hover:border-sky-500/50 text-sky-500 hover:text-sky-400 cursor-pointer shadow-[0_0_15px_rgba(14,165,233,0.15)] hover:shadow-[0_0_20px_rgba(14,165,233,0.3)] backdrop-blur-md z-[60] transition-colors"
                aria-label="Close menu"
                whileHover={{ rotate: 90, scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                transition={{ type: "spring", stiffness: 300, damping: 15 }}
              >
                <X size={16} />
              </motion.button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Trial Expiry / Quota Lock Notification Modal */}
      {(role === "student" || role === "aspirant") && (
        <TrialExpiryModal
          isOpen={showTrialExpiryModal}
          onClose={() => setShowTrialExpiryModal(false)}
          role={role}
          isQuotaLocked={isQuotaLocked}
        />
      )}
    </div>
  );
}
