"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import type { User, Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { PUBLIC_ENV } from "@/lib/constants/env";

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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = createClient();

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

  // ── Fetch profile, status & roles from DB ─────────────────────────────────────────

  const fetchProfileAndRoles = useCallback(
    async (userId: string) => {
      setAuthResolutionStatus("resolving");
      try {
        // 1. Fetch user record from public.users to check platform registration & status
        const { data: userData } = await supabase
          .from("users")
          .select("account_status")
          .eq("id", userId)
          .maybeSingle();

        if (userData) {
          setIsRegistered(true);
          setAccountStatus(userData.account_status);
        } else {
          setIsRegistered(false);
          setAccountStatus(null);
        }

        // 2. Fetch base profile
        const { data: profileData } = await supabase
          .from("user_profiles")
          .select("user_id, display_name, gender, avatar_url, bio, onboarding_completed")
          .eq("user_id", userId)
          .maybeSingle();

        if (profileData) {
          setProfile({
            user_id: profileData.user_id,
            full_name: profileData.display_name,
            gender: profileData.gender,
            avatar_url: profileData.avatar_url,
            bio: profileData.bio,
            onboarding_completed: !!profileData.onboarding_completed,
          });
        } else {
          setProfile(null);
        }

        // 3. Fetch roles via join
        const { data: rolesData } = await supabase
          .from("user_roles")
          .select("roles(code, name)")
          .eq("user_id", userId);

        if (rolesData) {
          const parsed: UserRole[] = rolesData
            .map((r) => {
              const joined = r.roles;
              if (!joined) return null;
              const role = Array.isArray(joined) ? joined[0] : (joined as { code: string; name: string });
              if (!role) return null;
              return { role_code: role.code, role_name: role.name };
            })
            .filter((r): r is UserRole => r !== null);
          setRoles(parsed);
        } else {
          setRoles([]);
        }

        // 4. Fetch registration draft info
        const { data: draftData } = await supabase
          .from("registration_drafts")
          .select("current_step")
          .eq("auth_user_id", userId)
          .maybeSingle();

        if (draftData) {
          setRegistrationDraftExists(true);
          setRegistrationDraftStep(draftData.current_step);
        } else {
          setRegistrationDraftExists(false);
          setRegistrationDraftStep(null);
        }
      } finally {
        setAuthResolutionStatus("resolved");
      }
    },
    [supabase]
  );

  // ── Application Backend Session Check (Direct Google OAuth) ──────────────────

  const checkBackendSession = useCallback(async (): Promise<boolean> => {
    try {
      const storedToken = typeof window !== "undefined" ? sessionStorage.getItem("app_session_token") : null;
      const headers: Record<string, string> = {};
      if (storedToken) {
        headers["Authorization"] = `Bearer ${storedToken}`;
      }

      const res = await fetch(`${PUBLIC_ENV.API_BASE_URL.replace(/\/$/, "")}/api/auth/session`, {
        method: "GET",
        credentials: "include",
        headers,
      });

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

          if (data.token) {
            try {
              sessionStorage.setItem("app_session_token", data.token);
            } catch (_) {}
            setSession({ access_token: data.token, user: data.user } as any);
          }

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
          setLastAuthMethod("google");
          try {
            localStorage.setItem("prefix4mock-last-auth-method", "google");
          } catch (_) {}
          return true;
        }
      }
    } catch (_) {
      // Backend session check fallback
    }
    return false;
  }, []);

  // ── Session refresh ────────────────────────────────────────────────────────

  const refreshSession = useCallback(async () => {
    setIsLoading(true);

    // 1. Try application backend session first
    const hasAppSession = await checkBackendSession();
    if (hasAppSession) {
      setIsLoading(false);
      setAuthResolutionStatus("resolved");
      return;
    }

    // 2. Fall back to Supabase session for legacy users
    const {
      data: { session: freshSession },
    } = await supabase.auth.getSession();
    setSession(freshSession);
    setUser(freshSession?.user ?? null);
    if (freshSession?.user) {
      const method = resolveLastAuthMethod(freshSession.user);
      setLastAuthMethod(method);
      if (method === "google") {
        try {
          localStorage.setItem("prefix4mock-last-auth-method", "google");
        } catch (_) {}
      }
      await fetchProfileAndRoles(freshSession.user.id);
    } else {
      setProfile(null);
      setRoles([]);
      setIsRegistered(false);
      setAccountStatus(null);
      setRegistrationDraftExists(false);
      setRegistrationDraftStep(null);
      setLastAuthMethod(null);
    }
    setIsLoading(false);
  }, [supabase, fetchProfileAndRoles, resolveLastAuthMethod, checkBackendSession]);

  // ── Logout ─────────────────────────────────────────────────────────────────

  const logout = useCallback(async () => {
    try {
      await fetch(`${PUBLIC_ENV.API_BASE_URL.replace(/\/$/, "")}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch (_) {}

    try {
      sessionStorage.removeItem("app_session_token");
      localStorage.removeItem("prefix4mock-last-auth-method");
    } catch (_) {}

    const { error } = await supabase.auth.signOut();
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
  }, [supabase]);

  // ── Initial load + auth state listener ───────────────────────────────────

  useEffect(() => {
    setAuthResolutionStatus("resolving");

    // 1. Check application session first
    checkBackendSession().then((hasAppSession) => {
      if (hasAppSession) {
        setIsLoading(false);
        setIsInitializing(false);
        setAuthResolutionStatus("resolved");
        return;
      }

      // 2. Fall back to Supabase Auth session for legacy users
      supabase.auth.getSession().then(({ data: { session: s } }) => {
        setSession(s);
        setUser(s?.user ?? null);
        if (s?.user) {
          const method = resolveLastAuthMethod(s.user);
          setLastAuthMethod(method);
          if (method === "google") {
            try {
              localStorage.setItem("prefix4mock-last-auth-method", "google");
            } catch (_) {}
          }
          fetchProfileAndRoles(s.user.id).finally(() => {
            setIsLoading(false);
            setIsInitializing(false);
          });
        } else {
          setIsLoading(false);
          setIsInitializing(false);
          setAuthResolutionStatus("resolved");
        }
      });
    });

    // Subscribe to legacy Supabase auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        setAuthResolutionStatus("resolving");
        const method = resolveLastAuthMethod(s.user);
        setLastAuthMethod(method);
        if (method === "google") {
          try {
            localStorage.setItem("prefix4mock-last-auth-method", "google");
          } catch (_) {}
        }
        fetchProfileAndRoles(s.user.id);
      } else {
        setProfile(null);
        setRoles([]);
        setIsRegistered(false);
        setAccountStatus(null);
        setRegistrationDraftExists(false);
        setRegistrationDraftStep(null);
        setLastAuthMethod(null);
        setAuthResolutionStatus("resolved");
      }
    });

    return () => subscription.unsubscribe();
  }, [supabase, fetchProfileAndRoles, resolveLastAuthMethod, checkBackendSession]);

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
