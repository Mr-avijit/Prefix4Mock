import { Response } from "express";
import { getAdminClient } from "../config/supabase";
import { query } from "../config/db";
import { MockService } from "../services/mock.service";
import { ControlRoomService } from "../services/control-room.service";
import { MockAnalyticsService } from "../services/mock-analytics.service";
import { SchoolService } from "../services/school.service";
import { CouponService } from "../services/coupon.service";
import { SubscriptionService } from "../services/subscription.service";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class AdminController {
  // ── Mocks Management ──

  static async getMocks(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const status = (req.query.status as string) || "all";
      const search = (req.query.search as string) || "";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);

      const result = await MockService.getMocksList({
        role: "admin",
        userId: req.user!.id,
        status,
        search,
        page,
        limit,
      });
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminController.getMocks] Error:", err.message || err);
      sendError(res, err.message || "Failed to load mocks", 500);
    }
  }

  static async createMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const body = req.body;
      if (!body.title) {
        sendError(res, "Title is required", 400);
        return;
      }
      const mock = await MockService.createMock({
        ...body,
        created_by: req.user!.id,
        owner_role: "admin",
      });
      sendSuccess(res, { mock }, "Mock created successfully");
    } catch (err: any) {
      logger.error("[AdminController.createMock] Error:", err.message || err);
      sendError(res, err.message || "Failed to create mock", 500);
    }
  }

  static async getMockById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const mock = await MockService.getMockById(id);
      if (!mock) {
        sendError(res, "Mock not found", 404);
        return;
      }
      sendSuccess(res, { mock });
    } catch (err: any) {
      logger.error("[AdminController.getMockById] Error:", err.message || err);
      sendError(res, err.message || "Failed to load mock", 500);
    }
  }

  static async updateMock(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updated = await MockService.updateMock(id, req.body);
      sendSuccess(res, { mock: updated }, "Mock updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateMock] Error:", err.message || err);
      sendError(res, err.message || "Failed to update mock", 500);
    }
  }

  static async getControlRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const data = await ControlRoomService.getControlRoomOverview(id);
      sendSuccess(res, data);
    } catch (err: any) {
      logger.error("[AdminController.getControlRoom] Error:", err.message || err);
      sendError(res, err.message || "Failed to load control room overview", 500);
    }
  }

  static async postControlRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { isBroadcast, action, payload, broadcast } = req.body;

      if (isBroadcast) {
        if (!broadcast?.message) {
          sendError(res, "Broadcast message is required", 400);
          return;
        }
        const broadcastRes = await ControlRoomService.sendBroadcast(id, req.user!.id, broadcast);
        sendSuccess(res, { broadcast: broadcastRes });
        return;
      }

      if (!action) {
        sendError(res, "Action is required", 400);
        return;
      }

      const actionRes = await ControlRoomService.executeAction(id, req.user!.id, action, payload || {});
      sendSuccess(res, actionRes);
    } catch (err: any) {
      logger.error("[AdminController.postControlRoom] Error:", err.message || err);
      sendError(res, err.message || "Control room action failed", 500);
    }
  }

  static async getMockAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const data = await MockAnalyticsService.getMockAnalytics(id);
      sendSuccess(res, data);
    } catch (err: any) {
      logger.error("[AdminController.getMockAnalytics] Error:", err.message || err);
      sendError(res, err.message || "Failed to load mock analytics", 500);
    }
  }

  static async handleMockApproval(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id, action, feedback } = req.body;
      if (!id || !action) {
        sendError(res, "Mock ID and action (approve/reject) are required", 400);
        return;
      }

      if (action === "approve") {
        const result = await MockService.approveMock(id, req.user!.id);
        sendSuccess(res, result, "Mock approved successfully");
      } else if (action === "reject") {
        if (!feedback?.reason) {
          sendError(res, "Rejection reason is required", 400);
          return;
        }
        const result = await MockService.rejectMock(id, req.user!.id, feedback);
        sendSuccess(res, result, "Mock rejected successfully");
      } else {
        sendError(res, "Invalid action. Use approve or reject", 400);
      }
    } catch (err: any) {
      logger.error("[AdminController.handleMockApproval] Error:", err.message || err);
      sendError(res, err.message || "Approval action failed", 500);
    }
  }

  static async getPendingApprovalsCount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const count = await MockService.getPendingApprovalsCount();
      sendSuccess(res, { pendingCount: count });
    } catch (err: any) {
      logger.error("[AdminController.getPendingApprovalsCount] Error:", err.message || err);
      sendError(res, err.message || "Failed to get pending approvals count", 500);
    }
  }

  // ── Questions ──

  static async getQuestions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminClient = getAdminClient();
      const search = (req.query.search as string) || "";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "20", 10);
      const from = (page - 1) * limit;
      const to = from + limit - 1;

      let query = adminClient
        .from("questions")
        .select(`
          id,
          question_code,
          statement,
          statement_html,
          explanation,
          question_type,
          marks,
          negative_marks,
          status,
          created_at,
          created_by,
          language:languages(id, name, code),
          difficulty:difficulties(id, name, code),
          options:question_options(id, option_key, option_text, option_html, is_correct, sort_order)
        `, { count: "exact" })
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (search) {
        query = query.or(`statement.ilike.%${search}%,question_code.ilike.%${search}%`);
      }

      query = query.range(from, to);
      const { data, count, error } = await query;
      if (error) throw new Error(error.message);

      sendSuccess(res, {
        questions: data || [],
        total: count || 0,
        page,
        limit,
        totalPages: Math.ceil((count || 0) / limit),
      });
    } catch (err: any) {
      logger.error("[AdminController.getQuestions] Error:", err.message || err);
      sendError(res, err.message || "Failed to load questions", 500);
    }
  }

  // ── Schools Content ──

  static async getSchools(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = (req.query.search as string) || "";
      const district = (req.query.district as string) || "all";
      const block = (req.query.block as string) || "all";
      const management = (req.query.management as string) || "all";
      const status = (req.query.status as string) || "all";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);

      const result = await SchoolService.getSchoolsList({
        search,
        district,
        block,
        management,
        status,
        page,
        limit,
      });
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminController.getSchools] Error:", err.message || err);
      sendError(res, err.message || "Failed to load schools", 500);
    }
  }

  static async getSchoolDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const school = await SchoolService.getSchoolDetails(id);
      sendSuccess(res, { school });
    } catch (err: any) {
      logger.error("[AdminController.getSchoolDetails] Error:", err.message || err);
      sendError(res, err.message || "Failed to load school details", 500);
    }
  }

  static async createSchool(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const school = await SchoolService.createSchool(req.user!.id, req.body);
      sendSuccess(res, { school }, "School created successfully");
    } catch (err: any) {
      logger.error("[AdminController.createSchool] Error:", err.message || err);
      sendError(res, err.message || "Failed to create school", 500);
    }
  }

  static async updateSchool(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const school = await SchoolService.updateSchool(req.user!.id, id, req.body);
      sendSuccess(res, { school }, "School updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateSchool] Error:", err.message || err);
      sendError(res, err.message || "Failed to update school", 500);
    }
  }

  static async getSchoolMetadata(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const metadata = await SchoolService.getDistinctMetadata();
      sendSuccess(res, metadata);
    } catch (err: any) {
      logger.error("[AdminController.getSchoolMetadata] Error:", err.message || err);
      sendError(res, err.message || "Failed to load school metadata", 500);
    }
  }

  static async getSchoolBlocks(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const district = (req.query.district as string) || "";
      const blocks = await SchoolService.getDistinctBlocks(district);
      sendSuccess(res, { blocks });
    } catch (err: any) {
      logger.error("[AdminController.getSchoolBlocks] Error:", err.message || err);
      sendError(res, err.message || "Failed to load school blocks", 500);
    }
  }

  // ── Coupons ──

  static async getCoupons(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = (req.query.search as string) || "";
      const status = (req.query.status as string) || "all";
      const discountType = (req.query.discount_type as string) || "all";
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);

      const result = await CouponService.getCouponsList({
        search,
        status,
        discount_type: discountType,
        page,
        limit,
      });
      sendSuccess(res, result);
    } catch (err: any) {
      logger.error("[AdminController.getCoupons] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupons", 500);
    }
  }

  static async getCouponById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const coupon = await CouponService.getCouponById(id);
      sendSuccess(res, { coupon });
    } catch (err: any) {
      logger.error("[AdminController.getCouponById] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupon", 500);
    }
  }

  static async createCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const coupon = await CouponService.createCoupon(req.user!.id, req.body);
      sendSuccess(res, { coupon }, "Coupon created successfully");
    } catch (err: any) {
      logger.error("[AdminController.createCoupon] Error:", err.message || err);
      sendError(res, err.message || "Failed to create coupon", 500);
    }
  }

  static async updateCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const coupon = await CouponService.updateCoupon(req.user!.id, id, req.body);
      sendSuccess(res, { coupon }, "Coupon updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateCoupon] Error:", err.message || err);
      sendError(res, err.message || "Failed to update coupon", 500);
    }
  }

  static async deleteCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await CouponService.deleteCoupon(req.user!.id, id);
      sendSuccess(res, null, "Coupon deleted successfully");
    } catch (err: any) {
      logger.error("[AdminController.deleteCoupon] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete coupon", 500);
    }
  }

  static async getCouponOverview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const kpis = await CouponService.getCouponKPIs();
      sendSuccess(res, kpis);
    } catch (err: any) {
      logger.error("[AdminController.getCouponOverview] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupon KPIs", 500);
    }
  }

  static async getCouponAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const analytics = await CouponService.getCouponAnalytics();
      sendSuccess(res, analytics);
    } catch (err: any) {
      logger.error("[AdminController.getCouponAnalytics] Error:", err.message || err);
      sendError(res, err.message || "Failed to load coupon analytics", 500);
    }
  }

  // ── Subscriptions Overview & Operations ──

  static async getSubscriptionOverview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminClient = getAdminClient();
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

      const [
        { count: activePlansCount },
        { count: totalSubscribers },
        { count: activeSubscriptions },
        { count: expiredSubscriptions },
        { count: pendingRenewals },
      ] = await Promise.all([
        adminClient.from("subscription_plans").select("id", { count: "exact", head: true }).eq("status", "active"),
        adminClient.from("user_subscriptions").select("id", { count: "exact", head: true }),
        adminClient.from("user_subscriptions").select("id", { count: "exact", head: true }).eq("status", "active"),
        adminClient.from("user_subscriptions").select("id", { count: "exact", head: true }).eq("status", "expired"),
        adminClient.from("user_subscriptions").select("id", { count: "exact", head: true }).in("status", ["renewal_pending", "grace_period"]),
      ]);

      const { data: revData } = await adminClient
        .from("payments")
        .select("amount")
        .in("status", ["paid", "success"])
        .gte("created_at", thirtyDaysAgo);

      const monthlyRevenue = (revData || []).reduce((acc, row) => acc + Number(row.amount), 0);

      const { data: auditLogs } = await adminClient
        .from("subscription_audit_logs")
        .select("id, user_id, subscription_id, action, details, created_at")
        .order("created_at", { ascending: false })
        .limit(8);

      sendSuccess(res, {
        kpis: {
          activePlansCount: activePlansCount || 0,
          totalSubscribers: totalSubscribers || 0,
          activeSubscriptions: activeSubscriptions || 0,
          expiredSubscriptions: expiredSubscriptions || 0,
          pendingRenewals: pendingRenewals || 0,
          monthlyRevenue,
        },
        recentActivities: auditLogs || [],
      });
    } catch (err: any) {
      logger.error("[AdminController.getSubscriptionOverview] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscription overview", 500);
    }
  }

  static async getSubscriptionSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const settings = await SubscriptionService.getSettings();
      sendSuccess(res, settings);
    } catch (err: any) {
      logger.error("[AdminController.getSubscriptionSettings] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscription settings", 500);
    }
  }

  static async updateSubscriptionSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const updated = await SubscriptionService.updateSettings(req.body);
      sendSuccess(res, updated, "Settings updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateSubscriptionSettings] Error:", err.message || err);
      sendError(res, err.message || "Failed to update subscription settings", 500);
    }
  }

  static async getSubscriptionPlans(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminClient = getAdminClient();
      const { data: plans, error } = await adminClient
        .from("subscription_plans")
        .select("*")
        .order("sort_order", { ascending: true });

      if (error) throw new Error(error.message);
      sendSuccess(res, { plans: plans || [] });
    } catch (err: any) {
      logger.error("[AdminController.getSubscriptionPlans] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscription plans", 500);
    }
  }

  static async getSubscribers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminClient = getAdminClient();
      const page = parseInt((req.query.page as string) || "1", 10);
      const limit = parseInt((req.query.limit as string) || "10", 10);
      const status = (req.query.status as string) || "all";
      const from = (page - 1) * limit;
      const to = from + limit - 1;

      let query = adminClient
        .from("user_subscriptions")
        .select(`
          id,
          user_id,
          plan_id,
          status,
          starts_at,
          ends_at,
          auto_renew,
          created_at,
          plan:subscription_plans(name, price, currency),
          user:users(id, email),
          profile:user_profiles(display_name, first_name, last_name)
        `, { count: "exact" })
        .order("created_at", { ascending: false });

      if (status !== "all") {
        query = query.eq("status", status);
      }

      query = query.range(from, to);
      const { data, count, error } = await query;
      if (error) throw new Error(error.message);

      sendSuccess(res, {
        subscribers: data || [],
        total: count || 0,
        page,
        limit,
        totalPages: Math.ceil((count || 0) / limit),
      });
    } catch (err: any) {
      logger.error("[AdminController.getSubscribers] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscribers", 500);
    }
  }

  static async suspendSubscriber(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { subscriptionId, reason = "Admin suspension" } = req.body;
      if (!subscriptionId) {
        sendError(res, "subscriptionId is required", 400);
        return;
      }

      const adminClient = getAdminClient();
      const { data: sub, error: fetchErr } = await adminClient
        .from("user_subscriptions")
        .select("id, status, user_id")
        .eq("id", subscriptionId)
        .single();

      if (fetchErr || !sub) {
        sendError(res, "Subscription not found", 404);
        return;
      }

      await adminClient.from("user_subscriptions").update({
        status: "suspended",
        updated_at: new Date().toISOString(),
      }).eq("id", subscriptionId);

      await adminClient.from("subscription_audit_logs").insert({
        user_id: sub.user_id,
        subscription_id: subscriptionId,
        action: "SUSPENDED",
        details: { reason, suspended_by: req.user!.id },
      });

      sendSuccess(res, null, "Subscription suspended successfully");
    } catch (err: any) {
      logger.error("[AdminController.suspendSubscriber] Error:", err.message || err);
      sendError(res, err.message || "Failed to suspend subscription", 500);
    }
  }

  // ── Taxonomy Options & Uploads ──

  static async getTaxonomyOptions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminClient = getAdminClient();
      const [
        { data: languages },
        { data: difficulties },
        { data: classes },
        { data: subjects },
        { data: exams },
        { data: categories },
      ] = await Promise.all([
        adminClient.from("languages").select("id, name, code").eq("status", "active").order("name"),
        adminClient.from("difficulties").select("id, name, code").order("weight"),
        adminClient.from("classes").select("id, name, code").eq("status", "active").order("sort_order"),
        adminClient.from("subjects").select("id, name, code").eq("status", "active").order("name"),
        adminClient.from("exams").select("id, name, code, exam_type").eq("status", "active").order("name"),
        adminClient.from("exam_categories").select("id, exam_id, name, code").eq("status", "active").order("name"),
      ]);

      sendSuccess(res, {
        languages: languages || [],
        difficulties: difficulties || [],
        classes: classes || [],
        subjects: subjects || [],
        exams: exams || [],
        categories: categories || [],
      });
    } catch (err: any) {
      logger.error("[AdminController.getTaxonomyOptions] Error:", err.message || err);
      sendError(res, err.message || "Failed to load taxonomy options", 500);
    }
  }

  static async uploadMedia(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminClient = getAdminClient();
      const { base64Data, fileName, mimeType } = req.body;

      if (!base64Data || !fileName) {
        sendError(res, "base64Data and fileName are required", 400);
        return;
      }

      const fileExt = fileName.split(".").pop();
      const filePath = `questions/${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
      const buffer = Buffer.from(base64Data, "base64");

      const { error } = await adminClient.storage
        .from("question-media")
        .upload(filePath, buffer, {
          contentType: mimeType || "image/png",
          upsert: true,
        });

      if (error) {
        sendError(res, error.message, 500);
        return;
      }

      const { data: publicUrlData } = adminClient.storage
        .from("question-media")
        .getPublicUrl(filePath);

      sendSuccess(res, {
        url: publicUrlData.publicUrl,
        storageKey: filePath,
      }, "Media uploaded successfully");
    } catch (err: any) {
      logger.error("[AdminController.uploadMedia] Error:", err.message || err);
      sendError(res, err.message || "Failed to upload media", 500);
    }
  }

  static async getDrivers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await query("SELECT * FROM public.system_settings;");
      sendSuccess(res, { data: result.rows });
    } catch (err: any) {
      logger.error("[AdminController.getDrivers] Error:", err.message || err);
      sendError(res, err.message || "Failed to load driver settings", 500);
    }
  }

  static async updateDriver(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { key, active, future } = req.body;
      if (!key || !active) {
        sendError(res, "key and active parameters are required", 400);
        return;
      }

      const payload = { active, future: future || [] };
      const sql = `
        INSERT INTO public.system_settings (key, value, is_public, updated_by, updated_at)
        VALUES ($1, $2, false, $3, NOW())
        ON CONFLICT (key) DO UPDATE
        SET value = EXCLUDED.value,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()
        RETURNING *;
      `;
      const result = await query(sql, [key, JSON.stringify(payload), req.user?.id || null]);
      sendSuccess(res, { setting: result.rows[0] }, "Driver configuration updated successfully");
    } catch (err: any) {
      logger.error("[AdminController.updateDriver] Error:", err.message || err);
      sendError(res, err.message || "Failed to update driver configuration", 500);
    }
  }
}
