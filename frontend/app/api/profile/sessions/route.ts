import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCanonicalBackendOrigin } from "@/lib/api-config";

/**
 * GET /api/profile/sessions
 * Returns real session & login records from Express backend via pg.Pool.
 */
export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const accessToken =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value;
    const refreshToken = cookieStore.get("app_refresh_token")?.value;

    if (!accessToken && !refreshToken) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const cookieHeader = request.headers.get("cookie") || "";

    const res = await fetch(`${backendOrigin}/api/auth/sessions`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      cache: "no-store",
    });

    const data = await res.json();
    if (!res.ok) {
      return NextResponse.json(
        { error: data.error || "Failed to fetch sessions" },
        { status: res.status }
      );
    }

    const rawSessions = data.data?.sessions || [];
    const userAgent = request.headers.get("user-agent") || "";
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "127.0.0.1";

    // Identify the single most recently active session among non-current devices
    let lastUsedSessionId: string | null = null;
    let maxOtherTimestamp = 0;

    for (const s of rawSessions) {
      if (!s.isCurrent) {
        const time = new Date(s.lastSeenAt || s.createdAt).getTime();
        if (time > maxOtherTimestamp) {
          maxOtherTimestamp = time;
          lastUsedSessionId = s.id;
        }
      }
    }

    const parsedSessions = rawSessions.map((s: any) => {
      const isCurrent = Boolean(s.isCurrent);
      const isRevoked = Boolean(s.isRevoked);
      const status = s.status || (isRevoked ? "REVOKED" : new Date(s.expiresAt).getTime() > Date.now() ? "ACTIVE" : "EXPIRED");

      return {
        id: s.id,
        // Canonical primary fields
        device: s.deviceLabel || "Desktop Device",
        browser: s.browserName || "Web Browser",
        os: s.osName || "Unknown OS",
        ip_address: s.ipAddress || ip,
        created_at: s.createdAt,
        last_seen_at: s.lastSeenAt,
        is_current: isCurrent,
        is_last_used: s.id === lastUsedSessionId,
        status,
        is_revoked: isRevoked,
        revoked_at: s.revokedAt || null,
        revocation_reason: s.revocationReason || null,

        // Dual-naming compatibility aliases for legacy & role components
        device_label: s.deviceLabel || "Desktop Device",
        deviceLabel: s.deviceLabel || "Desktop Device",
        device_os: s.osName || "Unknown OS",
        os_name: s.osName || "Unknown OS",
        osName: s.osName || "Unknown OS",
        browser_name: s.browserName || "Web Browser",
        browserName: s.browserName || "Web Browser",
        last_active_at: s.lastSeenAt,
        lastSeenAt: s.lastSeenAt,
        createdAt: s.createdAt,
        ipAddress: s.ipAddress || ip,
        isCurrent,
        isRevoked,
        revokedAt: s.revokedAt || null,
        revocationReason: s.revocationReason || null,
      };
    });

    const activeDevices = parsedSessions.filter((s: any) => s.status === "ACTIVE" && !s.is_revoked);

    return NextResponse.json({
      success: true,
      sessions: parsedSessions,
      devices: activeDevices,
      loginHistory: parsedSessions,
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

/**
 * DELETE /api/profile/sessions
 * Revokes a specific session or all other sessions via Express backend.
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("id");
    const isAllOthers = searchParams.get("all_others") === "true" || sessionId === "other";

    if (!isAllOthers && !sessionId) {
      return NextResponse.json({ error: "Session ID required" }, { status: 400 });
    }

    const cookieStore = await cookies();
    const accessToken =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value;

    const backendOrigin = getCanonicalBackendOrigin();
    const cookieHeader = request.headers.get("cookie") || "";

    const targetUrl = isAllOthers
      ? `${backendOrigin}/api/auth/sessions/other`
      : `${backendOrigin}/api/auth/sessions/${sessionId}`;

    const res = await fetch(targetUrl, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to revoke session" },
      { status: 500 }
    );
  }
}
