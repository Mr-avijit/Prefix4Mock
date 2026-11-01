import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * GET /api/profile/sessions
 * Returns real session & login records from public.user_sessions for authenticated user.
 */
export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          },
        },
      }
    );

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 }
      );
    }

    const userAgent = request.headers.get("user-agent") || "";
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "127.0.0.1";

    // Fetch existing sessions
    const { data: sessions, error: dbErr } = await supabase
      .from("user_sessions")
      .select("id, device_id, ip_address, user_agent, expires_at, revoked_at, created_at, last_seen_at")
      .eq("user_id", user.id)
      .order("last_seen_at", { ascending: false });

    if (dbErr) {
      // If table query fails or is empty, return empty list cleanly
      return NextResponse.json({
        success: true,
        sessions: [],
        current_ip: ip,
        current_user_agent: userAgent,
      });
    }

    // Parse user agent into device/browser info
    const parsedSessions = (sessions || []).map((s) => {
      const ua = s.user_agent || "";
      let browser = "Web Browser";
      let os = "Unknown OS";
      let device = "Desktop Device";

      if (ua.includes("Chrome")) browser = "Chrome";
      else if (ua.includes("Firefox")) browser = "Firefox";
      else if (ua.includes("Safari") && !ua.includes("Chrome")) browser = "Safari";
      else if (ua.includes("Edg")) browser = "Edge";

      if (ua.includes("Windows NT 10.0") || ua.includes("Windows NT 11.0") || ua.includes("Windows")) {
        os = "Windows 11 / PC";
        device = "Windows PC";
      } else if (ua.includes("Mac OS X") || ua.includes("Macintosh")) {
        os = "macOS";
        device = "Mac Workstation";
      } else if (ua.includes("Android")) {
        os = "Android";
        device = "Android Device";
      } else if (ua.includes("iPhone") || ua.includes("iPad")) {
        os = "iOS";
        device = ua.includes("iPad") ? "iPad Tablet" : "iPhone";
      } else if (ua.includes("Linux")) {
        os = "Linux";
        device = "Linux Workstation";
      }

      const isCurrent =
        s.user_agent === userAgent ||
        (s.revoked_at === null &&
          new Date(s.expires_at).getTime() > Date.now() &&
          s.id === (sessions && sessions[0]?.id));

      return {
        id: s.id,
        device,
        browser,
        os,
        ip_address: s.ip_address || ip,
        created_at: s.created_at,
        last_seen_at: s.last_seen_at,
        is_current: isCurrent,
        status: s.revoked_at ? "REVOKED" : new Date(s.expires_at).getTime() > Date.now() ? "ACTIVE" : "EXPIRED",
      };
    });

    return NextResponse.json({
      success: true,
      sessions: parsedSessions,
      current_ip: ip,
      current_user_agent: userAgent,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to fetch session history" },
      { status: 500 }
    );
  }
}
