import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Supabase SSR middleware: refreshes auth session on every request
 * and enforces strict 9-point Account Lifecycle & Onboarding access decision matrix.
 *
 * Distinctly separates:
 * STATE A: Authentication / Identity Verification (Google / OTP)
 * STATE B: Registration Application Submission (CREATE ACCOUNT clicked -> registration_submitted = true)
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session — do NOT remove this block
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  // Cryptographically verify Direct Application Session cookie (Google OAuth)
  const appSessionCookie = request.cookies.get("app_session")?.value;
  let appSessionPayload: any = null;
  if (appSessionCookie && appSessionCookie.includes(".")) {
    appSessionPayload = await verifyAppSessionToken(appSessionCookie);
  }

  const isAuthenticated = !!user || !!appSessionPayload;

  // 1. Unauthenticated decision
  if (!isAuthenticated) {
    const protectedPrefixes = ["/student", "/aspirant", "/expert", "/admin", "/onboarding"];
    const isProtected = protectedPrefixes.some((prefix) => pathname.startsWith(prefix));
    if (isProtected) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      url.searchParams.set("auth", "required");
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Exempt auth callbacks, static assets, and dev endpoints from lifecycle redirects
  if (pathname.startsWith("/auth/callback") || pathname.startsWith("/api") || pathname.startsWith("/dev")) {
    return supabaseResponse;
  }

  // 2. Resolve account status & onboarding completion
  let isRegistered = false;
  let accountStatus: string | null = null;
  let onboardingCompleted = false;
  let userRole: string | null = null;

  if (appSessionPayload) {
    isRegistered = true;
    accountStatus = appSessionPayload.accountStatus || "active";
    onboardingCompleted = appSessionPayload.onboardingCompleted ?? false;
    userRole = appSessionPayload.role || "student";
  } else if (user) {
    try {
      const { data: userRow } = await supabase
        .from("users")
        .select("account_status")
        .eq("id", user.id)
        .maybeSingle();

      if (userRow) {
        isRegistered = true;
        accountStatus = userRow.account_status;
      }

      const { data: profileRow } = await supabase
        .from("user_profiles")
        .select("onboarding_completed")
        .eq("user_id", user.id)
        .maybeSingle();

      if (profileRow) {
        onboardingCompleted = profileRow.onboarding_completed;
      }

      const { data: roleRow } = await supabase
        .from("user_roles")
        .select("roles(code)")
        .eq("user_id", user.id)
        .maybeSingle();

      const joinedRole = Array.isArray(roleRow?.roles) ? roleRow.roles[0] : roleRow?.roles;
      if (joinedRole && typeof joinedRole === "object" && "code" in joinedRole && typeof (joinedRole as { code?: string }).code === "string") {
        userRole = (joinedRole as { code: string }).code;
      }
    } catch {
      // Fallback to metadata if DB lookup is transiently unavailable
      isRegistered = user.user_metadata?.registration_submitted === true;
      accountStatus = user.user_metadata?.account_status || "pending";
      onboardingCompleted = user.user_metadata?.onboarding_completed === true;
      userRole = user.user_metadata?.role || "student";
    }
  }

  // 3. Centralized decision logic
  const decision = resolveAccountAccess({
    isAuthenticated: true,
    isRegistered,
    accountStatus,
    onboardingCompleted,
    role: userRole,
    pathname,
  });

  if (decision.action === "REDIRECT") {
    const url = request.nextUrl.clone();
    url.pathname = decision.destination;
    // Keep or map queries
    if (decision.destination === "/") {
      if (pathname === "/") {
        // Do not redirect loops
        return supabaseResponse;
      }
    }
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

interface AccessDecisionParams {
  isAuthenticated: boolean;
  isRegistered: boolean;
  accountStatus: string | null;
  onboardingCompleted: boolean;
  role: string | null;
  pathname: string;
}

type AccessAction =
  | { action: "ALLOW" }
  | { action: "REDIRECT"; destination: string };

/**
 * Enforces the strict 9-point account lifecycle & onboarding access decision matrix.
 */
export function resolveAccountAccess({
  isAuthenticated,
  isRegistered,
  accountStatus,
  onboardingCompleted,
  role,
  pathname,
}: AccessDecisionParams): AccessAction {
  // Redirect old full-screen status routes to landing page modal triggers
  if (
    pathname === "/auth/pending" ||
    pathname === "/auth/rejected" ||
    pathname === "/auth/suspended"
  ) {
    const statusParam = pathname.split("/").pop();
    return { action: "REDIRECT", destination: `/?auth=${statusParam}` };
  }

  if (!isAuthenticated) {
    const protectedPrefixes = ["/student", "/aspirant", "/expert", "/admin", "/onboarding"];
    const isProtected = protectedPrefixes.some((prefix) => pathname.startsWith(prefix));
    if (isProtected) {
      return { action: "REDIRECT", destination: "/" };
    }
    return { action: "ALLOW" };
  }

  // Exempt auth callbacks, static assets, and dev endpoints
  if (
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/dev") ||
    pathname.includes(".")
  ) {
    return { action: "ALLOW" };
  }

  // Identity Verified but Registration Incomplete
  if (!isRegistered) {
    if (pathname === "/") {
      return { action: "ALLOW" };
    }
    return { action: "REDIRECT", destination: "/" };
  }

  // Status-based Routing Logic
  if (accountStatus === "pending") {
    if (pathname === "/") {
      return { action: "ALLOW" };
    }
    return { action: "REDIRECT", destination: "/?auth=pending" };
  }

  if (accountStatus === "rejected") {
    if (pathname === "/") {
      return { action: "ALLOW" };
    }
    return { action: "REDIRECT", destination: "/?auth=rejected" };
  }

  if (accountStatus === "suspended" || accountStatus === "blocked") {
    if (pathname === "/") {
      return { action: "ALLOW" };
    }
    return { action: "REDIRECT", destination: "/?auth=suspended" };
  }

  if (accountStatus === "deleted") {
    return { action: "REDIRECT", destination: "/" };
  }

  // Approved or Active Account Routing
  if (accountStatus === "approved" || accountStatus === "active") {
    const activeRole = role || "student";

    // If onboarding is incomplete
    if (!onboardingCompleted) {
      if (pathname !== "/onboarding") {
        return { action: "REDIRECT", destination: "/onboarding" };
      }
      return { action: "ALLOW" };
    }

    // If onboarding is completed and user attempts to visit onboarding or status screens
    if (
      pathname === "/onboarding" ||
      pathname.startsWith("/auth/pending") ||
      pathname.startsWith("/auth/rejected") ||
      pathname.startsWith("/auth/suspended")
    ) {
      return { action: "REDIRECT", destination: "/" };
    }

    // Enforce role-based prefix check
    const rolePrefixes = ["/student", "/aspirant", "/expert", "/admin"];
    const hasWrongPrefix = rolePrefixes.some(
      (prefix) => pathname.startsWith(prefix) && !pathname.startsWith(`/${activeRole}`)
    );
    if (hasWrongPrefix) {
      return { action: "REDIRECT", destination: `/${activeRole}/dashboard` };
    }
  }

  return { action: "ALLOW" };
}

/**
 * Cryptographically verifies an application session JWT using Web Crypto API.
 * Validates HS256 signature against APP_SESSION_SECRET and checks token expiration.
 */
async function verifyAppSessionToken(token: string): Promise<any | null> {
  const secret = process.env.APP_SESSION_SECRET;
  if (!secret) return null;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, signatureB64] = parts;

    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const base64 = signatureB64.replace(/-/g, "+").replace(/_/g, "/");
    const pad = base64.padEnd(base64.length + (4 - (base64.length % 4)) % 4, "=");
    const binarySig = atob(pad);
    const sigBytes = new Uint8Array(binarySig.length);
    for (let i = 0; i < binarySig.length; i++) {
      sigBytes[i] = binarySig.charCodeAt(i);
    }

    const dataBytes = enc.encode(`${headerB64}.${payloadB64}`);
    const isValid = await crypto.subtle.verify("HMAC", key, sigBytes, dataBytes);
    if (!isValid) return null;

    const payloadJson = atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(payloadJson);
    if (!payload.sub || (payload.exp && payload.exp * 1000 <= Date.now())) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
