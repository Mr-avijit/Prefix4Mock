import { NextRequest, NextResponse } from "next/server";
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import { cookies } from "next/headers";

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");
    const mimeType = file.type || "image/png";
    const fileName = file.name || "avatar.png";

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/profile/upload`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        Cookie: `app_session=${token}`,
      },
      body: JSON.stringify({ base64Data, mimeType, fileName }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: data?.error || data?.message || "Failed to upload avatar" },
        { status: res.status }
      );
    }

    const backendData = data?.data || data;
    const resolvedUrl = backendData?.avatar_url || backendData?.avatarUrl || data?.avatar_url || data?.avatarUrl;

    return NextResponse.json(
      {
        success: true,
        avatar_url: resolvedUrl,
        avatarUrl: resolvedUrl,
        data: backendData,
      },
      { status: res.status }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to upload avatar" }, { status: 500 });
  }
}
