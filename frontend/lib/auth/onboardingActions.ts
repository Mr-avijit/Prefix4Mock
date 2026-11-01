"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { EmailService } from "@/lib/services/email.service";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface StudentOnboardingData {
  schoolName: string;
  schoolId?: string | null;
  className: string;
  stream?: string;
  state?: string;
  district?: string;
  rollNumber?: string;
  targetAcademicYear?: string;
}


export interface AspirantOnboardingData {
  targetExams: string[];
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
}

// Allowed Student Classes: Strictly 5 through 12
const VALID_STUDENT_CLASSES = new Set([
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
]);

// ─── Helper: Verify Account Status ────────────────────────────────────────────

async function verifyApprovedAccount(userId: string): Promise<{
  approved: boolean;
  status: string;
  error?: string;
}> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminSupabase = createAdminClient() as any;
  const { data: userRow } = await adminSupabase
    .from("users")
    .select("account_status")
    .eq("id", userId)
    .maybeSingle();

  const status = userRow?.account_status || "pending";
  if (status !== "approved" && status !== "active") {
    return {
      approved: false,
      status,
      error: "Account approval required before completing onboarding.",
    };
  }
  return { approved: true, status };
}

// ─── Get Current Onboarding State ──────────────────────────────────────────────

export async function getOnboardingState(): Promise<{
  success: boolean;
  state?: OnboardingState;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return { success: false, error: "Authentication required." };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adminSupabase = createAdminClient() as any;

    // Fetch user account_status
    const { data: userRow } = await adminSupabase
      .from("users")
      .select("account_status")
      .eq("id", user.id)
      .maybeSingle();

    const accountStatus = userRow?.account_status || "pending";

    // Fetch user profile
    const { data: profile } = await adminSupabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    // Fetch user primary role
    const { data: userRoleRow } = await adminSupabase
      .from("user_roles")
      .select("roles(code, name)")
      .eq("user_id", user.id)
      .maybeSingle();

    const roleCode = userRoleRow?.roles?.code || "student";

    // Fetch role-specific profile
    let roleProfile: Record<string, unknown> | null = null;
    if (roleCode === "student") {
      const { data } = await adminSupabase
        .from("student_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      roleProfile = data;
    } else if (roleCode === "aspirant") {
      const { data } = await adminSupabase
        .from("aspirant_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      roleProfile = data;
    } else if (roleCode === "expert") {
      const { data } = await adminSupabase
        .from("expert_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      roleProfile = data;
    }

    const onboardingCompleted =
      user.user_metadata?.onboarding_completed === true ||
      profile?.onboarding_completed === true;

    const onboardingStep =
      user.user_metadata?.onboarding_step ||
      profile?.onboarding_step ||
      "academic_info";

    return {
      success: true,
      state: {
        userId: user.id,
        email: user.email || null,
        role: roleCode as OnboardingState["role"],
        accountStatus,
        displayName: profile?.display_name || user.user_metadata?.full_name || "User",
        avatarUrl: profile?.avatar_url || user.user_metadata?.avatar_url || null,
        gender: profile?.gender || null,
        onboardingCompleted,
        onboardingStep,
        profile: profile || null,
        roleProfile: roleProfile || null,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return { success: false, error: message };
  }
}

// ─── Save Student Onboarding ──────────────────────────────────────────────────

export async function saveStudentOnboardingData(
  data: StudentOnboardingData
): Promise<ActionResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return { success: false, error: "Session expired. Please sign in again." };
    }

    // 1. Mandatory Account Status Check
    const authCheck = await verifyApprovedAccount(user.id);
    if (!authCheck.approved) {
      return { success: false, error: authCheck.error };
    }

    // 2. Mandatory Server-Side Class Validation (Classes 5 to 12 only)
    const normalizedClass = data.className ? data.className.trim() : "";
    if (!VALID_STUDENT_CLASSES.has(normalizedClass)) {
      return {
        success: false,
        error: "Invalid class selection. Student class must be between Class 5 and Class 12.",
      };
    }

    if (!data.schoolName || !data.schoolName.trim()) {
      return { success: false, error: "School or institution name is required." };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adminSupabase = createAdminClient() as any;

    // 3. Update user_profiles with location/city/state
    await adminSupabase
      .from("user_profiles")
      .upsert(
        {
          user_id: user.id,
          state: data.state || null,
          city: data.district || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    // 4. Upsert student_profiles
    const { error: studentErr } = await adminSupabase
      .from("student_profiles")
      .upsert(
        {
          user_id: user.id,
          school_name: data.schoolName.trim(),
          school_id: data.schoolId || null,
          roll_number: data.rollNumber || null,
          target_academic_year: data.targetAcademicYear || new Date().getFullYear().toString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (studentErr) {
      console.error("[saveStudentOnboardingData]", studentErr.message);
      return { success: false, error: studentErr.message };
    }

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save student profile";
    return { success: false, error: message };
  }
}

// ─── Save Aspirant Onboarding ─────────────────────────────────────────────────

export async function saveAspirantOnboardingData(
  data: AspirantOnboardingData
): Promise<ActionResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return { success: false, error: "Session expired. Please sign in again." };
    }

    // 1. Mandatory Account Status Check
    const authCheck = await verifyApprovedAccount(user.id);
    if (!authCheck.approved) {
      return { success: false, error: authCheck.error };
    }

    if (!data.targetExams || data.targetExams.length === 0) {
      return { success: false, error: "Please select at least one target exam." };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adminSupabase = createAdminClient() as any;

    // 2. Update user_profiles
    await adminSupabase
      .from("user_profiles")
      .upsert(
        {
          user_id: user.id,
          state: data.state || null,
          city: data.city || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    // 3. Upsert aspirant_profiles
    const { error: aspirantErr } = await adminSupabase
      .from("aspirant_profiles")
      .upsert(
        {
          user_id: user.id,
          target_year: data.targetYear,
          preparation_level: data.preparationLevel || "intermediate",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (aspirantErr) {
      console.error("[saveAspirantOnboardingData]", aspirantErr.message);
      return { success: false, error: aspirantErr.message };
    }

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save aspirant profile";
    return { success: false, error: message };
  }
}

// ─── Save Expert Onboarding ───────────────────────────────────────────────────

export async function saveExpertOnboardingData(
  data: ExpertOnboardingData
): Promise<ActionResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return { success: false, error: "Session expired. Please sign in again." };
    }

    // 1. Mandatory Account Status Check
    const authCheck = await verifyApprovedAccount(user.id);
    if (!authCheck.approved) {
      return { success: false, error: authCheck.error };
    }

    if (!data.designation || !data.qualification || !data.specialization) {
      return { success: false, error: "Designation, qualification, and specialization are required." };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adminSupabase = createAdminClient() as any;

    // 2. Update user_profiles bio
    if (data.bio) {
      await adminSupabase
        .from("user_profiles")
        .upsert(
          {
            user_id: user.id,
            bio: data.bio,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        );
    }

    // 3. Upsert expert_profiles
    const { error: expertErr } = await adminSupabase
      .from("expert_profiles")
      .upsert(
        {
          user_id: user.id,
          designation: data.designation.trim(),
          qualification: data.qualification.trim(),
          specialization: data.specialization.trim(),
          teaching_languages: data.teachingLanguages,
          experience_years: data.experienceYears,
          bio: data.bio || null,
          verification_document_url: data.verificationDocumentUrl || null,
          verification_status: "pending",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (expertErr) {
      console.error("[saveExpertOnboardingData]", expertErr.message);
      return { success: false, error: expertErr.message };
    }

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save expert profile";
    return { success: false, error: message };
  }
}

// ─── Mark Onboarding Complete ──────────────────────────────────────────────────

export async function completeOnboarding(): Promise<ActionResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return { success: false, error: "Session expired." };
    }

    // 1. Mandatory Account Status Check
    const authCheck = await verifyApprovedAccount(user.id);
    if (!authCheck.approved) {
      return { success: false, error: authCheck.error };
    }

    // Update user auth metadata
    await supabase.auth.updateUser({
      data: {
        onboarding_completed: true,
        onboarding_step: "completed",
      },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adminSupabase = createAdminClient() as any;

    try {
      await adminSupabase
        .from("user_profiles")
        .update({
          onboarding_completed: true,
          onboarding_step: "completed",
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id);
    } catch {
      // Graceful update fallback if DB column migration is pending
    }

    // Trigger onboarding completion email for students with verification details
    try {
      const { data: roleRow } = await adminSupabase
        .from("user_roles")
        .select("roles(code)")
        .eq("user_id", user.id)
        .maybeSingle();

      const joinedRole = Array.isArray(roleRow?.roles) ? roleRow.roles[0] : roleRow?.roles;
      const roleCode = joinedRole && typeof joinedRole === "object" && "code" in joinedRole
        ? (joinedRole as { code: string }).code
        : null;

      if (roleCode === "student") {
        const { data: studentProfile } = await adminSupabase
          .from("student_profiles")
          .select("school_name")
          .eq("user_id", user.id)
          .maybeSingle();

        const schoolName = studentProfile?.school_name || "your school";
        EmailService.sendOnboardingCompleteEmail(user.id, user.email || "", "student", schoolName).catch((err) => {
          console.error("[completeOnboarding] Background onboarding completion email failed:", err);
        });
      } else if (roleCode === "aspirant" || roleCode === "expert") {
        EmailService.sendOnboardingCompleteEmail(user.id, user.email || "", roleCode, null).catch((err) => {
          console.error("[completeOnboarding] Background onboarding completion email failed:", err);
        });
      }
    } catch (err: any) {
      console.error("[completeOnboarding] Onboarding completion email trigger failed:", err.message || err);
    }

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to complete onboarding";
    return { success: false, error: message };
  }
}

// ─── Search Schools Action (Authenticated, ordered by location proximity) ───────────────────

export async function searchSchoolsAction(searchTerm: string): Promise<{
  success: boolean;
  schools?: any[];
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return { success: false, error: "Authentication required." };
    }

    const adminSupabase = createAdminClient();

    // 1. Fetch user's profile address details
    const { data: profile } = await adminSupabase
      .from("user_profiles")
      .select("address, city, state, postal_code")
      .eq("user_id", user.id)
      .maybeSingle();

    const userPincode = profile?.postal_code || profile?.address?.pincode || null;
    const userDistrict = profile?.city || profile?.address?.district || null;
    const userLocality = profile?.address?.locality || null;
    const userState = profile?.state || profile?.address?.state || null;

    // 2. Query schools
    let query = adminSupabase
      .from("schools")
      .select("*")
      .eq("status", "active");

    const cleanSearch = searchTerm.trim();
    if (cleanSearch.length >= 2) {
      const term = `%${cleanSearch}%`;
      query = query.or(`name.ilike.${term},udise_code.ilike.${term},block.ilike.${term},pin_code.ilike.${term}`);
    } else {
      // Suggest based on user's location
      if (userPincode) {
        query = query.or(`pin_code.eq.${userPincode},district.ilike.%${userDistrict || ''}%,state.ilike.%${userState || ''}%`);
      } else if (userDistrict) {
        query = query.or(`district.ilike.%${userDistrict}%,state.ilike.%${userState || ''}%`);
      } else if (userState) {
        query = query.eq("state", userState);
      }
    }

    const { data: schools, error: queryError } = await query.limit(100);

    if (queryError) {
      throw queryError;
    }

    // 3. Score and prioritize schools
    const scored = (schools || []).map((school: any) => {
      let score = 0;
      if (userPincode && school.pin_code && school.pin_code.trim() === userPincode.trim()) {
        score += 10000;
      }
      if (userDistrict && school.district && school.district.trim().toLowerCase() === userDistrict.trim().toLowerCase()) {
        score += 1000;
      }
      if (userLocality && (
        (school.block && school.block.trim().toLowerCase().includes(userLocality.trim().toLowerCase())) ||
        (school.address && JSON.stringify(school.address).toLowerCase().includes(userLocality.trim().toLowerCase()))
      )) {
        score += 100;
      }
      if (userState && school.state && school.state.trim().toLowerCase() === userState.trim().toLowerCase()) {
        score += 10;
      }
      return {
        id: school.id,
        name: school.name,
        district: school.district || undefined,
        block: school.block || undefined,
        pincode: school.pin_code || undefined,
        state: school.state || undefined,
        score
      };
    });

    // Sort by score DESC, then name ASC
    scored.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.name.localeCompare(b.name);
    });

    return { success: true, schools: scored };
  } catch (err: any) {
    console.error("[searchSchoolsAction] Error:", err.message || err);
    return { success: false, error: err.message || "Failed to search schools." };
  }
}

