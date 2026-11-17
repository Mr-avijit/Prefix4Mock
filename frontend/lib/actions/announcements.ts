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
  AnnouncementAnalytics,
} from "@/types/announcements";

async function fetchBackend(subpath: string, options: RequestInit = {}) {
  const backendOrigin = getCanonicalBackendOrigin();
  const cookieStore = await cookies();
  const token =
    cookieStore.get("app_access_token")?.value ||
    cookieStore.get("app_session")?.value ||
    "";
  const reqHeaders = await headers();
  const incomingCookie = reqHeaders.get("cookie") || "";

  const mergedHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(incomingCookie ? { Cookie: incomingCookie } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string>),
  };

  const res = await fetch(`${backendOrigin}${subpath}`, {
    ...options,
    headers: mergedHeaders,
    cache: "no-store",
  });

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
