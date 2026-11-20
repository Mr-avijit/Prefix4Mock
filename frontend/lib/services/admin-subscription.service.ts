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
  LibraryEntitlementOptions,
  AuditLogsResponse,
  MigrationMetrics,
  ListMigrationUsersResponse,
  MigrationPreviewInput,
  MigrationPreviewResponse,
  CreateMigrationJobInput,
  MigrationJob,
  ListMigrationJobsResponse,
  UserTrialDetailResponse,
  UserTrialOverrideInput,
  IndividualUserMigrateInput,
  UserFrequencyStatusResponse,
  FrequencyResetInput,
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

  static async getLibraryOptions(): Promise<LibraryEntitlementOptions> {
    return apiClient.get<LibraryEntitlementOptions>("/api/admin/subscriptions/library-options");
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

  // ===========================================================================
  // MODULE E: USER TRIAL MIGRATION & ADMIN OPERATIONS (PHASE 1D.3)
  // ===========================================================================

  static async getMigrationMetrics(): Promise<MigrationMetrics> {
    return apiClient.get<MigrationMetrics>("/api/admin/subscriptions/migrations/metrics");
  }

  static async listMigrationUsers(filters?: {
    role?: string;
    trial_status?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<ListMigrationUsersResponse> {
    const params = new URLSearchParams();
    if (filters?.role && filters.role !== "all") params.append("role", filters.role);
    if (filters?.trial_status && filters.trial_status !== "all") params.append("trial_status", filters.trial_status);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.limit) params.append("limit", String(filters.limit));
    if (filters?.offset !== undefined) params.append("offset", String(filters.offset));

    const query = params.toString() ? `?${params.toString()}` : "";
    return apiClient.get<ListMigrationUsersResponse>(`/api/admin/subscriptions/migrations/users${query}`);
  }

  static async generateMigrationPreview(data: MigrationPreviewInput): Promise<MigrationPreviewResponse> {
    return apiClient.post<MigrationPreviewResponse>("/api/admin/subscriptions/migrations/preview", data);
  }

  static async createMigrationJob(
    data: CreateMigrationJobInput
  ): Promise<{ job: MigrationJob; message: string }> {
    return apiClient.post<{ job: MigrationJob; message: string }>("/api/admin/subscriptions/migrations/jobs", data);
  }

  static async listMigrationJobs(limit?: number, offset?: number): Promise<ListMigrationJobsResponse> {
    const params = new URLSearchParams();
    if (limit) params.append("limit", String(limit));
    if (offset !== undefined) params.append("offset", String(offset));

    const query = params.toString() ? `?${params.toString()}` : "";
    return apiClient.get<ListMigrationJobsResponse>(`/api/admin/subscriptions/migrations/jobs${query}`);
  }

  static async getMigrationJobById(id: string): Promise<MigrationJob> {
    return apiClient.get<MigrationJob>(`/api/admin/subscriptions/migrations/jobs/${id}`);
  }

  static async cancelMigrationJob(id: string): Promise<MigrationJob> {
    return apiClient.post<MigrationJob>(`/api/admin/subscriptions/migrations/jobs/${id}/cancel`, {});
  }

  static async getUserTrialDetails(userId: string): Promise<UserTrialDetailResponse> {
    return apiClient.get<UserTrialDetailResponse>(`/api/admin/subscriptions/users/${userId}/trial`);
  }

  static async overrideUserTrialQuota(
    userId: string,
    data: UserTrialOverrideInput
  ): Promise<UserTrialDetailResponse> {
    return apiClient.put<UserTrialDetailResponse>(`/api/admin/subscriptions/users/${userId}/trial/override`, data);
  }

  static async migrateIndividualUser(
    userId: string,
    data: IndividualUserMigrateInput
  ): Promise<{ success: boolean; message: string; userTrial: any }> {
    return apiClient.post<{ success: boolean; message: string; userTrial: any }>(
      `/api/admin/subscriptions/users/${userId}/trial/migrate`,
      data
    );
  }

  static async getUserFrequencyStatus(userId: string): Promise<UserFrequencyStatusResponse> {
    return apiClient.get<UserFrequencyStatusResponse>(`/api/admin/subscriptions/users/${userId}/frequency`);
  }

  static async resetUserFrequencyLock(
    userId: string,
    data: FrequencyResetInput
  ): Promise<{ success: boolean; message: string; resetAt: string }> {
    return apiClient.post<{ success: boolean; message: string; resetAt: string }>(
      `/api/admin/subscriptions/users/${userId}/frequency/reset`,
      data
    );
  }
}

