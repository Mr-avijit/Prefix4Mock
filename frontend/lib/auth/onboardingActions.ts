"use server";

import { cookies } from "next/headers";
import { getCanonicalBackendOrigin } from "../api-config";
import { getAuthenticatedUser } from "@/lib/supabase/server";

// ─── Interfaces & DTOs ────────────────────────────────────────────────────────

export interface StudentOnboardingData {
  schoolName: string;
  schoolId?: string | null;
  boardId?: string;
  classId?: string;
  className?: string;
  stream?: string;
  state?: string;
  district?: string;
  rollNumber?: string;
  targetAcademicYear?: string;
}

export interface AspirantOnboardingData {
  targetExamIds?: string[];
  targetExams?: string[];
  targetYear: number;
  preparationLevel?: string;
  preparationMode?: string;
  state?: string;
  city?: string;
}

export interface ExpertOnboardingData {
  designation: string;
  qualification: string;
  specialization: string;
  specializationSubjectId?: string | null;
  teachingLanguages: string[];
  experienceYears: number;
  bio?: string;
  verificationDocumentUrl?: string;
}

export interface OnboardingState {
  userId: string;
  email: string | null;
  role: "student" | "aspirant" | "expert" | "admin" | null;
  accountStatus: string;
  displayName: string;
  avatarUrl: string | null;
  gender: string | null;
  onboardingCompleted: boolean;
  onboardingStep: string;
  profile: Record<string, unknown> | null;
  roleProfile: Record<string, unknown> | null;
}

export interface ActionResponse {
  success: boolean;
  error?: string;
  token?: string;
  dashboardUrl?: string;
}

export interface TaxonomyItem {
  id: string;
  name: string;
  code: string;
  sort_order?: number;
  description?: string;
  exam_type?: string;
}

export interface StateItem {
  id: string;
  name: string;
  code: string;
  country?: string;
}

export interface DistrictItem {
  id: string;
  name: string;
  code: string;
  state_id: string;
}

export interface StreamItem {
  id: string;
  name: string;
  code: string;
  description?: string;
  min_class_sort_order?: number;
  max_class_sort_order?: number;
}

export interface PrepItem {
  id: string;
  label: string;
  description?: string;
}

export interface LanguageItem {
  id: string;
  code: string;
  name: string;
  native_name?: string;
}

export interface OnboardingTaxonomyData {
  classes: TaxonomyItem[];
  boards: TaxonomyItem[];
  subjects: TaxonomyItem[];
  exams: TaxonomyItem[];
  states?: StateItem[];
  streams?: StreamItem[];
  languages?: LanguageItem[];
  preparationLevels?: PrepItem[];
  preparationModes?: PrepItem[];
}

// ─── Helper: Auth Headers for Backend Fetch ───────────────────────────────────

async function getBackendAuthHeaders(): Promise<HeadersInit> {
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

// ─── Dynamic Academic Taxonomy Action ─────────────────────────────────────────

export async function getOnboardingTaxonomyAction(): Promise<{
  success: boolean;
  data?: OnboardingTaxonomyData;
  error?: string;
}> {
  try {
    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const res = await fetch(`${backendOrigin}/api/taxonomy/onboarding-options`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to load academic options." };
    }

    return { success: true, data: json.data };
  } catch (err: any) {
    console.error("[getOnboardingTaxonomyAction] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to load academic taxonomy." };
  }
}

// ─── Dynamic States Action ────────────────────────────────────────────────────

export async function getStatesAction(): Promise<{
  success: boolean;
  data?: StateItem[];
  error?: string;
}> {
  try {
    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const res = await fetch(`${backendOrigin}/api/taxonomy/states`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to load states." };
    }
    return { success: true, data: json.data || [] };
  } catch (err: any) {
    console.error("[getStatesAction] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to load states." };
  }
}

// ─── Dynamic Districts Action (Filtered by State) ─────────────────────────────

export async function getDistrictsAction(
  stateId?: string,
  stateName?: string
): Promise<{
  success: boolean;
  data?: DistrictItem[];
  error?: string;
}> {
  try {
    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const params = new URLSearchParams();
    if (stateId) params.set("stateId", stateId);
    if (stateName) params.set("stateName", stateName);

    const res = await fetch(`${backendOrigin}/api/taxonomy/districts?${params.toString()}`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to load districts." };
    }
    return { success: true, data: json.data || [] };
  } catch (err: any) {
    console.error("[getDistrictsAction] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to load districts." };
  }
}

// ─── Dynamic Streams Action (Filtered by Class) ───────────────────────────────

export async function getStreamsAction(
  classId?: string,
  classSortOrder?: number
): Promise<{
  success: boolean;
  data?: StreamItem[];
  error?: string;
}> {
  try {
    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const params = new URLSearchParams();
    if (classId) params.set("classId", classId);
    if (classSortOrder !== undefined) params.set("classSortOrder", String(classSortOrder));

    const res = await fetch(`${backendOrigin}/api/taxonomy/academic-streams?${params.toString()}`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to load academic streams." };
    }
    return { success: true, data: json.data || [] };
  } catch (err: any) {
    console.error("[getStreamsAction] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to load academic streams." };
  }
}

// ─── Dynamic Blocks / Localities Action (Filtered by District) ────────────────

export async function getBlocksAction(district: string): Promise<{
  success: boolean;
  data?: string[];
  error?: string;
}> {
  try {
    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const params = new URLSearchParams({ district });
    const res = await fetch(`${backendOrigin}/api/taxonomy/blocks?${params.toString()}`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to load blocks." };
    }
    return { success: true, data: json.data || [] };
  } catch (err: any) {
    console.error("[getBlocksAction] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to load blocks." };
  }
}

// ─── Location-Aware School Search Action ───────────────────────────────────────

export async function searchSchoolsAction(
  searchTerm: string,
  filters?: {
    district?: string;
    state?: string;
    block?: string;
    pinCode?: string;
  }
): Promise<{
  success: boolean;
  schools?: any[];
  error?: string;
}> {
  try {
    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const params = new URLSearchParams();
    if (searchTerm) params.set("q", searchTerm.trim());
    if (filters?.district) params.set("district", filters.district.trim());
    if (filters?.state) params.set("state", filters.state.trim());
    if (filters?.block) params.set("block", filters.block.trim());
    if (filters?.pinCode) params.set("pinCode", filters.pinCode.trim());
    params.set("limit", "20");

    const res = await fetch(`${backendOrigin}/api/schools/search?${params.toString()}`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to search recognized schools." };
    }

    return { success: true, schools: json.data?.schools || [] };
  } catch (err: any) {
    console.error("[searchSchoolsAction] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to search schools." };
  }
}

// ─── Get Authoritative Onboarding State ────────────────────────────────────────

export async function getOnboardingState(): Promise<{
  success: boolean;
  state?: OnboardingState;
  error?: string;
}> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return { success: false, error: "Authentication session expired." };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const res = await fetch(`${backendOrigin}/api/auth/onboarding/state`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to load onboarding state." };
    }

    return { success: true, state: json.data };
  } catch (err: any) {
    console.error("[getOnboardingState] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to load onboarding state." };
  }
}

// ─── Save Student Onboarding Data ──────────────────────────────────────────────

export async function saveStudentOnboardingData(
  data: StudentOnboardingData
): Promise<ActionResponse> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return { success: false, error: "Session expired. Please sign in." };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    // Resolve board and class IDs if client passed class name or board code
    let resolvedBoardId = data.boardId;
    let resolvedClassId = data.classId;

    if (!resolvedBoardId || !resolvedClassId) {
      const taxRes = await getOnboardingTaxonomyAction();
      if (taxRes.success && taxRes.data) {
        if (!resolvedBoardId && taxRes.data.boards.length > 0) {
          resolvedBoardId = taxRes.data.boards[0].id;
        }
        if (!resolvedClassId && data.className) {
          const match = taxRes.data.classes.find(
            (c) => c.name.toLowerCase() === data.className?.toLowerCase()
          );
          if (match) resolvedClassId = match.id;
        }
        if (!resolvedClassId && taxRes.data.classes.length > 0) {
          resolvedClassId = taxRes.data.classes[0].id;
        }
      }
    }

    const payload = {
      schoolName: data.schoolName.trim(),
      schoolId: data.schoolId || null,
      boardId: resolvedBoardId,
      classId: resolvedClassId,
      stream: data.stream || null,
      state: data.state || null,
      district: data.district || null,
      rollNumber: data.rollNumber || null,
      targetAcademicYear: data.targetAcademicYear || "2026-2027",
    };

    const res = await fetch(`${backendOrigin}/api/auth/onboarding/student`, {
      method: "PUT",
      headers,
      body: JSON.stringify(payload),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to save student academic details." };
    }

    return { success: true };
  } catch (err: any) {
    console.error("[saveStudentOnboardingData] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to save student profile." };
  }
}

// ─── Save Aspirant Onboarding Data ─────────────────────────────────────────────

export async function saveAspirantOnboardingData(
  data: AspirantOnboardingData
): Promise<ActionResponse> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return { success: false, error: "Session expired. Please sign in." };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    // Map exam names to UUIDs if client passed exam names
    let resolvedExamIds: string[] = data.targetExamIds || [];

    if (resolvedExamIds.length === 0 && data.targetExams && data.targetExams.length > 0) {
      const taxRes = await getOnboardingTaxonomyAction();
      if (taxRes.success && taxRes.data) {
        for (const examName of data.targetExams) {
          const match = taxRes.data.exams.find(
            (e) => e.name.toLowerCase() === examName.toLowerCase() || e.code.toLowerCase() === examName.toLowerCase()
          );
          if (match && !resolvedExamIds.includes(match.id)) {
            resolvedExamIds.push(match.id);
          }
        }
        if (resolvedExamIds.length === 0 && taxRes.data.exams.length > 0) {
          resolvedExamIds.push(taxRes.data.exams[0].id);
        }
      }
    }

    const payload = {
      targetExamIds: resolvedExamIds,
      targetYear: Number(data.targetYear) || new Date().getFullYear(),
      preparationLevel: data.preparationLevel || "intermediate",
      preparationMode: data.preparationMode || "self_study",
      state: data.state || null,
      city: data.city || null,
    };

    const res = await fetch(`${backendOrigin}/api/auth/onboarding/aspirant`, {
      method: "PUT",
      headers,
      body: JSON.stringify(payload),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to save aspirant preparation goals." };
    }

    return { success: true };
  } catch (err: any) {
    console.error("[saveAspirantOnboardingData] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to save aspirant profile." };
  }
}

// ─── Save Expert Onboarding Data ───────────────────────────────────────────────

export async function saveExpertOnboardingData(
  data: ExpertOnboardingData
): Promise<ActionResponse> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return { success: false, error: "Session expired. Please sign in." };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const payload = {
      designation: data.designation.trim(),
      qualification: data.qualification.trim(),
      specialization: data.specialization.trim(),
      specializationSubjectId: data.specializationSubjectId || null,
      teachingLanguages: data.teachingLanguages,
      experienceYears: Number(data.experienceYears) || 0,
      bio: data.bio || null,
      verificationDocumentUrl: data.verificationDocumentUrl || null,
    };

    const res = await fetch(`${backendOrigin}/api/auth/onboarding/expert`, {
      method: "PUT",
      headers,
      body: JSON.stringify(payload),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to save expert credentials." };
    }

    return { success: true };
  } catch (err: any) {
    console.error("[saveExpertOnboardingData] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to save expert profile." };
  }
}

// ─── Complete Onboarding Action ────────────────────────────────────────────────

export async function completeOnboarding(): Promise<ActionResponse> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return { success: false, error: "Session expired. Please sign in." };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const headers = await getBackendAuthHeaders();

    const res = await fetch(`${backendOrigin}/api/auth/onboarding/complete`, {
      method: "POST",
      headers,
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, error: json.error || "Failed to finalize onboarding." };
    }

    // Synchronize Next.js Server cookieStore immediately with fresh JWT access token
    if (json.data?.token) {
      const cookieStore = await cookies();
      const isProd = process.env.NODE_ENV === "production";
      const tokenVal = json.data.token;

      cookieStore.set("app_access_token", tokenVal, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: 15 * 60,
      });

      cookieStore.set("app_session", tokenVal, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: 15 * 60,
      });
    }

    return {
      success: true,
      token: json.data?.token,
      dashboardUrl: json.data?.dashboardUrl,
    };
  } catch (err: any) {
    console.error("[completeOnboarding] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to complete onboarding." };
  }
}
