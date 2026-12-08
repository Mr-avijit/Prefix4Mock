"use client";

import React, { useState, useRef, useEffect } from "react";
import { useAuth } from "@/components/shared/AuthProvider";
import { useRouter } from "next/navigation";
import LogoutConfirmModal from "@/components/shared/LogoutConfirmModal";
import { motion, AnimatePresence } from "framer-motion";
import { User, Settings, LogOut, ChevronDown, CreditCard, Sparkles } from "lucide-react";
import toast from "react-hot-toast";
import PremiumAvatarRing from "@/components/shared/profile/PremiumAvatarRing";

// ── Reuse the same singleton entitlement cache from PremiumAvatarRing ─────────
interface EntitlementState {
  state: string;
  hasPremiumAccess: boolean;
  trial: boolean;
  endsAt: string | null;
}

let _cachedEnt: EntitlementState | null = null;
let _activePromise: Promise<EntitlementState | null> | null = null;
const _listeners = new Set<(d: EntitlementState | null) => void>();

function fetchEntitlement(): Promise<EntitlementState | null> {
  if (_cachedEnt) return Promise.resolve(_cachedEnt);
  if (_activePromise) return _activePromise;
  _activePromise = fetch("/api/subscription/details")
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((json) => {
      const ent = json?.entitlement;
      const state: EntitlementState = {
        state: ent?.state || "FREE",
        hasPremiumAccess: !!ent?.hasPremiumAccess,
        trial: !!ent?.trial,
        endsAt: ent?.endsAt || null,
      };
      _cachedEnt = state;
      _listeners.forEach((l) => l(state));
      return state;
    })
    .catch(() => {
      const fallback: EntitlementState = { state: "FREE", hasPremiumAccess: false, trial: false, endsAt: null };
      _cachedEnt = fallback;
      _listeners.forEach((l) => l(fallback));
      return fallback;
    })
    .finally(() => { _activePromise = null; });
  return _activePromise;
}
// ─────────────────────────────────────────────────────────────────────────────

export default function UserProfileMenu() {
  const {
    user,
    profile,
    roles,
    logout,
    isAdmin,
    isPartner,
    partnerStatus,
    partnerProfile,
    isExpert,
  } = useAuth();
  const router = useRouter();
  const isPartnerOnlyAccount = roles.length === 0 && isPartner;
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [entitlement, setEntitlement] = useState<EntitlementState | null>(_cachedEnt);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fetch subscription entitlement (shared cache — no duplicate network requests)
  useEffect(() => {
    const handleUpdate = (d: EntitlementState | null) => setEntitlement(d);
    _listeners.add(handleUpdate);
    fetchEntitlement().then(handleUpdate);
    return () => { _listeners.delete(handleUpdate); };
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close dropdown on Escape key
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleLogoutConfirm = async () => {
    setIsLoggingOut(true);
    try {
      const res = await logout();
      if (res.success) {
        toast.success("Successfully logged out");
        setLogoutModalOpen(false);
        router.push("/");
      } else {
        toast.error(res.error || "Failed to log out");
      }
    } catch {
      toast.error("An error occurred during logout");
    } finally {
      setIsLoggingOut(false);
    }
  };

  const getDisplayName = () => {
    return (
      (isPartnerOnlyAccount ? partnerProfile?.displayName : null) ||
      profile?.full_name ||
      partnerProfile?.displayName ||
      user?.user_metadata?.full_name ||
      user?.user_metadata?.name ||
      user?.email?.split("@")[0] ||
      "User"
    );
  };

  const getInitials = () => {
    const name = getDisplayName();
    return name
      .split("@")[0]
      .split(" ")
      .map((n: string) => n[0] || "")
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getPrimaryRoleDisplay = () => {
    if (isPartnerOnlyAccount) return "Partner";
    if (roles.length === 0) return "Student";
    const primary = roles[0].role_code;
    const baseLabel = primary.charAt(0).toUpperCase() + primary.slice(1);
    if (isExpert && isPartner && partnerStatus === "active") {
      return `${baseLabel} • Partner`;
    }
    return baseLabel;
  };

  const getProfilePath = () => {
    if (isPartnerOnlyAccount) return "/partner?tab=profile";
    const role = roles[0]?.role_code || "student";
    return `/${role}/profile`;
  };

  const getBillingPath = () => {
    const role = roles[0]?.role_code || "student";
    return `/${role}/billing`;
  };

  const getHelpPath = () => {
    if (isPartnerOnlyAccount) return "/help-and-support";
    const role = roles[0]?.role_code || "student";
    return `/${role}/help`;
  };

  const getAvatarUrl = () => {
    if (user?.user_metadata?.avatar_url) return user.user_metadata.avatar_url;
    if (user?.user_metadata?.picture) return user.user_metadata.picture;
    if (profile?.avatar_url) return profile.avatar_url;
    return null;
  };

  const [imageError, setImageError] = useState(false);
  const avatarUrl = getAvatarUrl();

  useEffect(() => {
    setImageError(false);
  }, [avatarUrl]);

  // Determine subscription state for conditional menu
  const isActivePaid = entitlement?.hasPremiumAccess === true && entitlement?.trial === false;

  const btnClass =
    "w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold text-slate-650 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg transition-colors cursor-pointer text-left";

  return (
    <div className="relative" ref={dropdownRef}>
      <motion.button
        type="button"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-slate-100/10 dark:hover:bg-white/[0.04] border border-transparent hover:border-slate-200/10 dark:hover:border-slate-800/30 transition-all duration-150 cursor-pointer text-left focus:outline-none focus:ring-1 focus:ring-indigo-500/50 group"
      >
        <PremiumAvatarRing
          avatarUrl={avatarUrl}
          initials={getInitials()}
          size="sm"
          altLabel="User avatar"
        />
        
        <div className="hidden sm:block select-none leading-none">
          <div className="text-[13px] font-semibold text-slate-800 dark:text-white leading-none truncate max-w-[120px]">
            {getDisplayName()}
          </div>
          <div className="text-[10px] font-medium text-slate-450 dark:text-slate-500 mt-1 leading-none">
            {getPrimaryRoleDisplay()}
          </div>
        </div>

        <motion.span
          animate={{ rotate: menuOpen ? 180 : 0 }}
          transition={{ duration: 0.18, ease: "easeInOut" }}
          className="hidden sm:flex shrink-0 group-hover:translate-y-[0.5px] transition-transform"
        >
          <ChevronDown size={13} className="text-slate-400 dark:text-slate-550 group-hover:text-slate-600 dark:group-hover:text-slate-350 transition-colors" />
        </motion.span>
      </motion.button>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="absolute right-0 mt-2.5 w-56 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800/85 shadow-2xl p-1.5 z-50 backdrop-blur-2xl"
          >
            {/* Core Action Links */}
            <div className="py-1">
              {/* My Profile */}
              <button
                type="button"
                onClick={() => { setMenuOpen(false); router.push(getProfilePath()); }}
                className={btnClass}
              >
                <User size={13} className="text-slate-400 dark:text-slate-500 shrink-0" />
                <span>My Profile</span>
              </button>

              {/* Subscription OR Billing & Manage Plan — hidden for Admins & Partner-Only accounts */}
              {!isAdmin && !isPartnerOnlyAccount && (
                isActivePaid ? (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); router.push(getBillingPath()); }}
                    className={btnClass}
                  >
                    <CreditCard size={13} className="text-indigo-400 shrink-0" />
                    <span>Billing &amp; Manage Plan</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); router.push(getBillingPath()); }}
                    className={btnClass}
                  >
                    <Sparkles size={13} className="text-amber-400 shrink-0" />
                    <span>Subscription</span>
                  </button>
                )
              )}

              {/* Help & Support */}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  router.push(getHelpPath());
                }}
                className={btnClass}
              >
                <Settings size={13} className="text-slate-400 dark:text-slate-500 shrink-0" />
                <span>Help &amp; Support</span>
              </button>
            </div>

            {/* Logout Action */}
            <div className="border-t border-slate-100 dark:border-slate-800/50 pt-1.5 pb-0.5">
              <button
                type="button"
                onClick={() => { setMenuOpen(false); setLogoutModalOpen(true); }}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/20 rounded-lg transition-colors cursor-pointer text-left"
              >
                <LogOut size={13} />
                <span>Log Out</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <LogoutConfirmModal
        isOpen={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={handleLogoutConfirm}
        isLoading={isLoggingOut}
      />
    </div>
  );
}
