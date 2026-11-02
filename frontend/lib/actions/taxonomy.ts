"use server";

import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getCanonicalBackendOrigin } from "../api-config";
import { cookies } from "next/headers";

export interface TaxonomyOption {
  id: string;
  name: string;
  code: string;
}

export interface ProfileTaxonomiesResult {
  success: boolean;
  classes?: TaxonomyOption[];
  boards?: TaxonomyOption[];
  exams?: TaxonomyOption[];
  error?: string;
}

async function getAuthHeaders(): Promise<HeadersInit> {
  const cookieStore = await cookies();
  const token = cookieStore.get("app_access_token")?.value || cookieStore.get("app_session")?.value;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
    headers["Cookie"] = `app_access_token=${token}; app_session=${token}`;
  }
  return headers;
}

/**
 * Server action to fetch active taxonomy options (classes, boards, exams)
 * directly from the Express backend via pure PostgreSQL queries.
 */
export async function getProfileTaxonomies(): Promise<ProfileTaxonomiesResult> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return { success: false, error: "Unauthorized. Please log in." };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getAuthHeaders();
    const res = await fetch(`${backendOrigin}/api/taxonomy/options`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to load taxonomies" };
    }

    return {
      success: true,
      classes: json.data?.classes || [],
      boards: json.data?.boards || [],
      exams: json.data?.exams || [],
    };
  } catch (err: any) {
    console.error("[getProfileTaxonomies] fatal error:", err);
    return { success: false, error: err.message || "Failed to load taxonomies" };
  }
}

/**
 * Server action for admin driver system settings via Express backend.
 */
export async function getDriverSettings(): Promise<{ success: boolean; data?: any[]; error?: string }> {
  try {
    const user = await getAuthenticatedUser();
    if (!user || user.role !== "admin") {
      return { success: false, error: "Unauthorized: Admin privileges required." };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getAuthHeaders();
    const res = await fetch(`${backendOrigin}/api/admin/drivers`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to load driver settings" };
    }
    return { success: true, data: json.data?.data || [] };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to load driver settings" };
  }
}

/**
 * Server action to update a driver setting (Admin only) via Express backend.
 */
export async function updateDriverSetting(
  key: string,
  newActive: string,
  futureOptions: string[]
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await getAuthenticatedUser();
    if (!user || user.role !== "admin") {
      return { success: false, error: "Unauthorized: Admin privileges required." };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getAuthHeaders();
    const res = await fetch(`${backendOrigin}/api/admin/drivers`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ key, active: newActive, future: futureOptions }),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to update driver setting" };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to update driver setting" };
  }
}
