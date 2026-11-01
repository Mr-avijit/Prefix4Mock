"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { headers, cookies } from "next/headers";
import crypto from "crypto";
import { EmailService } from "@/lib/services/email.service";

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

// ─── Email OTP ────────────────────────────────────────────────────────────────

export async function sendEmailOtp(
  email: string,
  isSignUp: boolean = false
): Promise<AuthResult & { otpLength?: number }> {
  const adminClient = createAdminClient();

  // 1. Resolve User existence inside public.users (server-side check for enumeration safety)
  let userExists = true;
  if (!isSignUp) {
    const { data: existingUser, error: searchError } = await adminClient
      .from("users")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (searchError) {
      console.error("[sendEmailOtp] db search error:", searchError.message);
      return { success: false, error: "Verification failed due to a database error." };
    }

    if (!existingUser) {
      userExists = false;
    }
  }

  // 2. Fetch headers to compute IP and User-Agent hashes
  let ipHash = "";
  let uaHash = "";
  try {
    const reqHeaders = await headers();
    const ip = reqHeaders.get("x-forwarded-for") || reqHeaders.get("x-real-ip") || "127.0.0.1";
    const userAgent = reqHeaders.get("user-agent") || "";
    ipHash = crypto.createHash("sha256").update(ip).digest("hex");
    uaHash = crypto.createHash("sha256").update(userAgent).digest("hex");
  } catch (headerErr) {
    console.error("[sendEmailOtp] headers resolution error:", headerErr);
  }

  // 3. Atomically check and log OTP send request using database RPC (race-condition safe)
  const requestId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 3 * 60 * 1000).toISOString(); // 3 minutes expiration

  const { data: checkData, error: checkError } = await adminClient.rpc(
    "check_and_log_otp_send",
    {
      p_email: email,
      p_request_id: requestId,
      p_ip_hash: ipHash || null,
      p_user_agent_hash: uaHash || null,
      p_expires_at: expiresAt,
      p_cooldown_seconds: 30,
      p_max_sends_15m: 3
    }
  );

  if (checkError) {
    console.error("[sendEmailOtp] rate limit RPC error:", checkError.message);
    return { success: false, error: "Verification failed due to a server error." };
  }

  const checkResult = checkData as { success: boolean; error?: string };
  if (!checkResult.success) {
    if (checkResult.error === "cooldown") {
      return {
        success: false,
        error: "Please wait 30 seconds before requesting another code.",
      };
    }
    if (checkResult.error === "frequency") {
      return {
        success: false,
        error: "Too many verification codes requested. Please try again in 15 minutes.",
      };
    }
    if (checkResult.error === "ip_limit") {
      return {
        success: false,
        error: "Too many requests from this location. Please try again in 15 minutes.",
      };
    }
    return {
      success: false,
      error: "Too many requests. Please try again later.",
    };
  }

  let otpCode = "";
  let otpLength = 6;

  // 4. Trigger GoTrue generateLink only if userExists is true (enumeration-safe execution)
  if (userExists) {
    const linkRes = await adminClient.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: {
        redirectTo: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/auth/callback`
      }
    });

    if (linkRes.error) {
      console.error("[sendEmailOtp] generateLink error:", linkRes.error.message);
      return { success: false, error: linkRes.error.message };
    }

    const user = linkRes.data.user;
    if (linkRes.data?.properties) {
      otpCode = linkRes.data.properties.email_otp;
      if (otpCode) {
        otpLength = otpCode.length;
      }
    }

    if (user && otpCode) {
      // Send the email via Nodemailer
      await EmailService.sendEmailVerificationOtpEmail(user.id, email, otpCode, "3 minutes");
    }
  } else {
    // Log simulated send to console
    console.log(`[sendEmailOtp] Simulated OTP send to unregistered email (enumeration-safe): ${email}`);
  }

  return { success: true, requiresOtp: true, otpLength };
}

export async function verifyEmailOtp(
  email: string,
  token: string
): Promise<AuthResult> {
  // 1. Enforce strict token length validation (supports 6 to 8 digits dynamically)
  if (!/^\d{6,8}$/.test(token)) {
    return { success: false, error: "Invalid verification code. Please enter the complete code." };
  }

  const adminClient = createAdminClient();

  // 2. Fetch headers to compute IP and User-Agent hashes
  let ipHash = "";
  let uaHash = "";
  try {
    const reqHeaders = await headers();
    const ip = reqHeaders.get("x-forwarded-for") || reqHeaders.get("x-real-ip") || "127.0.0.1";
    const userAgent = reqHeaders.get("user-agent") || "";
    ipHash = crypto.createHash("sha256").update(ip).digest("hex");
    uaHash = crypto.createHash("sha256").update(userAgent).digest("hex");
  } catch (headerErr) {
    console.error("[verifyEmailOtp] headers resolution error:", headerErr);
  }

  // 3. Atomically check and log verification attempt using database RPC (race-condition safe)
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  const { data: checkData, error: checkError } = await adminClient.rpc(
    "check_and_log_otp_verify",
    {
      p_email: email,
      p_otp_hash: tokenHash,
      p_ip_hash: ipHash || null,
      p_user_agent_hash: uaHash || null,
      p_max_attempts_15m: 10,
      p_max_failed_per_otp: 5
    }
  );

  if (checkError) {
    console.error("[verifyEmailOtp] verify rate limit RPC error:", checkError.message);
    return { success: false, error: "Verification failed due to a server error." };
  }

  const checkResult = checkData as {
    success: boolean;
    error?: string;
    active_request_id?: string;
    active_id?: number;
    new_attempt_count?: number;
  };

  if (!checkResult.success) {
    if (checkResult.error === "global_limit") {
      return {
        success: false,
        error: "Too many verification attempts. Please try again later.",
      };
    }
    if (checkResult.error === "no_active_request") {
      return {
        success: false,
        error: "No active verification request found. Please request a new verification code.",
      };
    }
    if (checkResult.error === "brute_force") {
      return {
        success: false,
        error: "Too many incorrect attempts. Please request a new verification code.",
      };
    }
    return {
      success: false,
      error: "Verification request blocked. Please try again.",
    };
  }

  // 4. Invoke GoTrue verification
  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });

  if (verifyError) {
    console.error("[verifyEmailOtp] verifyOtp failed:", verifyError.message);
    return { success: false, error: verifyError.message };
  }

  // 5. If verification succeeds, atomically consume the OTP request using database RPC
  const { error: consumeError } = await adminClient.rpc(
    "consume_otp_request",
    {
      p_email: email,
      p_request_id: checkResult.active_request_id,
      p_attempt_count: checkResult.new_attempt_count
    }
  );

  if (consumeError) {
    console.error("[verifyEmailOtp] consume RPC error:", consumeError.message);
  }

  return { success: true };
}

// ─── Phone OTP ────────────────────────────────────────────────────────────────

export async function sendPhoneOtp(phone: string): Promise<AuthResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) {
    console.error("[sendPhoneOtp]", error.message);
    const isMisconfig =
      error.message.includes("provider") ||
      error.message.includes("not enabled") ||
      error.message.includes("not supported") ||
      error.message.includes("SMS");
    return {
      success: false,
      error: isMisconfig
        ? "Phone verification is temporarily unavailable."
        : error.message,
    };
  }
  return { success: true, requiresOtp: true };
}

export async function verifyPhoneOtp(
  phone: string,
  token: string
): Promise<AuthResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    phone,
    token,
    type: "sms",
  });
  if (error) {
    console.error("[verifyPhoneOtp]", error.message);
    return { success: false, error: error.message };
  }
  return { success: true };
}

// ─── Registration Drafts ──────────────────────────────────────────────────────

export async function saveRegistrationDraft(
  step: number,
  draftData: any
): Promise<AuthResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { success: false, error: "No authenticated session found." };
  }

  const { error } = await supabase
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
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { success: false, error: "No authenticated session found." };
  }

  const { data, error } = await supabase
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
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { success: false, error: "No authenticated session found." };
  }

  const { error } = await supabase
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
  const userClient = await createClient();

  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser();

  if (userError || !user) {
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
    p_phone: user.phone || null,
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

  // Finalize registration application in user metadata (SETS registration_submitted = true)
  const { error: updateError } = await userClient.auth.updateUser({
    data: {
      account_status: "pending",
      registration_submitted: true,
      role: roleCode,
      onboarding_completed: false,
      onboarding_step: "not_started",
      full_name: displayName,
    },
  });

  if (updateError) {
    console.error("[upsertUserProfile] updateUser error:", updateError.message);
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
      const backendUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";
      await fetch(`${backendUrl.replace(/\/$/, "")}/api/auth/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${appSessionToken}`,
        },
      });
    } catch (e) {
      console.error("[signOut] Backend logout call failed:", e);
    }
  }

  // 2. Clear application session and OAuth state cookies
  cookieStore.delete("app_session");
  cookieStore.delete("oauth_state");

  // 3. Clear Supabase Auth session
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) return { success: false, error: error.message };
  return { success: true };
}

