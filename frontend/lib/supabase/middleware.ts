import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SERVER_ENV } from "@/lib/constants/env";
import { getCanonicalBackendOrigin } from "../api-config";
import {
  resolveAccountAccess,
  AccessDecisionParams,
  AccessAction,
} from "../auth/accessDecision";

export { resolveAccountAccess };
export type { AccessDecisionParams, AccessAction };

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
  let refreshToken = request.cookies.get("app_refresh_token")?.value;
  const appUserRoleCookie = request.cookies.get("app_user_role")?.value;

  let appSessionPayload: any = null;
  let isTokenExpired = false;
  if (appToken && appToken.includes(".")) {
    const tokenResult = await verifyAppSessionToken(appToken, {
      allowExpired: Boolean(refreshToken),
    });
    if (tokenResult) {
      appSessionPayload = tokenResult.payload;
      isTokenExpired = tokenResult.isExpired;
    }
  }

  // Transparent Session Renewal in Middleware:
  // If access token is expired or missing, but valid refresh token is present, perform authoritative renewal
  // and set fresh cookies on BOTH outgoing response and incoming request before rendering Server Components.
  if ((isTokenExpired || !appSessionPayload) && refreshToken) {
    try {
      const backendOrigin = getCanonicalBackendOrigin();
      const refreshRes = await fetch(`${backendOrigin}/api/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: request.headers.get("cookie") || "",
        },
        body: JSON.stringify({ refreshToken }),
        cache: "no-store",
      });

      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        const data = refreshData?.data;
        if (data?.accessToken && data?.user) {
          appSessionPayload = {
            sub: data.user.id,
            email: data.user.email,
            role: data.user.role,
            accountStatus: data.user.accountStatus,
            onboardingCompleted: data.user.onboardingCompleted,
          };
          isTokenExpired = false;
          if (data.refreshToken) {
            refreshToken = data.refreshToken;
          }

          const isProd = process.env.NODE_ENV === "production";
          // 1. Set cookies on outgoing response for the browser
          supabaseResponse.cookies.set("app_access_token", data.accessToken, {
            httpOnly: true,
            secure: isProd,
            sameSite: "lax",
            path: "/",
            maxAge: 15 * 60,
          });
          supabaseResponse.cookies.set("app_session", data.accessToken, {
            httpOnly: true,
            secure: isProd,
            sameSite: "lax",
            path: "/",
            maxAge: 15 * 60,
          });
          if (data.refreshToken) {
            supabaseResponse.cookies.set("app_refresh_token", data.refreshToken, {
              httpOnly: true,
              secure: isProd,
              sameSite: "lax",
              path: "/",
              maxAge: 7 * 24 * 60 * 60,
            });
          }
          if (data.user?.role) {
            supabaseResponse.cookies.set("app_user_role", data.user.role, {
              httpOnly: false,
              secure: isProd,
              sameSite: "lax",
              path: "/",
              maxAge: 7 * 24 * 60 * 60,
            });
          }

          // 2. Propagate cookies into request so downstream Server Components receive fresh token
          request.cookies.set("app_access_token", data.accessToken);
          request.cookies.set("app_session", data.accessToken);
          if (data.refreshToken) {
            request.cookies.set("app_refresh_token", data.refreshToken);
          }
          if (data.user?.role) {
            request.cookies.set("app_user_role", data.user.role);
          }
        }
      }
    } catch (refreshErr) {
      console.warn("[middleware] Transparent refresh call failed:", refreshErr);
    }
  }

  // User is authenticated if valid access token payload exists or valid refresh token exists
  const isAuthenticated = (!!appSessionPayload && !isTokenExpired) || !!refreshToken;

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
    userRole = appSessionPayload.role || appUserRoleCookie || null;
  } else if (refreshToken) {
    // Access token expired or missing but valid refresh token present; allow downstream transparent refresh
    isRegistered = true;
    accountStatus = "active";
    onboardingCompleted = true;
    userRole = appUserRoleCookie || null;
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

/**
 * Cryptographically verifies an application session JWT using Web Crypto API.
 * Validates HS256 signature against JWT_ACCESS_SECRET / APP_SESSION_SECRET and checks token expiration.
 */
async function verifyAppSessionToken(
  token: string,
  options?: { allowExpired?: boolean }
): Promise<{ payload: any; isExpired: boolean } | null> {
  const secrets = [
    SERVER_ENV.JWT_ACCESS_SECRET,
    SERVER_ENV.APP_SESSION_SECRET,
    process.env.JWT_ACCESS_SECRET,
    process.env.APP_SESSION_SECRET,
  ].filter(Boolean) as string[];

  // STRICT SECURITY: Decoding an unverified JWT is NEVER treated as cryptographic authentication.
  // If HMAC signing secrets are not available, reject immediately.
  if (secrets.length === 0) return null;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, signatureB64] = parts;

    // 1. Mandatory HMAC cryptographic signature verification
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
      try {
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
      } catch (_) {}
    }

    // Cryptographic signature MUST be valid
    if (!isSignatureValid) return null;

    // 2. Decode claims payload only after cryptographic verification
    let b64 = payloadB64.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const payloadJson = decodeURIComponent(
      atob(b64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const payload = JSON.parse(payloadJson);
    if (!payload || !payload.sub) {
      return null;
    }

    const isExpired = Boolean(payload.exp && payload.exp * 1000 <= Date.now());
    if (isExpired && !options?.allowExpired) {
      return null;
    }

    return { payload, isExpired };
  } catch {
    return null;
  }
}
