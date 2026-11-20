// SERVER-ONLY UTILITY: DO NOT IMPORT IN CLIENT COMPONENTS ("use client")
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import { cookies } from "next/headers";

/**
 * Universal server-side HTTP fetcher for frontend services to talk to Express backend.
 * Automatically injects authorization cookies and Bearer tokens.
 */
export async function fetchFromBackend<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const backendOrigin = getCanonicalBackendOrigin();
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${backendOrigin}${cleanEndpoint}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  try {
    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value;
    const cookieHeader = cookieStore
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");

    if (cookieHeader && !headers["cookie"]) {
      headers["cookie"] = cookieHeader;
    }
    if (token && !headers["Authorization"]) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  } catch (_) {
    // Called outside React Server Component / Server Action context
  }

  const res = await fetch(url, {
    ...options,
    headers,
    cache: "no-store",
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || json.message || `Backend request failed with status ${res.status}`);
  }

  return (json.data !== undefined ? json.data : json) as T;
}

