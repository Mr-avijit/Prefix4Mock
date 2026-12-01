import { QuestionAuthor } from "@/types/question";

export interface ResolvedAuthorDisplay {
  id: string | null;
  name: string;
  avatarUrl: string | null;
  role: string | null;
  roleLabel: string | null;
  initials: string;
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getAuthorInitials(name: string): string {
  const cleaned = cleanText(name);
  if (!cleaned || cleaned === "Unknown Author") return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

/**
 * Resolves consistent creator display data across Admin Question Overview,
 * Question Details, and Expert Mock Queue without ever substituting the current
 * viewer or reviewer/approver for the creator.
 */
export function resolveQuestionAuthor(source: {
  author?: QuestionAuthor | null;
  author_name?: string | null;
  author_avatar?: string | null;
  author_role?: string | null;
  created_by?: string | null;
}): ResolvedAuthorDisplay {
  const name =
    cleanText(source.author?.name) ??
    cleanText(source.author_name) ??
    "Unknown Author";

  const avatarUrl =
    cleanText(source.author?.avatarUrl) ??
    cleanText(source.author_avatar) ??
    null;

  const explicitRole = cleanText(source.author?.role)?.toLowerCase() ?? null;
  const legacyRoleRaw = cleanText(source.author_role)?.toLowerCase() ?? null;
  const normalizedRole =
    explicitRole ??
    (legacyRoleRaw && legacyRoleRaw !== "you" && legacyRoleRaw !== "author"
      ? legacyRoleRaw
      : null);

  const roleLabel =
    normalizedRole === "admin"
      ? "Admin"
      : normalizedRole === "expert"
        ? "Expert"
        : null;

  return {
    id: cleanText(source.author?.id) ?? cleanText(source.created_by) ?? null,
    name,
    avatarUrl,
    role: normalizedRole,
    roleLabel,
    initials: getAuthorInitials(name),
  };
}
