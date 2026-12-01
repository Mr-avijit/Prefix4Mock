export type QuestionAudienceTrack = "student" | "aspirant";

export interface ClassSubjectMapping {
  id?: string;
  class_id: string;
  subject_id: string;
  sort_order?: number;
}

export interface ExamCategorySubjectMapping {
  id?: string;
  exam_category_id: string;
  subject_id: string;
  sort_order?: number;
}

export interface TaxonomyHierarchyValidationInput {
  audience?: string | null;
  classId?: string | null;
  examCategoryId?: string | null;
  examId?: string | null;
  subjectId?: string | null;
  topicId?: string | null;
  isUpdate?: boolean;
  unchangedLegacySubjectPair?: boolean;
}

export interface TaxonomyHierarchyValidationRefs {
  classExists: boolean;
  examCategoryExists: boolean;
  examExists: boolean;
  subjectExists: boolean;
  topicRecord?: { id: string; subject_id: string } | null;
  mappedSubjectIdsForParent: string[];
  subjectHasAnyMappings: boolean;
}

export interface TaxonomyHierarchyValidationResult {
  valid: boolean;
  audience: QuestionAudienceTrack;
  error?: string;
}

/**
 * Deduplicate and trim an unknown list of UUID/string identifiers.
 */
export function sanitizeIdList(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Normalize a taxonomy code to lowercase trimmed ASCII slug form.
 */
export function normalizeTaxonomyCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "");
}

/**
 * Build O(1) lookup maps from junction mapping rows without N+1 queries.
 */
export function buildScopedSubjectLookup(
  classSubjects: ClassSubjectMapping[],
  examCategorySubjects: ExamCategorySubjectMapping[]
) {
  const classIdsBySubject = new Map<string, string[]>();
  const categoryIdsBySubject = new Map<string, string[]>();
  const subjectIdsByClass = new Map<string, Set<string>>();
  const subjectIdsByCategory = new Map<string, Set<string>>();

  for (const row of classSubjects || []) {
    if (!row?.class_id || !row?.subject_id) continue;
    const clsList = classIdsBySubject.get(row.subject_id) || [];
    if (!clsList.includes(row.class_id)) clsList.push(row.class_id);
    classIdsBySubject.set(row.subject_id, clsList);

    const subSet = subjectIdsByClass.get(row.class_id) || new Set<string>();
    subSet.add(row.subject_id);
    subjectIdsByClass.set(row.class_id, subSet);
  }

  for (const row of examCategorySubjects || []) {
    if (!row?.exam_category_id || !row?.subject_id) continue;
    const catList = categoryIdsBySubject.get(row.subject_id) || [];
    if (!catList.includes(row.exam_category_id)) catList.push(row.exam_category_id);
    categoryIdsBySubject.set(row.subject_id, catList);

    const subSet = subjectIdsByCategory.get(row.exam_category_id) || new Set<string>();
    subSet.add(row.subject_id);
    subjectIdsByCategory.set(row.exam_category_id, subSet);
  }

  return {
    classIdsBySubject,
    categoryIdsBySubject,
    subjectIdsByClass,
    subjectIdsByCategory,
  };
}

/**
 * Enforces canonical Student (Class -> Subject -> Topic) and
 * Aspirant (Exam Category -> Subject -> Topic) taxonomy integrity on create/update/bulk import.
 * Preserves backward compatibility for unchanged legacy unmapped questions during edits.
 */
export function validateQuestionTaxonomyHierarchy(
  input: TaxonomyHierarchyValidationInput,
  refs: TaxonomyHierarchyValidationRefs
): TaxonomyHierarchyValidationResult {
  const rawAudience = input.audience ? String(input.audience).trim().toLowerCase() : "";
  if (rawAudience && rawAudience !== "student" && rawAudience !== "aspirant") {
    return {
      valid: false,
      audience: "student",
      error: `Invalid question audience '${input.audience}'. Expected 'student' or 'aspirant'.`,
    };
  }

  const inferredAudience: QuestionAudienceTrack =
    rawAudience === "aspirant"
      ? "aspirant"
      : rawAudience === "student"
        ? "student"
        : input.examCategoryId || input.examId
          ? "aspirant"
          : "student";

  const classId = input.classId ? String(input.classId).trim() : "";
  const examCategoryId = input.examCategoryId ? String(input.examCategoryId).trim() : "";
  const examId = input.examId ? String(input.examId).trim() : "";
  const subjectId = input.subjectId ? String(input.subjectId).trim() : "";
  const topicId = input.topicId ? String(input.topicId).trim() : "";

  // 1. Track vs Parent boundary validation
  if (inferredAudience === "student") {
    if (examCategoryId || examId) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Student questions cannot be linked to an Exam Category or Competitive Exam.",
      };
    }
    if (!input.isUpdate && !classId) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Academic Class is required for Student questions.",
      };
    }
    if (classId && !refs.classExists) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Selected Academic Class does not exist or is inactive.",
      };
    }
  } else {
    if (classId) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Aspirant questions cannot be linked to a Student Academic Class.",
      };
    }
    if (!input.isUpdate && !examCategoryId && !examId) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Exam Category is required for Aspirant questions.",
      };
    }
    if ((examCategoryId || examId) && !refs.examCategoryExists && !refs.examExists) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Selected Exam Category or Exam does not exist or is inactive.",
      };
    }
  }

  // 2. Subject existence and parent-subject mapping integrity
  if (subjectId) {
    if (!refs.subjectExists) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Selected Subject does not exist or is inactive.",
      };
    }

    const activeParentId = inferredAudience === "student" ? classId : examCategoryId;
    const enforceParentMapping =
      Boolean(activeParentId) &&
      (refs.mappedSubjectIdsForParent.length > 0 || refs.subjectHasAnyMappings) &&
      !(input.isUpdate && input.unchangedLegacySubjectPair);

    if (enforceParentMapping && !refs.mappedSubjectIdsForParent.includes(subjectId)) {
      return {
        valid: false,
        audience: inferredAudience,
        error:
          inferredAudience === "student"
            ? "Selected Subject does not belong to the chosen Academic Class."
            : "Selected Subject does not belong to the chosen Exam Category.",
      };
    }
  }

  // 3. Topic-to-Subject ownership integrity (always enforced because topics.subject_id exists)
  if (topicId) {
    if (!refs.topicRecord) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Selected Topic does not exist or is inactive.",
      };
    }
    if (!subjectId || refs.topicRecord.subject_id !== subjectId) {
      return {
        valid: false,
        audience: inferredAudience,
        error: "Selected Topic does not belong to the chosen Subject.",
      };
    }
  }

  return {
    valid: true,
    audience: inferredAudience,
  };
}
