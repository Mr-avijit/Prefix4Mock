// frontend/lib/services/admin-subscription.service.ts
import { apiClient } from "../api-client";
import {
  RoleType,
  ScopeType,
  PlanStatus,
  CurrentTrialPolicyResponse,
  TrialPolicyRevision,
  PublishTrialPolicyInput,
  DeactivateTrialPolicyInput,
  FrequencyPolicy,
  UpsertFrequencyPolicyInput,
  SubscriptionPlan,
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
  AuditLogsResponse,
} from "@/types/admin-subscription";

export class AdminSubscriptionApiService {
  // ===========================================================================
  // MODULE A: TRIAL POLICIES
  // ===========================================================================

  static async getCurrentTrialPolicy(role: RoleType): Promise<CurrentTrialPolicyResponse> {
    return apiClient.get<CurrentTrialPolicyResponse>(`/api/admin/subscriptions/policies/trial/${role}`);
  }

  static async getTrialPolicyHistory(role: RoleType): Promise<TrialPolicyRevision[]> {
    return apiClient.get<TrialPolicyRevision[]>(`/api/admin/subscriptions/policies/trial/${role}/history`);
  }

  static async publishTrialPolicy(data: PublishTrialPolicyInput): Promise<TrialPolicyRevision> {
    return apiClient.post<TrialPolicyRevision>("/api/admin/subscriptions/policies/trial/publish", data);
  }

  static async deactivateTrialPolicy(data: DeactivateTrialPolicyInput): Promise<TrialPolicyRevision> {
    return apiClient.post<TrialPolicyRevision>("/api/admin/subscriptions/policies/trial/deactivate", data);
  }

  // ===========================================================================
  // MODULE B: FREQUENCY POLICIES
  // ===========================================================================

  static async listFrequencyPolicies(): Promise<FrequencyPolicy[]> {
    return apiClient.get<FrequencyPolicy[]>("/api/admin/subscriptions/policies/frequency");
  }

  static async getFrequencyPolicy(role: RoleType, appliesTo: ScopeType): Promise<FrequencyPolicy> {
    return apiClient.get<FrequencyPolicy>(`/api/admin/subscriptions/policies/frequency/${role}/${appliesTo}`);
  }

  static async upsertFrequencyPolicy(data: UpsertFrequencyPolicyInput): Promise<FrequencyPolicy> {
    return apiClient.post<FrequencyPolicy>("/api/admin/subscriptions/policies/frequency", data);
  }

  static async toggleFrequencyPolicyStatus(
    role: RoleType,
    appliesTo: ScopeType,
    isEnabled: boolean
  ): Promise<FrequencyPolicy> {
    return apiClient.patch<FrequencyPolicy>("/api/admin/subscriptions/policies/frequency/status", {
      role,
      applies_to: appliesTo,
      is_enabled: isEnabled,
    });
  }

  // ===========================================================================
  // MODULE C: SUBSCRIPTION PLANS
  // ===========================================================================

  static async listSubscriptionPlans(filters?: {
    visibility_type?: string;
    status?: string;
    include_archived?: boolean;
  }): Promise<SubscriptionPlan[]> {
    const params = new URLSearchParams();
    if (filters?.visibility_type) params.append("visibility_type", filters.visibility_type);
    if (filters?.status) params.append("status", filters.status);
    if (filters?.include_archived !== undefined) {
      params.append("include_archived", String(filters.include_archived));
    }

    const query = params.toString() ? `?${params.toString()}` : "";
    return apiClient.get<SubscriptionPlan[]>(`/api/admin/subscriptions/plans${query}`);
  }

  static async getSubscriptionPlanById(id: string): Promise<SubscriptionPlan> {
    return apiClient.get<SubscriptionPlan>(`/api/admin/subscriptions/plans/${id}`);
  }

  static async createSubscriptionPlan(data: CreateSubscriptionPlanInput): Promise<SubscriptionPlan> {
    return apiClient.post<SubscriptionPlan>("/api/admin/subscriptions/plans", data);
  }

  static async updateSubscriptionPlan(id: string, data: UpdateSubscriptionPlanInput): Promise<SubscriptionPlan> {
    return apiClient.put<SubscriptionPlan>(`/api/admin/subscriptions/plans/${id}`, data);
  }

  static async toggleSubscriptionPlanStatus(id: string, status: PlanStatus): Promise<SubscriptionPlan> {
    return apiClient.patch<SubscriptionPlan>(`/api/admin/subscriptions/plans/${id}/status`, { status });
  }

  static async archiveSubscriptionPlan(id: string, reason?: string): Promise<SubscriptionPlan> {
    return apiClient.patch<SubscriptionPlan>(`/api/admin/subscriptions/plans/${id}/status`, {
      status: "archived",
      reason,
    });
  }

  // ===========================================================================
  // MODULE D: AUDIT LOGS
  // ===========================================================================

  static async getAuditLogs(filters?: {
    resource_type?: string;
    limit?: number;
    offset?: number;
  }): Promise<AuditLogsResponse> {
    const params = new URLSearchParams();
    if (filters?.resource_type && filters.resource_type !== "all") {
      params.append("resource_type", filters.resource_type);
    }
    if (filters?.limit) params.append("limit", String(filters.limit));
    if (filters?.offset !== undefined) params.append("offset", String(filters.offset));

    const query = params.toString() ? `?${params.toString()}` : "";
    return apiClient.get<AuditLogsResponse>(`/api/admin/subscriptions/audit-logs${query}`);
  }
}

