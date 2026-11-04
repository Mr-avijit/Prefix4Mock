"use server";

import { cookies, headers } from "next/headers";
import { getCanonicalBackendOrigin } from "@/lib/api-config";

// Interfaces
export interface RankingsSummary {
  student: {
    top_student: {
      name: string;
      avatar: string;
      score: string;
      class?: string;
      school?: string;
    } | null;
    avg_score: number;
    attendance: number;
    assignments: number;
    sparkline: number[];
  };
  aspirant: {
    top_aspirant: {
      name: string;
      avatar: string;
      score: string;
      exam?: string;
    } | null;
    avg_mock_score: number;
    highest_accuracy: number;
    active_testers?: number;
    sparkline: number[];
  };
  expert: {
    top_expert: {
      name: string;
      avatar: string;
      rating: string;
      subject?: string;
    } | null;
    questions_created: number;
    approval_rate: number;
    avg_rating: number;
    sparkline: number[];
  };
}

export interface RankingListItem {
  id: string;
  unique_id: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  class?: string;
  school_name?: string;
  assignments?: number;
  attendance?: number;
  accuracy?: string;
  rank: number;
  score: string;
  target_exam?: string;
  mocks?: number;
  air?: number;
  percentile?: string;
  questions?: number;
  approvals?: number;
  rating?: string;
  subject: string;
  language: string;
  account_status: string;
  state: string;
  country: string;
}

export interface UserRankingsAnalytics {
  id: string;
  name: string;
  avatar: string;
  email: string;
  phone: string;
  role: string;
  batch: string;
  online_status: "online" | "offline";
  class: string;
  subject: string;
  global_rank: string;
  weekly_rank: string;
  monthly_rank: string;
  admin_notes: string;
  expert_feedback: string;
  last_login: string;
  last_active_device: string;
  last_active_ip: string;
  last_active_browser: string;
  last_active_system: string;
  performance: {
    correct: number;
    wrong: number;
    skipped: number;
    avg_accuracy: string;
    avg_time: string;
    negative_marks: string;
  };
  subject_performance: Array<{ subject: string; accuracy: number }>;
  difficulty_distribution: { easy: number; medium: number; hard: number };
  language_distribution: { English: number; Bengali: number };
  mock_history: Array<{ date: string; score: number; rank: number; status: string }>;
  timeline: Array<{ event: string; time: string; details: string }>;
  achievements: {
    badges: Array<{ title: string; desc: string }>;
    downloads: Array<{ title: string }>;
  };
}

export interface RankingsListParams {
  role: "student" | "aspirant" | "expert";
  search: string;
  page: number;
  limit: number;
  sortBy: string;
  sortOrder: "ASC" | "DESC";
  filters: {
    class?: string;
    subject?: string;
    language?: string;
    status?: string;
    state?: string;
    country?: string;
  };
}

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
    return { success: false, error: json.error || json.message || `Request failed with status ${res.status}` };
  }
  return json.data !== undefined ? json.data : json;
}

export async function getRankingsSummary(
  role: "student" | "aspirant" | "expert" = "student"
): Promise<{ success: boolean; data: RankingsSummary | null; error?: string }> {
  return fetchBackend(`/api/rankings/summary?role=${encodeURIComponent(role)}`);
}

export async function getRankingsList(params: RankingsListParams) {
  const qParams = new URLSearchParams();
  qParams.set("role", params.role);
  qParams.set("search", params.search || "");
  qParams.set("page", String(params.page || 1));
  qParams.set("limit", String(params.limit || 10));
  qParams.set("sortBy", params.sortBy || "rank");
  qParams.set("sortOrder", params.sortOrder || "ASC");
  if (params.filters) {
    qParams.set("filters", JSON.stringify(params.filters));
  }

  return fetchBackend(`/api/rankings/list?${qParams.toString()}`);
}

export async function getUserRankingsAnalytics(
  userId: string,
  role: "student" | "aspirant" | "expert"
): Promise<{ success: boolean; data: UserRankingsAnalytics | null; error?: string }> {
  return fetchBackend(`/api/rankings/user/${userId}/analytics?role=${encodeURIComponent(role)}`);
}

export async function saveUserRankingsNotes(userId: string, adminNotes: string, expertFeedback: string) {
  return fetchBackend(`/api/rankings/user/${userId}/notes`, {
    method: "POST",
    body: JSON.stringify({ adminNotes, expertFeedback }),
  });
}
