"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTheme } from "@/components/shared/ThemeProvider";
import AuthModal from "./AuthModal";
import toast from "react-hot-toast";
import ShortLogo from "@/components/shared/ShortLogo";
import PearlButton from "@/components/ui/pearl-button";
import { useAuth } from "@/hooks/useAuth";
import { getDashboardRoute } from "@/lib/auth/dashboardRoute";

import {
  ClipboardIcon,
  ClipboardIconHandle,
  LayoutDashboardIcon,
  LayoutDashboardIconHandle,
  LogOutIcon,
  LogOutIconHandle,
} from "@animateicons/react/lucide";
import LogoutConfirmModal from "@/components/shared/LogoutConfirmModal";

export default function Navbar() {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"signin" | "signup">("signin");
  const { theme, toggleTheme } = useTheme();

  // Custom Logout Confirmation Modal states
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  // Icon refs for hover animations
  const mockTestIconRef = useRef<ClipboardIconHandle>(null);
  const dashboardIconRef = useRef<LayoutDashboardIconHandle>(null);
  const logoutIconRef = useRef<LogOutIconHandle>(null);

  const mobileMockTestIconRef = useRef<ClipboardIconHandle>(null);
  const mobileDashboardIconRef = useRef<LayoutDashboardIconHandle>(null);
  const mobileLogoutIconRef = useRef<LogOutIconHandle>(null);
  
  // User Session state
  const {
    isAuthenticated,
    isRegistered,
    accountStatus,
    profile,
    roles,
    activeRole,
    defaultDashboard,
    isPartner,
    partnerDashboardEligible,
    logout,
  } = useAuth();
  
  // Computed user object matching existing structure
  // Show authenticated header ONLY if fully registered, approved, and onboarding completed
  const isPlatformUser =
    isAuthenticated &&
    isRegistered &&
    (accountStatus === "approved" || accountStatus === "active") &&
    profile?.onboarding_completed === true;

  const resolvedUserRole =
    defaultDashboard ||
    (roles.length > 0 ? roles[0].role_code : null) ||
    activeRole ||
    (isPartner && partnerDashboardEligible ? "partner" : "student");

  const user = isPlatformUser
    ? {
        name: profile?.full_name || "User",
        role: resolvedUserRole,
      }
    : null;

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // Mobile Dropdown states
  const [mobileExamsOpen, setMobileExamsOpen] = useState(false);
  const [mobileClassesOpen, setMobileClassesOpen] = useState(false);

  // Scroll effect — passive listener + rAF batching so React only
  // re-renders when the scrolled state actually *changes*, not every pixel.
  useEffect(() => {
    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId !== null) return; // already scheduled
      rafId = requestAnimationFrame(() => {
        const isScrolled = window.scrollY > 10;
        setScrolled((prev) => (prev !== isScrolled ? isScrolled : prev));
        rafId = null;
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    const initTimeout = setTimeout(() => {
      // Auto-open AuthModal if query param ?auth=signup or ?auth=login/?auth=signin is present
      const urlParams = new URLSearchParams(window.location.search);
      const authParam = urlParams.get("auth");
      if (authParam === "signup") {
        setAuthModalMode("signup");
        setAuthModalOpen(true);
        const nextUrl = window.location.pathname;
        window.history.replaceState({}, document.title, nextUrl);
      } else if (authParam === "login" || authParam === "signin") {
        if (!isAuthenticated) {
          setAuthModalMode("signin");
          setAuthModalOpen(true);
        }
        const nextUrl = window.location.pathname;
        window.history.replaceState({}, document.title, nextUrl);
      } else if (authParam === "pending") {
        setAuthModalOpen(true);
        toast.success("Registration complete. Your account is awaiting admin approval.");
        const nextUrl = window.location.pathname;
        window.history.replaceState({}, document.title, nextUrl);
      } else if (authParam === "rejected") {
        setAuthModalOpen(true);
        toast.error("Your registration application was rejected.");
        const nextUrl = window.location.pathname;
        window.history.replaceState({}, document.title, nextUrl);
      } else if (authParam === "suspended") {
        setAuthModalOpen(true);
        toast.error("Your account has been suspended or restricted.");
        const nextUrl = window.location.pathname;
        window.history.replaceState({}, document.title, nextUrl);
      }
    }, 0);

    const handleTriggerAuth = (e: Event) => {
      const customEvent = e as CustomEvent;
      const targetMode = customEvent.detail?.mode;
      setAuthModalMode(targetMode === "signup" ? "signup" : "signin");
      setAuthModalOpen(true);
    };
    window.addEventListener("trigger_auth_modal", handleTriggerAuth);

    return () => {
      clearTimeout(initTimeout);
      window.removeEventListener("trigger_auth_modal", handleTriggerAuth);
    };
  }, []);

  // Close profile dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (profileMenuOpen && !target.closest("#nav-profile")) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, [profileMenuOpen]);

  const handleLogoutClick = () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    setLogoutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    setLogoutLoading(true);
    try {
      const res = await logout();
      if (res && !res.success) {
        throw new Error(res.error || "Unable to sign out right now. Please try again.");
      }
      setLogoutModalOpen(false);
      router.push("/");
      toast.success("Signed Out\nYou have been signed out successfully.");
    } catch (err: any) {
      console.error("Logout failed:", err);
      toast.error(err.message || "Unable to sign out right now. Please try again.");
    } finally {
      setLogoutLoading(false);
    }
  };

  const getDashboardLink = (role: string) => {
    return getDashboardRoute(role) || "#";
  };

  const getFriendlyRoleLabel = (role: string) => {
    switch (role) {
      case "admin":
        return "Administrator";
      case "expert":
        return "Expert";
      case "partner":
        return "Partner";
      case "student":
        return "Student";
      case "aspirant":
        return "Aspirant";
      default:
        return role;
    }
  };

  return (
    <>
      <header
        id="navbar"
        className={`fixed top-0 left-0 right-0 z-[100] w-full transition-all duration-300 border-b ${
          scrolled
            ? "bg-white/80 dark:bg-slate-950/80 backdrop-blur-lg shadow-sm border-slate-200/60 dark:border-slate-800/60"
            : "border-transparent bg-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            id="nav-container"
            className={`flex items-center justify-between transition-all duration-300 ${
              scrolled ? "h-16" : "h-20"
            }`}
          >
            {/* Logo */}
            <a href="#" className="flex-shrink-0 flex items-center gap-2.5 group">
              <ShortLogo className="w-10 h-10" iconClassName="w-[55%] h-[55%]" />
              <span className="font-outfit font-bold text-xl sm:text-2xl tracking-tight text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors uppercase">
                PREFIX4MOCK
              </span>
            </a>

            {/* Desktop Menu */}
            <nav className="hidden md:flex items-center gap-8">
              {/* Exams Dropdown */}
              <div className="relative group">
                <a
                  href="#exams"
                  className="flex items-center gap-1 font-medium text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-white transition-colors py-2 cursor-pointer"
                >
                  Exams
                  <svg
                    className="w-4 h-4 transition-transform group-hover:rotate-180"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                  </svg>
                </a>
                {/* Mega Menu / Dropdown */}
                <div className="absolute left-1/2 -translate-x-1/2 top-full pt-4 w-64 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 transform origin-top -translate-y-2 group-hover:translate-y-0">
                  <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-100 dark:border-slate-800 p-2 ring-1 ring-black/5 overflow-hidden">
                    <div className="grid gap-1">
                      <h3 className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        WB Exams
                      </h3>
                      {[
                        "WBCS",
                        "WB Police (SI / Constable)",
                        "WBPSC Miscellaneous",
                        "WB Primary TET",
                        "WB SLST",
                        "WB Clerkship",
                        "WB Group C & D",
                      ].map((exam) => (
                        <a
                          key={exam}
                          href="#"
                          className="block px-3 py-2 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-sm text-slate-700 dark:text-slate-200 hover:text-indigo-600 transition-colors"
                        >
                          {exam}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Classes Dropdown */}
              <div className="relative group">
                <a
                  href="#exams"
                  className="flex items-center gap-1 font-medium text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-white transition-colors py-2 cursor-pointer"
                >
                  Class
                  <svg
                    className="w-4 h-4 transition-transform group-hover:rotate-180"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                  </svg>
                </a>
                <div className="absolute left-1/2 -translate-x-1/2 top-full pt-4 w-48 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 transform origin-top -translate-y-2 group-hover:translate-y-0">
                  <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-100 dark:border-slate-800 p-2 ring-1 ring-black/5 overflow-hidden">
                    <div className="grid gap-1">
                      <h3 className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        School
                      </h3>
                      {[5, 6, 7, 8, 9, 10, 11, 12].map((num) => (
                        <a
                          key={num}
                          href="#"
                          className="block px-3 py-2 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-sm text-slate-700 dark:text-slate-200 hover:text-indigo-600 transition-colors"
                        >
                          Class {num}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              </div>              {/* Live Mocks Link */}
              <a
                href="#live-mocks"
                className="font-medium text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-white transition-colors"
              >
                Live Mocks
              </a>

              {/* Pricing Link */}
              <a
                href="#pricing"
                className="font-medium text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-white transition-colors"
              >
                Pricing
              </a>
            </nav>

            {/* Right Actions */}
            <div className="hidden md:flex items-center gap-4">
              {/* Theme Toggle */}
              <button
                id="theme-toggle"
                onClick={toggleTheme}
                className="relative group p-2.5 rounded-full transition-all duration-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none cursor-pointer"
                aria-label="Toggle Dark Mode"
              >
                <div className="relative w-5 h-5 flex items-center justify-center">
                  {/* Sun Icon */}
                  <svg
                    className={`w-5 h-5 text-slate-500 dark:text-slate-400 transition-all duration-500 group-hover:text-amber-500 group-hover:rotate-90 group-hover:scale-110 absolute ${
                      theme === "dark" ? "opacity-100 scale-100 rotate-0" : "opacity-0 scale-50 rotate-90 pointer-events-none"
                    }`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                    ></path>
                  </svg>
                  {/* Moon Icon */}
                  <svg
                    className={`w-5 h-5 text-slate-500 dark:text-slate-400 transition-all duration-500 group-hover:text-indigo-500 group-hover:-rotate-12 group-hover:scale-110 absolute ${
                      theme === "light" ? "opacity-100 scale-100 rotate-0" : "opacity-0 scale-50 rotate-90 pointer-events-none"
                    }`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                    ></path>
                  </svg>
                </div>
              </button>

              {user ? (
                /* Profile Avatar (shown when logged in) */
                <div id="nav-profile" className="relative">
                  <button
                    id="profile-avatar-btn"
                    onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                    className={`flex items-center gap-2.5 p-1 pr-3 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all duration-200 focus:outline-none group cursor-pointer ${
                      profileMenuOpen ? "open" : ""
                    }`}
                    aria-label="Profile menu"
                  >
                    <div
                      id="nav-avatar-img-wrapper"
                      className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm overflow-hidden shadow-md"
                    >
                      <span id="nav-avatar-initials">{user.name ? user.name[0].toUpperCase() : "U"}</span>
                    </div>
                    <span
                      id="nav-username"
                      className="text-sm font-semibold text-slate-700 dark:text-slate-200 max-w-[100px] truncate"
                    >
                      {user.name}
                    </span>
                    <svg
                      className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
                        profileMenuOpen ? "rotate-180" : ""
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                    </svg>
                  </button>
                  {/* Profile Dropdown */}
                  <div
                    id="profile-dropdown"
                    className={`absolute right-0 top-full mt-2 w-52 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 py-2 transition-all duration-200 z-[200] ${
                      profileMenuOpen
                        ? "opacity-100 visible translate-y-0"
                        : "opacity-0 invisible translate-y-2 pointer-events-none"
                    }`}
                  >
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                      <p id="dropdown-username" className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {user.name}
                      </p>
                      <p
                        id="dropdown-role-label"
                        className="text-xs font-semibold text-indigo-500 dark:text-indigo-400 capitalize mt-0.5"
                      >
                        {getFriendlyRoleLabel(user.role)}
                      </p>
                    </div>
                    {user.role !== "admin" && user.role !== "expert" && (
                      <a
                        id="dropdown-mock-test-link"
                        href="#exams"
                        onClick={() => setProfileMenuOpen(false)}
                        onMouseEnter={() => mockTestIconRef.current?.startAnimation()}
                        onMouseLeave={() => mockTestIconRef.current?.stopAnimation()}
                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-600 transition-colors"
                      >
                        <ClipboardIcon ref={mockTestIconRef} size={16} />
                        Mock Test
                      </a>
                    )}
                    <Link
                      id="dropdown-dashboard-link"
                      href={getDashboardLink(user.role)}
                      onClick={() => setProfileMenuOpen(false)}
                      onMouseEnter={() => dashboardIconRef.current?.startAnimation()}
                      onMouseLeave={() => dashboardIconRef.current?.stopAnimation()}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-600 transition-colors"
                    >
                      <LayoutDashboardIcon ref={dashboardIconRef} size={16} />
                      Dashboard
                    </Link>
                    <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                      <button
                        onClick={handleLogoutClick}
                        onMouseEnter={() => logoutIconRef.current?.startAnimation()}
                        onMouseLeave={() => logoutIconRef.current?.stopAnimation()}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors cursor-pointer"
                      >
                        <LogOutIcon ref={logoutIconRef} size={16} className="text-rose-600 dark:text-rose-400" />
                        Log Out
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <PearlButton
                  id="nav-login-btn"
                  onClick={() => {
                    setAuthModalMode("signin");
                    setAuthModalOpen(true);
                  }}
                  className="h-11 px-8 w-[100px]"
                >
                  Login
                </PearlButton>
              )}
            </div>

            {/* Mobile Menu Button */}
            <button
              id="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={`md:hidden relative w-10 h-10 flex flex-col justify-center items-center gap-1.5 focus:outline-none cursor-pointer ${
                mobileMenuOpen ? "active" : ""
              }`}
              aria-label="Toggle Menu"
            >
              <span
                className={`w-6 h-0.5 bg-slate-600 dark:bg-slate-300 rounded-full transition-all duration-300 ease-in-out transform ${
                  mobileMenuOpen ? "rotate-45 translate-y-2 origin-center" : ""
                }`}
              ></span>
              <span
                className={`w-6 h-0.5 bg-slate-600 dark:bg-slate-300 rounded-full transition-all duration-300 ease-in-out ${
                  mobileMenuOpen ? "opacity-0" : ""
                }`}
              ></span>
              <span
                className={`w-6 h-0.5 bg-slate-600 dark:bg-slate-300 rounded-full transition-all duration-300 ease-in-out transform ${
                  mobileMenuOpen ? "-rotate-45 -translate-y-2 origin-center" : ""
                }`}
              ></span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu Panel */}
      <div
        id="mobile-menu"
        className={`fixed inset-0 h-screen bg-white/98 dark:bg-slate-950/98 backdrop-blur-3xl border-t border-slate-100 dark:border-slate-800/50 md:hidden transition-all duration-300 z-[90] overflow-y-auto ${
          mobileMenuOpen ? "opacity-100 visible translate-y-0" : "opacity-0 invisible -translate-y-4 pointer-events-none"
        }`}
      >
        <div className="flex flex-col justify-between min-h-full px-4 py-3 pt-24 pb-24">
          <div className="space-y-4">
            {/* Mobile Exams */}
            <div className="space-y-1">
              <button
                onClick={() => setMobileExamsOpen(!mobileExamsOpen)}
                className="flex items-center justify-between w-full text-base font-bold text-slate-800 dark:text-slate-100 py-1.5 cursor-pointer"
              >
                <span>Exams</span>
                <span
                  className={`w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 transition-colors ${
                    mobileExamsOpen ? "bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600" : ""
                  }`}
                >
                  <svg
                    className={`w-4 h-4 transition-transform duration-300 ${mobileExamsOpen ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                  </svg>
                </span>
              </button>
              <div
                className={`transition-all duration-300 ease-out overflow-hidden ${
                  mobileExamsOpen ? "max-h-[300px] opacity-100" : "max-h-0 opacity-0 pointer-events-none"
                }`}
              >
                <div className="pl-4 space-y-3 border-l-2 border-indigo-500/30 ml-1.5 py-2">
                  {[
                    { label: "WBCS Executive", href: "#" },
                    { label: "WB Police Constable/SI", href: "#" },
                    { label: "WB Clerkship", href: "#" },
                    { label: "Primary TET", href: "#" },
                  ].map((item) => (
                    <a
                      key={item.label}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block text-base text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-white transition-colors hover:translate-x-1 duration-200"
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Mobile Class */}
            <div className="space-y-1">
              <button
                onClick={() => setMobileClassesOpen(!mobileClassesOpen)}
                className="flex items-center justify-between w-full text-base font-bold text-slate-800 dark:text-slate-100 py-1.5 cursor-pointer"
              >
                <span>School Classes</span>
                <span
                  className={`w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 transition-colors ${
                    mobileClassesOpen ? "bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600" : ""
                  }`}
                >
                  <svg
                    className={`w-4 h-4 transition-transform duration-300 ${mobileClassesOpen ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                  </svg>
                </span>
              </button>
              <div
                className={`transition-all duration-305 ease-out overflow-hidden ${
                  mobileClassesOpen ? "max-h-[200px] opacity-100" : "max-h-0 opacity-0 pointer-events-none"
                }`}
              >
                <div className="pl-4 space-y-3 border-l-2 border-indigo-500/30 ml-1.5 py-2">
                  {[
                    { label: "Class 10 (Madhyamik)", href: "#" },
                    { label: "Class 12 (HS)", href: "#" },
                  ].map((item) => (
                    <a
                      key={item.label}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block text-base text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-white transition-colors hover:translate-x-1 duration-200"
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-px bg-slate-100 dark:bg-slate-800 my-4"></div>

            <a
              href="#live-mocks"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between w-full text-base font-bold text-slate-800 dark:text-slate-100 py-1.5 group/link"
            >
              <span>Live Mocks</span>
              <svg
                className="w-5 h-5 text-slate-400 group-hover/link:text-indigo-500 group-hover/link:translate-x-1 transition-all"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
              </svg>
            </a>

            <a
              href="#pricing"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between w-full text-base font-bold text-slate-800 dark:text-slate-100 py-1.5 group/link"
            >
              <span>Pricing</span>
              <svg
                className="w-5 h-5 text-slate-400 group-hover/link:text-indigo-500 group-hover/link:translate-x-1 transition-all"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
              </svg>
            </a>
          </div>

          {/* Bottom Actions */}
          <div className="pt-6 border-t border-slate-100 dark:border-slate-800">
            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className="flex items-center justify-center gap-3 w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-bold mb-2 active:scale-95 transition-transform cursor-pointer"
            >
              {theme === "light" ? (
                <span className="flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                    ></path>
                  </svg>
                  Dark Mode
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                    ></path>
                  </svg>
                  Light Mode
                </span>
              )}
            </button>

            {user ? (
              /* Mobile Profile Block */
              <div id="mobile-profile-block" className="space-y-1.5 mt-1.5">
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                  <div
                    id="mobile-avatar-img-wrapper"
                    className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm overflow-hidden shadow-md"
                  >
                    <span id="mobile-avatar-initials">{user.name ? user.name[0].toUpperCase() : "U"}</span>
                  </div>
                  <div>
                    <p id="mobile-username" className="text-sm font-bold text-slate-900 dark:text-white">
                      {user.name}
                    </p>
                    <p id="mobile-role-label" className="text-xs font-semibold text-indigo-500 dark:text-indigo-400 capitalize">
                      {getFriendlyRoleLabel(user.role)}
                    </p>
                  </div>
                </div>
                {user.role !== "admin" && user.role !== "expert" && (
                  <a
                    id="mobile-mock-test-link"
                    href="#exams"
                    onClick={() => setMobileMenuOpen(false)}
                    onMouseEnter={() => mobileMockTestIconRef.current?.startAnimation()}
                    onMouseLeave={() => mobileMockTestIconRef.current?.stopAnimation()}
                    className="flex items-center gap-3 w-full py-2.5 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 font-semibold text-sm"
                  >
                    <ClipboardIcon ref={mobileMockTestIconRef} size={16} />
                    Mock Test
                  </a>
                )}
                <Link
                  id="mobile-dashboard-link"
                  href={getDashboardLink(user.role)}
                  onClick={() => setMobileMenuOpen(false)}
                  onMouseEnter={() => mobileDashboardIconRef.current?.startAnimation()}
                  onMouseLeave={() => mobileDashboardIconRef.current?.stopAnimation()}
                  className="flex items-center gap-3 w-full py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-sm"
                >
                  <LayoutDashboardIcon ref={mobileDashboardIconRef} size={16} />
                  Dashboard
                </Link>
                <button
                  onClick={handleLogoutClick}
                  onMouseEnter={() => mobileLogoutIconRef.current?.startAnimation()}
                  onMouseLeave={() => mobileLogoutIconRef.current?.stopAnimation()}
                  className="flex items-center gap-3 w-full py-2.5 px-3 rounded-xl bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 font-semibold text-sm cursor-pointer"
                >
                  <LogOutIcon ref={mobileLogoutIconRef} size={16} className="text-rose-600 dark:text-rose-400" />
                  Log Out
                </button>
              </div>
            ) : (
              <PearlButton
                id="mobile-login-btn"
                onClick={() => {
                  setAuthModalMode("signin");
                  setAuthModalOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="w-full h-12"
              >
                Login
              </PearlButton>
            )}
          </div>
        </div>
      </div>

      {/* Auth Modal overlay */}
      {authModalOpen && (
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          initialMode={authModalMode}
        />
      )}

      <LogoutConfirmModal
        isOpen={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={handleConfirmLogout}
        isLoading={logoutLoading}
      />
    </>
  );
}
