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
  isLoading: boolean;
  isAuthenticated: boolean;
  isRegistered: boolean;
  accountStatus: string | null;
  isAdmin: boolean;
  isExpert: boolean;
  isStudent: boolean;
  isAspirant: boolean;
  registrationDraftExists: boolean;
  registrationDraftStep: number | null;
  onboardingCompleted: boolean;
  lastAuthMethod: string | null;
  isInitializing: boolean;
  authResolutionStatus: "idle" | "resolving" | "resolved";
  accountAccessState: AccountAccessState;
  /** Call after successful OTP verification or OAuth callback to refresh state */
  refreshSession: () => Promise<void>;
  /** Sign the user out and clear local state */
  logout: () => Promise<{ success: boolean; error?: string }>;
  /** Sign the user out from all devices */
  logoutAll: () => Promise<{ success: boolean; error?: string }>;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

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

let activeRefreshPromise: Promise<boolean> | null = null;
async function safeClientRefresh(): Promise<boolean> {
  if (!activeRefreshPromise) {
    activeRefreshPromise = (async () => {
      try {
        const refreshRes = await fetch(API_ENDPOINTS.auth.refresh(), {
          method: "POST",
          credentials: "include",
          signal: AbortSignal.timeout(10000),
        });
        return refreshRes.ok;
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
  const [isRegistered, setIsRegistered] = useState<boolean>(false);
  const [accountStatus, setAccountStatus] = useState<string | null>(null);
  const [registrationDraftExists, setRegistrationDraftExists] = useState<boolean>(false);
  const [registrationDraftStep, setRegistrationDraftStep] = useState<number | null>(null);
  const [lastAuthMethod, setLastAuthMethod] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState(true);
  const [authResolutionStatus, setAuthResolutionStatus] = useState<"idle" | "resolving" | "resolved">("idle");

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
      setIsRegistered(false);
      setAccountStatus(null);
      setRegistrationDraftExists(false);
      setRegistrationDraftStep(null);
      setLastAuthMethod(null);
    }
    setIsLoading(false);
    setAuthResolutionStatus("resolved");
  }, [checkBackendSession]);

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
    } catch (_) {}

    setUser(null);
    setSession(null);
    setProfile(null);
    setRoles([]);
    setIsRegistered(false);
    setAccountStatus(null);
    setRegistrationDraftExists(false);
    setRegistrationDraftStep(null);
    setLastAuthMethod(null);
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
    } catch (_) {}

    setUser(null);
    setSession(null);
    setProfile(null);
    setRoles([]);
    setIsRegistered(false);
    setAccountStatus(null);
    setRegistrationDraftExists(false);
    setRegistrationDraftStep(null);
    setLastAuthMethod(null);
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
    isLoading,
    isAuthenticated: !!user,
    isRegistered,
    accountStatus,
    isAdmin: hasRole("admin"),
    isExpert: hasRole("expert"),
    isStudent: hasRole("student"),
    isAspirant: hasRole("aspirant"),
    registrationDraftExists,
    registrationDraftStep,
    onboardingCompleted: profile?.onboarding_completed === true,
    lastAuthMethod,
    isInitializing,
    authResolutionStatus,
    accountAccessState,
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
