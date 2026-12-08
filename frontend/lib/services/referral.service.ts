// frontend/lib/services/referral.service.ts

export interface ReferralIdentityResponse {
  hasReferralCode: boolean;
  referralCode?: {
    id: string;
    code: string;
    status: string;
    click_count: number;
    signup_count: number;
    created_at: string;
  };
  partner?: {
    id: string;
    partnerCode: string;
    displayName: string;
  };
  referralLink?: string;
}

export interface ReferralValidationResponse {
  valid: boolean;
  code: string;
  status: string;
  referrerType: string;
  referrerName?: string;
  message?: string;
}

export interface ReferralPartnerMetricsResponse {
  summary: {
    referralCode: string;
    totalClicks: number;
    uniqueVisitors?: number;
    totalSignups: number;
    pendingAttributions?: number;
    invalidOrRevokedAttributions?: number;
    conversionRatePercent: number;
  };
  attributions: Array<{
    id: string;
    referralCode: string;
    status: string;
    capturedAt: string;
    attributedAt: string;
    maskedUser: string;
  }>;
  total: number;
  page: number;
  limit: number;
}

export class FrontendReferralService {
  /**
   * Validate a referral code via Next.js proxy
   */
  static async validateReferralCode(code: string): Promise<ReferralValidationResponse> {
    try {
      const res = await fetch(`/api/referrals/validate/${encodeURIComponent(code)}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
      const json = await res.json();
      return json.data || { valid: false, code, status: "revoked", referrerType: "partner" };
    } catch {
      return { valid: false, code, status: "revoked", referrerType: "partner", message: "Failed to validate code." };
    }
  }

  /**
   * Capture a referral landing event and store tracking cookie
   */
  static async captureReferral(referralCode: string, landingPath = "/"): Promise<{
    success: boolean;
    referralCode?: string;
    message?: string;
  }> {
    try {
      const res = await fetch("/api/referrals/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referralCode, landingPath }),
      });
      const json = await res.json();
      return {
        success: Boolean(json.success),
        referralCode: json.data?.referralCode,
        message: json.message,
      };
    } catch (err: any) {
      return { success: false, message: err.message || "Failed to record referral capture." };
    }
  }

  /**
   * Get referral identity and link for the current authenticated user/partner
   */
  static async getMyReferralIdentity(): Promise<ReferralIdentityResponse | null> {
    try {
      const res = await fetch("/api/referrals/me", {
        method: "GET",
        credentials: "include",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) return null;
      return json.data;
    } catch {
      return null;
    }
  }

  /**
   * Fetch partner referral metrics and attributed users list
   */
  static async getPartnerReferrals(page = 1, limit = 20): Promise<ReferralPartnerMetricsResponse | null> {
    try {
      const res = await fetch(`/api/referrals/partner?page=${page}&limit=${limit}`, {
        method: "GET",
        credentials: "include",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) return null;
      return json.data;
    } catch {
      return null;
    }
  }
}
