// frontend/lib/services/library.service.ts
import { apiClient } from "../api-client";

export interface LibraryResource {
  id: string;
  title: string;
  description: string | null;
  resource_type: string;
  audience_type: "all" | "student" | "aspirant" | "specific_users";
  file_key: string;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  file_extension: string;
  download_policy: "download_allowed" | "preview_only" | "subscription_required" | "download_disabled";
  access_type: "free" | "subscription_protected" | "assigned_only";
  school_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  topic_id: string | null;
  target_academic_year: string | null;
  status: "draft" | "published" | "scheduled" | "archived";
  published_at: string | null;
  scheduled_at: string | null;
  expires_at: string | null;
  version: number;
  view_count: number;
  download_count: number;
  created_by: string | null;
  owner_role: string;
  tags: string[];
  created_at: string;
  updated_at: string;
  moderation_status?: "approved" | "pending_review" | "rejected" | "draft";
  rejection_reason?: string | null;
  schools?: { id: string; name: string } | null;
  classes?: { id: string; name: string; code?: string } | null;
  subjects?: { id: string; name: string; code?: string } | null;
  topics?: { id: string; name: string } | null;
  exams?: Array<{ id: string; name: string; code?: string }>;
  library_resource_exams?: Array<{
    exams: { id: string; name: string; code?: string };
  }>;
  is_bookmarked?: boolean;
}

export interface AspirantExamSummary {
  id: string;
  name: string;
  code: string;
  exam_type: string;
  resource_count: number;
}

export interface AspirantSubjectSummary {
  id: string;
  name: string;
  code: string;
  resource_count: number;
}

export interface AspirantLibrarySummary {
  stats: {
    total_resources: number;
    pyqs_count: number;
    notes_count: number;
    formula_count: number;
    bookmarked_count: number;
  };
  exams: AspirantExamSummary[];
  subjects: AspirantSubjectSummary[];
  target_exams: Array<{ id: string; name: string; code: string }>;
  recent_resources: Array<{
    id: string;
    title: string;
    resource_type: string;
    access_type: string;
    download_policy: string;
    file_extension: string;
    file_size_bytes: number;
    published_at: string | null;
    subject_name: string | null;
    exams: string[];
  }>;
}

export interface LibraryResourceDetails {
  id: string;
  title: string;
  description: string | null;
  resource_type: string;
  audience_type: string;
  access_type: string;
  download_policy: string;
  file_name: string;
  file_extension: string;
  file_size_bytes: number;
  mime_type: string;
  target_academic_year: string | null;
  published_at: string | null;
  view_count: number;
  download_count: number;
  subject: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
  exams: Array<{
    id: string;
    name: string;
    code: string;
    target_year?: number | null;
    category?: { id: string; name: string } | null;
  }>;
  stage: string | null;
  language: string | null;
  tags: string[];
  is_bookmarked: boolean;
  bookmarks_count: number;
  is_entitled: boolean;
  active_plan_name: string | null;
}

export interface ExpertStudioAnalytics {
  counts: {
    total: number;
    published: number;
    in_review: number;
    drafts: number;
    rejected: number;
    free: number;
    premium: number;
    total_views: number;
    total_downloads: number;
  };
  quota: {
    month: string;
    free_published: number;
    free_quota_target: number;
    is_free_quota_met: boolean;
    premium_published: number;
    premium_quota_target: number;
    is_premium_quota_met: boolean;
    rewards_earned_count: number;
    reward_count_cap: number;
    earnings_paise: number;
    max_earnings_paise: number;
    is_eligible_for_rewards: boolean;
    fixed_reward_per_premium_paise: number;
    reward_hold_period_days: number;
    is_reward_system_active: boolean;
    require_free_quota_for_rewards: boolean;
  };
  policy: {
    allow_expert_uploads: boolean;
    default_mode: "free_only" | "free_and_premium" | "admin_controlled";
    require_moderation_for_free: boolean;
    require_moderation_for_premium: boolean;
    school_scoped_only: boolean;
  };
  wallet: {
    available_paise: number;
    pending_paise: number;
    locked_paise: number;
    currency: string;
  };
}

export interface LibraryAccessResult {
  accessUrl: string;
  expiresIn: number;
  fileName: string;
  mimeType: string;
  fileExtension: string;
  mode: "preview" | "download";
  title: string;
}

export interface LibraryAnalytics {
  totalResources: number;
  publishedCount: number;
  draftCount: number;
  premiumCount: number;
  freeCount: number;
  expertCount: number;
  pendingReviewCount: number;
  totalDownloads: number;
  totalViews: number;
  recentUploads: Array<{
    id: string;
    title: string;
    resource_type: string;
    audience_type: string;
    access_type?: string;
    status?: string;
    view_count: number;
    download_count: number;
    created_at: string;
  }>;
}

export interface ExpertLibraryPolicy {
  default_mode: "free_only" | "free_and_premium" | "admin_controlled";
  allow_expert_uploads: boolean;
  require_moderation_for_free: boolean;
  require_moderation_for_premium: boolean;
  school_scoped_only: boolean;
}

export class LibraryClientService {
  /**
   * Directly upload file to Cloudflare R2 using presigned PUT URL
   */
  static async uploadFileToR2(
    file: File,
    category: string = "documents",
    onProgress?: (percent: number) => void
  ): Promise<{
    file_key: string;
    file_name: string;
    file_size_bytes: number;
    mime_type: string;
    file_extension: string;
  }> {
    onProgress?.(10);

    // 1. Request presigned upload authorization
    const reqRes = await apiClient.post<{
      uploadUrl: string;
      key: string;
      file_name: string;
      mime_type: string;
      file_extension: string;
    }>("/api/library/request-upload", {
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      fileSizeBytes: file.size,
      category,
    });

    const { uploadUrl, key, file_name, mime_type, file_extension } = reqRes;
    onProgress?.(40);

    // 2. Perform direct PUT upload to Cloudflare R2
    const uploadRes = await fetch(uploadUrl, {
      method: "PUT",
      body: file,
      headers: {
        "Content-Type": file.type || mime_type,
      },
    });

    if (!uploadRes.ok) {
      throw new Error(`Cloudflare R2 storage upload failed with status ${uploadRes.status}.`);
    }

    onProgress?.(100);

    return {
      file_key: key,
      file_name,
      file_size_bytes: file.size,
      mime_type,
      file_extension,
    };
  }

  /**
   * Create resource
   */
  static async createResource(payload: any): Promise<LibraryResource> {
    const res = await apiClient.post<LibraryResource>("/api/library", payload);
    return res;
  }

  /**
   * Student Catalog
   */
  static async getStudentCatalog(params: Record<string, any> = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await apiClient.get<{
      items: LibraryResource[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/library/student?${query}`);
    return res;
  }

  /**
   * Aspirant Catalog
   */
  static async getAspirantCatalog(params: Record<string, any> = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await apiClient.get<{
      items: LibraryResource[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/library/aspirant?${query}`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * Aspirant Library Summary & Dynamic Taxonomy
   */
  static async getAspirantSummary(): Promise<AspirantLibrarySummary> {
    const res = await apiClient.get<AspirantLibrarySummary>("/api/library/aspirant/summary");
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * Single Resource Details & Entitlement Check
   */
  static async getResourceDetails(id: string): Promise<LibraryResourceDetails> {
    const res = await apiClient.get<LibraryResourceDetails>(`/api/library/${id}`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * Expert Catalog
   */
  static async getExpertCatalog(params: Record<string, any> = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await apiClient.get<{
      items: LibraryResource[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/library/expert?${query}`);
    return res;
  }

  /**
   * Expert Creator Hub & Quota Analytics
   */
  static async getExpertAnalytics(): Promise<ExpertStudioAnalytics> {
    const res = await apiClient.get<ExpertStudioAnalytics>("/api/library/expert/analytics");
    return res;
  }

  /**
   * Expert: Submit draft resource for Admin moderation review
   */
  static async submitForModeration(id: string): Promise<LibraryResource> {
    const res = await apiClient.post<LibraryResource>(`/api/library/${id}/submit-review`);
    return res;
  }

  /**
   * Expert: Update resource metadata or replace file
   */
  static async expertUpdateResource(id: string, payload: any): Promise<LibraryResource> {
    const res = await apiClient.put<LibraryResource>(`/api/library/${id}`, payload);
    return res;
  }

  /**
   * Expert: Delete draft resource
   */
  static async expertDeleteResource(id: string): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/api/library/${id}`);
    return res;
  }

  /**
   * Admin Catalog
   */
  static async getAdminCatalog(params: Record<string, any> = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await apiClient.get<{
      items: LibraryResource[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/admin/library/resources?${query}`);
    return res;
  }

  /**
   * Admin Analytics
   */
  static async getAdminAnalytics(): Promise<LibraryAnalytics> {
    const res = await apiClient.get<LibraryAnalytics>("/api/admin/library/analytics");
    return res;
  }

  /**
   * Update resource (Admin)
   */
  static async updateResource(id: string, payload: any): Promise<LibraryResource> {
    const res = await apiClient.put<LibraryResource>(`/api/admin/library/resources/${id}`, payload);
    return res;
  }

  /**
   * Delete resource (Admin)
   */
  static async deleteResource(id: string): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/api/admin/library/resources/${id}`);
    return res;
  }

  /**
   * Get secure presigned preview or download access URL
   */
  static async getResourceAccess(id: string, mode: "preview" | "download"): Promise<LibraryAccessResult> {
    const res = await apiClient.get<LibraryAccessResult>(`/api/library/${id}/access?mode=${mode}`);
    return res;
  }

  /**
   * Toggle Bookmark
   */
  static async toggleBookmark(id: string): Promise<{ bookmarked: boolean }> {
    const res = await apiClient.post<{ bookmarked: boolean }>(`/api/library/${id}/bookmark`);
    return res;
  }

  /**
   * Get Expert Library Policy (Admin)
   */
  static async getExpertPolicy(): Promise<ExpertLibraryPolicy> {
    const res = await apiClient.get<ExpertLibraryPolicy>("/api/admin/library/expert-policy");
    return res;
  }

  /**
   * Update Expert Library Policy (Admin)
   */
  static async updateExpertPolicy(policy: Partial<ExpertLibraryPolicy>): Promise<ExpertLibraryPolicy> {
    const res = await apiClient.put<ExpertLibraryPolicy>("/api/admin/library/expert-policy", policy);
    return res;
  }

  /**
   * Get Moderation Queue (Admin)
   */
  static async getModerationQueue(params: Record<string, any> = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await apiClient.get<{
      items: LibraryResource[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/admin/library/moderation-queue?${query}`);
    return res;
  }

  /**
   * Approve Moderation Resource (Admin)
   */
  static async approveModeration(
    id: string,
    overrides?: { access_type?: string; download_policy?: string }
  ): Promise<LibraryResource> {
    const res = await apiClient.post<LibraryResource>(`/api/admin/library/moderation/${id}/approve`, overrides || {});
    return res;
  }

  /**
   * Reject Moderation Resource (Admin)
   */
  static async rejectModeration(id: string, reason: string): Promise<LibraryResource> {
    const res = await apiClient.post<LibraryResource>(`/api/admin/library/moderation/${id}/reject`, { reason });
    return res;
  }
}
