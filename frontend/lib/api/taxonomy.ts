import { apiClient } from "@/lib/api-client";

export interface ClassSubjectMappingDto {
  id?: string;
  class_id: string;
  subject_id: string;
  sort_order?: number;
}

export interface ExamCategorySubjectMappingDto {
  id?: string;
  exam_category_id: string;
  subject_id: string;
  sort_order?: number;
}

export interface TaxonomyItemDto {
  id: string;
  name: string;
  code: string;
  status?: string;
  description?: string;
  created_at?: string;
  exam_id: string;
  subject_id: string;
  subject_name?: string;
  parent_id: string | null;
  class_ids?: string[];
  exam_category_ids?: string[];
  exams?: { id: string; name: string; code: string } | null;
}

export interface QuestionMetadataDto {
  boards: Array<{ id: string; name: string; code: string }>;
  classes: TaxonomyItemDto[];
  exams: Array<{ id: string; name: string; code: string }>;
  examCategories: TaxonomyItemDto[];
  subjects: TaxonomyItemDto[];
  topics: TaxonomyItemDto[];
  classSubjects: ClassSubjectMappingDto[];
  examCategorySubjects: ExamCategorySubjectMappingDto[];
  languages: Array<{ id: string; name: string; code: string }>;
  difficulties: Array<{ id: string; name: string; code: string }>;
  mocks: Array<{
    id: string;
    title: string;
    mock_code: string;
    scheduled_at?: string;
    starts_at?: string;
    status?: string;
  }>;
}

function normalizeTaxonomyItems(raw: any[]): TaxonomyItemDto[] {
  return raw
    .filter((item) => item && typeof item === "object" && typeof item.id === "string")
    .map((item) => ({
      id: item.id,
      name: String(item.name ?? ""),
      code: String(item.code ?? ""),
      status: item.status ?? undefined,
      description: item.description ?? undefined,
      created_at: item.created_at ?? undefined,
      exam_id: String(item.exam_id ?? item.exams?.id ?? ""),
      subject_id: String(item.subject_id ?? ""),
      subject_name: item.subject_name ? String(item.subject_name) : undefined,
      parent_id: item.parent_id ?? null,
      class_ids: Array.isArray(item.class_ids) ? item.class_ids.filter((x: any) => typeof x === "string") : [],
      exam_category_ids: Array.isArray(item.exam_category_ids)
        ? item.exam_category_ids.filter((x: any) => typeof x === "string")
        : [],
      exams: item.exams ?? null,
    }));
}

function normalizeClassSubjects(raw: any[]): ClassSubjectMappingDto[] {
  return raw
    .filter((m) => m && typeof m === "object" && typeof m.class_id === "string" && typeof m.subject_id === "string")
    .map((m) => ({
      id: typeof m.id === "string" ? m.id : undefined,
      class_id: m.class_id,
      subject_id: m.subject_id,
      sort_order: typeof m.sort_order === "number" ? m.sort_order : 0,
    }));
}

function normalizeExamCategorySubjects(raw: any[]): ExamCategorySubjectMappingDto[] {
  return raw
    .filter(
      (m) =>
        m && typeof m === "object" && typeof m.exam_category_id === "string" && typeof m.subject_id === "string"
    )
    .map((m) => ({
      id: typeof m.id === "string" ? m.id : undefined,
      exam_category_id: m.exam_category_id,
      subject_id: m.subject_id,
      sort_order: typeof m.sort_order === "number" ? m.sort_order : 0,
    }));
}

function normalizeMocks(raw: any[]): QuestionMetadataDto["mocks"] {
  return raw
    .filter((m) => m && typeof m === "object" && typeof m.id === "string")
    .map((m) => ({
      id: m.id,
      title: String(m.title ?? m.name ?? ""),
      mock_code: String(m.mock_code ?? ""),
      scheduled_at: m.scheduled_at ?? undefined,
      starts_at: m.starts_at ?? undefined,
      status: m.status ?? undefined,
    }));
}

function assertObjectPayload(payload: unknown, context: string): Record<string, any> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error(`Invalid ${context} response structure received from server.`);
  }
  const obj = payload as Record<string, any>;
  if (obj.success === false) {
    throw new Error(obj.error || obj.message || `${context} failed.`);
  }
  return obj;
}

/**
 * Validates and normalizes `/api/questions/metadata` payloads so empty/HTML/malformed
 * responses are never mistaken for an empty taxonomy database.
 */
export function parseTaxonomyMetadataPayload(payload: unknown): QuestionMetadataDto {
  const root = assertObjectPayload(payload, "taxonomy metadata");
  const candidate =
    root.data && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, any>)
      : root;

  if (candidate.success === false) {
    throw new Error(candidate.error || candidate.message || "Failed to load taxonomy metadata.");
  }

  const hasExpectedCollection =
    Array.isArray(candidate.classes) ||
    Array.isArray(candidate.examCategories) ||
    Array.isArray(candidate.subjects) ||
    Array.isArray(candidate.topics) ||
    Array.isArray(candidate.exams);

  if (!hasExpectedCollection) {
    throw new Error("Taxonomy metadata response is missing required taxonomy collections.");
  }

  const classSubjects = Array.isArray(candidate.classSubjects)
    ? normalizeClassSubjects(candidate.classSubjects)
    : [];
  const examCategorySubjects = Array.isArray(candidate.examCategorySubjects)
    ? normalizeExamCategorySubjects(candidate.examCategorySubjects)
    : [];

  return {
    boards: Array.isArray(candidate.boards) ? candidate.boards : [],
    classes: Array.isArray(candidate.classes) ? normalizeTaxonomyItems(candidate.classes) : [],
    exams: Array.isArray(candidate.exams) ? candidate.exams : [],
    examCategories: Array.isArray(candidate.examCategories)
      ? normalizeTaxonomyItems(candidate.examCategories)
      : [],
    subjects: Array.isArray(candidate.subjects) ? normalizeTaxonomyItems(candidate.subjects) : [],
    topics: Array.isArray(candidate.topics) ? normalizeTaxonomyItems(candidate.topics) : [],
    classSubjects,
    examCategorySubjects,
    languages: Array.isArray(candidate.languages) ? candidate.languages : [],
    difficulties: Array.isArray(candidate.difficulties) ? candidate.difficulties : [],
    mocks: Array.isArray(candidate.mocks) ? normalizeMocks(candidate.mocks) : [],
  };
}

export async function fetchTaxonomyMetadata(): Promise<QuestionMetadataDto> {
  const res = await apiClient.get<unknown>("/api/questions/metadata", {
    cache: "no-store",
  });
  return parseTaxonomyMetadataPayload(res);
}

export async function createTaxonomyClass(name: string, code: string): Promise<TaxonomyItemDto> {
  const res = assertObjectPayload(
    await apiClient.post<unknown>("/api/questions/taxonomy/class", { name, code }),
    "create class"
  );
  const created = res.class || res.data?.class;
  if (!created?.id) {
    throw new Error("Class was not returned in server response.");
  }
  return normalizeTaxonomyItems([created])[0];
}

export async function updateTaxonomyClass(id: string, name: string, code: string): Promise<void> {
  assertObjectPayload(
    await apiClient.put<unknown>(`/api/questions/taxonomy/class/${encodeURIComponent(id)}`, {
      name,
      code,
    }),
    "update class"
  );
}

export async function deleteTaxonomyClass(id: string): Promise<{ message?: string }> {
  const res = assertObjectPayload(
    await apiClient.delete<unknown>(`/api/questions/taxonomy/class/${encodeURIComponent(id)}`),
    "delete class"
  );
  return { message: res.message };
}

export async function createTaxonomyExamCategory(
  name: string,
  code: string,
  examId: string
): Promise<TaxonomyItemDto> {
  const res = assertObjectPayload(
    await apiClient.post<unknown>("/api/questions/taxonomy/exam-category", {
      name,
      code,
      examId,
    }),
    "create exam category"
  );
  const created = res.examCategory || res.data?.examCategory;
  if (!created?.id) {
    throw new Error("Exam category was not returned in server response.");
  }
  return normalizeTaxonomyItems([created])[0];
}

export async function updateTaxonomyExamCategory(
  id: string,
  name: string,
  code: string,
  examId: string
): Promise<void> {
  assertObjectPayload(
    await apiClient.put<unknown>(
      `/api/questions/taxonomy/exam-category/${encodeURIComponent(id)}`,
      { name, code, examId }
    ),
    "update exam category"
  );
}

export async function deleteTaxonomyExamCategory(id: string): Promise<{ message?: string }> {
  const res = assertObjectPayload(
    await apiClient.delete<unknown>(
      `/api/questions/taxonomy/exam-category/${encodeURIComponent(id)}`
    ),
    "delete exam category"
  );
  return { message: res.message };
}

export async function createTaxonomySubject(
  name: string,
  code: string,
  description?: string,
  options?: { classIds?: string[]; examCategoryIds?: string[] }
): Promise<TaxonomyItemDto | undefined> {
  const res = assertObjectPayload(
    await apiClient.post<unknown>("/api/questions/taxonomy/subject", {
      name,
      code,
      description,
      classIds: options?.classIds,
      examCategoryIds: options?.examCategoryIds,
    }),
    "create subject"
  );
  const raw = res.subject || res.data?.subject;
  return raw?.id ? normalizeTaxonomyItems([raw])[0] : undefined;
}

export async function updateTaxonomySubject(
  id: string,
  name: string,
  code: string,
  description?: string,
  options?: { classIds?: string[]; examCategoryIds?: string[] }
): Promise<void> {
  assertObjectPayload(
    await apiClient.put<unknown>(`/api/questions/taxonomy/subject/${encodeURIComponent(id)}`, {
      name,
      code,
      description,
      classIds: options?.classIds,
      examCategoryIds: options?.examCategoryIds,
    }),
    "update subject"
  );
}

export async function deleteTaxonomySubject(id: string): Promise<{ message?: string }> {
  const res = assertObjectPayload(
    await apiClient.delete<unknown>(`/api/questions/taxonomy/subject/${encodeURIComponent(id)}`),
    "delete subject"
  );
  return { message: res.message };
}

export async function createTaxonomyTopic(
  name: string,
  subjectId: string,
  description?: string
): Promise<TaxonomyItemDto | undefined> {
  const res = assertObjectPayload(
    await apiClient.post<unknown>("/api/questions/taxonomy/topic", {
      name,
      subjectId,
      description,
    }),
    "create topic"
  );
  const raw = res.topic || res.data?.topic;
  return raw?.id ? normalizeTaxonomyItems([raw])[0] : undefined;
}

export async function updateTaxonomyTopic(
  id: string,
  name: string,
  subjectId: string,
  description?: string
): Promise<void> {
  assertObjectPayload(
    await apiClient.put<unknown>(`/api/questions/taxonomy/topic/${encodeURIComponent(id)}`, {
      name,
      subjectId,
      description,
    }),
    "update topic"
  );
}

export async function deleteTaxonomyTopic(id: string): Promise<{ message?: string }> {
  const res = assertObjectPayload(
    await apiClient.delete<unknown>(`/api/questions/taxonomy/topic/${encodeURIComponent(id)}`),
    "delete topic"
  );
  return { message: res.message };
}

/**
 * Filter subjects belonging to a selected Student Academic Class via explicit class_subjects mappings.
 */
export function getSubjectsForClass<T extends { id: string; class_ids?: string[] }>(
  subjects: T[],
  classSubjects: ClassSubjectMappingDto[] | undefined,
  classId: string
): T[] {
  if (!classId) return [];
  const mappedIds = new Set(
    (classSubjects || []).filter((m) => m.class_id === classId).map((m) => m.subject_id)
  );
  return subjects.filter((sub) => mappedIds.has(sub.id) || sub.class_ids?.includes(classId));
}

/**
 * Filter subjects belonging to a selected Aspirant Exam Category via explicit exam_category_subjects mappings.
 */
export function getSubjectsForExamCategory<T extends { id: string; exam_category_ids?: string[] }>(
  subjects: T[],
  examCategorySubjects: ExamCategorySubjectMappingDto[] | undefined,
  examCategoryId: string
): T[] {
  if (!examCategoryId) return [];
  const mappedIds = new Set(
    (examCategorySubjects || [])
      .filter((m) => m.exam_category_id === examCategoryId)
      .map((m) => m.subject_id)
  );
  return subjects.filter(
    (sub) => mappedIds.has(sub.id) || sub.exam_category_ids?.includes(examCategoryId)
  );
}

/**
 * Filter topics belonging strictly to a selected Subject.
 */
export function getTopicsForSubject<T extends { subject_id?: string | null }>(
  topics: T[],
  subjectId: string
): T[] {
  if (!subjectId) return [];
  return topics.filter((t) => t.subject_id === subjectId);
}
