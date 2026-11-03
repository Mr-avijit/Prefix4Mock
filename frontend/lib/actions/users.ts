"use server";

import { cookies } from "next/headers";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import { logger } from "@/lib/logger";

export interface UserListFilters {
  account_status?: string;
  gender?: string;
  class_id?: string;
  board_id?: string;
  target_exam_id?: string;
  preparation_level?: string;
  verification_status?: string;
}

export interface UserListParams {
  role: "student" | "aspirant" | "expert";
  search?: string;
  page: number;
  limit: number;
  filters?: UserListFilters;
  sort?: string;
  order?: "asc" | "desc";
}

export interface UserListItem {
  id: string;
  email: string;
  phone: string | null;
  account_status: string;
  created_at: string;
  profile: {
    first_name: string;
    last_name: string;
    display_name: string;
    avatar_url: string | null;
    gender: string | null;
    city: string | null;
    state: string | null;
    bio: string | null;
  } | null;
  student_profile: {
    school_name: string | null;
    roll_number: string | null;
    target_academic_year: string | null;
    board_id: string | null;
    class_id: string | null;
    board_name: string | null;
    class_name: string | null;
  } | null;
  aspirant_profile: {
    target_exam_id: string | null;
    target_year: number | null;
    preparation_level: string | null;
    exam_name: string | null;
  } | null;
  expert_profile: {
    designation: string | null;
    qualification: string | null;
    specialization: string | null;
    teaching_languages: any | null;
    experience_years: number | null;
    verification_status: string | null;
    verification_document_url: string | null;
  } | null;
}

export interface UserStatsResponse {
  student: number;
  aspirant: number;
  expert: number;
  admin: number;
  total: number;
}

/**
 * Resolves authentication token and validates admin privileges.
 */
async function resolveAdminAuth(): Promise<{ authorized: boolean; token?: string; error?: string; errorCode?: string }> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return { authorized: false, error: "Unauthorized: No active session.", errorCode: "AUTH_UNAUTHORIZED" };
    }
    if (user.role !== "admin") {
      return { authorized: false, error: "Access denied: Administrative privileges required.", errorCode: "AUTH_FORBIDDEN" };
    }

    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";

    return { authorized: true, token };
  } catch (err: any) {
    logger.error("[resolveAdminAuth] Error checking authorization:", err.message || err);
    return { authorized: false, error: "Failed to authenticate request.", errorCode: "AUTH_FAILED" };
  }
}

/**
 * Fetch dynamic filter lookups (boards, classes, exams) from the database via Express backend pg.Pool.
 */
export async function getFilterOptions(): Promise<{
  success: boolean;
  boards?: Array<{ id: string; name: string; code: string }>;
  classes?: Array<{ id: string; name: string; code: string }>;
  exams?: Array<{ id: string; name: string; code: string }>;
  error?: string;
  errorCode?: string;
}> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) {
      return { success: false, error: auth.error, errorCode: auth.errorCode };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users/filter-options`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${auth.token}`,
        Cookie: `app_session=${auth.token}`,
      },
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to query filter options from backend.",
        errorCode: "API_ERROR",
      };
    }

    return {
      success: true,
      boards: json.data?.boards || [],
      classes: json.data?.classes || [],
      exams: json.data?.exams || [],
    };
  } catch (error: any) {
    logger.error("[getFilterOptions] error:", error.message || error);
    return { success: false, error: error.message || "Network error loading filter options.", errorCode: "NETWORK_ERROR" };
  }
}

/**
 * Fetch user counts per role for tab badges: Students (count), Aspirants (count), Experts (count).
 */
export async function getUserStats(): Promise<{
  success: boolean;
  stats?: UserStatsResponse;
  error?: string;
  errorCode?: string;
}> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) {
      return { success: false, error: auth.error, errorCode: auth.errorCode };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users/stats`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${auth.token}`,
        Cookie: `app_session=${auth.token}`,
      },
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to load user statistics.",
        errorCode: "API_ERROR",
      };
    }

    return {
      success: true,
      stats: json.data,
    };
  } catch (error: any) {
    logger.error("[getUserStats] error:", error.message || error);
    return { success: false, error: error.message || "Network error loading user statistics.", errorCode: "NETWORK_ERROR" };
  }
}

/**
 * Queries users with search, pagination, role filtering, and dynamic taxonomy filters.
 * Routes directly to Express backend pg.Pool endpoint.
 */
export async function getUsersList(params: UserListParams): Promise<{
  success: boolean;
  users?: UserListItem[];
  totalCount?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  error?: string;
  errorCode?: string;
}> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) {
      return { success: false, error: auth.error, errorCode: auth.errorCode };
    }

    const queryParams = new URLSearchParams();
    queryParams.set("role", params.role);
    queryParams.set("page", String(params.page || 1));
    queryParams.set("limit", String(params.limit || 10));

    if (params.search && params.search.trim()) {
      queryParams.set("search", params.search.trim());
    }

    if (params.sort) queryParams.set("sort", params.sort);
    if (params.order) queryParams.set("order", params.order);

    if (params.filters) {
      Object.entries(params.filters).forEach(([key, val]) => {
        if (val && typeof val === "string" && val.trim() !== "") {
          queryParams.set(key, val.trim());
        }
      });
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users?${queryParams.toString()}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${auth.token}`,
        Cookie: `app_session=${auth.token}`,
      },
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to load users from backend.",
        errorCode: res.status === 401 ? "AUTH_UNAUTHORIZED" : res.status === 403 ? "AUTH_FORBIDDEN" : "API_ERROR",
      };
    }

    return {
      success: true,
      users: json.data?.users || [],
      totalCount: json.data?.totalCount || 0,
      page: json.data?.page || params.page,
      limit: json.data?.limit || params.limit,
      totalPages: json.data?.totalPages || 0,
    };
  } catch (error: any) {
    logger.error("[getUsersList] error:", error.message || error);
    return {
      success: false,
      error: error.message || "Network error loading users from server.",
      errorCode: "NETWORK_ERROR",
    };
  }
}

export interface AdminUserDetails {
  id: string;
  email: string;
  phone: string | null;
  account_status: string;
  email_verified: boolean;
  email_verified_at: string | null;
  phone_verified: boolean;
  phone_verified_at: string | null;
  last_login_at: string | null;
  onboarding_completed: boolean;
  onboarding_step: string;
  registration_method: string | null;
  created_at: string;
  updated_at: string;
  roles: Array<{ id: string; code: string; name: string; is_primary: boolean }>;
  primary_role: string;
  profile: {
    first_name: string;
    last_name: string;
    display_name: string;
    avatar_url: string | null;
    gender: string | null;
    date_of_birth: string | null;
    bio: string | null;
    country: string;
    state: string | null;
    district: string | null;
    city: string | null;
    block: string | null;
    postal_code: string | null;
    address_line: string | null;
    raw_address: any;
  };
  student_profile?: {
    school_name: string | null;
    school_id: string | null;
    udise_code: string | null;
    school_district: string | null;
    school_block: string | null;
    board_id: string | null;
    board_name: string | null;
    board_code: string | null;
    class_id: string | null;
    class_name: string | null;
    class_code: string | null;
    stream: string | null;
    roll_number: string | null;
    target_academic_year: string | null;
  } | null;
  aspirant_profile?: {
    target_exam_id: string | null;
    target_exam_name: string | null;
    target_exam_code: string | null;
    target_year: number | null;
    preparation_level: string | null;
    preparation_mode: string | null;
  } | null;
  expert_profile?: {
    designation: string | null;
    qualification: string | null;
    specialization: string | null;
    teaching_languages: string[];
    experience_years: number | null;
    verification_status: string;
    verification_document_url: string | null;
  } | null;
}

export interface CreateUserData {
  role: "student" | "aspirant" | "expert";
  email: string;
  phone?: string | null;
  first_name: string;
  last_name: string;
  display_name?: string;
  gender?: string;
  date_of_birth?: string;
  country?: string;
  state?: string;
  district?: string;
  city?: string;
  block?: string;
  postal_code?: string;
  address_line?: string;
  // Student
  school_name?: string;
  school_id?: string;
  board_id?: string;
  class_id?: string;
  stream?: string;
  roll_number?: string;
  target_academic_year?: string;
  // Aspirant
  target_exam_id?: string;
  target_year?: number;
  preparation_level?: string;
  preparation_mode?: string;
  // Expert
  designation?: string;
  qualification?: string;
  specialization?: string;
  teaching_languages?: string[];
  experience_years?: number;
  verification_status?: string;
}

export interface UpdateUserData {
  role: "student" | "aspirant" | "expert";
  email: string;
  phone?: string | null;
  first_name: string;
  last_name: string;
  display_name?: string;
  gender?: string;
  date_of_birth?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  account_status?: string;
  country?: string;
  state?: string;
  district?: string;
  city?: string;
  block?: string;
  postal_code?: string;
  address_line?: string;
  // Student
  school_name?: string;
  school_id?: string;
  board_id?: string;
  class_id?: string;
  stream?: string;
  roll_number?: string;
  target_academic_year?: string;
  // Aspirant
  target_exam_id?: string;
  target_year?: number;
  preparation_level?: string;
  preparation_mode?: string;
  // Expert
  designation?: string;
  qualification?: string;
  specialization?: string;
  teaching_languages?: string[];
  experience_years?: number;
  verification_status?: string;
}

/**
 * Fetch a single user by ID with full role-specific profile data.
 */
export async function getUserById(userId: string): Promise<{
  success: boolean;
  user?: AdminUserDetails;
  error?: string;
  errorCode?: string;
}> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) {
      return { success: false, error: auth.error, errorCode: auth.errorCode };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users/${userId}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${auth.token}`,
        Cookie: `app_session=${auth.token}`,
      },
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to retrieve user profile.",
        errorCode: "API_ERROR",
      };
    }

    return {
      success: true,
      user: json.data?.user,
    };
  } catch (error: any) {
    logger.error("[getUserById] error:", error.message || error);
    return { success: false, error: error.message || "Network error loading user details.", errorCode: "NETWORK_ERROR" };
  }
}

/**
 * Creates a new user with role-specific fields transactionally via Express backend pg.Pool (Passwordless).
 */
export async function createUser(
  data: CreateUserData
): Promise<{ success: boolean; userId?: string; error?: string; errorCode?: string }> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) {
      return { success: false, error: auth.error, errorCode: auth.errorCode };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
        Cookie: `app_session=${auth.token}`,
      },
      body: JSON.stringify(data),
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to create user record.",
        errorCode: "API_ERROR",
      };
    }

    return {
      success: true,
      userId: json.data?.userId,
    };
  } catch (error: any) {
    logger.error("[createUser] error:", error.message || error);
    return { success: false, error: error.message || "Network error creating user.", errorCode: "NETWORK_ERROR" };
  }
}

/**
 * Updates a user and their role-specific fields transactionally via Express backend pg.Pool.
 */
export async function updateUser(
  userId: string,
  data: UpdateUserData
): Promise<{ success: boolean; error?: string; errorCode?: string }> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) {
      return { success: false, error: auth.error, errorCode: auth.errorCode };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users/${userId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
        Cookie: `app_session=${auth.token}`,
      },
      body: JSON.stringify(data),
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to update user profile.",
        errorCode: "API_ERROR",
      };
    }

    return { success: true };
  } catch (error: any) {
    logger.error("[updateUser] error:", error.message || error);
    return { success: false, error: error.message || "Network error updating user.", errorCode: "NETWORK_ERROR" };
  }
}

/**
 * Suspend, Activate, Block, or Approve user account via Express backend pg.Pool.
 */
export async function updateUserStatus(
  userId: string,
  status: "active" | "suspended" | "blocked" | "approved" | "rejected",
  reason?: string
): Promise<{ success: boolean; error?: string; errorCode?: string }> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) {
      return { success: false, error: auth.error, errorCode: auth.errorCode };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users/${userId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
        Cookie: `app_session=${auth.token}`,
      },
      body: JSON.stringify({ status, reason }),
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to update user status.",
        errorCode: "API_ERROR",
      };
    }

    return { success: true };
  } catch (error: any) {
    logger.error("[updateUserStatus] error:", error.message || error);
    return { success: false, error: error.message || "Network error updating user status.", errorCode: "NETWORK_ERROR" };
  }
}

/**
 * Soft delete a user (account_status = 'deleted') via Express backend pg.Pool.
 */
export async function deleteUser(
  userId: string
): Promise<{ success: boolean; error?: string; errorCode?: string }> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) {
      return { success: false, error: auth.error, errorCode: auth.errorCode };
    }

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/admin/users/${userId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${auth.token}`,
        Cookie: `app_session=${auth.token}`,
      },
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to delete user.",
        errorCode: "API_ERROR",
      };
    }

    return { success: true };
  } catch (error: any) {
    logger.error("[deleteUser] error:", error.message || error);
    return { success: false, error: error.message || "Network error deleting user.", errorCode: "NETWORK_ERROR" };
  }
}

/**
 * Bulk Queue stats for queue monitoring dialog.
 */
export async function getBulkQueueStats(): Promise<{
  success: boolean;
  pendingCount?: number;
  jobs?: Array<{
    id: string;
    name: string;
    status: string;
    progress: number;
    total: number;
    processed: number;
    created_at: string;
  }>;
  error?: string;
}> {
  try {
    const auth = await resolveAdminAuth();
    if (!auth.authorized) return { success: false, error: auth.error };

    return {
      success: true,
      pendingCount: 0,
      jobs: [],
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
