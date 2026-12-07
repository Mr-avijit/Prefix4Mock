// backend/src/services/admin-partner-kyc.service.ts
import { getPrismaClient } from "../config/prisma";
import { serializePayoutDto } from "../utils/payout-serializer";
import { sanitizeString } from "../utils/redactor";
import { sanitizeClientErrorMessage } from "../utils/response";
import {
  AdminPartnerKycQueueQueryInput,
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  PayoutUuidSchema,
} from "../validators/partner-payout.schema";

export interface AdminPartnerKycDeps {
  prismaClient?: any;
}

export interface AdminPartnerKycSafePartnerDto {
  partnerCode: string;
  displayName: string;
  status: string;
}

export interface AdminPartnerKycQueueItemDto {
  profileId: string;
  partner: AdminPartnerKycSafePartnerDto;
  preferredMethod: "bank_transfer" | "upi";
  maskedDestination: string | null;
  kycStatus: "unverified" | "pending_review" | "verified" | "rejected";
  bankVerificationStatus: "unverified" | "pending" | "verified" | "failed";
  reviewedAt: string | null;
  verifiedAt: string | null;
  bankVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPartnerKycQueueResponseDto {
  items: AdminPartnerKycQueueItemDto[];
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

export interface AdminPartnerKycAuditSummaryDto {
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

export interface AdminPartnerKycProfileDetailDto extends AdminPartnerKycQueueItemDto {
  accountHolderName: string;
  bankName: string | null;
  ifscMasked: string | null;
  panMasked: string | null;
  hasPanOnFile: boolean;
  hasGstin: boolean;
  hasRejectionReason: boolean;
  rejectionReason: string | null;
  recentAuditEvents: AdminPartnerKycAuditSummaryDto[];
}

/**
 * Minimized explicit Prisma `select` for ordinary Admin KYC Queue reads (`GET /api/admin/partners/kyc`).
 * Accessible to `PAYOUT_READ` callers (including `settlement_operator`), so it omits even
 * `account_holder_name`, `bank_name`, `ifsc_code`, `pan_last4`, `gstin`, `verification_provider_ref`,
 * `rejection_reason`, all `*_encrypted`/`*_hash` columns, and all internal UUIDs (`*_by`, `user_id`).
 */
export const ADMIN_KYC_PROFILE_QUEUE_SELECT = {
  id: true,
  partner_id: true,
  preferred_method: true,
  account_number_last4: true,
  upi_id_masked: true,
  kyc_status: true,
  bank_verification_status: true,
  reviewed_at: true,
  verified_at: true,
  bank_verified_at: true,
  created_at: true,
  updated_at: true,
  partners: {
    select: {
      id: true,
      partner_code: true,
      display_name: true,
      status: true,
    },
  },
} as const;

/**
 * Minimized explicit Prisma `select` for Admin KYC Profile Detail reads (`GET /api/admin/partners/kyc/:profileId`).
 * Adds strictly bounded masked operational fields (`account_holder_name`, `bank_name`, `ifsc_code` to derive
 * masked suffix, `pan_last4` to derive masked suffix, `gstin` solely to derive `hasGstin` boolean, and
 * `rejection_reason` sanitized against internal diagnostics). Still excludes `verification_provider_ref`,
 * `*_encrypted`, `*_hash`, `encryption_key_version`, and all internal operator/user UUIDs (`*_by`, `user_id`).
 */
export const ADMIN_KYC_PROFILE_DETAIL_SELECT = {
  ...ADMIN_KYC_PROFILE_QUEUE_SELECT,
  account_holder_name: true,
  bank_name: true,
  ifsc_code: true,
  pan_last4: true,
  gstin: true,
  rejection_reason: true,
} as const;

/**
 * Explicit allowlisted Prisma `select` for immutable `partner_kyc_audit_logs` timeline summaries.
 * Strictly omits `actor_id` (internal UUIDs), `ip_address`, `user_agent`, and raw `metadata` JSONB.
 */
export const ADMIN_KYC_AUDIT_SAFE_SELECT = {
  id: true,
  action: true,
  scope: true,
  from_kyc_status: true,
  to_kyc_status: true,
  from_bank_status: true,
  to_bank_status: true,
  actor_role: true,
  request_id: true,
  created_at: true,
} as const;

const SAFE_CORRELATION_ID_REGEX = /^[A-Za-z0-9._:-]{1,64}$/;
const INTERNAL_PROVIDER_OR_DIAG_REGEX =
  /razorpay|webhook|stack trace|\bat\s+[A-Za-z0-9_.]+\s*\(|sqlstate|errcode|econnrefused|prisma|postgrest|supabase/i;

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function buildMaskedDestination(row: any): string | null {
  if (row?.preferred_method === "bank_transfer") {
    return row.account_number_last4 ? `XXXX${row.account_number_last4}` : null;
  }
  if (row?.preferred_method === "upi") {
    return row.upi_id_masked ?? null;
  }
  return null;
}

/**
 * Masks IFSC branch routing code (`HDFC0001234` -> `HDFCXXXX234`) so exact branch location
 * is withheld in ordinary PAYOUT_READ responses while retaining institution/last-3 verification cues.
 */
export function maskIfscForKycDetail(rawIfsc: string | null | undefined): string | null {
  if (!rawIfsc || typeof rawIfsc !== "string") return null;
  const trimmed = rawIfsc.trim().toUpperCase();
  if (trimmed.length !== 11) return null;
  return `${trimmed.slice(0, 4)}XXXX${trimmed.slice(-3)}`;
}

/**
 * Scrubs internal error messages, SQL/Prisma traces, provider refs, tokens, and PII from rejection notes.
 */
export function sanitizeRejectionReasonForDisplay(rawReason: string | null | undefined): string | null {
  if (!rawReason || typeof rawReason !== "string") return null;
  const trimmed = rawReason.trim();
  if (!trimmed) return null;
  if (INTERNAL_PROVIDER_OR_DIAG_REGEX.test(trimmed)) {
    return "Rejection details withheld (internal diagnostic text scrubbed).";
  }
  const scrubbed = sanitizeClientErrorMessage(trimmed, 400);
  if (scrubbed === "Request could not be processed") {
    return "Rejection details withheld (internal diagnostic text scrubbed).";
  }
  return scrubbed.slice(0, 500);
}

/**
 * Accepts only safe correlation identifiers in audit output; strips bearer tokens, JWTs, URLs, or malformed values.
 */
export function sanitizeRequestIdForDisplay(rawRequestId: string | null | undefined): string | null {
  if (!rawRequestId || typeof rawRequestId !== "string") return null;
  const trimmed = rawRequestId.trim();
  if (!trimmed || trimmed.startsWith("eyJ")) return null;
  const redacted = sanitizeString(trimmed);
  if (redacted !== trimmed) return null;
  return SAFE_CORRELATION_ID_REGEX.test(trimmed) ? trimmed : null;
}

function assertValidPartnerRelation(row: any): void {
  if (!row?.partners || row.partners.id !== row.partner_id) {
    throw new PartnerPayoutDomainError(
      "Partner payout profile not found.",
      404,
      PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND
    );
  }
}

function mapRowToSafeQueueItem(row: any): AdminPartnerKycQueueItemDto {
  assertValidPartnerRelation(row);

  return serializePayoutDto({
    profileId: row.id,
    partner: {
      partnerCode: row.partners.partner_code,
      displayName: row.partners.display_name,
      status: row.partners.status,
    },
    preferredMethod: row.preferred_method,
    maskedDestination: buildMaskedDestination(row),
    kycStatus: row.kyc_status,
    bankVerificationStatus: row.bank_verification_status,
    reviewedAt: toIsoOrNull(row.reviewed_at),
    verifiedAt: toIsoOrNull(row.verified_at),
    bankVerifiedAt: toIsoOrNull(row.bank_verified_at),
    createdAt: toIsoOrNull(row.created_at) || new Date().toISOString(),
    updatedAt: toIsoOrNull(row.updated_at) || new Date().toISOString(),
  });
}

/**
 * Data-Minimized, Strictly Read-Only Admin Partner KYC Queue & Detail Service (P2C.4B.2C + P2C.4B.2D).
 *
 * Security & Separation Invariants:
 *  - Performs read-only Prisma queries exclusively (`findMany`, `count`, `findFirst`).
 *  - Never writes, verifies, approves, rejects, assigns reviewers, or decrypts PII.
 *  - Preserves future Option B P2C.4B.2 Two-Actor invariant (`reviewed_by !== verified_by`
 *    via `PayoutRbacService.authorizeTwoActorVerification(...)`) untouched.
 */
export class AdminPartnerKycService {
  /**
   * Lists minimized Partner payout profiles for read-only operational KYC queue inspection.
   * Uses explicit field allowlisting, offset-bounded pagination, and deterministic sorting.
   */
  public static async listKycQueue(
    query: AdminPartnerKycQueueQueryInput,
    deps?: AdminPartnerKycDeps
  ): Promise<AdminPartnerKycQueueResponseDto> {
    const prisma = deps?.prismaClient ?? getPrismaClient();
    const page = Math.min(Math.max(query.page ?? 1, 1), 250);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    if (skip > 5000) {
      throw new PartnerPayoutDomainError(
        "Pagination offset exceeds safe maximum (5000)",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const where: Record<string, any> = {};
    if (query.kycStatus) {
      where.kyc_status = query.kycStatus;
    }
    if (query.bankVerificationStatus) {
      where.bank_verification_status = query.bankVerificationStatus;
    }
    if (query.preferredMethod) {
      where.preferred_method = query.preferredMethod;
    }

    const orderBy = [{ updated_at: "desc" as const }, { id: "asc" as const }];

    const [rows, total] = await Promise.all([
      prisma.partner_payout_profiles.findMany({
        where,
        select: ADMIN_KYC_PROFILE_QUEUE_SELECT,
        orderBy,
        skip,
        take: limit,
      }),
      prisma.partner_payout_profiles.count({ where }),
    ]);

    const items = (rows || []).map((row: any) => mapRowToSafeQueueItem(row));
    const totalCount = typeof total === "number" ? total : Number(total || 0);
    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    return serializePayoutDto({
      items,
      pagination: {
        page,
        limit,
        total: totalCount,
        totalPages,
      },
      filters: {
        kycStatus: query.kycStatus ?? null,
        bankVerificationStatus: query.bankVerificationStatus ?? null,
        preferredMethod: query.preferredMethod ?? null,
      },
    });
  }

  /**
   * Retrieves a minimized masked Partner payout profile + composite-linked recent KYC audit summary.
   * Returns a uniform 404 PAYOUT_PROFILE_NOT_FOUND when absent or partner-mismatched without leaking peer details.
   */
  public static async getKycDetail(
    profileId: string,
    deps?: AdminPartnerKycDeps
  ): Promise<AdminPartnerKycProfileDetailDto> {
    const parsedId = PayoutUuidSchema.safeParse(profileId);
    if (!parsedId.success) {
      throw new PartnerPayoutDomainError(
        "profileId: Invalid UUID format",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const prisma = deps?.prismaClient ?? getPrismaClient();
    const row = await prisma.partner_payout_profiles.findFirst({
      where: { id: parsedId.data },
      select: ADMIN_KYC_PROFILE_DETAIL_SELECT,
    });

    if (!row || !row.partners || row.partners.id !== row.partner_id) {
      throw new PartnerPayoutDomainError(
        "Partner payout profile not found.",
        404,
        PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND
      );
    }

    // Fetch chronological allowlisted audit summary strictly scoped by composite (payout_profile_id, partner_id)
    let auditRows: any[] = [];
    if (prisma.partner_kyc_audit_logs && typeof prisma.partner_kyc_audit_logs.findMany === "function") {
      auditRows = await prisma.partner_kyc_audit_logs.findMany({
        where: {
          payout_profile_id: row.id,
          partner_id: row.partner_id,
        },
        select: ADMIN_KYC_AUDIT_SAFE_SELECT,
        orderBy: [{ created_at: "desc" as const }, { id: "asc" as const }],
        take: 20,
      });
    }

    const baseDto = mapRowToSafeQueueItem(row);
    const sanitizedReason = sanitizeRejectionReasonForDisplay(row.rejection_reason);

    return serializePayoutDto({
      ...baseDto,
      accountHolderName: row.account_holder_name,
      bankName: row.bank_name ?? null,
      ifscMasked: maskIfscForKycDetail(row.ifsc_code),
      panMasked: row.pan_last4 ? `XXXXXX${row.pan_last4}` : null,
      hasPanOnFile: Boolean(row.pan_last4),
      hasGstin: Boolean(row.gstin),
      hasRejectionReason: Boolean(row.rejection_reason && String(row.rejection_reason).trim()),
      rejectionReason: sanitizedReason,
      recentAuditEvents: (auditRows || []).map((ev: any) => ({
        id: ev.id,
        action: ev.action,
        scope: ev.scope ?? null,
        fromKycStatus: ev.from_kyc_status ?? null,
        toKycStatus: ev.to_kyc_status ?? null,
        fromBankStatus: ev.from_bank_status ?? null,
        toBankStatus: ev.to_bank_status ?? null,
        actorRole: ev.actor_role,
        requestId: sanitizeRequestIdForDisplay(ev.request_id),
        createdAt: toIsoOrNull(ev.created_at) || new Date().toISOString(),
      })),
    });
  }
}
