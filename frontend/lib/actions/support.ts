"use server";

import { cookies, headers } from "next/headers";
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import {
  HelpCategory,
  HelpArticle,
  HelpFAQ,
  SupportTicket,
  TicketMessage,
  SupportKPIs,
  AdminTicketFilters,
  CreateTicketInput,
  CreateArticleInput,
  CreateFAQInput,
  TicketPriority,
  TicketStatus,
  HelpAudience,
} from "@/types/support";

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

// ── Public Help & Knowledgebase ──

export async function getPublicHelpData() {
  return fetchBackend(`/api/support/help/public`);
}

export async function searchHelpContent(query: string, role?: string) {
  const params = new URLSearchParams();
  if (query) params.set("query", query);
  if (role) params.set("role", role);
  return fetchBackend(`/api/support/help/search?${params.toString()}`);
}

export async function getHelpArticleBySlug(slug: string): Promise<HelpArticle | null> {
  const data = await fetchBackend(`/api/support/help/article/${slug}`);
  return data?.article || null;
}

export async function getUserHelpData(role: string) {
  return fetchBackend(`/api/support/help/user?role=${encodeURIComponent(role)}`);
}

// ── User Ticket Actions ──

export async function getUserTickets(): Promise<SupportTicket[]> {
  const data = await fetchBackend(`/api/support/tickets`);
  return data?.tickets || [];
}

export async function getTicketDetails(ticketId: string): Promise<{
  ticket: SupportTicket;
  messages: TicketMessage[];
}> {
  return fetchBackend(`/api/support/tickets/${ticketId}`);
}

export async function createSupportTicket(input: CreateTicketInput) {
  return fetchBackend(`/api/support/tickets`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function addTicketMessage({
  ticketId,
  message,
  attachments = [],
}: {
  ticketId: string;
  message: string;
  attachments?: any[];
}) {
  return fetchBackend(`/api/support/tickets/${ticketId}/message`, {
    method: "POST",
    body: JSON.stringify({ message, attachments }),
  });
}

export async function closeUserTicket(ticketId: string) {
  return fetchBackend(`/api/support/tickets/${ticketId}/close`, {
    method: "POST",
  });
}

// ── Admin Ticket Operations ──

export async function getAdminSupportDashboardKPIs(): Promise<SupportKPIs> {
  return fetchBackend(`/api/support/admin/kpis`);
}

export async function getAdminTickets(filters: AdminTicketFilters = {}): Promise<{
  tickets: SupportTicket[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search) params.set("search", filters.search);
  if (filters.tab) params.set("tab", filters.tab);
  if (filters.role) params.set("role", filters.role);
  if (filters.category_id) params.set("category_id", filters.category_id);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.status) params.set("status", filters.status);
  if (filters.assigned_to) params.set("assigned_to", filters.assigned_to);
  if (filters.date_from) params.set("date_from", filters.date_from);
  if (filters.date_to) params.set("date_to", filters.date_to);

  return fetchBackend(`/api/support/admin/tickets?${params.toString()}`);
}

export async function replyAdminTicket({
  ticketId,
  message,
  isInternal = false,
  attachments = [],
  newStatus,
}: {
  ticketId: string;
  message: string;
  isInternal?: boolean;
  attachments?: any[];
  newStatus?: TicketStatus;
}) {
  return fetchBackend(`/api/support/admin/tickets/${ticketId}/reply`, {
    method: "POST",
    body: JSON.stringify({ message, isInternal, attachments, newStatus }),
  });
}

export async function updateTicketStatus({
  ticketId,
  status,
}: {
  ticketId: string;
  status: TicketStatus;
}) {
  return fetchBackend(`/api/support/admin/tickets/${ticketId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function updateTicketPriority({
  ticketId,
  priority,
}: {
  ticketId: string;
  priority: TicketPriority;
}) {
  return fetchBackend(`/api/support/admin/tickets/${ticketId}/priority`, {
    method: "PATCH",
    body: JSON.stringify({ priority }),
  });
}

export async function assignTicket({
  ticketId,
  assignedTo,
}: {
  ticketId: string;
  assignedTo: string | null;
}) {
  return fetchBackend(`/api/support/admin/tickets/${ticketId}/assign`, {
    method: "PATCH",
    body: JSON.stringify({ assignedTo }),
  });
}

// ── Admin Articles & FAQs Management ──

export async function getAdminArticles(search?: string): Promise<HelpArticle[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  const data = await fetchBackend(`/api/support/admin/articles?${params.toString()}`);
  return data?.articles || [];
}

export async function createArticle(input: CreateArticleInput) {
  return fetchBackend(`/api/support/admin/articles`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateArticle(id: string, input: Partial<CreateArticleInput>) {
  return fetchBackend(`/api/support/admin/articles/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function deleteArticle(id: string) {
  return fetchBackend(`/api/support/admin/articles/${id}`, {
    method: "DELETE",
  });
}

export async function getAdminFAQs(search?: string): Promise<HelpFAQ[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  const data = await fetchBackend(`/api/support/admin/faqs?${params.toString()}`);
  return data?.faqs || [];
}

export async function createFAQ(input: CreateFAQInput) {
  return fetchBackend(`/api/support/admin/faqs`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateFAQ(id: string, input: Partial<CreateFAQInput>) {
  return fetchBackend(`/api/support/admin/faqs/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function deleteFAQ(id: string) {
  return fetchBackend(`/api/support/admin/faqs/${id}`, {
    method: "DELETE",
  });
}
