import { Response } from "express";
import { query } from "../config/db";
import { getAdminClient } from "../config/supabase";
import { AuthenticatedRequest } from "../types";
import { SchoolsController } from "./schools.controller";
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

      const combinedProfile = {
        id: req.user.id,
        email: dbUser?.email || req.user.email || "",
        phone: dbUser?.phone || "",
        full_name: fullName,
        display_name: dbProfile?.display_name || fullName,
        first_name: dbProfile?.first_name || "",
        last_name: dbProfile?.last_name || "",
        avatar_url: dbProfile?.avatar_url || null,
        bio: dbProfile?.bio || "",
        gender: dbProfile?.gender || null,
        date_of_birth: dbProfile?.date_of_birth || null,
        address: dbProfile?.address || null,
        city: dbProfile?.city || null,
        state: dbProfile?.state || null,
        postal_code: dbProfile?.postal_code || null,
        member_since: dbUser?.created_at || dbProfile?.created_at || new Date().toISOString(),
        account_status: dbUser?.account_status || "ACTIVE",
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
   */
  static async updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const adminClient = getAdminClient();
      const { firstName, lastName, displayName, bio, gender, dateOfBirth, address, city, state, postalCode } = req.body;

      const updateData: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (firstName !== undefined) updateData.first_name = firstName;
      if (lastName !== undefined) updateData.last_name = lastName;
      if (displayName !== undefined) updateData.display_name = displayName;
      if (bio !== undefined) updateData.bio = bio;
      if (gender !== undefined) updateData.gender = gender;
      if (dateOfBirth !== undefined) updateData.date_of_birth = dateOfBirth;
      if (address !== undefined) updateData.address = address;
      if (city !== undefined) updateData.city = city;
      if (state !== undefined) updateData.state = state;
      if (postalCode !== undefined) updateData.postal_code = postalCode;

      const { data: updated, error } = await adminClient
        .from("user_profiles")
        .update(updateData)
        .eq("user_id", req.user.id)
        .select()
        .single();

      if (error) throw new Error(error.message);

      sendSuccess(res, { profile: updated }, "Profile updated successfully");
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

      await adminClient
        .from("user_profiles")
        .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
        .eq("user_id", req.user.id);

      sendSuccess(res, { avatarUrl }, "Avatar uploaded successfully");
    } catch (err: any) {
      logger.error("[ProfileController.uploadAvatar] Error:", err.message || err);
      sendError(res, err.message || "Failed to upload avatar", 500);
    }
  }
}
