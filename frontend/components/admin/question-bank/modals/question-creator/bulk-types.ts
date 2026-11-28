export type ContentFormat = "text" | "image" | "mixed";

export interface BulkDraftOption {
  option_key: string; // "A" | "B" | "C" | "D"
  option_text: string;
  option_image_url?: string | null;
  media_id?: string | null;
}

export interface BulkDraftQuestion {
  id: string;
  content_format: ContentFormat;
  statement: string;
  image_url?: string | null;
  image_media_id?: string | null;
  options: BulkDraftOption[];
  correct_option: string; // "A" | "B" | "C" | "D"
  explanation: string;
  isExpanded: boolean;
}

export interface BulkQuestionStatusInfo {
  isReady: boolean;
  statusLabel: string;
  missingFields: string[];
  statusType: "ready" | "incomplete" | "error";
}

/**
 * Evaluates whether a Bulk Draft Question has fulfilled all requirements
 * based on its individual Content Format (Text Only, Image Only, Text + Image).
 * 
 * Rules:
 * - TEXT: Statement text required; each of the 4 options requires text.
 * - IMAGE: Statement image required; each of the 4 options requires image.
 * - BOTH (mixed): Statement requires text or image; each option independently requires text or image.
 * - All formats require 1 correct option selected.
 */
export function getBulkQuestionDetailedStatus(q: BulkDraftQuestion): BulkQuestionStatusInfo {
  const missing: string[] = [];
  const format = q.content_format || "text";

  // 1. Content format validation (statement vs image)
  if (format === "text") {
    if (!q.statement || !q.statement.trim()) {
      missing.push("Statement Text");
    }
  } else if (format === "image") {
    if (!q.image_url) {
      missing.push("Question Image");
    }
  } else if (format === "mixed") {
    if (!q.statement?.trim() && !q.image_url) {
      missing.push("Statement Content");
    }
  }

  // 2. Options validation (4 MCQ options A, B, C, D)
  const options = (q.options || []).slice(0, 4);
  if (format === "text") {
    const emptyOpts = options.filter(o => !o.option_text || !o.option_text.trim());
    if (emptyOpts.length > 0) {
      missing.push(`Option ${emptyOpts.map(o => o.option_key).join(", ")} text`);
    }
  } else if (format === "image") {
    const emptyOpts = options.filter(o => !o.option_image_url);
    if (emptyOpts.length > 0) {
      missing.push(`Option ${emptyOpts.map(o => o.option_key).join(", ")} image`);
    }
  } else if (format === "mixed") {
    const emptyOpts = options.filter(o => (!o.option_text || !o.option_text.trim()) && !o.option_image_url);
    if (emptyOpts.length > 0) {
      missing.push(`Option ${emptyOpts.map(o => o.option_key).join(", ")} content`);
    }
  }

  // 3. Correct answer selection
  if (!q.correct_option) {
    missing.push("Correct Answer");
  }

  const isReady = missing.length === 0;
  return {
    isReady,
    statusLabel: isReady ? "Ready" : `Missing ${missing[0]}`,
    missingFields: missing,
    statusType: isReady ? "ready" : "incomplete"
  };
}

export const CONTENT_FORMAT_OPTIONS: Array<{
  format: ContentFormat;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    format: "text",
    label: "Text Only",
    shortLabel: "Text",
    description: "Statement text only and answer options text only. No image uploaders."
  },
  {
    format: "image",
    label: "Image Only",
    shortLabel: "Image",
    description: "Statement image only and answer options images only. No text editors."
  },
  {
    format: "mixed",
    label: "Text + Image",
    shortLabel: "Text + Image",
    description: "Statement and options support text, image, or both text and image."
  }
];
