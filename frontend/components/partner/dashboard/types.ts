// frontend/components/partner/dashboard/types.ts

export type PartnerTab = "overview" | "coupons" | "referrals" | "profile";

export interface PartnerProfileData {
  id: string;
  partnerCode: string;
  displayName: string;
  contactEmail: string;
  contactPhone: string | null;
  sharePercentage: number;
  status: "active" | "paused" | "suspended" | "terminated";
  createdAt: string;
}

export interface PartnerCouponData {
  id: string;
  partner_id: string;
  coupon_id: string;
  assigned_at: string;
  coupon_code?: string;
  discount_type?: "percentage" | "fixed" | string;
  discount_value?: number;
  coupon_status?: "active" | "paused" | "expired" | "draft" | string;
  usage_limit?: number | null;
  per_user_limit?: number | null;
}

export interface PartnerDashboardContextData {
  partner: PartnerProfileData;
  assignedCouponsCount: number;
  dashboardEligible: boolean;
  status: string;
  capabilities: {
    canViewCoupons: boolean;
    canViewEarnings: boolean;
  };
}

export interface PartnerPerformanceSummaryData {
  partnerId: string;
  assignedCouponsCount: number;
  totalAttributedOrders: number;
  lifetimeEarnedPaise: string;
  pendingEarningsPaise: string;
  paidEarningsPaise: string;
  attributionOperational: boolean;
}
