import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCanonicalBackendOrigin } from "@/lib/api-config";

/**
 * DELETE /api/profile/sessions/other
 * Atomically revokes all active sessions for the current authenticated user except the active device.
 */
export async function DELETE(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const accessToken =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value;

    const backendOrigin = getCanonicalBackendOrigin();
    const cookieHeader = request.headers.get("cookie") || "";

    const res = await fetch(`${backendOrigin}/api/auth/sessions/other`, {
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
      { error: err?.message || "Failed to revoke other sessions" },
      { status: 500 }
    );
  }
}

