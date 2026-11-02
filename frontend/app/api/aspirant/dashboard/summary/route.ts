import { NextRequest, NextResponse } from "next/server";
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import { cookies } from "next/headers";
import { logger } from "@/lib/logger";

export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/aspirant/dashboard/summary`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: `app_session=${token}`,
      },
      cache: "no-store",
    });

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data?.data || data, { status: res.status });
  } catch (err: any) {
    logger.error("[aspirant/dashboard/summary] Error forwarding to backend:", err.message);
    return NextResponse.json({ error: "Failed to load dashboard data" }, { status: 500 });
  }
}
