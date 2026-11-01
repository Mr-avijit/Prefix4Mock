"use server";

import { createClient, createAdminClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { headers, cookies } from "next/headers";
import crypto from "crypto";
import { EmailService } from "@/lib/services/email.service";
import { API_ENDPOINTS } from "@/lib/api-config";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AuthResult {
  success: boolean;
  error?: string;
  requiresOtp?: boolean;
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

    const res = await fetch(API_ENDPOINTS.auth.emailSendOtp(), {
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
    console.error("[sendEmailOtp] Error connecting to backend:", err.message);
    return {
      success: false,
      error: "Unable to reach authentication server. Please try again.",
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

    const res = await fetch(API_ENDPOINTS.auth.emailVerifyOtp(), {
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

    // Forward the session cookie to the Next.js client
    const sessionToken = json.data?.session?.token;
    if (sessionToken) {
      const cookieStore = await cookies();
      cookieStore.set("app_session", sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
    }

    return {
      success: true,
    };
  } catch (err: any) {
    console.error("[verifyEmailOtp] Error connecting to backend:", err.message);
    return {
      success: false,
      error: "Unable to verify code with authentication server.",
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

// ─── Registration Drafts ──────────────────────────────────────────────────────

export async function saveRegistrationDraft(
  step: number,
  draftData: any
): Promise<AuthResult> {
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: "No authenticated session found." };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminSupabase = createAdminClient() as any;

  const { error } = await adminSupabase
    .from("registration_drafts")
    .upsert(
      {
        auth_user_id: user.id,
        current_step: step,
        draft_data: draftData,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "auth_user_id" }
    );

  if (error) {
    console.error("[saveRegistrationDraft]", error.message);
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function getRegistrationDraft(): Promise<{
  success: boolean;
  error?: string;
  draft?: { current_step: number; draft_data: any } | null;
}> {
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: "No authenticated session found." };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminSupabase = createAdminClient() as any;

  const { data, error } = await adminSupabase
    .from("registration_drafts")
    .select("current_step, draft_data")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("[getRegistrationDraft]", error.message);
    return { success: false, error: error.message };
  }
  return { success: true, draft: data };
}

export async function deleteRegistrationDraft(): Promise<AuthResult> {
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: "No authenticated session found." };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminSupabase = createAdminClient() as any;

  const { error } = await adminSupabase
    .from("registration_drafts")
    .delete()
    .eq("auth_user_id", user.id);

  if (error) {
    console.error("[deleteRegistrationDraft] error:", error.message);
    return { success: false, error: error.message };
  }

  return { success: true };
}

// ─── Role-specific profile upsert (ONLY RUNS ON CREATE ACCOUNT CLICK) ───────────────────

export async function upsertUserProfile(data: SignupData): Promise<AuthResult> {
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: "No authenticated session found." };
  }

  // Mandatory Server-Side Legal Policy Validation
  if (!data.agreedToTerms || !data.agreedToPrivacy || !data.agreedToRefund) {
    return {
      success: false,
      error: "Please review and accept all required legal policies before submitting your application.",
    };
  }

  const userId = user.id;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminSupabase = createAdminClient() as any;

  // Split full name into first and last name for database fields
  const fullName = data.fullName ? data.fullName.trim() : "User";
  const parts = fullName.split(/\s+/);
  const firstName = parts[0] || "User";
  const lastName = parts.slice(1).join(" ") || "";
  const displayName = fullName || "User";

  // Address data parsing
  const address = ("address" in data && data.address) ? data.address : {
    addressLine: "",
    locality: "",
    state: "Delhi NCR",
    district: ("district" in data && data.district) ? data.district : "",
    pincode: "",
  };

  // Resolve role code strictly: student | aspirant | expert
  let roleCode = "student";
  if (data.role === "expert") {
    roleCode = "expert";
  } else if (data.role === "aspirant") {
    roleCode = "aspirant";
  } else if (data.role === "student") {
    roleCode = "student";
  }

  // Invoke atomic database RPC function to provision all user-related tables inside a transaction
  const { error: rpcError } = await adminSupabase.rpc("create_platform_account", {
    p_user_id: userId,
    p_email: user.email || "",
    p_phone: (user as any).phone || null,
    p_role: roleCode,
    p_first_name: firstName,
    p_last_name: lastName,
    p_display_name: displayName,
    p_gender: data.gender || null,
    p_dob: ("dob" in data && data.dob) ? data.dob : null,
    p_address: {
      address_line: address.addressLine || "",
      locality: address.locality || "",
      state: address.state || "",
      district: address.district || "",
      pincode: address.pincode || "",
    },
    p_city: address.district || null,
    p_state: address.state || null,
    p_postal_code: address.pincode || null,
  });

  if (rpcError) {
    console.error("[upsertUserProfile] create_platform_account RPC error:", rpcError.message);
    return { success: false, error: rpcError.message };
  }

  // Update application user status in native DB users table
  try {
    await adminSupabase
      .from("users")
      .update({
        role: roleCode,
        account_status: "pending",
        onboarding_completed: false,
      })
      .eq("id", userId);
  } catch (dbErr) {
    console.error("[upsertUserProfile] users update error:", dbErr);
  }

  // Finalize registration application in Supabase user metadata if available
  try {
    const userClient = await createClient();
    await userClient.auth.updateUser({
      data: {
        account_status: "pending",
        registration_submitted: true,
        role: roleCode,
        onboarding_completed: false,
        onboarding_step: "not_started",
        full_name: displayName,
      },
    });
  } catch (_) {
    // Non-fatal if Supabase auth session is not active
  }

  // Trigger signup success notification email asynchronously
  EmailService.sendSignupSuccessEmail(userId, user.email || "", displayName).catch((err) => {
    console.error("[upsertUserProfile] Background signup success email failed:", err);
  });

  return { success: true };
}

// ─── Sign Out ─────────────────────────────────────────────────────────────────

export async function signOut(): Promise<AuthResult> {
  const cookieStore = await cookies();
  const appSessionToken = cookieStore.get("app_session")?.value;

  // 1. Revoke application session on backend if present
  if (appSessionToken) {
    try {
      await fetch(API_ENDPOINTS.auth.logout(), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${appSessionToken}`,
        },
      });
    } catch (e) {
      console.error("[signOut] Backend logout call failed:", e);
    }
  }

  // 2. Clear native application session, JWT access, refresh, and OAuth state cookies
  cookieStore.delete("app_access_token");
  cookieStore.delete("app_session");
  cookieStore.delete("app_refresh_token");
  cookieStore.delete("oauth_state");

  return { success: true };
}

