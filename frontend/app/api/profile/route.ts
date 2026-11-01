import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * GET /api/profile
 * Returns authenticated user's profile, role, database user info, and auth identity method.
 */
export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          },
        },
      }
    );

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 }
      );
    }

    // Fetch user table data
    const { data: dbUser } = await supabase
      .from("users")
      .select("id, email, phone, account_status, last_login_at, created_at")
      .eq("id", user.id)
      .maybeSingle();

    // Fetch user profile data
    const { data: dbProfile } = await supabase
      .from("user_profiles")
      .select("first_name, last_name, display_name, avatar_url, bio, onboarding_completed, date_of_birth, gender, address, city, state, postal_code, created_at, updated_at")
      .eq("user_id", user.id)
      .maybeSingle();

    // Fetch primary role
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code, name)")
      .eq("user_id", user.id);

    let roleCode = "admin";
    let roleName = "Administrator";
    if (rolesData && rolesData.length > 0) {
      const firstRole = Array.isArray(rolesData[0].roles)
        ? rolesData[0].roles[0]
        : (rolesData[0].roles as { code: string; name: string } | null);
      if (firstRole) {
        roleCode = firstRole.code;
        roleName = firstRole.name;
      }
    }

    // Fetch role-specific details
    let student_profile = null;
    let aspirant_profile = null;
    let expert_profile = null;

    if (roleCode.toLowerCase() === "student") {
      const { data } = await supabase
        .from("student_profiles")
        .select(`
          school_name,
          school_id,
          roll_number,
          target_academic_year,
          class_id,
          board_id,
          classes(name, code),
          boards(name, code),
          schools(id, name, udise_code, address)
        `)
        .eq("user_id", user.id)
        .maybeSingle();
      student_profile = data;
    } else if (roleCode.toLowerCase() === "aspirant") {
      const { data } = await supabase
        .from("aspirant_profiles")
        .select(`
          target_year,
          preparation_level,
          target_exam_id,
          exams(name, code)
        `)
        .eq("user_id", user.id)
        .maybeSingle();
      aspirant_profile = data;
    } else if (roleCode.toLowerCase() === "expert") {
      const { data } = await supabase
        .from("expert_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      expert_profile = data;
    }

    // Determine Auth Provider
    let authProvider = "email";
    let providerLabel = "Email OTP / Magic Link";
    if (user.identities && user.identities.length > 0) {
      const googleIdentity = user.identities.find((i) => i.provider === "google");
      if (googleIdentity) {
        authProvider = "google";
        providerLabel = "Google Authentication";
      } else if (user.app_metadata?.provider === "google") {
        authProvider = "google";
        providerLabel = "Google Authentication";
      }
    } else if (user.app_metadata?.provider === "google") {
      roleCode = "google";
      providerLabel = "Google Authentication";
    }

    const result = {
      id: user.id,
      email: user.email || dbUser?.email || "",
      phone: dbUser?.phone || user.phone || null,
      full_name:
        dbProfile?.display_name ||
        (dbProfile?.first_name || dbProfile?.last_name
          ? `${dbProfile.first_name || ""} ${dbProfile.last_name || ""}`.trim()
          : user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "Admin"),
      first_name: dbProfile?.first_name || "",
      last_name: dbProfile?.last_name || "",
      display_name: dbProfile?.display_name || "",
      avatar_url: dbProfile?.avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture || null,
      bio: dbProfile?.bio || null,
      role: roleCode.toUpperCase(),
      role_name: roleName,
      account_status: (dbUser?.account_status || "ACTIVE").toUpperCase(),
      member_since: dbUser?.created_at || user.created_at || new Date().toISOString(),
      last_login_at: dbUser?.last_login_at || user.last_sign_in_at || new Date().toISOString(),
      auth_provider: authProvider,
      auth_provider_label: providerLabel,
      date_of_birth: dbProfile?.date_of_birth || null,
      gender: dbProfile?.gender || null,
      address: dbProfile?.address || null,
      city: dbProfile?.city || null,
      state: dbProfile?.state || null,
      postal_code: dbProfile?.postal_code || null,
      student_profile,
      aspirant_profile,
      expert_profile,
    };

    return NextResponse.json({ success: true, profile: result });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to fetch profile" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/profile
 * Updates authenticated user profile fields.
 */
export async function PUT(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          },
        },
      }
    );

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      display_name,
      first_name,
      last_name,
      phone,
      avatar_url,
      bio,
      gender,
      date_of_birth,
      address,
      city,
      state,
      postal_code,

      // student specific
      school_name,
      school_id,
      roll_number,
      target_academic_year,
      class_id,
      board_id,

      // aspirant specific
      target_year,
      preparation_level,
      target_exam_id,

      // expert specific
      designation,
      qualification,
      specialization,
      teaching_languages,
      experience_years,
      verification_document_url
    } = body;

    // 1. Update public.user_profiles
    const profileUpdates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof display_name === "string") profileUpdates.display_name = display_name.trim();
    if (typeof first_name === "string") profileUpdates.first_name = first_name.trim();
    if (typeof last_name === "string") profileUpdates.last_name = last_name.trim();
    if (typeof avatar_url === "string" || avatar_url === null) profileUpdates.avatar_url = avatar_url;
    if (typeof bio === "string" || bio === null) profileUpdates.bio = bio;
    if (typeof gender === "string" || gender === null) profileUpdates.gender = gender;
    if (typeof date_of_birth === "string" || date_of_birth === null) {
      profileUpdates.date_of_birth = date_of_birth || null;
    }
    if (typeof address === "object" || typeof address === "string" || address === null) {
      profileUpdates.address = address;
    }
    if (typeof city === "string" || city === null) profileUpdates.city = city;
    if (typeof state === "string" || state === null) profileUpdates.state = state;
    if (typeof postal_code === "string" || postal_code === null) profileUpdates.postal_code = postal_code;

    const { error: profileErr } = await supabase
      .from("user_profiles")
      .update(profileUpdates)
      .eq("user_id", user.id);

    if (profileErr) {
      return NextResponse.json(
        { error: `Profile update failed: ${profileErr.message}` },
        { status: 400 }
      );
    }

    // 2. Update phone in public.users if provided
    if (typeof phone === "string") {
      const cleanPhone = phone.trim() || null;
      await supabase
        .from("users")
        .update({ phone: cleanPhone, updated_at: new Date().toISOString() })
        .eq("id", user.id);
    }

    // 3. Fetch role to update role-specific profiles
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const roleCode = (rolesData as any)?.roles?.code || "student";

    if (roleCode.toLowerCase() === "student") {
      const studentUpdates: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (typeof school_name === "string") studentUpdates.school_name = school_name.trim();
      if (school_id !== undefined) studentUpdates.school_id = school_id || null;
      if (typeof roll_number === "string" || roll_number === null) studentUpdates.roll_number = roll_number;
      if (typeof target_academic_year === "string") studentUpdates.target_academic_year = target_academic_year;
      if (class_id !== undefined) studentUpdates.class_id = class_id || null;
      if (board_id !== undefined) studentUpdates.board_id = board_id || null;

      const { error: studentErr } = await supabase
        .from("student_profiles")
        .upsert({ user_id: user.id, ...studentUpdates }, { onConflict: "user_id" });

      if (studentErr) {
        return NextResponse.json(
          { error: `Student profile update failed: ${studentErr.message}` },
          { status: 400 }
        );
      }
    } else if (roleCode.toLowerCase() === "aspirant") {
      const aspirantUpdates: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (target_year !== undefined) aspirantUpdates.target_year = target_year ? Number(target_year) : null;
      if (typeof preparation_level === "string") aspirantUpdates.preparation_level = preparation_level;
      if (target_exam_id !== undefined) aspirantUpdates.target_exam_id = target_exam_id || null;

      const { error: aspirantErr } = await supabase
        .from("aspirant_profiles")
        .upsert({ user_id: user.id, ...aspirantUpdates }, { onConflict: "user_id" });

      if (aspirantErr) {
        return NextResponse.json(
          { error: `Aspirant profile update failed: ${aspirantErr.message}` },
          { status: 400 }
        );
      }
    } else if (roleCode.toLowerCase() === "expert") {
      const expertUpdates: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (typeof designation === "string") expertUpdates.designation = designation.trim();
      if (typeof qualification === "string") expertUpdates.qualification = qualification.trim();
      if (typeof specialization === "string") expertUpdates.specialization = specialization.trim();
      if (Array.isArray(teaching_languages)) expertUpdates.teaching_languages = teaching_languages;
      if (experience_years !== undefined) expertUpdates.experience_years = experience_years ? Number(experience_years) : null;
      if (typeof verification_document_url === "string" || verification_document_url === null) {
        expertUpdates.verification_document_url = verification_document_url;
      }

      const { error: expertErr } = await supabase
        .from("expert_profiles")
        .upsert({ user_id: user.id, ...expertUpdates }, { onConflict: "user_id" });

      if (expertErr) {
        return NextResponse.json(
          { error: `Expert profile update failed: ${expertErr.message}` },
          { status: 400 }
        );
      }
    }

    // 4. Optionally sync metadata to auth.users if avatar or display_name updated
    if (display_name || avatar_url) {
      await supabase.auth.updateUser({
        data: {
          ...(display_name ? { display_name, full_name: display_name } : {}),
          ...(avatar_url ? { avatar_url } : {}),
        },
      });
    }

    return NextResponse.json({
      success: true,
      message: "Profile updated successfully",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update profile" },
      { status: 500 }
    );
  }
}
