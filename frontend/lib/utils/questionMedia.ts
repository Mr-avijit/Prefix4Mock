import { Question, QuestionOption } from "@/types/question";

export function isEphemeralPresignedUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  return (
    url.includes("X-Amz-Signature=") ||
    url.includes("X-Amz-Expires=") ||
    url.includes("X-Amz-Credential=")
  );
}

export interface SerializedContentParts {
  text: string;
  image: string;
  mediaId: string | null;
}

export function parseQuestionMediaContent(
  val: string | null | undefined
): SerializedContentParts {
  if (!val) return { text: "", image: "", mediaId: null };
  const trimmed = val.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return {
          text: typeof parsed.text === "string" ? parsed.text : "",
          image: typeof parsed.image === "string" ? parsed.image : "",
          mediaId: typeof parsed.media_id === "string" && parsed.media_id ? parsed.media_id : null,
        };
      }
    } catch {
      // Fallback to raw string
    }
  }
  return { text: val, image: "", mediaId: null };
}

/**
 * Serializes statement/explanation JSON using `media_id` as the durable reference.
 * Presigned temporary URLs are stripped when `mediaId` is present so expired URLs are never stored as canonical.
 */
export function serializeQuestionMediaContent(params: {
  text: string;
  image: string | null;
  mediaId: string | null;
}): string {
  const safeImage =
    params.mediaId || isEphemeralPresignedUrl(params.image) ? "" : params.image || "";
  return JSON.stringify({
    text: params.text,
    media_id: params.mediaId || null,
    image: safeImage,
  });
}

/**
 * Resolves durable `(url, mediaId)` for statement or explanation when opening a question
 * in View, Overview, Review Queue, or Edit mode. Always prefers freshly signed `question.media`
 * URLs over legacy URLs embedded in JSON.
 */
export function resolveQuestionSlotMedia(
  question: Pick<
    Question,
    | "statement"
    | "explanation"
    | "options"
    | "media"
    | "statement_image_url"
    | "statement_image_media_id"
    | "explanation_image_url"
    | "explanation_image_media_id"
  >,
  slot: "statement" | "explanation"
): { text: string; url: string | null; mediaId: string | null } {
  const raw = slot === "statement" ? question.statement : question.explanation;
  const parsed = parseQuestionMediaContent(raw);
  const mediaList = Array.isArray(question.media) ? question.media : [];
  const optionMediaIds = new Set<string>(
    (question.options || []).map((o) => o.media_id).filter(Boolean) as string[]
  );

  let mediaId: string | null =
    slot === "statement"
      ? question.statement_image_media_id || parsed.mediaId || null
      : question.explanation_image_media_id || parsed.mediaId || null;

  if (!mediaId && mediaList.length > 0) {
    if (slot === "statement") {
      const stmtRow =
        mediaList.find(
          (m) =>
            m?.id &&
            !optionMediaIds.has(m.id) &&
            typeof m.storage_key === "string" &&
            m.storage_key.startsWith("questions/statement/")
        ) ||
        mediaList.find(
          (m) =>
            m?.id &&
            !optionMediaIds.has(m.id) &&
            typeof m.storage_key === "string" &&
            !m.storage_key.startsWith("questions/explanation/") &&
            !m.storage_key.startsWith("questions/option/")
        );
      mediaId = stmtRow?.id || null;
    } else {
      const expRow = mediaList.find(
        (m) =>
          m?.id &&
          !optionMediaIds.has(m.id) &&
          typeof m.storage_key === "string" &&
          m.storage_key.startsWith("questions/explanation/")
      );
      mediaId = expRow?.id || null;
    }
  }

  const matchedRow = mediaId ? mediaList.find((m) => m?.id === mediaId) : undefined;
  const explicitFreshUrl =
    slot === "statement" ? question.statement_image_url : question.explanation_image_url;

  const resolvedUrl =
    matchedRow?.public_url ||
    explicitFreshUrl ||
    parsed.image ||
    null;

  return {
    text: parsed.text,
    url: resolvedUrl || null,
    mediaId,
  };
}

/**
 * Resolves an option's freshly signed URL & media_id during hydration or rendering.
 */
export function resolveOptionSlotMedia(
  option: QuestionOption,
  mediaList?: any[]
): { url: string | null; mediaId: string | null } {
  const mediaId = option.media_id || null;
  const matchedRow =
    mediaId && Array.isArray(mediaList) ? mediaList.find((m) => m?.id === mediaId) : undefined;
  return {
    url: matchedRow?.public_url || option.option_image_url || null,
    mediaId,
  };
}
