// frontend/lib/services/coupon.service.ts
import { fetchFromBackend } from "./http-client";

export interface CouponData {
  id?: string;
  code?: string;
  autoGenerateCode?: boolean;
  codePrefix?: string;
  codeLength?: number;
  description?: string | null;
  discount_type: "percentage" | "fixed_amount";
  discount_value: number;
  max_discount_amount?: number | null;
  min_order_amount?: number | null;
  starts_at?: string;
  ends_at?: string;
  usage_limit?: number | null;
  per_user_limit?: number | null;
  status: "active" | "inactive" | "expired" | "draft";
  is_first_time_user_only?: boolean;
  applies_to_plans?: string[];
  portal_mapping?: string[];
  education_groups?: string[];
  user_categories?: string[];
  excluded_plans?: string[];
  excluded_coupons?: string[];
  stackable?: boolean;
  is_public?: boolean;
  campaign_name?: string | null;
  display_title?: string | null;
  display_description?: string | null;
}

export interface CouponKPIs {
  total_coupons: number;
  active_coupons: number;
  total_discount_given: number;
  redemption_rate: number;
}

export class CouponService {
  static async isAdmin(_userId?: string): Promise<boolean> {
    try {
      const data = await fetchFromBackend("/api/auth/me");
      return data?.user?.role === "admin";
    } catch {
      return false;
    }
  }

  static async generateCouponCode(prefix?: string, length?: number): Promise<{ code: string }> {
    return fetchFromBackend("/api/admin/coupons/generate-code", {
      method: "POST",
      body: JSON.stringify({ prefix, length }),
    });
  }

  static async getPublicCoupons(planId?: string): Promise<{ coupons: any[] }> {
    const qParams = new URLSearchParams();
    if (planId) qParams.set("planId", planId);
    const queryStr = qParams.toString() ? `?${qParams.toString()}` : "";
    return fetchFromBackend(`/api/subscription/coupons/public${queryStr}`);
  }

  static async getCouponsList(params: {
    search?: string;
    status?: string;
    discount_type?: string;
    portal?: string;
    education_group?: string;
    visibility?: "all" | "public" | "private" | string;
    campaign_name?: string;
    partner_assignment?: "all" | "assigned" | "unassigned" | string;
    page?: number;
    limit?: number;
  }): Promise<{ list: any[]; total: number; page: number; limit: number; totalPages: number }> {
    const qParams = new URLSearchParams();
    if (params.search) qParams.set("search", params.search);
    if (params.status) qParams.set("status", params.status);
    if (params.discount_type) qParams.set("discount_type", params.discount_type);
    if (params.portal) qParams.set("portal", params.portal);
    if (params.education_group) qParams.set("education_group", params.education_group);
    if (params.visibility) qParams.set("visibility", params.visibility);
    if (params.campaign_name) qParams.set("campaign_name", params.campaign_name);
    if (params.partner_assignment) qParams.set("partner_assignment", params.partner_assignment);
    if (params.page) qParams.set("page", String(params.page));
    if (params.limit) qParams.set("limit", String(params.limit));

    return fetchFromBackend(`/api/admin/coupons?${qParams.toString()}`);
  }

  static async getCouponById(id: string): Promise<any> {
    const data = await fetchFromBackend(`/api/admin/coupons/${id}`);
    return data?.coupon || data;
  }

  static async createCoupon(_userId: string, data: CouponData): Promise<string> {
    const res = await fetchFromBackend("/api/admin/coupons", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res?.id || res?.coupon?.id || "";
  }

  static async updateCoupon(id: string, _userId: string, data: Partial<CouponData>): Promise<void> {
    await fetchFromBackend(`/api/admin/coupons/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  static async deleteCoupon(id: string, _userId: string): Promise<void> {
    await fetchFromBackend(`/api/admin/coupons/${id}`, {
      method: "DELETE",
    });
  }

  static async toggleCouponStatus(id: string, _userId: string, currentStatus: string): Promise<string> {
    const nextStatus = currentStatus === "active" ? "inactive" : "active";
    await fetchFromBackend(`/api/admin/coupons/${id}`, {
      method: "PUT",
      body: JSON.stringify({ status: nextStatus }),
    });
    return nextStatus;
  }

  static async bulkToggleStatus(ids: string[], _userId: string, newStatus: string): Promise<void> {
    await Promise.all(
      ids.map((id) =>
        fetchFromBackend(`/api/admin/coupons/${id}`, {
          method: "PUT",
          body: JSON.stringify({ status: newStatus }),
        })
      )
    );
  }

  static async bulkDelete(ids: string[], _userId: string): Promise<void> {
    await Promise.all(
      ids.map((id) =>
        fetchFromBackend(`/api/admin/coupons/${id}`, {
          method: "DELETE",
        })
      )
    );
  }

  static async getCouponKPIs(): Promise<CouponKPIs> {
    const data = await fetchFromBackend("/api/admin/coupons/overview");
    return data?.kpis || {
      total_coupons: 0,
      active_coupons: 0,
      total_discount_given: 0,
      redemption_rate: 0,
    };
  }

  static async getCouponAnalytics(): Promise<any> {
    return fetchFromBackend("/api/admin/coupons/analytics");
  }

  static async validateCoupon(
    code: string,
    planId: string,
    originalAmount: number,
    userId: string,
    existingCoupons: string[] = []
  ): Promise<any> {
    return fetchFromBackend("/api/subscription/validate-coupon", {
      method: "POST",
      body: JSON.stringify({
        code,
        plan_id: planId,
        original_amount: originalAmount,
        user_id: userId,
        existing_coupons: existingCoupons,
      }),
    });
  }

  static async redeemCoupon(couponId: string, userId: string, paymentId?: string): Promise<void> {
    await fetchFromBackend("/api/subscription/validate-coupon", {
      method: "POST",
      body: JSON.stringify({ couponId, userId, paymentId, action: "redeem" }),
    });
  }
}
