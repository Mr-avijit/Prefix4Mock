"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import type { User, Session } from "@supabase/supabase-js";
import { PUBLIC_ENV } from "@/lib/constants/env";
import { API_ENDPOINTS } from "@/lib/api-config";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UserProfile {
  user_id: string;
  full_name: string | null;
  gender: string | null;
  avatar_url: string | null;
  bio: string | null;
  onboarding_completed: boolean;
}

interface UserRole {
  role_code: string;
  role_name: string;
  is_primary?: boolean;
}

export type AccountAccessState =
  | "unauthenticated"
  | "unregistered"
  | "registration_pending"
  | "rejected"
  | "suspended"
  | "blocked"
  | "approved_needs_onboarding"
  | "approved_active";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  roles: UserRole[];
  activeRole: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isRegistered: boolean;
  accountStatus: string | null;
  isAdmin: boolean;
  isExpert: boolean;
  isStudent: boolean;
  isAspirant: boolean;
  isPartner: boolean;
  partnerStatus: string | null;
  partnerProfile: any | null;
  partnerDashboardEligible: boolean;
  defaultDashboard: string | null;
  availableDashboards: string[];
  payoutCapabilities?: string[];
  registrationDraftExists: boolean;
  registrationDraftStep: number | null;
  onboardingCompleted: boolean;
  lastAuthMethod: string | null;
  isInitializing: boolean;
  authResolutionStatus: "idle" | "resolving" | "resolved";
  accountAccessState: AccountAccessState;
  /** Explicitly switch the user's active role among authorized roles */
  switchRole: (targetRole: string) => Promise<{ success: boolean; error?: string }>;
  /** Call after successful OTP verification or OAuth callback to refresh state */
  refreshSession: () => Promise<void>;
  /** Sign the user out and clear local state */
  logout: () => Promise<{ success: boolean; error?: string }>;
  /** Sign the user out from all devices */
  logoutAll: () => Promise<{ success: boolean; error?: string }>;
}

// ─── Context ──────────────────────────────────────────────────────────────────

export const AuthContext = createContext<AuthContextValue | null>(null);

function getAccountAccessState({
  session,
  user,
  isRegistered,
  accountStatus,
  onboardingCompleted,
}: {
  session: Session | null;
  user: User | null;
  isRegistered: boolean;
  accountStatus: string | null;
  onboardingCompleted: boolean;
}): AccountAccessState {
  if (!session || !user) {
    return "unauthenticated";
  }

  if (!isRegistered) {
    return "unregistered";
  }

  if (accountStatus === "pending") {
    return "registration_pending";
  }

  if (accountStatus === "rejected") {
    return "rejected";
  }

  if (accountStatus === "suspended") {
    return "suspended";
  }

  if (accountStatus === "blocked") {
    return "blocked";
  }

  if (accountStatus === "approved" || accountStatus === "active") {
    if (!onboardingCompleted) {
      return "approved_needs_onboarding";
    }
    return "approved_active";
  }

  return "unregistered";
}

// ─── Provider ─────────────────────────────────────────────────────────────────

const AUTH_SYNC_CHANNEL = "prefix4mock_auth_channel";

function broadcastAuthEvent(event: { type: string; payload?: any }) {
  try {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      channel.postMessage(event);
      channel.close();
    }
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(
        "prefix4mock_auth_event",
        JSON.stringify({ ...event, _ts: Date.now() })
      );
    }
  } catch (_) {}
}

let activeRefreshPromise: Promise<boolean> | null = null;
let lastRefreshTime = 0;

async function safeClientRefresh(): Promise<boolean> {
  if (!activeRefreshPromise) {
    activeRefreshPromise = (async () => {
      try {
        const refreshRes = await fetch(API_ENDPOINTS.auth.refresh(), {
          method: "POST",
          credentials: "include",
          signal: AbortSignal.timeout(10000),
        });
        if (refreshRes.ok) {
          lastRefreshTime = Date.now();
          broadcastAuthEvent({ type: "TOKEN_REFRESHED", payload: { timestamp: lastRefreshTime } });
          return true;
        }
        return false;
      } catch (_) {
        return false;
      } finally {
        activeRefreshPromise = null;
      }
    })();
  }
  return activeRefreshPromise;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [activeRole, setActiveRole] = useState<string | null>(null);
  const [isRegistered, setIsRegistered] = useState<boolean>(false);
  const [accountStatus, setAccountStatus] = useState<string | null>(null);
  const [registrationDraftExists, setRegistrationDraftExists] = useState<boolean>(false);
  const [registrationDraftStep, setRegistrationDraftStep] = useState<number | null>(null);
  const [lastAuthMethod, setLastAuthMethod] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState(true);
  const [authResolutionStatus, setAuthResolutionStatus] = useState<"idle" | "resolving" | "resolved">("idle");
  const [isPartner, setIsPartner] = useState<boolean>(false);
  const [partnerStatus, setPartnerStatus] = useState<string | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<any | null>(null);
  const [partnerDashboardEligible, setPartnerDashboardEligible] = useState<boolean>(false);
  const [defaultDashboard, setDefaultDashboard] = useState<string | null>(null);
  const [availableDashboards, setAvailableDashboards] = useState<string[]>([]);
  const [payoutCapabilities, setPayoutCapabilities] = useState<string[] | undefined>(undefined);

  // Helper to resolve last used authentication method
  const resolveLastAuthMethod = useCallback((currentUser: User) => {
    if (!currentUser.identities || currentUser.identities.length === 0) {
      const provider = currentUser.app_metadata?.provider;
      if (provider === "google") return "google";
      if (provider === "email") return "email";
      if (provider === "phone") return "phone";
      return null;
    }

    const sorted = [...currentUser.identities].sort((a, b) => {
      const timeA = a.last_sign_in_at ? new Date(a.last_sign_in_at).getTime() : 0;
      const timeB = b.last_sign_in_at ? new Date(b.last_sign_in_at).getTime() : 0;
      return timeB - timeA;
    });

    const primaryIdentity = sorted[0];
    if (primaryIdentity) {
      const provider = primaryIdentity.provider;
      if (provider === "google") return "google";
      if (provider === "email") return "email";
      if (provider === "phone") return "phone";
    }
    return null;
  }, []);

  // ── Application Backend Session Check (Direct Google OAuth) ──────────────────

  const checkBackendSession = useCallback(async (): Promise<boolean> => {
    try {
      let res = await fetch(API_ENDPOINTS.auth.session(), {
        method: "GET",
        credentials: "include",
        signal: AbortSignal.timeout(10000),
      });

      // If access token expired (401), attempt transparent refresh rotation using HttpOnly refresh cookie (deduplicated)
      if (res.status === 401) {
        try {
          const ok = await safeClientRefresh();
          if (ok) {
            // New HttpOnly cookies are now attached by the browser
            res = await fetch(API_ENDPOINTS.auth.session(), {
              method: "GET",
              credentials: "include",
              signal: AbortSignal.timeout(10000),
            });
          }
        } catch (_) {}
      }

      if (res.ok) {
        const json = await res.json();
        const data = json.data;
        if (data?.user) {
          setUser({
            id: data.user.id,
            email: data.user.email,
            app_metadata: { provider: data.authType === "app_session" ? "google" : "email" },
            user_metadata: { role: data.user.role },
          } as any);

          setSession({ access_token: data.token || "cookie-backed", user: data.user } as any);

          if (data.profile) {
            setProfile({
              user_id: data.profile.user_id,
              full_name: data.profile.display_name,
              gender: data.profile.gender,
              avatar_url: data.profile.avatar_url,
              bio: data.profile.bio,
              onboarding_completed: !!data.profile.onboarding_completed,
            });
          }

          if (data.roles && Array.isArray(data.roles)) {
            setRoles(data.roles);
          }

          setIsPartner(Boolean(data.isPartner));
          setPartnerStatus(data.partnerStatus || null);
          setPartnerProfile(data.partnerProfile || null);
          setPartnerDashboardEligible(Boolean(data.partnerDashboardEligible));
          setDefaultDashboard(data.defaultDashboard || null);
          setAvailableDashboards(Array.isArray(data.availableDashboards) ? data.availableDashboards : []);
          setPayoutCapabilities(Array.isArray(data.payoutCapabilities) ? data.payoutCapabilities : undefined);

          const resolvedRole = data.activeRole || data.user.role || null;
          setActiveRole(resolvedRole);
          try {
            if (typeof document !== "undefined" && resolvedRole) {
              document.cookie = `app_user_role=${resolvedRole}; path=/; max-age=604800; SameSite=Lax`;
            }
          } catch (_) {}

          setIsRegistered(true);
          setAccountStatus(data.user.accountStatus);
          const resolvedMethod = data.authMethod;
          if (resolvedMethod) {
            setLastAuthMethod(resolvedMethod);
            try {
              localStorage.setItem("prefix4mock:last-used-auth-method", resolvedMethod);
              localStorage.setItem("prefix4mock-last-auth-method", resolvedMethod);
            } catch (_) {}
          } else {
            try {
              const stored =
                localStorage.getItem("prefix4mock:last-used-auth-method") ||
                localStorage.getItem("prefix4mock-last-auth-method");
              if (stored) {
                setLastAuthMethod(stored);
              }
            } catch (_) {}
          }
          return true;
        }
      }
    } catch (_) {
      // Backend session check failed
    }
    return false;
  }, []);

  // ── Session refresh ────────────────────────────────────────────────────────

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    const hasAppSession = await checkBackendSession();
    if (!hasAppSession) {
      setUser(null);
      setSession(null);
      setProfile(null);
      setRoles([]);
      setActiveRole(null);
      setPayoutCapabilities(undefined);
      setIsRegistered(false);
      setAccountStatus(null);
      setRegistrationDraftExists(false);
      setRegistrationDraftStep(null);
      setLastAuthMethod(null);
    }
    setIsLoading(false);
    setAuthResolutionStatus("resolved");
  }, [checkBackendSession]);

  // ── Role switching ──────────────────────────────────────────────────────────

  const switchRole = useCallback(async (targetRole: string) => {
    try {
      const res = await fetch(API_ENDPOINTS.auth.switchRole(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ targetRole }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setActiveRole(targetRole);
        try {
          if (typeof document !== "undefined") {
            document.cookie = `app_user_role=${targetRole}; path=/; max-age=604800; SameSite=Lax`;
          }
        } catch (_) {}
        broadcastAuthEvent({ type: "ROLE_SWITCHED", payload: { role: targetRole } });
        await refreshSession();
        return { success: true };
      }
      return { success: false, error: json.error || "Failed to switch role." };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to switch role." };
    }
  }, [refreshSession]);

  // ── Logout ─────────────────────────────────────────────────────────────────

  const logout = useCallback(async () => {
    try {
      await fetch(API_ENDPOINTS.auth.logout(), {
        method: "POST",
        credentials: "include",
      });
    } catch (_) {}

    try {
      sessionStorage.removeItem("app_session_token");
      localStorage.removeItem("prefix4mock-last-auth-method");
      if (typeof document !== "undefined") {
        document.cookie = "app_user_role=; path=/; max-age=0";
      }
    } catch (_) {}

    setUser(null);
    setSession(null);
    setProfile(null);
    setRoles([]);
    setActiveRole(null);
    setPayoutCapabilities(undefined);
    setIsRegistered(false);
    setAccountStatus(null);
    setRegistrationDraftExists(false);
    setRegistrationDraftStep(null);
    setLastAuthMethod(null);
    broadcastAuthEvent({ type: "LOGOUT" });
    return { success: true };
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await fetch(API_ENDPOINTS.auth.logoutAll(), {
        method: "POST",
        credentials: "include",
      });
    } catch (_) {}

    try {
      sessionStorage.removeItem("app_session_token");
      localStorage.removeItem("prefix4mock-last-auth-method");
      if (typeof document !== "undefined") {
        document.cookie = "app_user_role=; path=/; max-age=0";
      }
    } catch (_) {}

    setUser(null);
    setSession(null);
    setProfile(null);
    setRoles([]);
    setActiveRole(null);
    setPayoutCapabilities(undefined);
    setIsRegistered(false);
    setAccountStatus(null);
    setRegistrationDraftExists(false);
    setRegistrationDraftStep(null);
    setLastAuthMethod(null);
    broadcastAuthEvent({ type: "LOGOUT" });
    return { success: true };
  }, []);

  // ── Initial load ───────────────────────────────────────────────────────────

  useEffect(() => {
    setAuthResolutionStatus("resolving");
    checkBackendSession().finally(() => {
      setIsLoading(false);
      setIsInitializing(false);
      setAuthResolutionStatus("resolved");
    });
  }, [checkBackendSession]);

  // ── Multi-Tab Synchronization ──────────────────────────────────────────────

  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    const handleAuthEvent = (event: { type: string; payload?: any }) => {
      if (event.type === "LOGOUT") {
        setUser(null);
        setSession(null);
        setProfile(null);
        setRoles([]);
        setActiveRole(null);
        setIsRegistered(false);
        setAccountStatus(null);
        setRegistrationDraftExists(false);
        setRegistrationDraftStep(null);
        setLastAuthMethod(null);
      } else if (event.type === "LOGIN" || event.type === "ROLE_SWITCHED") {
        checkBackendSession();
      } else if (event.type === "TOKEN_REFRESHED" && event.payload?.timestamp) {
        lastRefreshTime = event.payload.timestamp;
      }
    };

    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      channel.onmessage = (msg) => {
        if (msg.data) handleAuthEvent(msg.data);
      };
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "prefix4mock_auth_event" && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          handleAuthEvent(parsed);
        } catch (_) {}
      }
    };

    window.addEventListener("storage", handleStorage);

    return () => {
      if (channel) channel.close();
      window.removeEventListener("storage", handleStorage);
    };
  }, [checkBackendSession]);

  // ── Proactive Background Session Renewal (12-minute interval) ─────────────

  useEffect(() => {
    if (!user) return;

    // Refresh every 12 minutes (well before the 15-minute access token expiry)
    const REFRESH_INTERVAL_MS = 12 * 60 * 1000;
    const interval = setInterval(() => {
      safeClientRefresh();
    }, REFRESH_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [user]);

  // ── Tab Wake & Visibility Change Listener ──────────────────────────────────

  useEffect(() => {
    if (!user) return;

    const handleWakeOrFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        const TEN_MINUTES_MS = 10 * 60 * 1000;
        if (Date.now() - lastRefreshTime > TEN_MINUTES_MS) {
          safeClientRefresh();
        }
      }
    };

    document.addEventListener("visibilitychange", handleWakeOrFocus);
    window.addEventListener("focus", handleWakeOrFocus);

    return () => {
      document.removeEventListener("visibilitychange", handleWakeOrFocus);
      window.removeEventListener("focus", handleWakeOrFocus);
    };
  }, [user]);

  // ── Role helpers ──────────────────────────────────────────────────────────

  const hasRole = (code: string) => roles.some((r) => r.role_code === code);

  const accountAccessState = getAccountAccessState({
    session,
    user,
    isRegistered,
    accountStatus,
    onboardingCompleted: profile?.onboarding_completed === true,
  });

  const value: AuthContextValue = {
    user,
    session,
    profile,
    roles,
    activeRole,
    isLoading,
    isAuthenticated: !!user,
    isRegistered,
    accountStatus,
    isAdmin: activeRole === "admin" || (!activeRole && hasRole("admin")),
    isExpert: activeRole === "expert" || (!activeRole && hasRole("expert")),
    isStudent: activeRole === "student" || (!activeRole && hasRole("student")),
    isAspirant: activeRole === "aspirant" || (!activeRole && hasRole("aspirant")),
    isPartner,
    partnerStatus,
    partnerProfile,
    partnerDashboardEligible,
    defaultDashboard,
    availableDashboards,
    payoutCapabilities,
    registrationDraftExists,
    registrationDraftStep,
    onboardingCompleted: profile?.onboarding_completed === true,
    lastAuthMethod,
    isInitializing,
    authResolutionStatus,
    accountAccessState,
    switchRole,
    refreshSession,
    logout,
    logoutAll,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
