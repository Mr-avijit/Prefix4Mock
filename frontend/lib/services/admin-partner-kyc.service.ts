export type AdminKycStatusFilter = "unverified" | "pending_review" | "verified" | "rejected";
export type AdminBankVerificationStatusFilter = "unverified" | "pending" | "verified" | "failed";
export type AdminPreferredMethodFilter = "bank_transfer" | "upi";

export interface AdminKycSafePartnerSummary {
  partnerCode: string;
  displayName: string;
  status: string;
}

export interface AdminKycQueueItem {
  profileId: string;
  partner: AdminKycSafePartnerSummary;
  preferredMethod: "bank_transfer" | "upi";
  maskedDestination: string | null;
  kycStatus: AdminKycStatusFilter;
  bankVerificationStatus: AdminBankVerificationStatusFilter;
  reviewedAt: string | null;
  verifiedAt: string | null;
  bankVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminKycQueueResponse {
  items: AdminKycQueueItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    kycStatus: string | null;
    bankVerificationStatus: string | null;
    preferredMethod: string | null;
  };
}

export interface AdminKycAuditSummaryEvent {
  id: string;
  action: string;
  scope: string | null;
  fromKycStatus: string | null;
  toKycStatus: string | null;
  fromBankStatus: string | null;
  toBankStatus: string | null;
  actorRole: string;
  requestId: string | null;
  createdAt: string;
}

export interface AdminKycProfileDetail extends AdminKycQueueItem {
  accountHolderName?: string;
  bankName?: string | null;
  ifscMasked: string | null;
  panMasked: string | null;
  hasPanOnFile: boolean;
  hasGstin: boolean;
  hasRejectionReason: boolean;
  rejectionReason: string | null;
  recentAuditEvents: AdminKycAuditSummaryEvent[];
}

export interface FetchAdminKycQueueParams {
  kycStatus?: AdminKycStatusFilter | "";
  bankVerificationStatus?: AdminBankVerificationStatusFilter | "";
  preferredMethod?: AdminPreferredMethodFilter | "";
  page?: number;
  limit?: number;
}

export const MAX_ADMIN_KYC_OFFSET = 5000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class AdminKycApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "AdminKycApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function getSafeUserFacingErrorMessage(status: number, json: unknown, retryAfterSeconds?: number): string {
  if (status === 401) {
    return "Authentication required. Your session may have expired; please sign in again.";
  }
  if (status === 403) {
    return "Access denied. Explicit PAYOUT_KYC_VIEW authorization is required to inspect Partner KYC records.";
  }
  if (status === 404) {
    return "Partner KYC profile not found.";
  }
  if (status === 429) {
    return retryAfterSeconds
      ? `Rate limit exceeded. Please wait ${retryAfterSeconds} seconds before retrying.`
      : "Rate limit exceeded. Please wait briefly before retrying.";
  }
  if (status === 503) {
    if (json && typeof json === "object") {
      const payload = json as Record<string, unknown>;
      if (
        payload.code === "RATE_LIMIT_EXCEEDED" &&
        typeof payload.error === "string" &&
        payload.error.trim()
      ) {
        return payload.error.trim();
      }
    }
    return "Admin KYC service or backing security dependency is temporarily unavailable (503).";
  }
  if (status >= 500) {
    return "Unable to load KYC records due to a server error.";
  }
  if (json && typeof json === "object") {
    const payload = json as Record<string, unknown>;
    if (typeof payload.error === "string" && payload.error.trim()) return payload.error.trim();
    if (typeof payload.message === "string" && payload.message.trim()) return payload.message.trim();
  }
  return `Request failed (${status}).`;
}

export function buildAdminKycQueueQueryString(params: FetchAdminKycQueueParams = {}): string {
  const page = Math.min(Math.max(Math.trunc(params.page ?? 1), 1), 250);
  const limit = Math.min(Math.max(Math.trunc(params.limit ?? 20), 1), 100);

  if ((page - 1) * limit > MAX_ADMIN_KYC_OFFSET) {
    throw new AdminKycApiError(
      "Requested page exceeds the safe maximum queue offset (5000).",
      400,
      "VALIDATION_ERROR"
    );
  }

  const sp = new URLSearchParams();
  sp.set("page", String(page));
  sp.set("limit", String(limit));

  if (params.kycStatus) {
    sp.set("kycStatus", params.kycStatus);
  }
  if (params.bankVerificationStatus) {
    sp.set("bankVerificationStatus", params.bankVerificationStatus);
  }
  if (params.preferredMethod) {
    sp.set("preferredMethod", params.preferredMethod);
  }

  return sp.toString();
}

export interface AdminKycRequestOptions {
  signal?: AbortSignal;
  fetcher?: typeof fetch;
}

/**
 * Strictly read-only KYC Queue fetcher (`GET /api/admin/partners/kyc`).
 * Enforces `cache: "no-store"`, `credentials: "include"`, zero web storage caching, and zero PII logging.
 */
export async function fetchAdminKycQueue(
  params: FetchAdminKycQueueParams = {},
  options: AdminKycRequestOptions = {}
): Promise<AdminKycQueueResponse> {
  const qs = buildAdminKycQueueQueryString(params);
  const doFetch = options.fetcher ?? fetch;

  const res = await doFetch(`/api/admin/partners/kyc?${qs}`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Cache-Control": "no-store",
    },
    signal: options.signal,
  });

  const json = await res.json().catch(() => null);
  const retryHeader = res.headers?.get?.("retry-after");
  const retryAfter = retryHeader && /^\d+$/.test(retryHeader.trim()) ? Number(retryHeader.trim()) : undefined;

  if (!res.ok || !json || json.success === false) {
    const code = typeof json?.code === "string" ? json.code : undefined;
    throw new AdminKycApiError(getSafeUserFacingErrorMessage(res.status, json, retryAfter), res.status, code, retryAfter);
  }

  const data = json.data as AdminKycQueueResponse | undefined;
  if (!data || !Array.isArray(data.items) || !data.pagination) {
    throw new AdminKycApiError("Unexpected response envelope from Admin KYC queue API.", 500);
  }

  return data;
}

/**
 * Strictly read-only KYC Detail fetcher (`GET /api/admin/partners/kyc/:profileId`).
 * Validates UUID locally before dispatch, enforces `no-store`, and never persists responses client-side.
 */
export async function fetchAdminKycDetail(
  profileId: string,
  options: AdminKycRequestOptions = {}
): Promise<AdminKycProfileDetail> {
  const trimmedId = typeof profileId === "string" ? profileId.trim() : "";
  if (!UUID_REGEX.test(trimmedId)) {
    throw new AdminKycApiError("Invalid KYC profile identifier format.", 400, "VALIDATION_ERROR");
  }

  const doFetch = options.fetcher ?? fetch;
  const res = await doFetch(`/api/admin/partners/kyc/${encodeURIComponent(trimmedId)}`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Cache-Control": "no-store",
    },
    signal: options.signal,
  });

  const json = await res.json().catch(() => null);
  const retryHeader = res.headers?.get?.("retry-after");
  const retryAfter = retryHeader && /^\d+$/.test(retryHeader.trim()) ? Number(retryHeader.trim()) : undefined;

  if (!res.ok || !json || json.success === false) {
    const code = typeof json?.code === "string" ? json.code : undefined;
    throw new AdminKycApiError(getSafeUserFacingErrorMessage(res.status, json, retryAfter), res.status, code, retryAfter);
  }

  const detail = json.data as AdminKycProfileDetail | undefined;
  if (!detail || typeof detail.profileId !== "string") {
    throw new AdminKycApiError("Unexpected response envelope from Admin KYC detail API.", 500);
  }

  return detail;
}
