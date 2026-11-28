import crypto from "crypto";
import { getDbPool, query } from "../config/db";
import { SessionService } from "./session.service";
import { EmailService } from "./email.service";
import { AgeClassificationService } from "./age-classification.service";
import { GuardianVerificationService } from "./guardian-verification.service";
import { logger } from "../utils/logger";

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
  page?: number;
  limit?: number;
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
  guardian_workflow?: any;
  guardianWorkflow?: any;
  profile: {
    first_name: string;
    last_name: string;
    display_name: string;
    avatar_url: string | null;
    gender: string | null;
    date_of_birth: string | null;
    age_metadata?: any;
    ageMetadata?: any;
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

export class AdminUsersService {
  private static filterOptionsCache: {
    data: {
      boards: Array<{ id: string; name: string; code: string }>;
      classes: Array<{ id: string; name: string; code: string }>;
      exams: Array<{ id: string; name: string; code: string }>;
    };
    cachedAt: number;
  } | null = null;
  private static FILTER_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  private static userStatsCache: {
    data: {
      student: number;
      aspirant: number;
      expert: number;
      admin: number;
      total: number;
    };
    cachedAt: number;
  } | null = null;
  private static STATS_CACHE_TTL_MS = 15 * 1000; // 15 seconds

  /**
   * Fetch paginated users filtered by role, search term, and role-specific taxonomy criteria.
   * Uses direct PostgreSQL join via pg.Pool without Supabase client or GoTrue.
   */
  static async getUsersList(params: UserListParams): Promise<{
    users: UserListItem[];
    totalCount: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const role = params.role || "student";
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 10));
    const offset = (page - 1) * limit;

    const values: any[] = [];
    let paramIndex = 1;

    // Role filter is parameter $1
    values.push(role);
    const roleParam = `$${paramIndex++}`;

    const whereClauses: string[] = [
      `COALESCE(urr.role_code, 'student') = ${roleParam}`,
      `u.account_status != 'deleted'`,
    ];

    // Search filter across name, email, phone
    if (params.search && params.search.trim() !== "") {
      const term = `%${params.search.trim()}%`;
      values.push(term);
      const searchParam = `$${paramIndex++}`;
      whereClauses.push(`(
        u.email ILIKE ${searchParam} OR
        u.phone ILIKE ${searchParam} OR
        up.first_name ILIKE ${searchParam} OR
        up.last_name ILIKE ${searchParam} OR
        up.display_name ILIKE ${searchParam}
      )`);
    }

    // Account status filter
    if (params.filters?.account_status && params.filters.account_status.trim() !== "") {
      values.push(params.filters.account_status.trim());
      whereClauses.push(`u.account_status = $${paramIndex++}`);
    }

    // Profile Gender filter
    if (params.filters?.gender && params.filters.gender.trim() !== "") {
      values.push(params.filters.gender.trim());
      whereClauses.push(`up.gender = $${paramIndex++}`);
    }

    // Role-specific filters
    if (role === "student") {
      if (params.filters?.board_id && params.filters.board_id.trim() !== "") {
        values.push(params.filters.board_id.trim());
        whereClauses.push(`sp.board_id = $${paramIndex++}`);
      }
      if (params.filters?.class_id && params.filters.class_id.trim() !== "") {
        values.push(params.filters.class_id.trim());
        whereClauses.push(`sp.class_id = $${paramIndex++}`);
      }
    } else if (role === "aspirant") {
      if (params.filters?.target_exam_id && params.filters.target_exam_id.trim() !== "") {
        values.push(params.filters.target_exam_id.trim());
        whereClauses.push(`ap.target_exam_id = $${paramIndex++}`);
      }
      if (params.filters?.preparation_level && params.filters.preparation_level.trim() !== "") {
        values.push(params.filters.preparation_level.trim());
        whereClauses.push(`ap.preparation_level = $${paramIndex++}`);
      }
    } else if (role === "expert") {
      if (params.filters?.verification_status && params.filters.verification_status.trim() !== "") {
        values.push(params.filters.verification_status.trim());
        whereClauses.push(`ep.verification_status = $${paramIndex++}`);
      }
    }

    // Allowlisted sorting
    let sortColumn = "u.created_at";
    if (params.sort === "email") sortColumn = "u.email";
    else if (params.sort === "name") sortColumn = "COALESCE(up.display_name, up.first_name, u.email)";
    else if (params.sort === "status") sortColumn = "u.account_status";

    const sortOrder = params.order?.toLowerCase() === "asc" ? "ASC" : "DESC";

    // Optimized Role-Specific Joins and Projections (prevents unneeded table scanning)
    let roleJoins = "";
    let roleSelects = "";

    if (role === "student") {
      roleJoins = `
        LEFT JOIN public.student_profiles sp ON sp.user_id = u.id
        LEFT JOIN public.boards b ON sp.board_id = b.id
        LEFT JOIN public.classes c ON sp.class_id = c.id
      `;
      roleSelects = `
        sp.school_name,
        sp.roll_number,
        sp.target_academic_year,
        sp.board_id,
        sp.class_id,
        b.name AS board_name,
        c.name AS class_name,
        NULL::uuid AS target_exam_id,
        NULL::int AS target_year,
        NULL::varchar AS preparation_level,
        NULL::varchar AS exam_name,
        NULL::varchar AS designation,
        NULL::varchar AS qualification,
        NULL::varchar AS specialization,
        NULL::jsonb AS teaching_languages,
        NULL::int AS experience_years,
        NULL::varchar AS verification_status,
        NULL::varchar AS verification_document_url
      `;
    } else if (role === "aspirant") {
      roleJoins = `
        LEFT JOIN public.aspirant_profiles ap ON ap.user_id = u.id
        LEFT JOIN public.exams e ON ap.target_exam_id = e.id
      `;
      roleSelects = `
        NULL::varchar AS school_name,
        NULL::varchar AS roll_number,
        NULL::varchar AS target_academic_year,
        NULL::uuid AS board_id,
        NULL::uuid AS class_id,
        NULL::varchar AS board_name,
        NULL::varchar AS class_name,
        ap.target_exam_id,
        ap.target_year,
        ap.preparation_level,
        e.name AS exam_name,
        NULL::varchar AS designation,
        NULL::varchar AS qualification,
        NULL::varchar AS specialization,
        NULL::jsonb AS teaching_languages,
        NULL::int AS experience_years,
        NULL::varchar AS verification_status,
        NULL::varchar AS verification_document_url
      `;
    } else {
      // expert
      roleJoins = `
        LEFT JOIN public.expert_profiles ep ON ep.user_id = u.id
      `;
      roleSelects = `
        NULL::varchar AS school_name,
        NULL::varchar AS roll_number,
        NULL::varchar AS target_academic_year,
        NULL::uuid AS board_id,
        NULL::uuid AS class_id,
        NULL::varchar AS board_name,
        NULL::varchar AS class_name,
        NULL::uuid AS target_exam_id,
        NULL::int AS target_year,
        NULL::varchar AS preparation_level,
        NULL::varchar AS exam_name,
        ep.designation,
        ep.qualification,
        ep.specialization,
        ep.teaching_languages,
        ep.experience_years,
        ep.verification_status,
        ep.verification_document_url
      `;
    }

    // Count query executed concurrently without ORDER BY or window function materialization
    const countValues = [...values];
    const countSql = `
      WITH user_roles_ranked AS (
        SELECT DISTINCT ON (ur.user_id) ur.user_id, r.code AS role_code
        FROM public.user_roles ur
        JOIN public.roles r ON ur.role_id = r.id
        ORDER BY ur.user_id, ur.is_primary DESC, ur.created_at ASC
      )
      SELECT COUNT(*)::int AS full_count
      FROM public.users u
      LEFT JOIN user_roles_ranked urr ON urr.user_id = u.id
      LEFT JOIN public.user_profiles up ON up.user_id = u.id
      ${roleJoins}
      WHERE ${whereClauses.join(" AND ")};
    `;

    values.push(limit);
    const limitParam = `$${paramIndex++}`;
    values.push(offset);
    const offsetParam = `$${paramIndex++}`;

    const dataSql = `
      WITH user_roles_ranked AS (
        SELECT DISTINCT ON (ur.user_id) ur.user_id, r.code AS role_code
        FROM public.user_roles ur
        JOIN public.roles r ON ur.role_id = r.id
        ORDER BY ur.user_id, ur.is_primary DESC, ur.created_at ASC
      )
      SELECT 
        u.id,
        u.email,
        u.phone,
        u.account_status,
        u.created_at,
        COALESCE(urr.role_code, 'student') AS role,
        up.first_name,
        up.last_name,
        up.display_name,
        up.avatar_url,
        up.gender,
        up.city,
        up.state,
        up.bio,
        ${roleSelects}
      FROM public.users u
      LEFT JOIN user_roles_ranked urr ON urr.user_id = u.id
      LEFT JOIN public.user_profiles up ON up.user_id = u.id
      ${roleJoins}
      WHERE ${whereClauses.join(" AND ")}
      ORDER BY ${sortColumn} ${sortOrder}
      LIMIT ${limitParam} OFFSET ${offsetParam};
    `;

    const [dataRes, countRes] = await Promise.all([
      query(dataSql, values),
      query(countSql, countValues),
    ]);

    const rows = dataRes.rows;
    const totalCount = countRes.rows.length > 0 ? parseInt(countRes.rows[0].full_count, 10) : 0;
    const totalPages = Math.ceil(totalCount / limit);

    const users: UserListItem[] = rows.map((r) => ({
      id: r.id,
      email: r.email,
      phone: r.phone || null,
      account_status: r.account_status,
      created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
      profile: r.first_name || r.last_name || r.display_name || r.avatar_url ? {
        first_name: r.first_name || "",
        last_name: r.last_name || "",
        display_name: r.display_name || `${r.first_name || ""} ${r.last_name || ""}`.trim() || r.email.split("@")[0],
        avatar_url: r.avatar_url || null,
        gender: r.gender || null,
        city: r.city || null,
        state: r.state || null,
        bio: r.bio || null,
      } : null,
      student_profile: role === "student" && (r.school_name || r.board_id || r.class_id || r.roll_number) ? {
        school_name: r.school_name || null,
        roll_number: r.roll_number || null,
        target_academic_year: r.target_academic_year || null,
        board_id: r.board_id || null,
        class_id: r.class_id || null,
        board_name: r.board_name || null,
        class_name: r.class_name || null,
      } : null,
      aspirant_profile: role === "aspirant" && (r.target_exam_id || r.target_year || r.preparation_level) ? {
        target_exam_id: r.target_exam_id || null,
        target_year: r.target_year ? Number(r.target_year) : null,
        preparation_level: r.preparation_level || null,
        exam_name: r.exam_name || null,
      } : null,
      expert_profile: role === "expert" && (r.designation || r.qualification || r.verification_status) ? {
        designation: r.designation || null,
        qualification: r.qualification || null,
        specialization: r.specialization || null,
        teaching_languages: r.teaching_languages || [],
        experience_years: r.experience_years ? Number(r.experience_years) : null,
        verification_status: r.verification_status || "pending",
        verification_document_url: r.verification_document_url || null,
      } : null,
    }));

    return {
      users,
      totalCount,
      page,
      limit,
      totalPages,
    };
  }

  /**
   * Get active user counts for tab badges: Student, Aspirant, Expert.
   */
  static async getUserStats(): Promise<{
    student: number;
    aspirant: number;
    expert: number;
    admin: number;
    total: number;
  }> {
    if (this.userStatsCache && Date.now() - this.userStatsCache.cachedAt < this.STATS_CACHE_TTL_MS) {
      return { ...this.userStatsCache.data };
    }

    const sql = `
      WITH user_roles_ranked AS (
        SELECT DISTINCT ON (ur.user_id) ur.user_id, r.code AS role_code
        FROM public.user_roles ur
        JOIN public.roles r ON ur.role_id = r.id
        ORDER BY ur.user_id, ur.is_primary DESC, ur.created_at ASC
      )
      SELECT 
        COALESCE(urr.role_code, 'student') AS role_code,
        COUNT(*)::int AS count
      FROM public.users u
      LEFT JOIN user_roles_ranked urr ON urr.user_id = u.id
      WHERE u.account_status != 'deleted'
      GROUP BY COALESCE(urr.role_code, 'student');
    `;

    const { rows } = await query(sql);
    const counts: Record<string, number> = {
      student: 0,
      aspirant: 0,
      expert: 0,
      admin: 0,
    };

    let total = 0;
    for (const r of rows) {
      if (counts[r.role_code] !== undefined) {
        counts[r.role_code] = r.count;
      }
      total += r.count;
    }

    const result = {
      student: counts.student,
      aspirant: counts.aspirant,
      expert: counts.expert,
      admin: counts.admin,
      total,
    };
    this.userStatsCache = { data: result, cachedAt: Date.now() };
    return result;
  }

  /**
   * Get dynamic lookups for filters (boards, classes, exams).
   */
  static async getFilterOptions(): Promise<{
    boards: Array<{ id: string; name: string; code: string }>;
    classes: Array<{ id: string; name: string; code: string }>;
    exams: Array<{ id: string; name: string; code: string }>;
  }> {
    if (this.filterOptionsCache && Date.now() - this.filterOptionsCache.cachedAt < this.FILTER_CACHE_TTL_MS) {
      return this.filterOptionsCache.data;
    }

    const [boardsRes, classesRes, examsRes] = await Promise.all([
      query(`SELECT id, name, code FROM public.boards WHERE status = 'active' ORDER BY name ASC`),
      query(`SELECT id, name, code FROM public.classes WHERE status = 'active' ORDER BY sort_order ASC, name ASC`),
      query(`SELECT id, name, code FROM public.exams WHERE status = 'active' ORDER BY name ASC`),
    ]);

    const data = {
      boards: boardsRes.rows,
      classes: classesRes.rows,
      exams: examsRes.rows,
    };
    this.filterOptionsCache = { data, cachedAt: Date.now() };
    return data;
  }

  /**
   * Prevents an administrator from suspending, blocking, or deleting their own account,
   * or the last active administrator account in the platform.
   */
  private static async checkSelfAndLastAdminProtection(
    targetUserId: string,
    action: "suspend" | "block" | "delete",
    adminUserId?: string
  ): Promise<void> {
    // 1. Prevent self action
    if (adminUserId && adminUserId === targetUserId) {
      throw new Error(`Administrators cannot ${action} their own account.`);
    }

    // 2. Check if target user is an active admin
    const adminCheck = await query(
      `SELECT ur.id
       FROM public.user_roles ur
       JOIN public.roles r ON ur.role_id = r.id
       JOIN public.users u ON ur.user_id = u.id
       WHERE ur.user_id = $1 AND r.code = 'admin' AND u.account_status = 'active'`,
      [targetUserId]
    );

    if (adminCheck.rows.length > 0) {
      // Target is an active admin. Check total active admins.
      const totalAdminRes = await query(
        `SELECT COUNT(DISTINCT u.id) as active_admin_count
         FROM public.users u
         JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_primary = true
         JOIN public.roles r ON ur.role_id = r.id
         WHERE r.code = 'admin' AND u.account_status = 'active'`
      );
      const activeAdminCount = parseInt(totalAdminRes.rows[0]?.active_admin_count || "0", 10);
      if (activeAdminCount <= 1) {
        throw new Error(`Cannot ${action} the last active administrator account.`);
      }
    }
  }

  /**
   * Get a single user by ID with complete role, address, school, and taxonomy profile data.
   */
  static async getUserById(userId: string): Promise<AdminUserDetails | null> {
    const sql = `
      SELECT 
        u.id,
        u.email,
        u.phone,
        u.account_status,
        u.email_verified_at,
        u.phone_verified_at,
        u.last_login_at,
        u.onboarding_completed,
        u.onboarding_step,
        u.registration_method,
        u.created_at,
        u.updated_at,
        r.code AS primary_role,
        up.first_name,
        up.last_name,
        up.display_name,
        up.avatar_url,
        up.gender,
        up.date_of_birth,
        up.bio,
        up.country,
        up.state AS profile_state,
        up.city AS profile_city,
        up.postal_code AS profile_postal_code,
        up.address AS profile_address,
        -- Student Profile & School
        sp.school_name,
        sp.school_id,
        s.udise_code,
        s.district AS school_district,
        s.block AS school_block,
        sp.roll_number,
        sp.stream,
        sp.target_academic_year,
        sp.board_id,
        b.name AS board_name,
        b.code AS board_code,
        sp.class_id,
        c.name AS class_name,
        c.code AS class_code,
        -- Aspirant Profile & Exam
        ap.target_exam_id,
        e.name AS target_exam_name,
        e.code AS target_exam_code,
        ap.target_year,
        ap.preparation_level,
        ap.preparation_mode,
        -- Expert Profile
        ep.designation,
        ep.qualification,
        ep.specialization,
        ep.teaching_languages,
        ep.experience_years,
        ep.verification_status,
        ep.verification_document_url
      FROM public.users u
      LEFT JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_primary = true
      LEFT JOIN public.roles r ON ur.role_id = r.id
      LEFT JOIN public.user_profiles up ON up.user_id = u.id
      LEFT JOIN public.student_profiles sp ON sp.user_id = u.id
      LEFT JOIN public.schools s ON sp.school_id = s.id
      LEFT JOIN public.boards b ON sp.board_id = b.id
      LEFT JOIN public.classes c ON sp.class_id = c.id
      LEFT JOIN public.aspirant_profiles ap ON ap.user_id = u.id
      LEFT JOIN public.exams e ON ap.target_exam_id = e.id
      LEFT JOIN public.expert_profiles ep ON ep.user_id = u.id
      WHERE u.id = $1;
    `;

    const { rows } = await query(sql, [userId]);
    if (rows.length === 0) return null;

    const r = rows[0];

    // Fetch all roles assigned to this user
    const rolesRes = await query(
      `SELECT r.id, r.code, r.name, ur.is_primary
       FROM public.user_roles ur
       JOIN public.roles r ON ur.role_id = r.id
       WHERE ur.user_id = $1
       ORDER BY ur.is_primary DESC, ur.created_at ASC`,
      [userId]
    );

    // Parse address components safely from user_profiles.address JSONB or columns
    let state = r.profile_state || null;
    let district = null;
    let city = r.profile_city || null;
    let block = null;
    let postalCode = r.profile_postal_code || null;
    let addressLine = null;

    if (r.profile_address && typeof r.profile_address === "object") {
      state = r.profile_address.state || state;
      district = r.profile_address.district || null;
      city = r.profile_address.locality || r.profile_address.city || city;
      block = r.profile_address.block || null;
      postalCode = r.profile_address.pincode || r.profile_address.postal_code || postalCode;
      addressLine = r.profile_address.addressLine || r.profile_address.line1 || null;
    }

    const primaryRole = r.primary_role || rolesRes.rows[0]?.code || "student";

    return {
      id: r.id,
      email: r.email,
      phone: r.phone || null,
      account_status: r.account_status,
      email_verified: !!r.email_verified_at,
      email_verified_at: r.email_verified_at ? new Date(r.email_verified_at).toISOString() : null,
      phone_verified: !!r.phone_verified_at,
      phone_verified_at: r.phone_verified_at ? new Date(r.phone_verified_at).toISOString() : null,
      last_login_at: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
      onboarding_completed: !!r.onboarding_completed,
      onboarding_step: r.onboarding_step || "completed",
      registration_method: r.registration_method || "admin_created",
      created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
      updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
      roles: rolesRes.rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        is_primary: row.is_primary,
      })),
      primary_role: primaryRole,
      profile: {
        first_name: r.first_name || "",
        last_name: r.last_name || "",
        display_name: r.display_name || `${r.first_name || ""} ${r.last_name || ""}`.trim() || r.email.split("@")[0],
        avatar_url: r.avatar_url || null,
        gender: r.gender || null,
        date_of_birth: AgeClassificationService.formatCalendarDate(r.date_of_birth),
        age_metadata: {
          dobProvided: Boolean(r.date_of_birth),
          ageClassification: AgeClassificationService.calculateAge(r.date_of_birth).classification,
          age: AgeClassificationService.calculateAge(r.date_of_birth).age,
          isAdult: AgeClassificationService.calculateAge(r.date_of_birth).isAdult,
          isMinor: AgeClassificationService.calculateAge(r.date_of_birth).isMinor,
        },
        ageMetadata: {
          dobProvided: Boolean(r.date_of_birth),
          ageClassification: AgeClassificationService.calculateAge(r.date_of_birth).classification,
          age: AgeClassificationService.calculateAge(r.date_of_birth).age,
          isAdult: AgeClassificationService.calculateAge(r.date_of_birth).isAdult,
          isMinor: AgeClassificationService.calculateAge(r.date_of_birth).isMinor,
        },
        bio: r.bio || null,
        country: r.country || "India",
        state,
        district,
        city,
        block,
        postal_code: postalCode,
        address_line: addressLine,
        raw_address: r.profile_address || null,
      },
      student_profile: primaryRole === "student" || r.school_name || r.board_id || r.class_id ? {
        school_name: r.school_name || null,
        school_id: r.school_id || null,
        udise_code: r.udise_code || null,
        school_district: r.school_district || null,
        school_block: r.school_block || null,
        board_id: r.board_id || null,
        board_name: r.board_name || null,
        board_code: r.board_code || null,
        class_id: r.class_id || null,
        class_name: r.class_name || null,
        class_code: r.class_code || null,
        stream: r.stream || null,
        roll_number: r.roll_number || null,
        target_academic_year: r.target_academic_year || null,
      } : null,
      aspirant_profile: primaryRole === "aspirant" || r.target_exam_id || r.target_year ? {
        target_exam_id: r.target_exam_id || null,
        target_exam_name: r.target_exam_name || null,
        target_exam_code: r.target_exam_code || null,
        target_year: r.target_year ? Number(r.target_year) : null,
        preparation_level: r.preparation_level || null,
        preparation_mode: r.preparation_mode || null,
      } : null,
      expert_profile: primaryRole === "expert" || r.designation || r.qualification ? {
        designation: r.designation || null,
        qualification: r.qualification || null,
        specialization: r.specialization || null,
        teaching_languages: Array.isArray(r.teaching_languages)
          ? r.teaching_languages
          : typeof r.teaching_languages === "string"
            ? [r.teaching_languages]
            : [],
        experience_years: r.experience_years ? Number(r.experience_years) : null,
        verification_status: r.verification_status || "pending",
        verification_document_url: r.verification_document_url || null,
      } : null,
      guardian_workflow: await GuardianVerificationService.getWorkflowStatus(userId, r.date_of_birth),
      guardianWorkflow: await GuardianVerificationService.getWorkflowStatus(userId, r.date_of_birth),
    };
  }

  /**
   * Passwordless transactional user creation across users, user_profiles, user_roles, and role profiles.
   */
  static async createUser(data: any, adminUserId?: string): Promise<{ userId: string }> {
    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const normalizedEmail = data.email.trim().toLowerCase();

      // Check if email already exists
      const existing = await client.query("SELECT id FROM public.users WHERE LOWER(email) = $1", [normalizedEmail]);
      if (existing.rows.length > 0) {
        throw new Error("A user with this email address already exists.");
      }

      // Check phone uniqueness if phone is provided
      if (data.phone && data.phone.trim()) {
        const phoneExisting = await client.query("SELECT id FROM public.users WHERE phone = $1", [data.phone.trim()]);
        if (phoneExisting.rows.length > 0) {
          throw new Error("A user with this phone number already exists.");
        }
      }

      // Resolve role ID
      const roleCode = data.role || "student";
      const roleRes = await client.query("SELECT id FROM public.roles WHERE code = $1", [roleCode]);
      if (roleRes.rows.length === 0) {
        throw new Error(`Invalid role '${roleCode}'. Role does not exist in database.`);
      }
      const roleId = roleRes.rows[0].id;

      // 1. Insert into public.users (100% passwordless - password_hash column dropped)
      const userRes = await client.query(
        `INSERT INTO public.users (
          id, email, phone, account_status, 
          email_verified_at, onboarding_completed, onboarding_step, 
          registration_method, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), $1, $2, 'active', 
          NOW(), true, 'completed', 
          'admin_created', NOW(), NOW()
        ) RETURNING id`,
        [normalizedEmail, data.phone?.trim() || null]
      );
      const userId = userRes.rows[0].id;

      // 2. Insert into public.user_profiles with address JSONB
      const displayName = data.display_name?.trim() || `${data.first_name || ""} ${data.last_name || ""}`.trim() || normalizedEmail.split("@")[0];
      const addressJson = data.address || {
        state: data.state || null,
        district: data.district || null,
        locality: data.city || null,
        block: data.block || null,
        pincode: data.postal_code || null,
        addressLine: data.address_line || null,
      };

      // Validate Date of Birth if provided (Phase 5)
      let validatedDob: string | null = null;
      if (data.date_of_birth !== undefined && data.date_of_birth !== null && data.date_of_birth !== "") {
        const val = AgeClassificationService.validateDateOfBirth(data.date_of_birth);
        if (!val.isValid) {
          throw new Error(val.error || "Invalid date of birth");
        }
        validatedDob = val.formattedDate;
      }

      await client.query(
        `INSERT INTO public.user_profiles (
          id, user_id, first_name, last_name, display_name, gender, 
          date_of_birth, country, state, city, postal_code, address,
          onboarding_completed, onboarding_step, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, $4, $5, 
          $6, $7, $8, $9, $10, $11,
          true, 'completed', NOW(), NOW()
        )`,
        [
          userId,
          data.first_name?.trim() || "",
          data.last_name?.trim() || "",
          displayName,
          data.gender || null,
          validatedDob,
          data.country || "India",
          data.state || null,
          data.city || null,
          data.postal_code || null,
          JSON.stringify(addressJson),
        ]
      );

      // 3. Assign role with is_primary = true
      await client.query(
        `INSERT INTO public.user_roles (id, user_id, role_id, is_primary, created_at)
         VALUES (gen_random_uuid(), $1, $2, true, NOW())`,
        [userId, roleId]
      );

      // 4. Role-specific profile insert
      if (roleCode === "student") {
        await client.query(
          `INSERT INTO public.student_profiles (
            id, user_id, school_name, school_id, board_id, class_id, roll_number, stream, target_academic_year, created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW()
          )`,
          [
            userId,
            data.school_name || null,
            data.school_id || null,
            data.board_id || null,
            data.class_id || null,
            data.roll_number || null,
            data.stream || null,
            data.target_academic_year || new Date().getFullYear().toString(),
          ]
        );
      } else if (roleCode === "aspirant") {
        await client.query(
          `INSERT INTO public.aspirant_profiles (
            id, user_id, target_exam_id, target_year, preparation_level, preparation_mode, created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, NOW(), NOW()
          )`,
          [
            userId,
            data.target_exam_id || null,
            data.target_year ? Number(data.target_year) : new Date().getFullYear(),
            data.preparation_level || "intermediate",
            data.preparation_mode || null,
          ]
        );
      } else if (roleCode === "expert") {
        await client.query(
          `INSERT INTO public.expert_profiles (
            id, user_id, designation, qualification, specialization, 
            teaching_languages, experience_years, verification_status, created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, NOW(), NOW()
          )`,
          [
            userId,
            data.designation || null,
            data.qualification || null,
            data.specialization || null,
            JSON.stringify(data.teaching_languages || []),
            data.experience_years ? Number(data.experience_years) : 0,
            data.verification_status || "pending",
          ]
        );
      }

      // 5. Audit log
      if (adminUserId) {
        await client.query(
          `INSERT INTO public.audit_logs (
            actor_user_id, actor_role, action, resource_type, resource_id, after_data, created_at
          ) VALUES ($1, 'admin', 'CREATE_USER', 'user', $2, $3, NOW())`,
          [adminUserId, userId, JSON.stringify({ email: normalizedEmail, role: roleCode, ...data })]
        );
      }

      await client.query("COMMIT");
      this.userStatsCache = null;
      return { userId };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Transactional user update across users, user_profiles, address, and role profiles.
   */
  static async updateUser(userId: string, data: any, adminUserId?: string): Promise<void> {
    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Get current user details for status comparison and audit trail
      const currentRes = await client.query(
        `SELECT u.email, u.phone, u.account_status, up.first_name, up.last_name, up.display_name, up.address
         FROM public.users u
         LEFT JOIN public.user_profiles up ON up.user_id = u.id
         WHERE u.id = $1`,
        [userId]
      );

      if (currentRes.rows.length === 0) {
        throw new Error("User not found.");
      }

      const prevUser = currentRes.rows[0];
      const prevStatus = prevUser.account_status;
      const nextStatus = data.account_status || prevStatus;

      // Protection: if status is changed to suspended or blocked, verify self and last admin
      if ((nextStatus === "suspended" || nextStatus === "blocked") && prevStatus !== nextStatus) {
        await AdminUsersService.checkSelfAndLastAdminProtection(
          userId,
          nextStatus === "blocked" ? "block" : "suspend",
          adminUserId
        );
      }

      // Validate taxonomy IDs if supplied
      if (data.board_id) {
        const boardCheck = await client.query("SELECT id FROM public.boards WHERE id = $1", [data.board_id]);
        if (boardCheck.rows.length === 0) {
          throw new Error(`Invalid board ID '${data.board_id}'. Record does not exist in boards.`);
        }
      }
      if (data.class_id) {
        const classCheck = await client.query("SELECT id FROM public.classes WHERE id = $1", [data.class_id]);
        if (classCheck.rows.length === 0) {
          throw new Error(`Invalid class ID '${data.class_id}'. Record does not exist in classes.`);
        }
      }
      if (data.target_exam_id) {
        const examCheck = await client.query("SELECT id FROM public.exams WHERE id = $1", [data.target_exam_id]);
        if (examCheck.rows.length === 0) {
          throw new Error(`Invalid exam ID '${data.target_exam_id}'. Record does not exist in exams.`);
        }
      }
      if (data.school_id) {
        const schoolCheck = await client.query("SELECT id FROM public.schools WHERE id = $1", [data.school_id]);
        if (schoolCheck.rows.length === 0) {
          throw new Error(`Invalid school ID '${data.school_id}'. Record does not exist in schools.`);
        }
      }

      // 1. Update public.users
      const normalizedEmail = data.email ? data.email.trim().toLowerCase() : prevUser.email;
      await client.query(
        `UPDATE public.users 
         SET email = $1, 
             phone = COALESCE($2, phone), 
             account_status = $3, 
             updated_at = NOW()
         WHERE id = $4`,
        [normalizedEmail, data.phone !== undefined ? data.phone : prevUser.phone, nextStatus, userId]
      );

      // 2. Build and update address JSONB
      let currentAddress = prevUser.address || {};
      if (typeof currentAddress !== "object") currentAddress = {};

      const updatedAddress = {
        ...currentAddress,
        ...(data.state !== undefined && { state: data.state }),
        ...(data.district !== undefined && { district: data.district }),
        ...(data.city !== undefined && { locality: data.city, city: data.city }),
        ...(data.block !== undefined && { block: data.block }),
        ...(data.postal_code !== undefined && { pincode: data.postal_code }),
        ...(data.address_line !== undefined && { addressLine: data.address_line }),
        ...(data.address && typeof data.address === "object" ? data.address : {}),
      };

      const displayName = data.display_name?.trim() || `${data.first_name || ""} ${data.last_name || ""}`.trim() || normalizedEmail.split("@")[0];

      // Validate Date of Birth if provided (Phase 5)
      let validatedUpdateDob: string | null | undefined = undefined;
      if (data.date_of_birth !== undefined) {
        if (data.date_of_birth === null || data.date_of_birth === "") {
          validatedUpdateDob = null;
        } else {
          const val = AgeClassificationService.validateDateOfBirth(data.date_of_birth);
          if (!val.isValid) {
            throw new Error(val.error || "Invalid date of birth");
          }
          validatedUpdateDob = val.formattedDate;
        }
      }

      await client.query(
        `UPDATE public.user_profiles
         SET first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             display_name = COALESCE($3, display_name),
             gender = COALESCE($4, gender),
             date_of_birth = COALESCE($5, date_of_birth),
             avatar_url = COALESCE($6, avatar_url),
             bio = COALESCE($7, bio),
             country = COALESCE($8, country),
             state = COALESCE($9, state),
             city = COALESCE($10, city),
             postal_code = COALESCE($11, postal_code),
             address = $12,
             updated_at = NOW()
         WHERE user_id = $13`,
        [
          data.first_name !== undefined ? data.first_name : null,
          data.last_name !== undefined ? data.last_name : null,
          displayName,
          data.gender !== undefined ? data.gender : null,
          validatedUpdateDob !== undefined ? validatedUpdateDob : null,
          data.avatar_url !== undefined ? data.avatar_url : null,
          data.bio !== undefined ? data.bio : null,
          data.country || "India",
          data.state !== undefined ? data.state : null,
          data.city !== undefined ? data.city : null,
          data.postal_code !== undefined ? data.postal_code : null,
          JSON.stringify(updatedAddress),
          userId,
        ]
      );

      // 3. Upsert role-specific profile
      const role = data.role;
      if (role === "student") {
        await client.query(
          `INSERT INTO public.student_profiles (
            id, user_id, school_name, school_id, board_id, class_id, roll_number, stream, target_academic_year, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, NOW()
          )
          ON CONFLICT (user_id) DO UPDATE SET
            school_name = COALESCE(EXCLUDED.school_name, student_profiles.school_name),
            school_id = COALESCE(EXCLUDED.school_id, student_profiles.school_id),
            board_id = COALESCE(EXCLUDED.board_id, student_profiles.board_id),
            class_id = COALESCE(EXCLUDED.class_id, student_profiles.class_id),
            roll_number = COALESCE(EXCLUDED.roll_number, student_profiles.roll_number),
            stream = COALESCE(EXCLUDED.stream, student_profiles.stream),
            target_academic_year = COALESCE(EXCLUDED.target_academic_year, student_profiles.target_academic_year),
            updated_at = NOW()`,
          [
            userId,
            data.school_name !== undefined ? data.school_name : null,
            data.school_id !== undefined ? data.school_id : null,
            data.board_id !== undefined ? data.board_id : null,
            data.class_id !== undefined ? data.class_id : null,
            data.roll_number !== undefined ? data.roll_number : null,
            data.stream !== undefined ? data.stream : null,
            data.target_academic_year !== undefined ? data.target_academic_year : new Date().getFullYear().toString(),
          ]
        );
      } else if (role === "aspirant") {
        await client.query(
          `INSERT INTO public.aspirant_profiles (
            id, user_id, target_exam_id, target_year, preparation_level, preparation_mode, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, NOW()
          )
          ON CONFLICT (user_id) DO UPDATE SET
            target_exam_id = COALESCE(EXCLUDED.target_exam_id, aspirant_profiles.target_exam_id),
            target_year = COALESCE(EXCLUDED.target_year, aspirant_profiles.target_year),
            preparation_level = COALESCE(EXCLUDED.preparation_level, aspirant_profiles.preparation_level),
            preparation_mode = COALESCE(EXCLUDED.preparation_mode, aspirant_profiles.preparation_mode),
            updated_at = NOW()`,
          [
            userId,
            data.target_exam_id !== undefined ? data.target_exam_id : null,
            data.target_year ? Number(data.target_year) : new Date().getFullYear(),
            data.preparation_level !== undefined ? data.preparation_level : "intermediate",
            data.preparation_mode !== undefined ? data.preparation_mode : null,
          ]
        );
      } else if (role === "expert") {
        await client.query(
          `INSERT INTO public.expert_profiles (
            id, user_id, designation, qualification, specialization, teaching_languages, experience_years, verification_status, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, NOW()
          )
          ON CONFLICT (user_id) DO UPDATE SET
            designation = COALESCE(EXCLUDED.designation, expert_profiles.designation),
            qualification = COALESCE(EXCLUDED.qualification, expert_profiles.qualification),
            specialization = COALESCE(EXCLUDED.specialization, expert_profiles.specialization),
            teaching_languages = COALESCE(EXCLUDED.teaching_languages, expert_profiles.teaching_languages),
            experience_years = COALESCE(EXCLUDED.experience_years, expert_profiles.experience_years),
            verification_status = COALESCE(EXCLUDED.verification_status, expert_profiles.verification_status),
            updated_at = NOW()`,
          [
            userId,
            data.designation !== undefined ? data.designation : null,
            data.qualification !== undefined ? data.qualification : null,
            data.specialization !== undefined ? data.specialization : null,
            data.teaching_languages ? JSON.stringify(data.teaching_languages) : null,
            data.experience_years !== undefined ? Number(data.experience_years) : 0,
            data.verification_status !== undefined
              ? data.verification_status
              : (nextStatus === "approved" || nextStatus === "active" ? "verified" : "pending"),
          ]
        );
      }

      // Synchronize expert_profiles if account status changed
      if (nextStatus && data.verification_status === undefined) {
        if (nextStatus === "approved" || nextStatus === "active") {
          await client.query(
            `UPDATE public.expert_profiles 
             SET verification_status = 'verified', updated_at = NOW() 
             WHERE user_id = $1`,
            [userId]
          );
        } else if (nextStatus === "rejected" || nextStatus === "suspended" || nextStatus === "blocked") {
          await client.query(
            `UPDATE public.expert_profiles 
             SET verification_status = 'rejected', updated_at = NOW() 
             WHERE user_id = $1`,
            [userId]
          );
        }
      }

      // If status changed to suspended or blocked, invalidate all active user sessions immediately
      if (nextStatus === "suspended" || nextStatus === "blocked") {
        await client.query(
          `UPDATE public.user_sessions 
           SET is_revoked = true, revoked_at = NOW(), revocation_reason = $2 
           WHERE user_id = $1 AND is_revoked = false`,
          [userId, `admin_${nextStatus}`]
        );
      }

      // 4. Record audit log
      if (adminUserId) {
        await client.query(
          `INSERT INTO public.audit_logs (
            actor_user_id, actor_role, action, resource_type, resource_id, before_data, after_data, created_at
          ) VALUES ($1, 'admin', 'UPDATE_USER', 'user', $2, $3, $4, NOW())`,
          [adminUserId, userId, JSON.stringify(prevUser), JSON.stringify(data)]
        );
      }

      await client.query("COMMIT");
      this.userStatsCache = null;
      SessionService.invalidateSessionCache({ userId });

      // 5. Send status transition email asynchronously
      if (prevUser.email && nextStatus !== prevStatus) {
        if ((nextStatus === "active" || nextStatus === "approved") && prevStatus !== "active" && prevStatus !== "approved") {
          EmailService.sendAccountApprovalEmail(userId, prevUser.email).catch((e) =>
            logger.error("[AdminUsersService.updateUser] Approval email failed:", e.message)
          );
        } else if (nextStatus === "suspended") {
          EmailService.sendAccountSuspensionEmail(userId, prevUser.email, "Administrative update").catch((e) =>
            logger.error("[AdminUsersService.updateUser] Suspension email failed:", e.message)
          );
        } else if (nextStatus === "blocked") {
          EmailService.sendAccountBlockedEmail(userId, prevUser.email).catch((e) =>
            logger.error("[AdminUsersService.updateUser] Blocked email failed:", e.message)
          );
        }
      }
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Fast status update (approve, reject, suspend, activate, block).
   * Enforces self-action and last-active-admin lockout protection.
   */
  static async updateUserStatus(
    userId: string,
    status: "active" | "suspended" | "blocked" | "approved" | "rejected",
    reason?: string,
    adminUserId?: string
  ): Promise<void> {
    const validStatuses = ["active", "suspended", "blocked", "approved", "rejected"];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status '${status}'. Allowed statuses: ${validStatuses.join(", ")}`);
    }

    // Protection check if changing to suspended or blocked
    if (status === "suspended" || status === "blocked") {
      await AdminUsersService.checkSelfAndLastAdminProtection(
        userId,
        status === "blocked" ? "block" : "suspend",
        adminUserId
      );
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const userRes = await client.query(
        "SELECT email, account_status FROM public.users WHERE id = $1",
        [userId]
      );

      if (userRes.rows.length === 0) {
        throw new Error("User not found.");
      }

      const prevUser = userRes.rows[0];
      const prevStatus = prevUser.account_status;

      // Update status in public.users
      await client.query(
        "UPDATE public.users SET account_status = $1, updated_at = NOW() WHERE id = $2",
        [status, userId]
      );

      // Synchronize expert_profiles verification_status if an expert profile exists
      if (status === "approved" || status === "active") {
        await client.query(
          `UPDATE public.expert_profiles 
           SET verification_status = 'verified', updated_at = NOW() 
           WHERE user_id = $1`,
          [userId]
        );
      } else if (status === "rejected" || status === "suspended" || status === "blocked") {
        await client.query(
          `UPDATE public.expert_profiles 
           SET verification_status = 'rejected', updated_at = NOW() 
           WHERE user_id = $1`,
          [userId]
        );
      }

      // Invalidate sessions immediately if suspended, blocked, or rejected
      if (status === "suspended" || status === "blocked" || status === "rejected") {
        await client.query(
          `UPDATE public.user_sessions 
           SET is_revoked = true, revoked_at = NOW(), revocation_reason = $2 
           WHERE user_id = $1 AND is_revoked = false`,
          [userId, `admin_${status}`]
        );
      }

      // Record audit log
      if (adminUserId) {
        await client.query(
          `INSERT INTO public.audit_logs (
            actor_user_id, actor_role, action, resource_type, resource_id, before_data, after_data, reason, created_at
          ) VALUES ($1, 'admin', 'UPDATE_USER_STATUS', 'user', $2, $3, $4, $5, NOW())`,
          [
            adminUserId,
            userId,
            JSON.stringify({ status: prevStatus }),
            JSON.stringify({ status }),
            reason || null,
          ]
        );
      }

      await client.query("COMMIT");
      this.userStatsCache = null;
      SessionService.invalidateSessionCache({ userId });

      // Send transactional notification email asynchronously
      if (prevUser.email && status !== prevStatus) {
        if ((status === "active" || status === "approved") && prevStatus !== "active" && prevStatus !== "approved") {
          EmailService.sendAccountApprovalEmail(userId, prevUser.email).catch((e) =>
            logger.error("[AdminUsersService.updateUserStatus] Approval email failed:", e.message)
          );
        } else if (status === "suspended") {
          EmailService.sendAccountSuspensionEmail(userId, prevUser.email, reason || "Administrative action").catch((e) =>
            logger.error("[AdminUsersService.updateUserStatus] Suspension email failed:", e.message)
          );
        } else if (status === "blocked") {
          EmailService.sendAccountBlockedEmail(userId, prevUser.email).catch((e) =>
            logger.error("[AdminUsersService.updateUserStatus] Block email failed:", e.message)
          );
        }
      }
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Soft-delete user account (account_status = 'deleted') and revoke sessions.
   * Enforces self-action and last-active-admin lockout protection.
   */
  static async deleteUser(userId: string, adminUserId?: string): Promise<void> {
    // Protection: verify admin cannot delete themselves or last active admin
    await AdminUsersService.checkSelfAndLastAdminProtection(userId, "delete", adminUserId);

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const userRes = await client.query(
        "SELECT email, account_status FROM public.users WHERE id = $1",
        [userId]
      );
      if (userRes.rows.length === 0) {
        throw new Error("User not found.");
      }

      const prevUser = userRes.rows[0];

      // Soft delete in public.users
      await client.query(
        "UPDATE public.users SET account_status = 'deleted', updated_at = NOW() WHERE id = $1",
        [userId]
      );

      // Revoke all sessions immediately
      await client.query(
        `UPDATE public.user_sessions 
         SET is_revoked = true, revoked_at = NOW(), revocation_reason = 'admin_deleted' 
         WHERE user_id = $1 AND is_revoked = false`,
        [userId]
      );

      // Audit log
      if (adminUserId) {
        await client.query(
          `INSERT INTO public.audit_logs (
            actor_user_id, actor_role, action, resource_type, resource_id, before_data, after_data, created_at
          ) VALUES ($1, 'admin', 'DELETE_USER', 'user', $2, $3, $4, NOW())`,
          [adminUserId, userId, JSON.stringify(prevUser), JSON.stringify({ account_status: "deleted" })]
        );
      }

      await client.query("COMMIT");
      this.userStatsCache = null;
      SessionService.invalidateSessionCache({ userId });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
}

