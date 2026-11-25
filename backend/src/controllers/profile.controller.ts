import { Response } from "express";
import { query, getDbPool } from "../config/db";
import { getAdminClient } from "../config/supabase";
import { AuthenticatedRequest } from "../types";
import { SchoolsController } from "./schools.controller";
import { AgeClassificationService } from "../services/age-classification.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class ProfileController {
  /**
   * GET /api/profile
   */
  static async getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const adminClient = getAdminClient();

      const { data: dbUser } = await adminClient
        .from("users")
        .select("id, email, phone, account_status, last_login_at, created_at")
        .eq("id", req.user.id)
        .maybeSingle();

      const { data: dbProfile } = await adminClient
        .from("user_profiles")
        .select("first_name, last_name, display_name, avatar_url, bio, onboarding_completed, date_of_birth, gender, address, city, state, postal_code, created_at, updated_at")
        .eq("user_id", req.user.id)
        .maybeSingle();

      const { data: rolesData } = await adminClient
        .from("user_roles")
        .select("roles(code, name)")
        .eq("user_id", req.user.id);

      const userRoles = (rolesData || []).map((r: any) => {
        const item = Array.isArray(r.roles) ? r.roles[0] : r.roles;
        return item?.code || "student";
      });

      let roleSpecificProfile: any = null;
      if (userRoles.includes("student")) {
        try {
          const spRes = await query<any>(
            `SELECT sp.*, c.name as class_name, b.name as board_name, b.code as board_code, s.name as school_db_name, s.udise_code
             FROM public.student_profiles sp
             LEFT JOIN public.classes c ON sp.class_id = c.id
             LEFT JOIN public.boards b ON sp.board_id = b.id
             LEFT JOIN public.schools s ON sp.school_id = s.id
             WHERE sp.user_id = $1 LIMIT 1`,
            [req.user.id]
          );
          if (spRes.rows.length > 0) {
            const row = spRes.rows[0];
            roleSpecificProfile = {
              ...row,
              classes: { id: row.class_id, name: row.class_name },
              boards: { id: row.board_id, name: row.board_name, code: row.board_code },
              schools: { id: row.school_id, name: row.school_db_name, udise_code: row.udise_code },
            };
          }
        } catch (e: any) {
          logger.error("[ProfileController.getProfile] student_profile query error:", e.message);
        }
      } else if (userRoles.includes("aspirant")) {
        try {
          const apRes = await query<any>(
            `SELECT ap.*, e.name as exam_name, e.code as exam_code
             FROM public.aspirant_profiles ap
             LEFT JOIN public.exams e ON ap.target_exam_id = e.id
             WHERE ap.user_id = $1 LIMIT 1`,
            [req.user.id]
          );
          if (apRes.rows.length > 0) {
            const row = apRes.rows[0];
            roleSpecificProfile = {
              ...row,
              exams: { id: row.target_exam_id, name: row.exam_name, code: row.exam_code },
            };
          }
        } catch (e: any) {
          logger.error("[ProfileController.getProfile] aspirant_profile query error:", e.message);
        }
      } else if (userRoles.includes("expert")) {
        const { data } = await adminClient.from("expert_profiles").select("*").eq("user_id", req.user.id).maybeSingle();
        roleSpecificProfile = data;
      }

      const fullName = (
        dbProfile?.display_name ||
        [dbProfile?.first_name, dbProfile?.last_name].filter(Boolean).join(" ") ||
        dbUser?.email?.split("@")[0] ||
        "User"
      );

      const primaryRole = userRoles.includes("admin")
        ? "ADMIN"
        : userRoles.includes("expert")
        ? "EXPERT"
        : userRoles.includes("student")
        ? "STUDENT"
        : userRoles.includes("aspirant")
        ? "ASPIRANT"
        : (userRoles[0]?.toUpperCase() || "USER");

      const roleName = userRoles.includes("admin")
        ? "Platform Administrator"
        : userRoles.includes("expert")
        ? "Subject Expert"
        : userRoles.includes("student")
        ? "Student Candidate"
        : userRoles.includes("aspirant")
        ? "Competitive Aspirant"
        : "Member";

      const combinedProfile = {
        id: req.user.id,
        email: dbUser?.email || req.user.email || "",
        phone: dbUser?.phone || "",
        full_name: fullName,
        display_name: dbProfile?.display_name || fullName,
        displayName: dbProfile?.display_name || fullName,
        first_name: dbProfile?.first_name || "",
        firstName: dbProfile?.first_name || "",
        last_name: dbProfile?.last_name || "",
        lastName: dbProfile?.last_name || "",
        avatar_url: dbProfile?.avatar_url || null,
        avatarUrl: dbProfile?.avatar_url || null,
        bio: dbProfile?.bio || "",
        gender: dbProfile?.gender || null,
        date_of_birth: AgeClassificationService.formatCalendarDate(dbProfile?.date_of_birth),
        dateOfBirth: AgeClassificationService.formatCalendarDate(dbProfile?.date_of_birth),
        age_metadata: {
          dobProvided: Boolean(dbProfile?.date_of_birth),
          ageClassification: AgeClassificationService.calculateAge(dbProfile?.date_of_birth).classification,
          age: AgeClassificationService.calculateAge(dbProfile?.date_of_birth).age,
          isAdult: AgeClassificationService.calculateAge(dbProfile?.date_of_birth).isAdult,
          isMinor: AgeClassificationService.calculateAge(dbProfile?.date_of_birth).isMinor,
        },
        ageMetadata: {
          dobProvided: Boolean(dbProfile?.date_of_birth),
          ageClassification: AgeClassificationService.calculateAge(dbProfile?.date_of_birth).classification,
          age: AgeClassificationService.calculateAge(dbProfile?.date_of_birth).age,
          isAdult: AgeClassificationService.calculateAge(dbProfile?.date_of_birth).isAdult,
          isMinor: AgeClassificationService.calculateAge(dbProfile?.date_of_birth).isMinor,
        },
        address: dbProfile?.address || null,
        city: dbProfile?.city || null,
        state: dbProfile?.state || null,
        postal_code: dbProfile?.postal_code || null,
        postalCode: dbProfile?.postal_code || null,
        member_since: dbUser?.created_at || dbProfile?.created_at || new Date().toISOString(),
        last_login_at: dbUser?.last_login_at || new Date().toISOString(),
        account_status: dbUser?.account_status || "ACTIVE",
        role: primaryRole,
        role_name: roleName,
        auth_provider: "email",
        auth_provider_label: "Direct Email Authentication",
        roles: userRoles,
        student_profile: userRoles.includes("student") ? roleSpecificProfile : undefined,
        aspirant_profile: userRoles.includes("aspirant") ? roleSpecificProfile : undefined,
      };

      sendSuccess(res, {
        user: dbUser,
        profile: combinedProfile,
        roles: userRoles,
        roleProfile: roleSpecificProfile,
      });
    } catch (err: any) {
      logger.error("[ProfileController.getProfile] Error:", err.message || err);
      sendError(res, err.message || "Failed to load profile", 500);
    }
  }

  /**
   * PUT /api/profile
   * Normalized profile update supporting both camelCase and snake_case payloads.
   * Atomically persists updates to public.user_profiles and updates public.users.phone where applicable.
   */
  static async updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const body = req.body || {};
      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        sendError(res, "Invalid request payload", 400);
        return;
      }

      // 1. Normalize key access (support both snake_case and camelCase)
      const displayName = body.display_name !== undefined ? body.display_name : body.displayName;
      const firstName = body.first_name !== undefined ? body.first_name : body.firstName;
      const lastName = body.last_name !== undefined ? body.last_name : body.lastName;
      const phone = body.phone !== undefined ? body.phone : body.phoneNumber;
      const avatarUrl = body.avatar_url !== undefined ? body.avatar_url : body.avatarUrl;
      const bio = body.bio !== undefined ? body.bio : undefined;
      const gender = body.gender !== undefined ? body.gender : undefined;
      const dateOfBirth = body.date_of_birth !== undefined ? body.date_of_birth : body.dateOfBirth;
      const address = body.address !== undefined ? body.address : undefined;
      const city = body.city !== undefined ? body.city : undefined;
      const state = body.state !== undefined ? body.state : undefined;
      const postalCode = body.postal_code !== undefined ? body.postal_code : body.postalCode;

      // 2. Reject if no recognizable update fields are provided
      const providedFields = [
        displayName, firstName, lastName, phone, avatarUrl,
        bio, gender, dateOfBirth, address, city, state, postalCode
      ];
      const hasAnyField = providedFields.some((v) => v !== undefined);

      if (!hasAnyField) {
        sendError(res, "No valid profile fields provided for update", 400);
        return;
      }

      // 3. Input Validation
      if (displayName !== undefined) {
        if (typeof displayName !== "string" || !displayName.trim()) {
          sendError(res, "Display name must be a non-empty string", 400);
          return;
        }
        if (displayName.trim().length > 100) {
          sendError(res, "Display name must not exceed 100 characters", 400);
          return;
        }
      }

      if (firstName !== undefined && firstName !== null) {
        if (typeof firstName !== "string" || firstName.length > 100) {
          sendError(res, "First name must not exceed 100 characters", 400);
          return;
        }
      }

      if (lastName !== undefined && lastName !== null) {
        if (typeof lastName !== "string" || lastName.length > 100) {
          sendError(res, "Last name must not exceed 100 characters", 400);
          return;
        }
      }

      if (phone !== undefined && phone !== null && phone.trim() !== "") {
        if (typeof phone !== "string") {
          sendError(res, "Phone number must be a string", 400);
          return;
        }
        const trimmedPhone = phone.trim();
        const phoneRegex = /^[+]?[\d\s\-()]{7,20}$/;
        if (!phoneRegex.test(trimmedPhone)) {
          sendError(res, "Invalid phone number format", 400);
          return;
        }
      }

      if (bio !== undefined && bio !== null && typeof bio === "string" && bio.length > 1000) {
        sendError(res, "Bio must not exceed 1000 characters", 400);
        return;
      }

      // Date of birth validation (Phase 5)
      let validatedDob: string | null | undefined = undefined;
      if (dateOfBirth !== undefined) {
        if (dateOfBirth === null || (typeof dateOfBirth === "string" && dateOfBirth.trim() === "")) {
          validatedDob = null;
        } else {
          const dobValidation = AgeClassificationService.validateDateOfBirth(dateOfBirth);
          if (!dobValidation.isValid) {
            sendError(res, dobValidation.error || "Invalid date of birth. Must be a valid past calendar date in YYYY-MM-DD format.", 400);
            return;
          }
          validatedDob = dobValidation.formattedDate;
        }
      }

      // 4. Atomic PostgreSQL Transaction
      const pool = getDbPool();
      const client = await pool.connect();

      try {
        await client.query("BEGIN");

        // Verify user exists
        const userCheck = await client.query(
          "SELECT id, email, phone, account_status, last_login_at, created_at FROM public.users WHERE id = $1",
          [req.user.id]
        );
        if (userCheck.rows.length === 0) {
          await client.query("ROLLBACK");
          sendError(res, "User not found", 404);
          return;
        }

        // 4a. Update phone on public.users if submitted
        let currentPhone = userCheck.rows[0].phone;
        if (phone !== undefined) {
          const normalizedPhone = (phone && typeof phone === "string" && phone.trim()) ? phone.trim() : null;
          await client.query(
            "UPDATE public.users SET phone = $1, updated_at = NOW() WHERE id = $2",
            [normalizedPhone, req.user.id]
          );
          currentPhone = normalizedPhone;
        }

        // 4b. Update or Insert public.user_profiles
        const profileCheck = await client.query(
          "SELECT * FROM public.user_profiles WHERE user_id = $1",
          [req.user.id]
        );

        let updatedProfileRow: any;
        if (profileCheck.rows.length > 0) {
          const setClauses: string[] = ["updated_at = NOW()"];
          const values: any[] = [req.user.id];
          let pIdx = 2;

          if (displayName !== undefined) {
            setClauses.push(`display_name = $${pIdx++}`);
            values.push(displayName.trim());
          }
          if (firstName !== undefined) {
            setClauses.push(`first_name = $${pIdx++}`);
            values.push(firstName ? firstName.trim() : "");
          }
          if (lastName !== undefined) {
            setClauses.push(`last_name = $${pIdx++}`);
            values.push(lastName ? lastName.trim() : "");
          }
          if (avatarUrl !== undefined) {
            setClauses.push(`avatar_url = $${pIdx++}`);
            values.push(avatarUrl || null);
          }
          if (bio !== undefined) {
            setClauses.push(`bio = $${pIdx++}`);
            values.push(bio || null);
          }
          if (gender !== undefined) {
            setClauses.push(`gender = $${pIdx++}`);
            values.push(gender || null);
          }
          if (validatedDob !== undefined) {
            setClauses.push(`date_of_birth = $${pIdx++}`);
            values.push(validatedDob);
          }
          if (address !== undefined) {
            setClauses.push(`address = $${pIdx++}`);
            values.push(address ? JSON.stringify(address) : null);
          }
          if (city !== undefined) {
            setClauses.push(`city = $${pIdx++}`);
            values.push(city || null);
          }
          if (state !== undefined) {
            setClauses.push(`state = $${pIdx++}`);
            values.push(state || null);
          }
          if (postalCode !== undefined) {
            setClauses.push(`postal_code = $${pIdx++}`);
            values.push(postalCode || null);
          }

          const updateRes = await client.query(
            `UPDATE public.user_profiles SET ${setClauses.join(", ")} WHERE user_id = $1 RETURNING *`,
            values
          );
          updatedProfileRow = updateRes.rows[0];
        } else {
          const insertRes = await client.query(
            `INSERT INTO public.user_profiles (
              id, user_id, first_name, last_name, display_name, avatar_url, bio, gender, date_of_birth, address, city, state, postal_code, created_at, updated_at
            ) VALUES (
              gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW()
            ) RETURNING *`,
            [
              req.user.id,
              firstName ? firstName.trim() : "",
              lastName ? lastName.trim() : "",
              displayName ? displayName.trim() : (req.user.email?.split("@")[0] || "User"),
              avatarUrl || null,
              bio || null,
              gender || null,
              validatedDob !== undefined ? validatedDob : null,
              address ? JSON.stringify(address) : null,
              city || null,
              state || null,
              postalCode || null,
            ]
          );
          updatedProfileRow = insertRes.rows[0];
        }

        await client.query("COMMIT");

        if (!updatedProfileRow) {
          throw new Error("Profile record was not persisted");
        }

        const ageMetadata = AgeClassificationService.calculateAge(updatedProfileRow.date_of_birth);
        const formattedDob = AgeClassificationService.formatCalendarDate(updatedProfileRow.date_of_birth);

        const returnedProfile = {
          ...updatedProfileRow,
          phone: currentPhone,
          display_name: updatedProfileRow.display_name,
          displayName: updatedProfileRow.display_name,
          first_name: updatedProfileRow.first_name,
          firstName: updatedProfileRow.first_name,
          last_name: updatedProfileRow.last_name,
          lastName: updatedProfileRow.last_name,
          avatar_url: updatedProfileRow.avatar_url,
          avatarUrl: updatedProfileRow.avatar_url,
          date_of_birth: formattedDob,
          dateOfBirth: formattedDob,
          age_metadata: {
            dobProvided: ageMetadata.dobProvided,
            ageClassification: ageMetadata.classification,
            age: ageMetadata.age,
            isAdult: ageMetadata.isAdult,
            isMinor: ageMetadata.isMinor,
          },
          ageMetadata: {
            dobProvided: ageMetadata.dobProvided,
            ageClassification: ageMetadata.classification,
            age: ageMetadata.age,
            isAdult: ageMetadata.isAdult,
            isMinor: ageMetadata.isMinor,
          },
          postal_code: updatedProfileRow.postal_code,
          postalCode: updatedProfileRow.postal_code,
        };

        sendSuccess(res, { profile: returnedProfile }, "Profile updated successfully");
      } catch (txErr: any) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    } catch (err: any) {
      logger.error("[ProfileController.updateProfile] Error:", err.message || err);
      sendError(res, err.message || "Failed to update profile", 500);
    }
  }

  /**
   * GET /api/profile/schools/search
   */
  static async searchSchools(req: AuthenticatedRequest, res: Response): Promise<void> {
    return SchoolsController.searchSchools(req, res);
  }

  /**
   * POST /api/profile/upload
   * Accepts base64 avatar and persists public URL with dual-casing response.
   */
  static async uploadAvatar(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const adminClient = getAdminClient();
      const { base64Data, mimeType, fileName } = req.body;

      if (!base64Data) {
        sendError(res, "No image data provided", 400);
        return;
      }

      const fileExt = fileName ? fileName.split(".").pop() : "png";
      const filePath = `${req.user.id}/${Date.now()}.${fileExt}`;
      const buffer = Buffer.from(base64Data, "base64");

      const { error: uploadErr } = await adminClient.storage
        .from("avatars")
        .upload(filePath, buffer, {
          contentType: mimeType || "image/png",
          upsert: true,
        });

      if (uploadErr) {
        sendError(res, uploadErr.message, 500);
        return;
      }

      const { data: publicUrlData } = adminClient.storage.from("avatars").getPublicUrl(filePath);
      const avatarUrl = publicUrlData.publicUrl;

      // Update public.user_profiles avatar_url directly in PostgreSQL
      await query(
        `UPDATE public.user_profiles SET avatar_url = $1, updated_at = NOW() WHERE user_id = $2`,
        [avatarUrl, req.user.id]
      );

      sendSuccess(
        res,
        {
          avatarUrl,
          avatar_url: avatarUrl,
        },
        "Avatar uploaded successfully"
      );
    } catch (err: any) {
      logger.error("[ProfileController.uploadAvatar] Error:", err.message || err);
      sendError(res, err.message || "Failed to upload avatar", 500);
    }
  }
}
