import { Response } from "express";
import { getAdminClient } from "../config/supabase";
import { AuthenticatedRequest } from "../types";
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
        const { data } = await adminClient.from("student_profiles").select("*").eq("user_id", req.user.id).maybeSingle();
        roleSpecificProfile = data;
      } else if (userRoles.includes("aspirant")) {
        const { data } = await adminClient.from("aspirant_profiles").select("*").eq("user_id", req.user.id).maybeSingle();
        roleSpecificProfile = data;
      } else if (userRoles.includes("expert")) {
        const { data } = await adminClient.from("expert_profiles").select("*").eq("user_id", req.user.id).maybeSingle();
        roleSpecificProfile = data;
      }

      sendSuccess(res, {
        user: dbUser,
        profile: dbProfile,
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
    try {
      const adminClient = getAdminClient();
      const q = ((req.query.q as string) || "").trim();
      const postalCode = (req.query.postalCode as string) || "";
      const city = (req.query.city as string) || "";
      const state = (req.query.state as string) || "";
      const limit = Math.min(Number(req.query.limit || 12), 30);

      let query = adminClient
        .from("schools")
        .select("id, name, udise_code, district, block, state, pin_code")
        .eq("status", "active")
        .limit(limit);

      if (q) {
        query = query.ilike("name", `%${q}%`);
      } else if (postalCode) {
        query = query.eq("pin_code", postalCode);
      } else if (city) {
        query = query.ilike("district", city);
      } else if (state) {
        query = query.ilike("state", state);
      }

      const { data: schools, error } = await query;
      if (error) throw new Error(error.message);

      sendSuccess(res, { schools: schools || [] });
    } catch (err: any) {
      logger.error("[ProfileController.searchSchools] Error:", err.message || err);
      sendError(res, err.message || "Failed to search schools", 500);
    }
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
