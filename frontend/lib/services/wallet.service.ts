// frontend/lib/services/wallet.service.ts
import { apiClient } from "../api-client";

export interface UserWallet {
  id: string;
  user_id: string;
  role: string;
  currency: string;
  available_balance_inr: number;
  pending_balance_inr: number;
  locked_balance_inr: number;
  available_balance_paise: string;
  pending_balance_paise: string;
  locked_balance_paise: string;
  formatted_available: string;
  formatted_pending: string;
  formatted_locked: string;
  is_frozen: boolean;
  freeze_reason: string | null;
  updated_at: string;
}

export interface WalletTransaction {
  id: string;
  wallet_id: string;
  user_id: string;
  transaction_type: string;
  direction: "credit" | "debit";
  amount_paise: string;
  amount_inr: number;
  balance_after_inr: number;
  formatted_amount: string;
  formatted_balance_after: string;
  status: "pending" | "completed" | "reversed" | "failed";
  reference_type: string | null;
  reference_id: string | null;
  idempotency_key: string;
  description: string;
  metadata: Record<string, any>;
  created_at: string;
}

export interface WalletStatementResponse {
  wallet: UserWallet;
  transactions: WalletTransaction[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ExpertQuotaProgress {
  expertUserId: string;
  month: string;
  freeResourcesPublished: number;
  freeQuotaTarget: number;
  isFreeQuotaMet: boolean;
  premiumResourcesPublished: number;
  premiumQuotaTarget: number;
  isPremiumQuotaMet: boolean;
  rewardsEarnedCount: number;
  rewardCountCap: number;
  earningsPaise: string;
  maxEarningsPaise: string;
  earningsInr: number;
  maxEarningsInr: number;
  formattedEarnings: string;
  formattedMaxEarnings: string;
  isEligibleForRewards: boolean;
}

export interface PolicyAuditEntry {
  version: number;
  updated_at: string;
  updated_by: string | null;
  change_summary?: string | null;
  changed_fields: string[];
  previous_values: Record<string, any>;
  new_values: Record<string, any>;
}

export interface LibraryFinancialPolicy {
  // Contributor Incentive System
  is_reward_system_active: boolean;
  reward_release_enabled: boolean;
  require_free_quota_for_rewards: boolean;

  // Monthly Contribution Quotas
  monthly_free_content_quota: number;
  monthly_premium_content_quota: number;

  // Reward Parameters & Ceilings
  fixed_reward_per_premium_paise: number;
  fixed_reward_per_premium_inr: number;
  monthly_reward_count_cap: number;
  max_monthly_earnings_paise: number;
  max_monthly_earnings_inr: number;
  reward_hold_period_days: number;

  // Subscription Refund Policies
  allow_student_refund_to_wallet: boolean;
  allow_aspirant_refund_to_wallet: boolean;

  // Wallet Administration Safeguards
  max_single_adjustment_paise: number;
  max_single_adjustment_inr: number;

  // Metadata & Audit
  version: number;
  updated_at?: string;
  updated_by?: string | null;
  change_summary?: string | null;
  audit_history?: PolicyAuditEntry[];
}

export class FrontendWalletService {
  /**
   * Get authenticated user's wallet
   */
  static async getMyWallet(): Promise<UserWallet> {
    const res = await apiClient.get<any>("/api/wallet/my");
    const data = res?.data !== undefined ? res.data : res;
    if (data && typeof data === "object") {
      if (!data.formatted_available && typeof data.available_balance_inr === "number") {
        data.formatted_available = new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(data.available_balance_inr);
      }
      if (!data.formatted_pending && typeof data.pending_balance_inr === "number") {
        data.formatted_pending = new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(data.pending_balance_inr);
      }
      if (!data.formatted_locked && typeof data.locked_balance_inr === "number") {
        data.formatted_locked = new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(data.locked_balance_inr);
      }
    }
    return data;
  }

  /**
   * Get statement of ledger transactions
   */
  static async getMyStatement(params: {
    type?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<WalletStatementResponse> {
    const query = new URLSearchParams();
    if (params.type && params.type !== "all") query.set("type", params.type);
    if (params.startDate) query.set("startDate", params.startDate);
    if (params.endDate) query.set("endDate", params.endDate);
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));

    const res = await apiClient.get<any>(`/api/wallet/statement?${query.toString()}`);
    return res?.data !== undefined ? res.data : res;
  }

  /**
   * Get monthly quota progress (Expert only)
   */
  static async getMyQuotaProgress(month?: string): Promise<ExpertQuotaProgress> {
    const query = month ? `?month=${encodeURIComponent(month)}` : "";
    const res = await apiClient.get<any>(`/api/wallet/quota${query}`);
    return res?.data !== undefined ? res.data : res;
  }

  /**
   * Admin: Get financial policy
   */
  static async getAdminFinancialPolicy(): Promise<LibraryFinancialPolicy> {
    const res = await apiClient.get<any>("/api/admin/wallet/policy");
    return res?.data !== undefined ? res.data : res;
  }

  /**
   * Admin: Update financial policy
   */
  static async updateAdminFinancialPolicy(
    updates: Partial<LibraryFinancialPolicy>,
    changeSummary?: string
  ): Promise<LibraryFinancialPolicy> {
    const payload = {
      ...updates,
      change_summary: changeSummary,
    };
    const res = await apiClient.put<any>("/api/admin/wallet/policy", payload);
    return res?.data !== undefined ? res.data : res;
  }

  /**
   * Admin: List wallets
   */
  static async adminListWallets(params: {
    role?: string;
    isFrozen?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<{
    wallets: (UserWallet & { users?: { id: string; email: string } })[];
    pagination: { total: number; page: number; limit: number; totalPages: number };
  }> {
    const query = new URLSearchParams();
    if (params.role && params.role !== "all") query.set("role", params.role);
    if (params.isFrozen !== undefined) query.set("isFrozen", String(params.isFrozen));
    if (params.search && params.search.trim()) query.set("search", params.search.trim());
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));

    const res = await apiClient.get<any>(`/api/admin/wallet/list?${query.toString()}`);
    return res?.data !== undefined ? res.data : res;
  }

  /**
   * Admin: Manual adjustment
   */
  static async adminAdjustWallet(data: {
    targetUserId: string;
    amountInr: number;
    direction: "credit" | "debit";
    targetBalance?: "available" | "locked";
    reason: string;
    notes?: string;
    idempotencyKey?: string;
  }): Promise<WalletTransaction> {
    const res = await apiClient.post<any>(
      "/api/admin/wallet/adjust",
      data,
      data.idempotencyKey
        ? { headers: { "idempotency-key": data.idempotencyKey } }
        : undefined
    );
    return res?.data !== undefined ? res.data : res;
  }

  /**
   * Admin: Freeze or Unfreeze wallet
   */
  static async adminToggleFreeze(data: {
    targetUserId: string;
    isFrozen: boolean;
    freezeReason?: string;
  }): Promise<UserWallet> {
    const res = await apiClient.post<any>("/api/admin/wallet/freeze", data);
    return res?.data !== undefined ? res.data : res;
  }

  /**
   * Admin: Batch release matured rewards
   */
  static async adminReleaseMaturedRewards(expertUserId?: string): Promise<{
    releasedCount: number;
    totalReleasedInr: number;
    formattedTotalReleased: string;
  }> {
    const res = await apiClient.post<any>("/api/admin/wallet/release-rewards", {
      expertUserId,
    });
    return res?.data !== undefined ? res.data : res;
  }
}
