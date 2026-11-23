"use server";

import { headers, cookies } from "next/headers";
import { API_ENDPOINTS } from "@/lib/api-config";
import { logger } from "@/lib/logger";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AuthResult {
  success: boolean;
  error?: string;
  requiresOtp?: boolean;
  token?: string;
  user?: any;
  isNewUser?: boolean;
}

export interface AddressData {
  addressLine: string;
  locality?: string;
  state: string;
  district: string;
  pincode: string;
}

export interface CompleteRegistrationData {
  role: "student" | "aspirant" | "expert";
  fullName: string;
  gender: string;
  dob?: string;
  address: AddressData;
  agreedToTerms: boolean;
  agreedToPrivacy: boolean;
  agreedToRefund: boolean;
  referralCode?: string;
}

// Backward compatibility interfaces
export interface AspirantSignupData {
  role: "aspirant";
  email?: string;
  phone?: string;
  fullName: string;
  gender: string;
  dob?: string;
  academicRole?: "student" | "aspirant";
  address?: AddressData;
  agreedToTerms?: boolean;
  agreedToPrivacy?: boolean;
  agreedToRefund?: boolean;
}

export interface ExpertSignupData {
  role: "expert";
  email?: string;
  phone?: string;
  fullName: string;
  gender: string;
  district?: string;
  degree?: string;
  profession?: string;
  organization?: string;
  address?: AddressData;
  agreedToTerms?: boolean;
  agreedToPrivacy?: boolean;
  agreedToRefund?: boolean;
}

export type SignupData = CompleteRegistrationData | AspirantSignupData | ExpertSignupData;

// ─── Native Backend Email OTP (Decoupled from Supabase Auth) ──────────────────

const DEFAULT_TIMEOUT_MS = 15000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return res;
  } catch (err: any) {
    if (err.name === "AbortError" || err.name === "TimeoutError") {
      throw new Error("Request timed out. Please check your network connection and try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function sendEmailOtp(
  email: string,
  isSignUp: boolean = false
): Promise<AuthResult & { otpLength?: number }> {
  try {
    let ip = "127.0.0.1";
    let userAgent = "";
    try {
      const reqHeaders = await headers();
      ip = reqHeaders.get("x-forwarded-for") || reqHeaders.get("x-real-ip") || "127.0.0.1";
      userAgent = reqHeaders.get("user-agent") || "";
    } catch (_) {}

    const res = await fetchWithTimeout(API_ENDPOINTS.auth.emailSendOtp(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": ip,
        "user-agent": userAgent,
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        isSignUp,
        purpose: isSignUp ? "signup" : "signin",
      }),
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to send verification code.",
      };
    }

    return {
      success: true,
      requiresOtp: true,
      otpLength: json.data?.otpLength || 6,
    };
  } catch (err: any) {
    logger.error("[sendEmailOtp] Error connecting to backend", err.message);
    return {
      success: false,
      error: err.message || "Unable to reach authentication server. Please try again.",
    };
  }
}

export async function verifyEmailOtp(
  email: string,
  token: string,
  purpose: "signin" | "signup" = "signin"
): Promise<AuthResult> {
  try {
    const cleanToken = token.trim();
    if (!/^\d{6}$/.test(cleanToken)) {
      return { success: false, error: "Please enter a valid 6-digit verification code." };
    }

    let ip = "127.0.0.1";
    let userAgent = "";
    try {
      const reqHeaders = await headers();
      ip = reqHeaders.get("x-forwarded-for") || reqHeaders.get("x-real-ip") || "127.0.0.1";
      userAgent = reqHeaders.get("user-agent") || "";
    } catch (_) {}

    const res = await fetchWithTimeout(API_ENDPOINTS.auth.emailVerifyOtp(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": ip,
        "user-agent": userAgent,
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        token: cleanToken,
        purpose,
      }),
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Invalid or expired verification code.",
      };
    }

    // Forward the HttpOnly session cookies from Express to the Next.js client
    const cookieStore = await cookies();
    let setAccessToken = json.data?.session?.token || json.data?.session?.accessToken;
    let setRefreshToken: string | null = null;

    // Extract cookies from Set-Cookie headers returned by Express
    const setCookieList = typeof res.headers.getSetCookie === "function" 
      ? res.headers.getSetCookie() 
      : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")!] : []);

    for (const cookieHeader of setCookieList) {
      const matchRefresh = cookieHeader.match(/app_refresh_token=([^;]+)/);
      if (matchRefresh) {
        setRefreshToken = matchRefresh[1];
      }
      const matchAccess = cookieHeader.match(/app_access_token=([^;]+)/);
      if (matchAccess && !setAccessToken) {
        setAccessToken = matchAccess[1];
      }
    }

    if (setAccessToken) {
      cookieStore.set("app_access_token", setAccessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 15 * 60,
      });
      cookieStore.set("app_session", setAccessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 15 * 60,
      });
    }

    if (setRefreshToken) {
      cookieStore.set("app_refresh_token", setRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
    }

    // Never return tokens to browser client JavaScript; authentication is purely cookie-driven
    return {
      success: true,
      user: json.data?.user,
      isNewUser: json.data?.isNewUser,
    };
  } catch (err: any) {
    logger.error("[verifyEmailOtp] Error connecting to backend", err.message);
    return {
      success: false,
      error: err.message || "Unable to verify code with authentication server.",
    };
  }
}

// ─── Phone OTP (Deprecated in favor of SMTP Email OTP) ───────────────────────

export async function sendPhoneOtp(_phone: string): Promise<AuthResult> {
  return {
    success: false,
    error: "Phone verification is currently disabled. Please use Email verification.",
  };
}

export async function verifyPhoneOtp(
  _phone: string,
  _token: string
): Promise<AuthResult> {
  return {
    success: false,
    error: "Phone verification is currently disabled. Please use Email verification.",
  };
}

// ─── Backend Auth Headers Helper ──────────────────────────────────────────────

async function getBackendAuthHeaders(): Promise<HeadersInit> {
  const cookieStore = await cookies();
  const token = cookieStore.get("app_access_token")?.value || cookieStore.get("app_session")?.value;
  let forwardedFor = "127.0.0.1";
  let userAgent = "";
  try {
    const reqHeaders = await headers();
    forwardedFor = reqHeaders.get("x-forwarded-for") || reqHeaders.get("x-real-ip") || "127.0.0.1";
    userAgent = reqHeaders.get("user-agent") || "";
  } catch (_) {}

  const h: Record<string, string> = {
    "Content-Type": "application/json",
    "x-forwarded-for": forwardedFor,
    "user-agent": userAgent,
  };

  if (token) {
    h["Authorization"] = `Bearer ${token}`;
    h["Cookie"] = `app_access_token=${token}; app_session=${token}`;
  }
  return h;
}

// ─── Registration Drafts (Express Backend + PostgreSQL) ───────────────────────

export async function saveRegistrationDraft(
  step: number,
  draftData: any
): Promise<AuthResult> {
  try {
    const headers = await getBackendAuthHeaders();
    const clientTimestamp = draftData?.clientTimestamp || Date.now();
    const payload = { step, draftData: { ...(draftData || {}), clientTimestamp }, clientTimestamp };

    const res = await fetchWithTimeout(API_ENDPOINTS.auth.registrationDraft(), {
      method: "PUT",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return { success: false, error: json.message || "Failed to save registration draft." };
    }

    return { success: true };
  } catch (err: any) {
    logger.error("[saveRegistrationDraft] Error connecting to backend", err.message);
    return { success: false, error: err.message || "Unable to reach backend server to save draft." };
  }
}

export async function getRegistrationDraft(): Promise<{
  success: boolean;
  error?: string;
  draft?: { current_step: number; draft_data: any } | null;
}> {
  try {
    const headers = await getBackendAuthHeaders();
    const res = await fetchWithTimeout(API_ENDPOINTS.auth.registrationDraft(), {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return { success: false, error: json.message || "Failed to fetch draft." };
    }

    return { success: true, draft: json.data?.draft || null };
  } catch (err: any) {
    logger.error("[getRegistrationDraft] Error connecting to backend", err.message);
    return { success: false, error: err.message || "Unable to reach backend server to fetch draft." };
  }
}

export async function deleteRegistrationDraft(): Promise<AuthResult> {
  try {
    const headers = await getBackendAuthHeaders();
    const res = await fetchWithTimeout(API_ENDPOINTS.auth.registrationDraft(), {
      method: "DELETE",
      headers,
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return { success: false, error: json.message || "Failed to delete draft." };
    }

    return { success: true };
  } catch (err: any) {
    logger.error("[deleteRegistrationDraft] Error connecting to backend", err.message);
    return { success: false, error: err.message || "Unable to reach backend server to delete draft." };
  }
}

export async function getRegistrationStatusAction(): Promise<{
  success: boolean;
  error?: string;
  data?: {
    userId: string;
    email: string;
    accountStatus: string;
    onboardingCompleted: boolean;
    isRegistered: boolean;
    hasDraft: boolean;
    draft?: { current_step: number; draft_data: any } | null;
  };
}> {
  try {
    const headers = await getBackendAuthHeaders();
    const res = await fetchWithTimeout(API_ENDPOINTS.auth.registrationStatus(), {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return { success: false, error: json.message || "Failed to fetch registration status." };
    }

    return { success: true, data: json.data };
  } catch (err: any) {
    logger.error("[getRegistrationStatusAction] Error connecting to backend", err.message);
    return { success: false, error: err.message || "Unable to reach backend server." };
  }
}

// ─── Role-specific profile upsert (Atomically executes in PostgreSQL) ─────────

export async function upsertUserProfile(data: SignupData): Promise<AuthResult> {
  // Mandatory Server-Side Legal Policy Validation
  if (!data.agreedToTerms || !data.agreedToPrivacy || !data.agreedToRefund) {
    return {
      success: false,
      error: "Please review and accept all required legal policies before submitting your application.",
    };
  }

  // Address data parsing
  const address = ("address" in data && data.address) ? data.address : {
    addressLine: "",
    locality: "",
    state: "Delhi NCR",
    district: ("district" in data && data.district) ? data.district : "",
    pincode: "",
  };

  try {
    const headers = await getBackendAuthHeaders();
    const res = await fetchWithTimeout(API_ENDPOINTS.auth.registerComplete(), {
      method: "POST",
      headers,
      body: JSON.stringify({
        role: data.role,
        fullName: data.fullName ? data.fullName.trim() : "User",
        gender: data.gender || null,
        dob: ("dob" in data && data.dob) ? data.dob : null,
        address,
        agreedToTerms: data.agreedToTerms,
        agreedToPrivacy: data.agreedToPrivacy,
        agreedToRefund: data.agreedToRefund,
        referralCode: ("referralCode" in data && data.referralCode) ? data.referralCode : undefined,
      }),
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to submit registration application.",
      };
    }

    // If new session/token was returned, sync cookies in Next.js
    const sessionToken = json.data?.token || json.data?.session?.token;
    if (sessionToken) {
      const cookieStore = await cookies();
      cookieStore.set("app_access_token", sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 15 * 60,
      });
      cookieStore.set("app_session", sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 15 * 60,
      });
    }

    return { success: true };
  } catch (err: any) {
    logger.error("[upsertUserProfile] Error connecting to backend", err.message);
    return {
      success: false,
      error: err.message || "Unable to reach registration server. Please try again.",
    };
  }
}

// ─── Sign Out ─────────────────────────────────────────────────────────────────

export async function signOut(): Promise<AuthResult> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get("app_access_token")?.value || cookieStore.get("app_session")?.value;
  const refreshToken = cookieStore.get("app_refresh_token")?.value;

  // 1. Authoritatively revoke application session in PostgreSQL backend
  if (accessToken || refreshToken) {
    try {
      await fetchWithTimeout(API_ENDPOINTS.auth.logout(), {
        method: "POST",
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          Cookie: `app_access_token=${accessToken || ""}; app_session=${accessToken || ""}; app_refresh_token=${refreshToken || ""}`,
        },
      }, 5000);
    } catch (e) {
      logger.error("[signOut] Backend logout call failed");
    }
  }

  // 2. Clear native application session, JWT access, refresh, and OAuth state cookies across all paths
  cookieStore.set("app_access_token", "", { path: "/", maxAge: 0 });
  cookieStore.set("app_session", "", { path: "/", maxAge: 0 });
  cookieStore.set("app_refresh_token", "", { path: "/", maxAge: 0 });
  cookieStore.set("app_refresh_token", "", { path: "/api/auth", maxAge: 0 });
  cookieStore.set("oauth_state", "", { path: "/", maxAge: 0 });

  cookieStore.delete("app_access_token");
  cookieStore.delete("app_session");
  cookieStore.delete("app_refresh_token");
  cookieStore.delete("oauth_state");

  return { success: true };
}

