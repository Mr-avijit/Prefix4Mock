"use server";

import { cookies, headers } from "next/headers";
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import {
  AnnouncementItem,
  AnnouncementPriority,
  AnnouncementStatus,
  AudienceType,
  AdminAnnouncementFilters,
  UserAnnouncementFilters,
  CreateAnnouncementInput,
  CreateJobUpdateInput,
  AnnouncementAnalytics,
  ReviewAction,
  JobVerificationLog,
  RequestAnnouncementUploadInput,
  AnnouncementUploadResult,
  CandidateJobFilters,
  CandidateOpportunityItem,
  CandidateJobHubResponse,
  AnnouncementNotificationPreferences,
  AnnouncementNotificationItem,
  EngagementEventType,
  TrackEngagementInput,
  AdminAnnouncementAnalyticsSummary,
} from "@/types/announcements";

async function fetchBackend(subpath: string, options: RequestInit = {}) {
  const backendOrigin = getCanonicalBackendOrigin();
  const cookieStore = await cookies();
  let token =
    cookieStore.get("app_access_token")?.value ||
    cookieStore.get("app_session")?.value ||
    "";
  const reqHeaders = await headers();
  const incomingCookie = reqHeaders.get("cookie");
  const fallbackCookie = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  const cookieHeader = incomingCookie || fallbackCookie;

  const buildHeaders = (authToken: string): Record<string, string> => ({
    "Content-Type": "application/json",
    ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(options.headers as Record<string, string>),
  });

  let res = await fetch(`${backendOrigin}${subpath}`, {
    ...options,
    headers: buildHeaders(token),
    cache: "no-store",
  });

  // If 401 Unauthorized, attempt atomic token refresh if refresh token is available
  if (res.status === 401) {
    const refreshToken = cookieStore.get("app_refresh_token")?.value;
    if (refreshToken) {
      try {
        const refreshRes = await fetch(`${backendOrigin}/api/auth/refresh`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: cookieHeader,
          },
          body: JSON.stringify({ refreshToken }),
          cache: "no-store",
        });

        if (refreshRes.ok) {
          const refreshJson = await refreshRes.json().catch(() => ({}));
          const newAccessToken =
            refreshJson?.data?.accessToken ||
            refreshJson?.data?.token ||
            refreshJson?.session?.accessToken;

          if (newAccessToken) {
            token = newAccessToken;
            res = await fetch(`${backendOrigin}${subpath}`, {
              ...options,
              headers: buildHeaders(token),
              cache: "no-store",
            });
          }
        }
      } catch (_) {
        // Refresh attempt failed, continue to standard error throw
      }
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || json.message || `Request failed with status ${res.status}`);
  }
  return json.data !== undefined ? json.data : json;
}

export async function getAdminAnnouncements(filters: AdminAnnouncementFilters = {}) {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search) params.set("search", filters.search);
  if (filters.tab) params.set("tab", filters.tab);
  if (filters.category) params.set("category", filters.category);
  if (filters.audience) params.set("audience", filters.audience);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.status) params.set("status", filters.status);
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);

  return fetchBackend(`/api/announcements/admin?${params.toString()}`);
}

export async function getDynamicTargetRecipientCount(
  audienceType: AudienceType,
  targetId?: string | null,
  specificUserIds?: string[]
): Promise<number> {
  const data = await fetchBackend(`/api/announcements/target-count`, {
    method: "POST",
    body: JSON.stringify({ audienceType, targetId, specificUserIds }),
  });
  return data?.count || 0;
}

export async function getTaxonomyForTargeting() {
  return fetchBackend(`/api/announcements/taxonomy`);
}

export async function createAnnouncement(input: CreateAnnouncementInput) {
  return fetchBackend(`/api/announcements`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateAnnouncement(id: string, input: CreateAnnouncementInput) {
  return fetchBackend(`/api/announcements/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function duplicateAnnouncement(id: string) {
  return fetchBackend(`/api/announcements/${id}/duplicate`, {
    method: "POST",
  });
}

export async function togglePinAnnouncement(id: string, isPinned: boolean) {
  return fetchBackend(`/api/announcements/${id}/pin`, {
    method: "POST",
    body: JSON.stringify({ isPinned }),
  });
}

export async function updateAnnouncementStatus(id: string, newStatus: AnnouncementStatus) {
  return fetchBackend(`/api/announcements/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: newStatus }),
  });
}

export async function deleteAnnouncement(id: string) {
  return fetchBackend(`/api/announcements/${id}`, {
    method: "DELETE",
  });
}

export async function getAnnouncementAnalytics(announcementId: string): Promise<AnnouncementAnalytics | null> {
  return fetchBackend(`/api/announcements/${announcementId}/analytics`);
}

export async function getUserAnnouncements(filters: UserAnnouncementFilters = {}) {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search) params.set("search", filters.search);
  if (filters.tab) params.set("tab", filters.tab);
  if (filters.category) params.set("category", filters.category);

  return fetchBackend(`/api/announcements/user?${params.toString()}`);
}

const unreadCountCache = new Map<string, { count: number; timestamp: number }>();
const CACHE_TTL_MS = 60 * 1000;

export async function markAnnouncementAsRead(announcementId: string) {
  try {
    await fetchBackend(`/api/announcements/${announcementId}/read`, {
      method: "POST",
    });
    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";
    if (token) unreadCountCache.delete(token);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function acknowledgeAnnouncement(announcementId: string) {
  try {
    await fetchBackend(`/api/announcements/${announcementId}/ack`, {
      method: "POST",
    });
    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";
    if (token) unreadCountCache.delete(token);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function getUserUnreadAnnouncementCount(): Promise<number> {
  try {
    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "anonymous";

    const cached = unreadCountCache.get(token);
    const now = Date.now();
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      return cached.count;
    }

    const data = await fetchBackend(`/api/announcements/user/unread-count`);
    const count = data?.count || 0;
    unreadCountCache.set(token, { count, timestamp: now });
    return count;
  } catch {
    return 0;
  }
}

export async function getSingleUserAnnouncement(announcementId: string): Promise<AnnouncementItem | null> {
  const data = await fetchBackend(`/api/announcements/user/${announcementId}`);
  return data?.announcement || null;
}

export async function toggleAnnouncementReaction(announcementId: string, reactionType?: string) {
  return fetchBackend(`/api/announcements/${announcementId}/reaction`, {
    method: "POST",
    body: JSON.stringify({ reactionType }),
  });
}

export async function getAnnouncementComments(announcementId: string) {
  const data = await fetchBackend(`/api/announcements/${announcementId}/comments`);
  return data?.comments || [];
}

export async function createAnnouncementComment(announcementId: string, content: string, parentId?: string | null) {
  return fetchBackend(`/api/announcements/${announcementId}/comments`, {
    method: "POST",
    body: JSON.stringify({ content, parentId }),
  });
}

export async function editAnnouncementComment(commentId: string, content: string) {
  return fetchBackend(`/api/announcements/comments/${commentId}`, {
    method: "PUT",
    body: JSON.stringify({ content }),
  });
}

export async function deleteAnnouncementComment(commentId: string) {
  return fetchBackend(`/api/announcements/comments/${commentId}`, {
    method: "DELETE",
  });
}

export async function toggleAnnouncementBookmark(announcementId: string) {
  return fetchBackend(`/api/announcements/${announcementId}/bookmark`, {
    method: "POST",
  });
}

export async function reportAnnouncementOrComment(input: {
  announcementId?: string;
  commentId?: string;
  reason: string;
  details?: string;
}) {
  return fetchBackend(`/api/announcements/${input.announcementId || "target"}/report`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getAdminModerationReports(filters: { status?: string; page?: number; limit?: number } = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  return fetchBackend(`/api/announcements/admin/reports?${params.toString()}`);
}

export async function resolveModerationReport(reportId: string, action: "resolve" | "dismiss", resolutionNote?: string) {
  return fetchBackend(`/api/announcements/admin/reports/${reportId}`, {
    method: "PATCH",
    body: JSON.stringify({ action, resolutionNote }),
  });
}

export async function adminDeleteComment(commentId: string) {
  return fetchBackend(`/api/announcements/admin/comments/${commentId}`, {
    method: "DELETE",
  });
}

export async function createExpertAnnouncement(input: CreateAnnouncementInput) {
  return fetchBackend(`/api/announcements/expert`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getExpertAnnouncements(filters: AdminAnnouncementFilters = {}) {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search) params.set("search", filters.search);
  if (filters.tab) params.set("tab", filters.tab);
  if (filters.category) params.set("category", filters.category);
  return fetchBackend(`/api/announcements/expert/my?${params.toString()}`);
}

export async function updateExpertAnnouncement(id: string, input: CreateAnnouncementInput) {
  return fetchBackend(`/api/announcements/expert/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function deleteExpertAnnouncement(id: string) {
  return fetchBackend(`/api/announcements/expert/${id}`, {
    method: "DELETE",
  });
}

export async function reviewExpertAnnouncement(id: string, action: ReviewAction, reason?: string) {
  return fetchBackend(`/api/announcements/admin/${id}/review`, {
    method: "PATCH",
    body: JSON.stringify({ action, reason }),
  });
}

export async function getAdminAnnouncementById(id: string): Promise<AnnouncementItem> {
  return fetchBackend(`/api/announcements/admin/${id}`);
}

export async function verifyJobUpdate(id: string, is_verified: boolean, note?: string) {
  return fetchBackend(`/api/announcements/admin/${id}/verify-job`, {
    method: "POST",
    body: JSON.stringify({ is_verified, note }),
  });
}

export async function getJobVerificationHistory(id: string): Promise<JobVerificationLog[]> {
  return fetchBackend(`/api/announcements/admin/${id}/verification-history`);
}

export async function requestAnnouncementUpload(
  input: RequestAnnouncementUploadInput
): Promise<AnnouncementUploadResult> {
  return fetchBackend(`/api/announcements/request-upload`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getAttachmentAccessUrl(
  attachmentId: string,
  asAttachment: boolean = false
): Promise<{ accessUrl: string; expiresIn: number; fileName: string }> {
  return fetchBackend(`/api/announcements/attachments/${attachmentId}/access?asAttachment=${asAttachment}`);
}

export async function createExpertJobUpdate(input: CreateJobUpdateInput) {
  return fetchBackend(`/api/announcements/expert/job`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateExpertJobUpdate(id: string, input: CreateJobUpdateInput) {
  return fetchBackend(`/api/announcements/expert/job/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function getCandidateOpportunities(
  filters: CandidateJobFilters = {}
): Promise<CandidateJobHubResponse> {
  try {
    const params = new URLSearchParams();
    if (filters.search) params.set("search", filters.search);
    if (filters.opportunity_type && filters.opportunity_type !== "all") params.set("opportunity_type", filters.opportunity_type);
    if (filters.job_sector && filters.job_sector !== "all") params.set("job_sector", filters.job_sector);
    if (filters.job_type && filters.job_type !== "all") params.set("job_type", filters.job_type);
    if (filters.location) params.set("location", filters.location);
    if (filters.is_verified !== undefined && filters.is_verified !== "all") params.set("is_verified", String(filters.is_verified));
    if (filters.status && filters.status !== "all") params.set("status", filters.status);
    if (filters.saved_only) params.set("saved_only", "true");
    if (filters.sort_by) params.set("sort_by", filters.sort_by);
    if (filters.page) params.set("page", String(filters.page));
    if (filters.limit) params.set("limit", String(filters.limit));

    const qs = params.toString();
    return await fetchBackend(`/api/announcements/candidate-jobs${qs ? `?${qs}` : ""}`);
  } catch (err: any) {
    console.error("[getCandidateOpportunities] Action error:", err.message || err);
    return {
      opportunities: [],
      total: 0,
      page: filters.page || 1,
      limit: filters.limit || 12,
      totalPages: 0,
      summary: {
        total_active: 0,
        total_closing_soon: 0,
        total_verified: 0,
        total_saved: 0,
      },
    };
  }
}

export async function getCandidateOpportunity(id: string): Promise<CandidateOpportunityItem> {
  return fetchBackend(`/api/announcements/candidate-jobs/${id}`);
}

// =============================================================================
// Phase 5: Notification Preferences, In-App Inbox & Engagement Analytics
// =============================================================================

export async function getAnnouncementNotificationPreferences(): Promise<AnnouncementNotificationPreferences> {
  return fetchBackend(`/api/announcements/notifications/preferences`);
}

export async function updateAnnouncementNotificationPreferences(
  input: Partial<AnnouncementNotificationPreferences>
): Promise<AnnouncementNotificationPreferences> {
  return fetchBackend(`/api/announcements/notifications/preferences`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function getUserNotificationInbox(
  page: number = 1,
  limit: number = 15
): Promise<{
  notifications: AnnouncementNotificationItem[];
  total: number;
  unreadCount: number;
  page: number;
  totalPages: number;
}> {
  return fetchBackend(`/api/announcements/notifications/inbox?page=${page}&limit=${limit}`);
}

export async function markNotificationAsRead(id: string): Promise<{ success: boolean }> {
  return fetchBackend(`/api/announcements/notifications/inbox/${id}/read`, {
    method: "PATCH",
  });
}

export async function markAllNotificationsAsRead(): Promise<{ success: boolean; updatedCount: number }> {
  return fetchBackend(`/api/announcements/notifications/inbox/read-all`, {
    method: "POST",
  });
}

export async function trackAnnouncementEngagement(
  announcementId: string,
  eventType: EngagementEventType,
  metadata?: Record<string, any>
): Promise<{ success: boolean }> {
  return fetchBackend(`/api/announcements/${announcementId}/engage`, {
    method: "POST",
    body: JSON.stringify({ event_type: eventType, metadata }),
  });
}

export async function getAdminOverviewAnalytics(): Promise<AdminAnnouncementAnalyticsSummary> {
  return fetchBackend(`/api/announcements/admin/analytics/overview`);
}
