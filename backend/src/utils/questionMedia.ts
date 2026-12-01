export interface QuestionMediaRow {
  id: string;
  question_id?: string | null;
  media_type?: string;
  storage_key: string;
  public_url?: string | null;
  mime_type?: string | null;
  file_size?: number | bigint | null;
  width?: number | null;
  height?: number | null;
  alt_text?: string | null;
  created_by?: string | null;
  created_at?: any;
}

export interface ParsedSerializedContent {
  text: string;
  image: string;
  mediaId: string | null;
  isJson: boolean;
}

export function isEphemeralPresignedUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  return (
    url.includes("X-Amz-Signature=") ||
    url.includes("X-Amz-Expires=") ||
    url.includes("X-Amz-Credential=")
  );
}

export function parseSerializedMediaContent(
  val: string | null | undefined
): ParsedSerializedContent {
  if (!val) {
    return { text: "", image: "", mediaId: null, isJson: false };
  }
  const trimmed = val.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return {
          text: typeof parsed.text === "string" ? parsed.text : "",
          image: typeof parsed.image === "string" ? parsed.image : "",
          mediaId: typeof parsed.media_id === "string" && parsed.media_id ? parsed.media_id : null,
          isJson: true,
        };
      }
    } catch {
      // Fallback to raw text
    }
  }
  return { text: val, image: "", mediaId: null, isJson: false };
}

/**
 * Strips temporary presigned URLs from serialized statement/explanation JSON before DB storage
 * whenever a durable `media_id` is available (or when the image itself is an ephemeral signed URL).
 */
export function sanitizeSerializedContentForStorage(
  raw: string | null | undefined,
  fallbackMediaId?: string | null
): string | null | undefined {
  if (raw === undefined || raw === null) return raw;
  const parsed = parseSerializedMediaContent(raw);
  if (!parsed.isJson) {
    return raw;
  }

  const mediaId = parsed.mediaId || fallbackMediaId || null;
  const safeImage =
    mediaId || isEphemeralPresignedUrl(parsed.image) ? "" : parsed.image || "";

  return JSON.stringify({
    text: parsed.text,
    media_id: mediaId,
    image: safeImage,
  });
}

/**
 * Sanitizes option_text before storing in `question_options` so presigned URLs
 * are not embedded as permanent identity when `media_id` exists.
 */
export function sanitizeOptionTextForStorage(
  optionText: string | null | undefined,
  optionImageUrl: string | null | undefined,
  mediaId: string | null | undefined
): string {
  const cleanText = typeof optionText === "string" ? optionText : "";
  if (cleanText) {
    const parsed = parseSerializedMediaContent(cleanText);
    if (parsed.isJson) {
      const resolvedMediaId = parsed.mediaId || mediaId || null;
      const safeImg =
        resolvedMediaId || isEphemeralPresignedUrl(parsed.image) ? "" : parsed.image || "";
      if (!safeImg && !resolvedMediaId) {
        return parsed.text;
      }
      return safeImg ? JSON.stringify({ text: parsed.text, image: safeImg }) : parsed.text;
    }
    return cleanText;
  }

  if (mediaId || !optionImageUrl || isEphemeralPresignedUrl(optionImageUrl)) {
    return "";
  }

  return JSON.stringify({ text: "", image: optionImageUrl });
}

export function extractMediaIdsFromSerializedQuestion(input: {
  statement?: string | null;
  explanation?: string | null;
  media_ids?: string[];
  statement_image_media_id?: string | null;
  explanation_image_media_id?: string | null;
  image_media_id?: string | null;
  options?: Array<{ media_id?: string | null }>;
}): string[] {
  const ids = new Set<string>();
  const stmtParsed = parseSerializedMediaContent(input.statement);
  const expParsed = parseSerializedMediaContent(input.explanation);

  if (stmtParsed.mediaId) ids.add(stmtParsed.mediaId);
  if (expParsed.mediaId) ids.add(expParsed.mediaId);
  if (input.statement_image_media_id) ids.add(input.statement_image_media_id);
  if (input.explanation_image_media_id) ids.add(input.explanation_image_media_id);
  if (input.image_media_id) ids.add(input.image_media_id);

  if (Array.isArray(input.media_ids)) {
    for (const id of input.media_ids) {
      if (id && typeof id === "string") ids.add(id);
    }
  }
  if (Array.isArray(input.options)) {
    for (const opt of input.options) {
      if (opt?.media_id) ids.add(opt.media_id);
    }
  }
  return Array.from(ids);
}

/**
 * Resolves fresh media URLs into statement, explanation, and options while preserving
 * backward compatibility with legacy questions containing embedded URLs without media_ids.
 */
export function resolveQuestionMediaHydration(params: {
  statement: string | null;
  explanation: string | null;
  options: Array<{ media_id?: string | null; option_text?: string | null }>;
  mediaRows: QuestionMediaRow[];
  mediaUrlMap: Map<string, string>;
}): {
  statement: string | null;
  explanation: string | null;
  statementImageUrl: string | null;
  statementImageMediaId: string | null;
  explanationImageUrl: string | null;
  explanationImageMediaId: string | null;
} {
  const { statement, explanation, options, mediaRows, mediaUrlMap } = params;
  const parsedStmt = parseSerializedMediaContent(statement);
  const parsedExp = parseSerializedMediaContent(explanation);

  const optionMediaIds = new Set<string>();
  for (const opt of options) {
    if (opt?.media_id) optionMediaIds.add(opt.media_id);
  }

  let statementMediaId: string | null = parsedStmt.mediaId;
  if (!statementMediaId) {
    const stmtMatch =
      mediaRows.find(
        (m) =>
          m?.id &&
          !optionMediaIds.has(m.id) &&
          typeof m.storage_key === "string" &&
          m.storage_key.startsWith("questions/statement/")
      ) ||
      mediaRows.find(
        (m) =>
          m?.id &&
          !optionMediaIds.has(m.id) &&
          typeof m.storage_key === "string" &&
          !m.storage_key.startsWith("questions/explanation/") &&
          !m.storage_key.startsWith("questions/option/")
      );
    statementMediaId = stmtMatch?.id || null;
  }

  let explanationMediaId: string | null = parsedExp.mediaId;
  if (!explanationMediaId) {
    const expMatch = mediaRows.find(
      (m) =>
        m?.id &&
        m.id !== statementMediaId &&
        !optionMediaIds.has(m.id) &&
        typeof m.storage_key === "string" &&
        m.storage_key.startsWith("questions/explanation/")
    );
    explanationMediaId = expMatch?.id || null;
  }

  const freshStmtUrl = statementMediaId ? mediaUrlMap.get(statementMediaId) || null : null;
  const freshExpUrl = explanationMediaId ? mediaUrlMap.get(explanationMediaId) || null : null;

  // Prefer fresh URL from durable media_id over any legacy stored URL
  const legacyStmtImage = parsedStmt.image && !isEphemeralPresignedUrl(parsedStmt.image)
    ? parsedStmt.image
    : parsedStmt.image || "";
  const resolvedStmtImage = freshStmtUrl || (statementMediaId ? "" : legacyStmtImage) || "";

  const legacyExpImage = parsedExp.image && !isEphemeralPresignedUrl(parsedExp.image)
    ? parsedExp.image
    : parsedExp.image || "";
  const resolvedExpImage = freshExpUrl || (explanationMediaId ? "" : legacyExpImage) || "";

  let hydratedStatement = statement;
  if (parsedStmt.isJson || statementMediaId || resolvedStmtImage) {
    hydratedStatement = JSON.stringify({
      text: parsedStmt.text,
      media_id: statementMediaId,
      image: resolvedStmtImage,
    });
  }

  let hydratedExplanation = explanation;
  if (parsedExp.isJson || explanationMediaId || resolvedExpImage) {
    hydratedExplanation = JSON.stringify({
      text: parsedExp.text,
      media_id: explanationMediaId,
      image: resolvedExpImage,
    });
  }

  return {
    statement: hydratedStatement,
    explanation: hydratedExplanation,
    statementImageUrl: resolvedStmtImage || null,
    statementImageMediaId: statementMediaId,
    explanationImageUrl: resolvedExpImage || null,
    explanationImageMediaId: explanationMediaId,
  };
}
