// frontend/lib/services/subscription.service.ts
import { fetchFromBackend } from "./http-client";

export interface PlanDuration {
  id: string;
  plan_id: string;
  duration_type: string;
  original_price: number;
  discount_price: number;
  discount_percent: number;
  offer_label: string | null;
  is_best_value: boolean;
  is_popular: boolean;
  auto_renew_supported: boolean;
  auto_renew_default: boolean;
  razorpay_plan_id: string | null;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  code: string;
  description: string | null;
  price: number;
  currency: string;
  duration_days: number;
  status: "active" | "draft" | "disabled";
  visibility: string;
  accent_color: string;
  is_popular: boolean;
  is_recommended: boolean;
  visibility_type: string;
  education_type: string | null;
  school_class: string | null;
  permissions: string[];
  allowed_coupons: string[];
  is_archived: boolean;
  display_order: number;
}

export class SubscriptionService {
  static async getSettings(): Promise<any> {
    return fetchFromBackend("/api/admin/subscription/settings");
  }

  static async updateSettings(settings: Record<string, any>, _userId: string): Promise<any> {
    return fetchFromBackend("/api/admin/subscription/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  }

  static async getSubscriptionEntitlement(userId: string): Promise<any> {
    return fetchFromBackend("/api/subscription/details");
  }

  static async calculateProration(userId: string, targetPlanId: string, durationType: string): Promise<any> {
    return fetchFromBackend("/api/subscription/calculate-proration", {
      method: "POST",
      body: JSON.stringify({ userId, targetPlanId, durationType }),
    });
  }

  static async createCheckoutOrder(params: any): Promise<any> {
    return fetchFromBackend("/api/subscription/create-order", {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  static async verifyPayment(params: any): Promise<any> {
    return fetchFromBackend("/api/subscription/verify-payment", {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  static async cancelAutoRenew(subscriptionId: string, reason?: string): Promise<any> {
    return fetchFromBackend("/api/subscription/cancel-autorenew", {
      method: "POST",
      body: JSON.stringify({ subscriptionId, reason }),
    });
  }

  static async runDailySubscriptionCron(): Promise<any> {
    return fetchFromBackend("/api/cron/subscription-expiry", {
      method: "POST",
    });
  }
}
