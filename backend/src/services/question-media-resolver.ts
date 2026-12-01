import { StorageService } from "./storage.service";
import {
  QuestionMediaRow,
  isEphemeralPresignedUrl,
  resolveQuestionMediaHydration,
} from "../utils/questionMedia";

/**
 * Generates fresh download URLs for question media records using durable `storage_key`
 * (or durable CDN `public_url` when approved and configured) without duplicating signing logic.
 */
export async function buildSignedMediaUrlMap(
  mediaList: QuestionMediaRow[],
  options: { isApproved: boolean; isAuthorizedForPrivate: boolean }
): Promise<Map<string, string>> {
  const mediaMap = new Map<string, string>();
  const { isApproved, isAuthorizedForPrivate } = options;

  const presignTasks: Promise<void>[] = [];
  for (const m of mediaList) {
    if (!m?.id) continue;
    if (isApproved && StorageService.isDurablePublicUrl(m.public_url)) {
      mediaMap.set(m.id, m.public_url!);
    } else if ((isApproved || isAuthorizedForPrivate) && m.storage_key) {
      presignTasks.push(
        StorageService.generateDownloadUrl({
          key: m.storage_key,
          isApproved,
          expiresInSeconds: 1800,
        })
          .then((signed) => {
            mediaMap.set(m.id, signed.downloadUrl);
          })
          .catch(() => {
            // Leave unresolved; client QuestionImage can retry via /api/media/:id/url
          })
      );
    }
  }

  if (presignTasks.length > 0) {
    await Promise.all(presignTasks);
  }

  return mediaMap;
}

/**
 * Hydrates statement, explanation, options, and media array on a fetched question
 * so clients always receive fresh URLs and canonical media_id references.
 */
export async function hydrateQuestionMediaPayload(params: {
  statement: string | null;
  explanation: string | null;
  options: Array<{
    id?: string;
    question_id?: string;
    option_key: string;
    option_text: string | null;
    option_html?: string | null;
    media_id?: string | null;
    is_correct: boolean;
    sort_order?: number;
  }>;
  mediaRows: QuestionMediaRow[];
  isApproved: boolean;
  isAuthorizedForPrivate: boolean;
}) {
  const mediaMap = await buildSignedMediaUrlMap(params.mediaRows, {
    isApproved: params.isApproved,
    isAuthorizedForPrivate: params.isAuthorizedForPrivate,
  });

  const hydratedContent = resolveQuestionMediaHydration({
    statement: params.statement,
    explanation: params.explanation,
    options: params.options,
    mediaRows: params.mediaRows,
    mediaUrlMap: mediaMap,
  });

  const mappedOptions = params.options.map((o, idx) => {
    let optText = o.option_text;
    const freshOptImg = o.media_id ? mediaMap.get(o.media_id) || null : null;
    let legacyOptImg: string | null = null;

    if (
      optText &&
      typeof optText === "string" &&
      optText.trim().startsWith("{") &&
      optText.trim().endsWith("}")
    ) {
      try {
        const parsed = JSON.parse(optText.trim());
        if (typeof parsed.image === "string" && parsed.image) {
          legacyOptImg = parsed.image;
        }
        if (typeof parsed.text === "string" || parsed.image !== undefined) {
          optText = typeof parsed.text === "string" ? parsed.text : "";
        }
      } catch {
        // Keep raw text
      }
    }

    const finalOptImg =
      freshOptImg ||
      (o.media_id
        ? null
        : legacyOptImg && !isEphemeralPresignedUrl(legacyOptImg)
          ? legacyOptImg
          : legacyOptImg);

    return {
      ...o,
      sort_order: o.sort_order ?? idx + 1,
      option_text: optText,
      option_image_url: finalOptImg,
    };
  });

  const mappedMedia = params.mediaRows.map((m) => ({
    ...m,
    file_size: m.file_size !== null && m.file_size !== undefined ? Number(m.file_size) : null,
    created_at:
      m.created_at && typeof m.created_at?.toISOString === "function"
        ? m.created_at.toISOString()
        : m.created_at ?? null,
    public_url:
      mediaMap.get(m.id) ||
      (params.isApproved && StorageService.isDurablePublicUrl(m.public_url) ? m.public_url : null),
  }));

  return {
    statement: hydratedContent.statement,
    explanation: hydratedContent.explanation,
    statementImageUrl: hydratedContent.statementImageUrl,
    statementImageMediaId: hydratedContent.statementImageMediaId,
    explanationImageUrl: hydratedContent.explanationImageUrl,
    explanationImageMediaId: hydratedContent.explanationImageMediaId,
    options: mappedOptions,
    media: mappedMedia,
  };
}
