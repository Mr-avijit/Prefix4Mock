"use server";

import { createClient, createAdminClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { EmailService } from "@/lib/services/email.service";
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

/**
 * Verifies that the current caller is an admin.
 */
async function verifyAdmin(): Promise<boolean> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return false;
    if (user.role === "admin") return true;

    const adminClient = createAdminClient();
    const { data: roleData } = await adminClient
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const joinedRole = Array.isArray(roleData?.roles) ? roleData.roles[0] : roleData?.roles;
    const userRole = joinedRole && typeof joinedRole === "object" && "code" in joinedRole 
      ? (joinedRole as { code: string }).code 
      : null;

    return userRole === "admin";
  } catch {
    return false;
  }
}

/**
 * Fetch dynamic filter lookups (boards, classes, exams) from the database.
 */
export async function getFilterOptions() {
  try {
    const admin = await verifyAdmin();
    if (!admin) return { success: false, error: "Unauthorized" };

    const client = createAdminClient();

    const { data: boards } = await client
      .from("boards")
      .select("id, name, code")
      .eq("status", "active")
      .order("name", { ascending: true });

    const { data: classes } = await client
      .from("classes")
      .select("id, name, code")
      .eq("status", "active")
      .order("sort_order", { ascending: true });

    const { data: exams } = await client
      .from("exams")
      .select("id, name, code")
      .eq("status", "active")
      .order("name", { ascending: true });

    return {
      success: true,
      boards: boards || [],
      classes: classes || [],
      exams: exams || [],
    };
  } catch (error: any) {
    logger.error("[getFilterOptions] error:", error);
    return { success: false, error: error.message };
  }
}

/**
 * Queries users with search, pagination, and dynamic role-based filters.
 */
export async function getUsersList(params: UserListParams) {
  try {
    const admin = await verifyAdmin();
    if (!admin) return { success: false, error: "Unauthorized: Administrator privileges required." };

    const client = createAdminClient();
    const { role, search, page, limit, filters } = params;

    let matchedIds: string[] | null = null;
    let filterApplied = false;

    // Set of matching IDs. Initialize if we filter by search or role profiles
    const combinedIdsSet = new Set<string>();

    // 1. Resolve Search
    if (search && search.trim() !== "") {
      filterApplied = true;
      const term = `%${search.trim()}%`;
      const searchIds = new Set<string>();

      // Email/phone search in public.users
      const { data: usersMatch } = await client
        .from("users")
        .select("id")
        .or(`email.ilike.${term},phone.ilike.${term}`);
      usersMatch?.forEach((u) => searchIds.add(u.id));

      // Display name search in public.user_profiles
      const { data: profilesMatch } = await client
        .from("user_profiles")
        .select("user_id")
        .or(`first_name.ilike.${term},last_name.ilike.${term},display_name.ilike.${term}`);
      profilesMatch?.forEach((p) => searchIds.add(p.user_id));

      if (searchIds.size === 0) {
        return { success: true, users: [], totalCount: 0 };
      }

      // Initialize combined IDs with search IDs
      searchIds.forEach(id => combinedIdsSet.add(id));
    }

    // Helper: intersect set with new list
    const intersectIds = (idsList: string[]) => {
      const newList = new Set(idsList);
      if (combinedIdsSet.size === 0 && !filterApplied) {
        // First filter, just add all
        idsList.forEach(id => combinedIdsSet.add(id));
      } else {
        // Intersect
        for (const id of Array.from(combinedIdsSet)) {
          if (!newList.has(id)) {
            combinedIdsSet.delete(id);
          }
        }
      }
      filterApplied = true;
    };

    // 2. Resolve Profile Gender Filter
    if (filters?.gender && filters.gender !== "") {
      const { data: genderUsers } = await client
        .from("user_profiles")
        .select("user_id")
        .eq("gender", filters.gender);
      const genderIds = genderUsers?.map(u => u.user_id) || [];
      intersectIds(genderIds);
      if (combinedIdsSet.size === 0) return { success: true, users: [], totalCount: 0 };
    }

    // 3. Resolve Role-Specific Filters
    if (role === "student") {
      if ((filters?.class_id && filters.class_id !== "") || (filters?.board_id && filters.board_id !== "")) {
        let studentQ = client.from("student_profiles").select("user_id");
        if (filters.class_id) studentQ = studentQ.eq("class_id", filters.class_id);
        if (filters.board_id) studentQ = studentQ.eq("board_id", filters.board_id);
        const { data: studentMatch } = await studentQ;
        const studentIds = studentMatch?.map(s => s.user_id) || [];
        intersectIds(studentIds);
        if (combinedIdsSet.size === 0) return { success: true, users: [], totalCount: 0 };
      }
    } else if (role === "aspirant") {
      if ((filters?.target_exam_id && filters.target_exam_id !== "") || (filters?.preparation_level && filters.preparation_level !== "")) {
        let aspirantQ = client.from("aspirant_profiles").select("user_id");
        if (filters.target_exam_id) aspirantQ = aspirantQ.eq("target_exam_id", filters.target_exam_id);
        if (filters.preparation_level) aspirantQ = aspirantQ.eq("preparation_level", filters.preparation_level);
        const { data: aspirantMatch } = await aspirantQ;
        const aspirantIds = aspirantMatch?.map(a => a.user_id) || [];
        intersectIds(aspirantIds);
        if (combinedIdsSet.size === 0) return { success: true, users: [], totalCount: 0 };
      }
    } else if (role === "expert") {
      if (filters?.verification_status && filters.verification_status !== "") {
        const { data: expertMatch } = await client
          .from("expert_profiles")
          .select("user_id")
          .eq("verification_status", filters.verification_status);
        const expertIds = expertMatch?.map(e => e.user_id) || [];
        intersectIds(expertIds);
        if (combinedIdsSet.size === 0) return { success: true, users: [], totalCount: 0 };
      }
    }

    // Convert matching IDs set to array if filters were applied
    if (filterApplied) {
      matchedIds = Array.from(combinedIdsSet);
      if (matchedIds.length === 0) {
        return { success: true, users: [], totalCount: 0 };
      }
    }

    // 4. Construct main query
    let query = client
      .from("users")
      .select(`
        id,
        email,
        phone,
        account_status,
        created_at,
        user_roles!inner(
          role_id,
          roles!inner(code)
        ),
        user_profiles(
          first_name,
          last_name,
          display_name,
          avatar_url,
          gender,
          city,
          state,
          bio
        ),
        student_profiles(
          school_name,
          roll_number,
          target_academic_year,
          board_id,
          class_id,
          boards(name),
          classes(name)
        ),
        aspirant_profiles(
          target_exam_id,
          target_year,
          preparation_level,
          exams(name)
        ),
        expert_profiles(
          designation,
          qualification,
          specialization,
          teaching_languages,
          experience_years,
          verification_status,
          verification_document_url
        )
      `, { count: "exact" });

    // Enforce role join filter
    query = query.eq("user_roles.roles.code", role);

    // Apply IDs constraint if populated
    if (matchedIds) {
      query = query.in("id", matchedIds);
    }

    // Apply Account Status filter directly
    if (filters?.account_status && filters.account_status !== "") {
      query = query.eq("account_status", filters.account_status);
    }

    // Pagination bounds
    const fromIndex = (page - 1) * limit;
    const toIndex = fromIndex + limit - 1;

    query = query
      .order("created_at", { ascending: false })
      .range(fromIndex, toIndex);

    const { data: users, count, error } = await query;

    if (error) throw error;

    // Map output to consistent UserListItem structure
    const mappedUsers: UserListItem[] = (users || []).map((u: any) => {
      const profile = u.user_profiles;
      const sp = u.student_profiles;
      const ap = u.aspirant_profiles;
      const ep = u.expert_profiles;

      return {
        id: u.id,
        email: u.email,
        phone: u.phone,
        account_status: u.account_status,
        created_at: u.created_at,
        profile: profile ? {
          first_name: profile.first_name || "",
          last_name: profile.last_name || "",
          display_name: profile.display_name || "",
          avatar_url: profile.avatar_url || null,
          gender: profile.gender || null,
          city: profile.city || null,
          state: profile.state || null,
          bio: profile.bio || null,
        } : null,
        student_profile: sp ? {
          school_name: sp.school_name,
          roll_number: sp.roll_number,
          target_academic_year: sp.target_academic_year,
          board_id: sp.board_id,
          class_id: sp.class_id,
          board_name: sp.boards?.name || null,
          class_name: sp.classes?.name || null,
        } : null,
        aspirant_profile: ap ? {
          target_exam_id: ap.target_exam_id,
          target_year: ap.target_year,
          preparation_level: ap.preparation_level,
          exam_name: ap.exams?.name || null,
        } : null,
        expert_profile: ep ? {
          designation: ep.designation,
          qualification: ep.qualification,
          specialization: ep.specialization,
          teaching_languages: ep.teaching_languages,
          experience_years: ep.experience_years ? Number(ep.experience_years) : null,
          verification_status: ep.verification_status,
          verification_document_url: ep.verification_document_url,
        } : null,
      };
    });

    return {
      success: true,
      users: mappedUsers,
      totalCount: count || 0,
    };
  } catch (error: any) {
    logger.error("[getUsersList] error:", error);
    return { success: false, error: error.message || "Failed to load users from database." };
  }
}

/**
 * Creates a new user with role-specific fields.
 */
export async function createUser(data: {
  role: "student" | "aspirant" | "expert";
  email: string;
  phone?: string;
  first_name: string;
  last_name: string;
  display_name?: string;
  gender?: string;
  password?: string;
  // student fields
  school_name?: string;
  board_id?: string;
  class_id?: string;
  roll_number?: string;
  target_academic_year?: string;
  // aspirant fields
  target_exam_id?: string;
  target_year?: number;
  preparation_level?: string;
  // expert fields
  designation?: string;
  qualification?: string;
  specialization?: string;
  teaching_languages?: string[];
  experience_years?: number;
  verification_status?: string;
}) {
  try {
    const admin = await verifyAdmin();
    if (!admin) return { success: false, error: "Unauthorized: Administrative privileges required." };

    const client = createAdminClient();

    // 1. Create auth user
    const { data: authData, error: authError } = await client.auth.admin.createUser({
      email: data.email,
      password: data.password || "Prefix123!@#",
      email_confirm: true,
      phone: data.phone || undefined,
      user_metadata: {
        first_name: data.first_name,
        last_name: data.last_name,
        display_name: data.display_name || `${data.first_name} ${data.last_name}`.trim(),
      }
    });

    if (authError || !authData.user) {
      throw authError || new Error("User creation failed in auth service.");
    }

    const userId = authData.user.id;

    // Resolve Role ID
    const { data: roleRow } = await client
      .from("roles")
      .select("id")
      .eq("code", data.role)
      .maybeSingle();

    if (!roleRow) {
      throw new Error(`Role ${data.role} does not exist in database.`);
    }

    // 2. Insert role
    await client
      .from("user_roles")
      .insert({
        user_id: userId,
        role_id: roleRow.id,
        is_primary: true
      });

    // 3. Update public profile details (created by database trigger, we update fields)
    await client
      .from("user_profiles")
      .update({
        first_name: data.first_name,
        last_name: data.last_name,
        display_name: data.display_name || `${data.first_name} ${data.last_name}`.trim(),
        gender: data.gender || null,
        updated_at: new Date().toISOString()
      })
      .eq("user_id", userId);

    // 4. Create Role-Specific profile
    if (data.role === "student") {
      const { error: studentErr } = await client
        .from("student_profiles")
        .insert({
          user_id: userId,
          school_name: data.school_name || null,
          board_id: data.board_id || null,
          class_id: data.class_id || null,
          roll_number: data.roll_number || null,
          target_academic_year: data.target_academic_year || new Date().getFullYear().toString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });
      if (studentErr) throw studentErr;
    } else if (data.role === "aspirant") {
      const { error: aspirantErr } = await client
        .from("aspirant_profiles")
        .insert({
          user_id: userId,
          target_exam_id: data.target_exam_id || null,
          target_year: data.target_year || new Date().getFullYear(),
          preparation_level: data.preparation_level || "intermediate",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });
      if (aspirantErr) throw aspirantErr;
    } else if (data.role === "expert") {
      const { error: expertErr } = await client
        .from("expert_profiles")
        .insert({
          user_id: userId,
          designation: data.designation || null,
          qualification: data.qualification || null,
          specialization: data.specialization || null,
          teaching_languages: data.teaching_languages || [],
          experience_years: data.experience_years || 0,
          verification_status: data.verification_status || "pending",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });
      if (expertErr) throw expertErr;
    }

    return { success: true, userId };
  } catch (error: any) {
    logger.error("[createUser] error:", error);
    return { success: false, error: error.message || "Failed to create new user record." };
  }
}

/**
 * Updates a user and their role-specific fields.
 */
export async function updateUser(userId: string, data: {
  role: "student" | "aspirant" | "expert";
  email: string;
  phone?: string;
  first_name: string;
  last_name: string;
  display_name?: string;
  gender?: string;
  account_status?: string;
  // student fields
  school_name?: string;
  board_id?: string;
  class_id?: string;
  roll_number?: string;
  target_academic_year?: string;
  // aspirant fields
  target_exam_id?: string;
  target_year?: number;
  preparation_level?: string;
  // expert fields
  designation?: string;
  qualification?: string;
  specialization?: string;
  teaching_languages?: string[];
  experience_years?: number;
  verification_status?: string;
}) {
  try {
    const admin = await verifyAdmin();
    if (!admin) return { success: false, error: "Unauthorized: Administrative privileges required." };

    const client = createAdminClient();

    // 0. Query current account status to check transition for email
    let shouldSendApprovalEmail = false;
    const { data: currentUser } = await client
      .from("users")
      .select("account_status, email")
      .eq("id", userId)
      .maybeSingle();

    if (currentUser) {
      const prevStatus = currentUser.account_status;
      const nextStatus = data.account_status;
      if (
        nextStatus &&
        (nextStatus === "active" || nextStatus === "approved") &&
        (prevStatus !== "active" && prevStatus !== "approved")
      ) {
        shouldSendApprovalEmail = true;
      }
    }

    // 1. Update Auth details
    const { error: authError } = await client.auth.admin.updateUserById(userId, {
      email: data.email,
      phone: data.phone || undefined,
      user_metadata: {
        first_name: data.first_name,
        last_name: data.last_name,
        display_name: data.display_name,
      }
    });

    if (authError) {
      logger.warn("Auth sync update warning:", authError.message);
    }

    // 2. Update public.users
    const userUpdates: any = {
      email: data.email,
      phone: data.phone || null,
      updated_at: new Date().toISOString()
    };
    if (data.account_status) {
      userUpdates.account_status = data.account_status;
    }
    const { error: usersError } = await client
      .from("users")
      .update(userUpdates)
      .eq("id", userId);

    if (usersError) throw usersError;

    // 3. Update public.user_profiles
    const { error: profileErr } = await client
      .from("user_profiles")
      .update({
        first_name: data.first_name,
        last_name: data.last_name,
        display_name: data.display_name || `${data.first_name} ${data.last_name}`.trim(),
        gender: data.gender || null,
        updated_at: new Date().toISOString()
      })
      .eq("user_id", userId);

    if (profileErr) throw profileErr;

    // 4. Update Role profile
    if (data.role === "student") {
      const { error: studentErr } = await client
        .from("student_profiles")
        .upsert({
          user_id: userId,
          school_name: data.school_name || null,
          board_id: data.board_id || null,
          class_id: data.class_id || null,
          roll_number: data.roll_number || null,
          target_academic_year: data.target_academic_year || new Date().getFullYear().toString(),
          updated_at: new Date().toISOString()
        }, { onConflict: "user_id" });
      if (studentErr) throw studentErr;
    } else if (data.role === "aspirant") {
      const { error: aspirantErr } = await client
        .from("aspirant_profiles")
        .upsert({
          user_id: userId,
          target_exam_id: data.target_exam_id || null,
          target_year: data.target_year || new Date().getFullYear(),
          preparation_level: data.preparation_level || "intermediate",
          updated_at: new Date().toISOString()
        }, { onConflict: "user_id" });
      if (aspirantErr) throw aspirantErr;
    } else if (data.role === "expert") {
      const { error: expertErr } = await client
        .from("expert_profiles")
        .upsert({
          user_id: userId,
          designation: data.designation || null,
          qualification: data.qualification || null,
          specialization: data.specialization || null,
          teaching_languages: data.teaching_languages || [],
          experience_years: data.experience_years || 0,
          verification_status: data.verification_status || "pending",
          updated_at: new Date().toISOString()
        }, { onConflict: "user_id" });
      if (expertErr) throw expertErr;
    }

    // 5. Dispatch email asynchronously (after DB transaction success)
    if (currentUser?.email) {
      if (shouldSendApprovalEmail) {
        EmailService.sendAccountApprovalEmail(userId, currentUser.email).catch((err) => {
          logger.error("[updateUser] Background approval email failed:", err);
        });
      } else if (data.account_status === "suspended") {
        EmailService.sendAccountSuspensionEmail(userId, currentUser.email, "Administrative profile update suspension").catch((err) => {
          logger.error("[updateUser] Background suspension email failed:", err);
        });
      } else if (data.account_status === "blocked") {
        EmailService.sendAccountBlockedEmail(userId, currentUser.email).catch((err) => {
          logger.error("[updateUser] Background blocked email failed:", err);
        });
      }
    }

    return { success: true };
  } catch (error: any) {
    logger.error("[updateUser] error:", error);
    return { success: false, error: error.message || "Failed to update user record." };
  }
}

/**
 * Suspend or Activate a user account.
 */
export async function updateUserStatus(userId: string, status: "active" | "suspended" | "blocked") {
  try {
    const admin = await verifyAdmin();
    if (!admin) return { success: false, error: "Unauthorized." };

    const client = createAdminClient();

    // 0. Query current account status to check transition for email
    let shouldSendApprovalEmail = false;
    const { data: currentUser } = await client
      .from("users")
      .select("account_status, email")
      .eq("id", userId)
      .maybeSingle();

    if (currentUser) {
      const prevStatus = currentUser.account_status;
      if (
        status === "active" &&
        (prevStatus !== "active" && prevStatus !== "approved")
      ) {
        shouldSendApprovalEmail = true;
      }
    }

    const { error } = await client
      .from("users")
      .update({ account_status: status, updated_at: new Date().toISOString() })
      .eq("id", userId);

    if (error) throw error;

    // 1. Dispatch email asynchronously (after DB transaction success)
    if (currentUser?.email) {
      if (shouldSendApprovalEmail) {
        EmailService.sendAccountApprovalEmail(userId, currentUser.email).catch((err) => {
          logger.error("[updateUserStatus] Background approval email failed:", err);
        });
      } else if (status === "suspended") {
        EmailService.sendAccountSuspensionEmail(userId, currentUser.email, "Administrative status suspension").catch((err) => {
          logger.error("[updateUserStatus] Background suspension email failed:", err);
        });
      } else if (status === "blocked") {
        EmailService.sendAccountBlockedEmail(userId, currentUser.email).catch((err) => {
          logger.error("[updateUserStatus] Background blocked email failed:", err);
        });
      }
    }

    return { success: true };
  } catch (error: any) {
    logger.error("[updateUserStatus] error:", error);
    return { success: false, error: error.message || "Failed to update user status." };
  }
}


/**
 * Delete a user from auth (cascades to public tables).
 */
export async function deleteUser(userId: string) {
  try {
    const admin = await verifyAdmin();
    if (!admin) return { success: false, error: "Unauthorized: Admin privileges required." };

    const client = createAdminClient();

    const { error } = await client.auth.admin.deleteUser(userId);

    if (error) throw error;

    return { success: true };
  } catch (error: any) {
    logger.error("[deleteUser] error:", error);
    return { success: false, error: error.message || "Failed to delete user." };
  }
}

/**
 * Placeholder actions for Bulk Queue
 */
export async function getBulkQueueStats() {
  try {
    const admin = await verifyAdmin();
    if (!admin) return { success: false, error: "Unauthorized" };

    return {
      success: true,
      pendingCount: 3,
      jobs: [
        { id: "1", name: "Import school_student_list.csv", status: "processing", progress: 65, total: 150, processed: 98, created_at: new Date(Date.now() - 5 * 60 * 1000).toISOString() },
        { id: "2", name: "Expert batch onboarding", status: "pending", progress: 0, total: 20, processed: 0, created_at: new Date(Date.now() - 15 * 60 * 1000).toISOString() },
        { id: "3", name: "Aspirant status reactivation sync", status: "pending", progress: 0, total: 85, processed: 0, created_at: new Date(Date.now() - 35 * 60 * 1000).toISOString() }
      ]
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
