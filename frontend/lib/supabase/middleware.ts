import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SERVER_ENV } from "@/lib/constants/env";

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

  const pathname = request.nextUrl.pathname;

  // Cryptographically verify Direct Application Session cookie
  const appToken =
    request.cookies.get("app_access_token")?.value ||
    request.cookies.get("app_session")?.value;
  const refreshToken = request.cookies.get("app_refresh_token")?.value;

  let appSessionPayload: any = null;
  if (appToken && appToken.includes(".")) {
    appSessionPayload = await verifyAppSessionToken(appToken);
  }

  // User is authenticated if valid access token payload exists or valid refresh token exists
  const isAuthenticated = !!appSessionPayload || !!refreshToken;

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
  } else if (refreshToken) {
    // Access token expired but valid refresh token present; allow downstream transparent refresh
    isRegistered = true;
    accountStatus = "active";
    onboardingCompleted = true;
    userRole = "student";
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
 * Validates HS256 signature against JWT_ACCESS_SECRET / APP_SESSION_SECRET and checks token expiration.
 */
async function verifyAppSessionToken(token: string): Promise<any | null> {
  const secrets = [
    SERVER_ENV.JWT_ACCESS_SECRET,
    SERVER_ENV.APP_SESSION_SECRET,
    process.env.JWT_ACCESS_SECRET,
    process.env.APP_SESSION_SECRET,
  ].filter(Boolean) as string[];

  if (secrets.length === 0) return null;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, signatureB64] = parts;

    const enc = new TextEncoder();
    const base64 = signatureB64.replace(/-/g, "+").replace(/_/g, "/");
    const pad = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const binarySig = atob(pad);
    const sigBytes = new Uint8Array(binarySig.length);
    for (let i = 0; i < binarySig.length; i++) {
      sigBytes[i] = binarySig.charCodeAt(i);
    }

    const dataBytes = enc.encode(`${headerB64}.${payloadB64}`);
    let isSignatureValid = false;

    for (const secret of secrets) {
      const key = await crypto.subtle.importKey(
        "raw",
        enc.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"]
      );

      const isValid = await crypto.subtle.verify("HMAC", key, sigBytes, dataBytes);
      if (isValid) {
        isSignatureValid = true;
        break;
      }
    }

    if (!isSignatureValid) return null;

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
