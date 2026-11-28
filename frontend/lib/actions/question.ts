"use server";

import { cookies, headers } from "next/headers";
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import { Question, QuestionOption, QuestionFilter, QuestionType, QuestionStatus } from "@/types/question";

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
  if (json && typeof json === "object") {
    if (json.data && typeof json.data === "object" && !Array.isArray(json.data)) {
      return { success: json.success ?? true, ...json.data, data: json.data, message: json.message };
    }
    return { success: json.success ?? true, ...json };
  }
  return { success: true, data: json };
}

export async function getQuestionsList(params: {
  page: number;
  limit: number;
  filters?: QuestionFilter;
}) {
  const qParams = new URLSearchParams();
  qParams.set("page", String(params.page));
  qParams.set("limit", String(params.limit));
  if (params.filters) {
    qParams.set("filters", JSON.stringify(params.filters));
  }

  return fetchBackend(`/api/questions?${qParams.toString()}`);
}

export async function getQuestionMetadata() {
  return fetchBackend(`/api/questions/metadata`);
}

export async function getQuestionStats() {
  return fetchBackend(`/api/questions/stats`);
}

export async function createQuestion(questionData: any) {
  return fetchBackend(`/api/questions`, {
    method: "POST",
    body: JSON.stringify(questionData),
  });
}

export async function bulkCreateQuestions(payload: {
  questions: any[];
  autoApprove?: boolean;
  source?: string;
  isUpload?: boolean;
}) {
  return fetchBackend(`/api/questions/bulk`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateQuestion(id: string, questionData: any) {
  return fetchBackend(`/api/questions/${id}`, {
    method: "PUT",
    body: JSON.stringify(questionData),
  });
}

export async function deleteQuestion(id: string) {
  return fetchBackend(`/api/questions/${id}`, {
    method: "DELETE",
  });
}

export async function updateQuestionStatus(id: string, status: QuestionStatus, comment: string = "") {
  return fetchBackend(`/api/questions/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, comment }),
  });
}

export async function updateMultipleQuestionsStatus(ids: string[], status: QuestionStatus, comment: string = "") {
  return fetchBackend(`/api/questions/batch/status`, {
    method: "PATCH",
    body: JSON.stringify({ ids, status, comment }),
  });
}

export async function createSubject(name: string, code: string, description: string = "") {
  return fetchBackend(`/api/questions/taxonomy/subject`, {
    method: "POST",
    body: JSON.stringify({ name, code, description }),
  });
}

export async function createTopic(name: string, subjectId: string, description: string = "") {
  return fetchBackend(`/api/questions/taxonomy/topic`, {
    method: "POST",
    body: JSON.stringify({ name, subjectId, description }),
  });
}

export async function createClass(name: string, code: string) {
  return fetchBackend(`/api/questions/taxonomy/class`, {
    method: "POST",
    body: JSON.stringify({ name, code }),
  });
}

export async function updateClass(id: string, name: string, code: string) {
  return fetchBackend(`/api/questions/taxonomy/class/${id}`, {
    method: "PUT",
    body: JSON.stringify({ name, code }),
  });
}

export async function deleteClass(id: string) {
  return fetchBackend(`/api/questions/taxonomy/class/${id}`, {
    method: "DELETE",
  });
}

export async function createExamCategory(name: string, code: string, examId: string = "") {
  return fetchBackend(`/api/questions/taxonomy/exam-category`, {
    method: "POST",
    body: JSON.stringify({ name, code, examId }),
  });
}

export async function updateExamCategory(id: string, name: string, code: string, examId: string = "") {
  return fetchBackend(`/api/questions/taxonomy/exam-category/${id}`, {
    method: "PUT",
    body: JSON.stringify({ name, code, examId }),
  });
}

export async function deleteExamCategory(id: string) {
  return fetchBackend(`/api/questions/taxonomy/exam-category/${id}`, {
    method: "DELETE",
  });
}

export async function getQuestionById(id: string) {
  return fetchBackend(`/api/questions/${id}`);
}

export async function getMockBuckets(params?: {
  page?: number;
  limit?: number;
  status?: string;
  mock_id?: string;
  expert_id?: string;
  search?: string;
  difficulty?: string;
}) {
  const qParams = new URLSearchParams();
  if (params?.page) qParams.set("page", String(params.page));
  if (params?.limit) qParams.set("limit", String(params.limit));
  if (params?.status) qParams.set("status", params.status);
  if (params?.mock_id) qParams.set("mock_id", params.mock_id);
  if (params?.expert_id) qParams.set("expert_id", params.expert_id);
  if (params?.search) qParams.set("search", params.search);
  if (params?.difficulty) qParams.set("difficulty", params.difficulty);

  const qs = qParams.toString();
  return fetchBackend(`/api/questions/buckets${qs ? `?${qs}` : ""}`);
}

export async function getMockBucketDetails(bucketId: string) {
  return fetchBackend(`/api/questions/buckets/${bucketId}`);
}

export async function submitMockBucket(bucketId: string) {
  return fetchBackend(`/api/questions/buckets/${bucketId}/submit`, {
    method: "POST",
  });
}

export async function reviewBucketQuestion(
  bucketId: string,
  questionId: string,
  action: "approved" | "rejected",
  comment?: string
) {
  return fetchBackend(`/api/questions/buckets/${bucketId}/questions/${questionId}/review`, {
    method: "PATCH",
    body: JSON.stringify({ action, comment }),
  });
}

export async function approveEntireMockBucket(bucketId: string) {
  return fetchBackend(`/api/questions/buckets/${bucketId}/approve-all`, {
    method: "PATCH",
  });
}
