import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Handles the OAuth callback from Google (and any other OAuth providers).
 *
 * Flow:
 *   Google → Supabase Auth → /auth/callback?code=...
 *   → exchange code for session
 *   → handle_new_user() trigger runs (provisions public.users + user_profiles)
 *   → redirect to app
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();
      let nextUrl = next;

      if (user) {
        // Query platform registration and status from public.users
        const { data: userData } = await supabase
          .from("users")
          .select("account_status")
          .eq("id", user.id)
          .maybeSingle();

        const isRegistered = !!userData;
        const accountStatus = userData?.account_status || null;

        if (isRegistered) {
          if (accountStatus === "pending") {
            nextUrl = "/?auth=pending";
          } else if (accountStatus === "rejected") {
            nextUrl = "/?auth=rejected";
          } else if (accountStatus === "suspended" || accountStatus === "blocked") {
            nextUrl = "/?auth=suspended";
          } else if (accountStatus === "approved" || accountStatus === "active") {
            // Check onboarding status
            const { data: profileRow } = await supabase
              .from("user_profiles")
              .select("onboarding_completed")
              .eq("user_id", user.id)
              .maybeSingle();

            const onboardingCompleted = !!profileRow?.onboarding_completed;

            if (!onboardingCompleted) {
              nextUrl = "/onboarding";
            } else {
              nextUrl = "/";
            }
          }
        } else {
          // Unregistered user - redirect to landing page to open signup modal
          nextUrl = "/?auth=signup";
        }
      }

      // Determine correct app origin for redirect
      const forwardedHost = request.headers.get("x-forwarded-host");
      const isLocalEnv = process.env.NODE_ENV === "development";

      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${nextUrl}`);
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${nextUrl}`);
      } else {
        return NextResponse.redirect(`${origin}${nextUrl}`);
      }
    }

    console.error("[auth/callback] code exchange error:", error.message);
  }

  // Auth failed — redirect to home with error indicator
  return NextResponse.redirect(
    `${origin}/?auth=error&message=Could+not+complete+authentication`
  );
}
