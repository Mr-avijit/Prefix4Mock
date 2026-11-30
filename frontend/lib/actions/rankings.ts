"use server";

import { cookies, headers } from "next/headers";
import { getCanonicalBackendOrigin } from "@/lib/api-config";

// Interfaces
export interface RankingsTaxonomy {
  boards: Array<{ id: string; name: string; code: string }>;
  classes: Array<{ id: string; name: string; code: string; sort_order: number }>;
  academic_streams: Array<{
    id: string;
    name: string;
    code: string;
    min_class_sort_order: number;
    max_class_sort_order: number;
  }>;
  subjects: Array<{ id: string; name: string; code: string }>;
  exams: Array<{ id: string; name: string; code: string; exam_type: string }>;
  exam_categories: Array<{ id: string; name: string; code: string; exam_id: string }>;
  languages: Array<{ id: string; name: string; code: string }>;
  states: Array<{ id: string; name: string; code: string; country: string }>;
}

export interface RankingsSummary {
  period?: "7d" | "30d" | "90d" | "all";
  period_label?: string;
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
    approved_questions?: number;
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
  // Common & Taxonomy filters
  board?: string;
  stream?: string;
  exam_category?: string;
  subject: string;
  language: string;
  account_status: string;
  state: string;
  country: string;
}

export interface CandidateNoteItem {
  id: string;
  user_id: string;
  admin_id: string;
  admin_name: string;
  admin_email: string;
  note_type: string;
  content: string;
  created_at: string;
  updated_at: string;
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
  notes_history?: CandidateNoteItem[];
  account_status?: string;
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
  period?: "7d" | "30d" | "90d" | "all";
  filters: {
    board?: string;
    class?: string;
    stream?: string;
    subject?: string;
    exam?: string;
    examCategory?: string;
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

export async function getRankingsTaxonomy(): Promise<{
  success: boolean;
  data: RankingsTaxonomy | null;
  error?: string;
}> {
  return fetchBackend("/api/rankings/taxonomy");
}

export async function getRankingsSummary(
  role: "student" | "aspirant" | "expert" = "student",
  period: "7d" | "30d" | "90d" | "all" = "30d"
): Promise<{ success: boolean; data: RankingsSummary | null; error?: string }> {
  return fetchBackend(`/api/rankings/summary?role=${encodeURIComponent(role)}&period=${encodeURIComponent(period)}`);
}

export async function getRankingsList(params: RankingsListParams) {
  const qParams = new URLSearchParams();
  qParams.set("role", params.role);
  qParams.set("search", params.search || "");
  qParams.set("page", String(params.page || 1));
  qParams.set("limit", String(params.limit || 10));
  qParams.set("sortBy", params.sortBy || "rank");
  qParams.set("sortOrder", params.sortOrder || "ASC");
  if (params.period) {
    qParams.set("period", params.period);
  }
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

export async function getUserNotes(userId: string): Promise<{ success: boolean; data: CandidateNoteItem[]; error?: string }> {
  return fetchBackend(`/api/rankings/user/${userId}/notes`);
}

export async function createUserNote(userId: string, content: string, noteType: string = "admin_note"): Promise<{ success: boolean; data?: CandidateNoteItem; error?: string }> {
  return fetchBackend(`/api/rankings/user/${userId}/notes`, {
    method: "POST",
    body: JSON.stringify({ content, noteType }),
  });
}

export async function updateUserNote(noteId: string, content: string): Promise<{ success: boolean; data?: CandidateNoteItem; error?: string }> {
  return fetchBackend(`/api/rankings/notes/${noteId}`, {
    method: "PATCH",
    body: JSON.stringify({ content }),
  });
}

export async function deleteUserNote(noteId: string): Promise<{ success: boolean; data?: { deleted: boolean }; error?: string }> {
  return fetchBackend(`/api/rankings/notes/${noteId}`, {
    method: "DELETE",
  });
}

export interface BulkActionResult {
  success: boolean;
  action?: "verify" | "suspend" | "activate";
  totalRequested?: number;
  processedCount?: number;
  failedCount?: number;
  successfulIds?: string[];
  failedItems?: Array<{ id: string; error: string }>;
  error?: string;
}

export async function executeRankingsBulkAction(
  action: "verify" | "suspend" | "activate",
  userIds: string[],
  reason?: string
): Promise<BulkActionResult> {
  return fetchBackend("/api/rankings/bulk-action", {
    method: "POST",
    body: JSON.stringify({ action, userIds, reason }),
  });
}

export async function updateCandidateStatus(
  userId: string,
  status: "approved" | "suspended" | "active",
  reason?: string
): Promise<{ success: boolean; data?: { userId: string; previousStatus: string; newStatus: string }; error?: string }> {
  return fetchBackend(`/api/rankings/user/${userId}/status`, {
    method: "POST",
    body: JSON.stringify({ status, reason }),
  });
}

export async function exportRankingsCSV(params: {
  role: "student" | "aspirant" | "expert";
  period?: "7d" | "30d" | "90d" | "all";
  search?: string;
  filters?: any;
  userIds?: string[];
}): Promise<{ success: boolean; csv?: string; filename?: string; error?: string }> {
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
  };

  try {
    const res = await fetch(`${backendOrigin}/api/rankings/export`, {
      method: "POST",
      headers: mergedHeaders,
      body: JSON.stringify(params),
      cache: "no-store",
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return { success: false, error: errJson.error || errJson.message || `Export failed with status ${res.status}` };
    }

    const csvText = await res.text();
    const disposition = res.headers.get("content-disposition") || "";
    let filename = `platform_rankings_${params.role}_${params.period || "30d"}_${new Date().toISOString().split("T")[0]}.csv`;
    const match = disposition.match(/filename="?([^"]+)"?/);
    if (match && match[1]) {
      filename = match[1];
    }

    return {
      success: true,
      csv: csvText,
      filename,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || "Failed to download CSV export.",
    };
  }
}

