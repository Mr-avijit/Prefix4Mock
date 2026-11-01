import { NextResponse } from "next/server";

/**
 * Legacy Supabase OAuth callback route handler.
 * Redirects directly to native backend Google OAuth callback endpoint
 * (/api/auth/google/callback) to ensure 100% native token and session issuance.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const callbackUrl = new URL("/api/auth/google/callback", origin);
    callbackUrl.searchParams.set("code", code);
    if (state) callbackUrl.searchParams.set("state", state);
    if (next) callbackUrl.searchParams.set("next", next);
    return NextResponse.redirect(callbackUrl.toString());
  }

  // Redirect to home if no code present
  return NextResponse.redirect(new URL("/", origin).toString());
}
