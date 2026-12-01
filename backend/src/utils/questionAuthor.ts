export interface QuestionAuthorDto {
  id: string | null;
  name: string;
  avatarUrl: string | null;
  role: string | null;
}

export interface ProfileNameFields {
  display_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
}

export function cleanNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes a Prisma `user_profiles` relation (1:1 object or legacy array)
 * without failing if the relation is null or incorrectly wrapped.
 */
export function extractUserProfileObject(
  relation: ProfileNameFields | ProfileNameFields[] | null | undefined
): ProfileNameFields | null {
  if (!relation) return null;
  if (Array.isArray(relation)) {
    return relation[0] || null;
  }
  return relation;
}

/**
 * Resolves a human-readable display name from profile fields cleanly,
 * ignoring empty/whitespace strings and never falling back to private email/phone PII.
 */
export function resolveProfileDisplayName(
  profile: ProfileNameFields | ProfileNameFields[] | null | undefined,
  fallback: string = "Unknown Author"
): string {
  const normalized = extractUserProfileObject(profile);
  const displayName = cleanNonEmptyString(normalized?.display_name);
  if (displayName) return displayName;

  const firstName = cleanNonEmptyString(normalized?.first_name);
  const lastName = cleanNonEmptyString(normalized?.last_name);
  const fullName = cleanNonEmptyString([firstName, lastName].filter(Boolean).join(" "));
  if (fullName) return fullName;

  return fallback;
}

/**
 * Resolves a creator's database role code deterministically without inferring it from the viewer.
 */
export function resolveCreatorRoleCode(
  rawRoleCode?: string | null,
  userRoles?: Array<{ is_primary?: boolean | null; roles?: { code?: string | null } | null }> | null
): string | null {
  const direct = cleanNonEmptyString(rawRoleCode)?.toLowerCase();
  if (direct) return direct;

  if (!Array.isArray(userRoles) || userRoles.length === 0) {
    return null;
  }

  const primary = userRoles.find(
    (ur) => ur?.is_primary && cleanNonEmptyString(ur.roles?.code)
  );
  if (primary?.roles?.code) {
    return primary.roles.code.trim().toLowerCase();
  }

  const codes = userRoles
    .map((ur) => cleanNonEmptyString(ur?.roles?.code)?.toLowerCase())
    .filter((c): c is string => Boolean(c));

  if (codes.includes("admin")) return "admin";
  if (codes.includes("expert")) return "expert";
  return codes[0] || null;
}

/**
 * Builds the canonical `author` object alongside backward-compatible flat fields.
 * Creator identity (`author`) NEVER substitutes the current viewer or reviewer/approver.
 */
export function buildQuestionAuthorContract(params: {
  createdBy?: string | null;
  rawName?: string | null;
  rawAvatar?: string | null;
  rawRole?: string | null;
  profile?: ProfileNameFields | ProfileNameFields[] | null;
  userRoles?: Array<{ is_primary?: boolean | null; roles?: { code?: string | null } | null }> | null;
  viewerUserId?: string;
  viewerRole?: string;
}): {
  author: QuestionAuthorDto;
  author_name: string;
  author_avatar: string | null;
  author_role: string;
} {
  const profileObj = extractUserProfileObject(params.profile);
  const nameFromRaw = cleanNonEmptyString(params.rawName);
  const nameFromProfile = resolveProfileDisplayName(profileObj, "Unknown Author");
  const resolvedName =
    nameFromRaw && nameFromRaw !== "System" ? nameFromRaw : nameFromProfile !== "Unknown Author" ? nameFromProfile : nameFromRaw || "Unknown Author";

  const resolvedAvatar =
    cleanNonEmptyString(params.rawAvatar) ?? cleanNonEmptyString(profileObj?.avatar_url) ?? null;

  const creatorRole = resolveCreatorRoleCode(params.rawRole, params.userRoles);

  // Preserve legacy `author_role` behavior ("You" for own expert questions in overview)
  // while keeping `author.role` strictly as the creator's true DB role.
  const legacyAuthorRole =
    params.viewerRole === "expert" && params.createdBy && params.createdBy === params.viewerUserId
      ? "You"
      : creatorRole === "admin"
        ? "Admin"
        : creatorRole === "expert"
          ? "Expert"
          : "Author";

  return {
    author: {
      id: cleanNonEmptyString(params.createdBy) || null,
      name: resolvedName,
      avatarUrl: resolvedAvatar,
      role: creatorRole,
    },
    author_name: resolvedName,
    author_avatar: resolvedAvatar,
    author_role: legacyAuthorRole,
  };
}
