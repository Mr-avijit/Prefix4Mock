// backend/src/services/partner-payout-profile.service.ts
import net from "net";
import { getPrismaClient } from "../config/prisma";
import { PayoutPiiCryptoService } from "./payout-pii-crypto.service";
import { redactSensitiveData } from "../utils/redactor";
import { serializePayoutDto } from "../utils/payout-serializer";
import {
  CreatePartnerPayoutProfileInput,
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  UpdatePartnerPayoutProfileInput,
} from "../validators/partner-payout.schema";

export interface PayoutProfileRequestContext {
  partnerId: string;
  actorUserId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface PartnerPayoutProfileDeps {
  prismaClient?: any;
  cryptoService?: PayoutPiiCryptoService;
}

export interface MaskedPartnerPayoutProfileDto {
  id: string;
  partnerId: string;
  preferredMethod: "bank_transfer" | "upi";
  accountHolderName: string;
  bankName: string | null;
  ifscCode: string | null;
  accountNumberLast4: string | null;
  accountNumberMasked: string | null;
  upiIdMasked: string | null;
  panLast4: string | null;
  panMasked: string | null;
  gstin: string | null;
  kycStatus: "unverified" | "pending_review" | "verified" | "rejected";
  bankVerificationStatus: "unverified" | "pending" | "verified" | "failed";
  verifiedAt: string | null;
  bankVerifiedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerPayoutVerificationStatusDto {
  preferredMethod: "bank_transfer" | "upi";
  kycStatus: "unverified" | "pending_review" | "verified" | "rejected";
  bankVerificationStatus: "unverified" | "pending" | "verified" | "failed";
  verifiedAt: string | null;
  bankVerifiedAt: string | null;
  rejectionReason: string | null;
}

export const PARTNER_PAYOUT_PROFILE_SAFE_SELECT = {
  id: true,
  partner_id: true,
  preferred_method: true,
  account_holder_name: true,
  bank_name: true,
  ifsc_code: true,
  account_number_last4: true,
  upi_id_masked: true,
  pan_last4: true,
  gstin: true,
  kyc_status: true,
  bank_verification_status: true,
  verified_at: true,
  bank_verified_at: true,
  rejection_reason: true,
  created_at: true,
  updated_at: true,
} as const;

export const PARTNER_PAYOUT_STATUS_SELECT = {
  preferred_method: true,
  kyc_status: true,
  bank_verification_status: true,
  verified_at: true,
  bank_verified_at: true,
  rejection_reason: true,
} as const;

function sanitizeInetIp(rawIp?: string | null): string | null {
  if (!rawIp || typeof rawIp !== "string") return null;
  const trimmed = rawIp.trim();
  const normalized = trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
  return net.isIP(normalized) !== 0 ? normalized : null;
}

function sanitizeRequestId(rawId?: string | null): string | null {
  if (!rawId || typeof rawId !== "string") return null;
  const trimmed = rawId.trim();
  if (!trimmed) return null;
  // Strip control characters and bound to column VARCHAR(128)
  const clean = trimmed.replace(/[\r\n\t\0]/g, "").slice(0, 128);
  return clean.length > 0 ? clean : null;
}

export function maskUpiVpa(vpa: string): string {
  const trimmed = vpa.trim();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 0) return "***";
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  const visibleCount = local.length <= 2 ? 1 : 2;
  return `${local.slice(0, visibleCount)}***@${domain}`;
}

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function mapSafeRowToDto(row: any): MaskedPartnerPayoutProfileDto {
  return serializePayoutDto({
    id: row.id,
    partnerId: row.partner_id,
    preferredMethod: row.preferred_method,
    accountHolderName: row.account_holder_name,
    bankName: row.bank_name ?? null,
    ifscCode: row.ifsc_code ?? null,
    accountNumberLast4: row.account_number_last4 ?? null,
    accountNumberMasked: row.account_number_last4 ? `XXXX${row.account_number_last4}` : null,
    upiIdMasked: row.upi_id_masked ?? null,
    panLast4: row.pan_last4 ?? null,
    panMasked: row.pan_last4 ? `XXXXXX${row.pan_last4}` : null,
    gstin: row.gstin ?? null,
    kycStatus: row.kyc_status,
    bankVerificationStatus: row.bank_verification_status,
    verifiedAt: toIsoOrNull(row.verified_at),
    bankVerifiedAt: toIsoOrNull(row.bank_verified_at),
    rejectionReason: row.rejection_reason ?? null,
    createdAt: toIsoOrNull(row.created_at) || new Date().toISOString(),
    updatedAt: toIsoOrNull(row.updated_at) || new Date().toISOString(),
  });
}

function toSafeAuditSnapshot(row: any): Record<string, any> {
  return redactSensitiveData({
    id: row.id,
    partnerId: row.partner_id,
    preferredMethod: row.preferred_method,
    accountHolderName: row.account_holder_name,
    bankName: row.bank_name ?? null,
    ifscCodeLast4: row.ifsc_code ? String(row.ifsc_code).slice(-4) : null,
    accountNumberLast4: row.account_number_last4 ?? null,
    upiIdMasked: row.upi_id_masked ?? null,
    panLast4: row.pan_last4 ?? null,
    hasGstin: Boolean(row.gstin),
    kycStatus: row.kyc_status,
    bankVerificationStatus: row.bank_verification_status,
  });
}

function buildSafeKycAuditMetadata(payload: Record<string, unknown>): Record<string, any> {
  const SAFE_METADATA_KEYS = new Set([
    "snapshot",
    "before",
    "after",
    "preferredMethod",
    "hasPan",
    "encryptionKeyVersion",
    "methodSwitched",
    "destinationChanged",
    "kycMetadataChanged",
    "keyRotated",
  ]);
  const allowlisted: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (SAFE_METADATA_KEYS.has(k) && v !== undefined) {
      allowlisted[k] = v;
    }
  }
  return redactSensitiveData(allowlisted);
}

export class PartnerPayoutProfileService {
  /**
   * Creates an encrypted payout profile exclusively for the verified Partner identity.
   */
  public static async createProfile(
    ctx: PayoutProfileRequestContext,
    input: CreatePartnerPayoutProfileInput,
    deps?: PartnerPayoutProfileDeps
  ): Promise<MaskedPartnerPayoutProfileDto> {
    if (!ctx.partnerId || !ctx.actorUserId) {
      throw new PartnerPayoutDomainError(
        "Forbidden: Verified Partner authorization context is required.",
        403,
        PAYOUT_ERROR_CODES.PARTNER_INACTIVE
      );
    }

    const cryptoSvc = deps?.cryptoService ?? PayoutPiiCryptoService.fromEnv();
    const prisma = deps?.prismaClient ?? getPrismaClient();
    const activeVersion = cryptoSvc.getCurrentKeyVersion();

    try {
      const created = await prisma.$transaction(
        async (tx: any) => {
          // L1 lock: serialize all partner financial state mutations
          const partnerRows = await tx.$queryRawUnsafe(
            `SELECT id, user_id, status FROM public.partners WHERE id = $1::uuid FOR UPDATE`,
            ctx.partnerId
          );
          const partner = partnerRows?.[0];
          if (!partner || partner.status !== "active") {
            throw new PartnerPayoutDomainError(
              "Forbidden: Partner account must be active to create a payout profile.",
              403,
              PAYOUT_ERROR_CODES.PARTNER_INACTIVE
            );
          }

          const existingRows = await tx.$queryRawUnsafe(
            `SELECT id FROM public.partner_payout_profiles WHERE partner_id = $1::uuid FOR UPDATE`,
            ctx.partnerId
          );
          if (existingRows && existingRows.length > 0) {
            throw new PartnerPayoutDomainError(
              "Payout profile already exists for this Partner.",
              409,
              PAYOUT_ERROR_CODES.PAYOUT_PROFILE_ALREADY_EXISTS
            );
          }

          let bankName: string | null = null;
          let ifscCode: string | null = null;
          let accountNumberEncrypted: string | null = null;
          let accountNumberLast4: string | null = null;
          let accountFingerprintHash: string;
          let upiIdEncrypted: string | null = null;
          let upiIdMasked: string | null = null;

          if (input.preferredMethod === "bank_transfer") {
            bankName = input.bankName!.trim();
            ifscCode = input.ifscCode!.trim().toUpperCase();
            const acct = input.accountNumber!.trim();
            accountNumberEncrypted = cryptoSvc.encryptField(acct, {
              partnerId: ctx.partnerId,
              fieldName: "account_number",
              keyVersion: activeVersion,
            }).encryptedPayload;
            accountNumberLast4 = acct.slice(-4);
            accountFingerprintHash = cryptoSvc.computeLookupHmac(`BANK:${ifscCode}:${acct}`);
          } else {
            const vpa = input.upiId!.trim();
            upiIdEncrypted = cryptoSvc.encryptField(vpa, {
              partnerId: ctx.partnerId,
              fieldName: "upi_id",
              keyVersion: activeVersion,
            }).encryptedPayload;
            upiIdMasked = maskUpiVpa(vpa);
            accountFingerprintHash = cryptoSvc.computeLookupHmac(`UPI:${vpa}`);
          }

          let panEncrypted: string | null = null;
          let panLast4: string | null = null;
          let panHash: string | null = null;
          if (input.panNumber) {
            const pan = input.panNumber.trim().toUpperCase();
            panEncrypted = cryptoSvc.encryptField(pan, {
              partnerId: ctx.partnerId,
              fieldName: "pan",
              keyVersion: activeVersion,
            }).encryptedPayload;
            panLast4 = pan.slice(-4);
            panHash = cryptoSvc.computeLookupHmac(`PAN:${pan}`);
          }

          const now = new Date();
          const row = await tx.partner_payout_profiles.create({
            data: {
              partner_id: ctx.partnerId,
              preferred_method: input.preferredMethod,
              account_holder_name: input.accountHolderName.trim(),
              bank_name: bankName,
              ifsc_code: ifscCode,
              account_number_encrypted: accountNumberEncrypted,
              account_number_last4: accountNumberLast4,
              account_fingerprint_hash: accountFingerprintHash,
              upi_id_encrypted: upiIdEncrypted,
              upi_id_masked: upiIdMasked,
              pan_encrypted: panEncrypted,
              pan_last4: panLast4,
              pan_hash: panHash,
              gstin: input.gstin ?? null,
              kyc_status: panEncrypted ? "pending_review" : "unverified",
              bank_verification_status: "pending",
              encryption_key_version: activeVersion,
              created_at: now,
              updated_at: now,
            },
            select: PARTNER_PAYOUT_PROFILE_SAFE_SELECT,
          });

          // Fail-closed immutable KYC audit log within the exact same transaction
          await tx.partner_kyc_audit_logs.create({
            data: {
              payout_profile_id: row.id,
              partner_id: ctx.partnerId,
              actor_id: ctx.actorUserId,
              actor_role: "partner",
              action: "PAYOUT_PROFILE_CREATED",
              scope: null,
              from_kyc_status: null,
              to_kyc_status: row.kyc_status,
              from_bank_status: null,
              to_bank_status: row.bank_verification_status,
              reason: "Partner created payout profile",
              request_id: sanitizeRequestId(ctx.requestId),
              ip_address: sanitizeInetIp(ctx.ipAddress),
              user_agent: ctx.userAgent ? String(ctx.userAgent).slice(0, 500) : null,
              metadata: buildSafeKycAuditMetadata({
                snapshot: toSafeAuditSnapshot(row),
                preferredMethod: row.preferred_method,
                hasPan: Boolean(panEncrypted),
                encryptionKeyVersion: activeVersion,
              }),
            },
          });

          return row;
        },
        { maxWait: 10000, timeout: 20000 }
      );

      return mapSafeRowToDto(created);
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        throw err;
      }
      if (err?.code === "P2002") {
        throw new PartnerPayoutDomainError(
          "Payout profile already exists for this Partner.",
          409,
          PAYOUT_ERROR_CODES.PAYOUT_PROFILE_ALREADY_EXISTS
        );
      }
      throw err;
    }
  }

  /**
   * Retrieves the masked payout profile using an explicit safe Prisma column list (no ciphertext/hash fetch).
   */
  public static async getProfile(
    partnerId: string,
    deps?: PartnerPayoutProfileDeps
  ): Promise<MaskedPartnerPayoutProfileDto> {
    if (!partnerId) {
      throw new PartnerPayoutDomainError(
        "Forbidden: Verified Partner authorization context is required.",
        403,
        PAYOUT_ERROR_CODES.PARTNER_INACTIVE
      );
    }

    const prisma = deps?.prismaClient ?? getPrismaClient();
    const row = await prisma.partner_payout_profiles.findUnique({
      where: { partner_id: partnerId },
      select: PARTNER_PAYOUT_PROFILE_SAFE_SELECT,
    });

    if (!row) {
      throw new PartnerPayoutDomainError(
        "Partner payout profile not found.",
        404,
        PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND
      );
    }

    return mapSafeRowToDto(row);
  }

  /**
   * Retrieves KYC and bank verification status cleanly without fetching encrypted/hash columns.
   */
  public static async getVerificationStatus(
    partnerId: string,
    deps?: PartnerPayoutProfileDeps
  ): Promise<PartnerPayoutVerificationStatusDto> {
    if (!partnerId) {
      throw new PartnerPayoutDomainError(
        "Forbidden: Verified Partner authorization context is required.",
        403,
        PAYOUT_ERROR_CODES.PARTNER_INACTIVE
      );
    }

    const prisma = deps?.prismaClient ?? getPrismaClient();
    const row = await prisma.partner_payout_profiles.findUnique({
      where: { partner_id: partnerId },
      select: PARTNER_PAYOUT_STATUS_SELECT,
    });

    if (!row) {
      throw new PartnerPayoutDomainError(
        "Partner payout profile not found.",
        404,
        PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND
      );
    }

    return serializePayoutDto({
      preferredMethod: row.preferred_method,
      kycStatus: row.kyc_status,
      bankVerificationStatus: row.bank_verification_status,
      verifiedAt: toIsoOrNull(row.verified_at),
      bankVerifiedAt: toIsoOrNull(row.bank_verified_at),
      rejectionReason: row.rejection_reason ?? null,
    });
  }

  /**
   * Atomically updates destination / KYC fields under strict L1 -> profile locks,
   * rejecting modifications during in-flight payouts and re-encrypting sibling ciphertext fields
   * whenever the active encryption key version advances.
   */
  public static async updateProfile(
    ctx: PayoutProfileRequestContext,
    input: UpdatePartnerPayoutProfileInput,
    deps?: PartnerPayoutProfileDeps
  ): Promise<MaskedPartnerPayoutProfileDto> {
    if (!ctx.partnerId || !ctx.actorUserId) {
      throw new PartnerPayoutDomainError(
        "Forbidden: Verified Partner authorization context is required.",
        403,
        PAYOUT_ERROR_CODES.PARTNER_INACTIVE
      );
    }

    const cryptoSvc = deps?.cryptoService ?? PayoutPiiCryptoService.fromEnv();
    const prisma = deps?.prismaClient ?? getPrismaClient();
    const activeVersion = cryptoSvc.getCurrentKeyVersion();

    const updated = await prisma.$transaction(
      async (tx: any) => {
        // 1. Acquire L1 lock on partners row
        const partnerRows = await tx.$queryRawUnsafe(
          `SELECT id, user_id, status FROM public.partners WHERE id = $1::uuid FOR UPDATE`,
          ctx.partnerId
        );
        const partner = partnerRows?.[0];
        if (!partner || partner.status !== "active") {
          throw new PartnerPayoutDomainError(
            "Forbidden: Partner account must be active to update payout profile.",
            403,
            PAYOUT_ERROR_CODES.PARTNER_INACTIVE
          );
        }

        // 2. Acquire lock on partner_payout_profiles row
        const profileRows = await tx.$queryRawUnsafe(
          `SELECT * FROM public.partner_payout_profiles WHERE partner_id = $1::uuid FOR UPDATE`,
          ctx.partnerId
        );
        const existing = profileRows?.[0];
        if (!existing) {
          throw new PartnerPayoutDomainError(
            "Partner payout profile not found.",
            404,
            PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND
          );
        }

        // 3. Reject updates while an active payout is in flight (requested, pending, processing)
        const activePayouts = await tx.$queryRawUnsafe(
          `SELECT id FROM public.partner_payouts WHERE partner_id = $1::uuid AND status IN ('requested', 'pending', 'processing') LIMIT 1`,
          ctx.partnerId
        );
        if (activePayouts && activePayouts.length > 0) {
          throw new PartnerPayoutDomainError(
            "Cannot modify payout profile while a payout request is active.",
            409,
            PAYOUT_ERROR_CODES.PAYOUT_IN_FLIGHT_PROFILE_LOCKED
          );
        }

        const existingKeyVersion = Number(existing.encryption_key_version || 1);
        const versionChanged = existingKeyVersion !== activeVersion;

        const targetMethod: "bank_transfer" | "upi" =
          input.preferredMethod ?? (existing.preferred_method as "bank_transfer" | "upi");
        const methodSwitched = targetMethod !== existing.preferred_method;

        let bankName: string | null = existing.bank_name ?? null;
        let ifscCode: string | null = existing.ifsc_code ?? null;
        let accountNumberEncrypted: string | null = existing.account_number_encrypted ?? null;
        let accountNumberLast4: string | null = existing.account_number_last4 ?? null;
        let accountFingerprintHash: string | null = existing.account_fingerprint_hash ?? null;
        let upiIdEncrypted: string | null = existing.upi_id_encrypted ?? null;
        let upiIdMasked: string | null = existing.upi_id_masked ?? null;

        let destinationChanged = methodSwitched;

        if (targetMethod === "bank_transfer") {
          // Clear UPI fields when bank_transfer is active
          upiIdEncrypted = null;
          upiIdMasked = null;

          if (methodSwitched) {
            if (!input.bankName || !input.ifscCode || !input.accountNumber) {
              throw new PartnerPayoutDomainError(
                "Switching to bank_transfer requires bankName, ifscCode, and accountNumber.",
                400,
                PAYOUT_ERROR_CODES.VALIDATION_ERROR
              );
            }
          }

          if (input.bankName !== undefined) {
            bankName = input.bankName.trim();
            if (bankName !== existing.bank_name) destinationChanged = true;
          }
          if (input.ifscCode !== undefined) {
            ifscCode = input.ifscCode.trim().toUpperCase();
            if (ifscCode !== existing.ifsc_code) destinationChanged = true;
          }

          if (input.accountNumber !== undefined) {
            const acct = input.accountNumber.trim();
            accountNumberEncrypted = cryptoSvc.encryptField(acct, {
              partnerId: ctx.partnerId,
              fieldName: "account_number",
              keyVersion: activeVersion,
            }).encryptedPayload;
            accountNumberLast4 = acct.slice(-4);
            accountFingerprintHash = cryptoSvc.computeLookupHmac(`BANK:${ifscCode}:${acct}`);
            destinationChanged = true;
          } else if (accountNumberEncrypted) {
            // Recompute fingerprint if IFSC changed OR re-encrypt sibling field if key version changed
            if (versionChanged || input.ifscCode !== undefined) {
              const plainAcct = cryptoSvc.decryptField(accountNumberEncrypted, {
                partnerId: ctx.partnerId,
                fieldName: "account_number",
                keyVersion: existingKeyVersion,
              });
              if (input.ifscCode !== undefined && ifscCode) {
                accountFingerprintHash = cryptoSvc.computeLookupHmac(`BANK:${ifscCode}:${plainAcct}`);
              }
              if (versionChanged) {
                accountNumberEncrypted = cryptoSvc.encryptField(plainAcct, {
                  partnerId: ctx.partnerId,
                  fieldName: "account_number",
                  keyVersion: activeVersion,
                }).encryptedPayload;
              }
            }
          }

          if (!bankName || !ifscCode || !accountNumberEncrypted) {
            throw new PartnerPayoutDomainError(
              "Incomplete bank transfer destination details.",
              400,
              PAYOUT_ERROR_CODES.VALIDATION_ERROR
            );
          }
        } else {
          // targetMethod === "upi": clear bank fields
          bankName = null;
          ifscCode = null;
          accountNumberEncrypted = null;
          accountNumberLast4 = null;

          if (methodSwitched && !input.upiId) {
            throw new PartnerPayoutDomainError(
              "Switching to upi requires a valid upiId.",
              400,
              PAYOUT_ERROR_CODES.VALIDATION_ERROR
            );
          }

          if (input.upiId !== undefined) {
            const vpa = input.upiId.trim();
            upiIdEncrypted = cryptoSvc.encryptField(vpa, {
              partnerId: ctx.partnerId,
              fieldName: "upi_id",
              keyVersion: activeVersion,
            }).encryptedPayload;
            upiIdMasked = maskUpiVpa(vpa);
            accountFingerprintHash = cryptoSvc.computeLookupHmac(`UPI:${vpa}`);
            destinationChanged = true;
          } else if (upiIdEncrypted && versionChanged) {
            const plainUpi = cryptoSvc.decryptField(upiIdEncrypted, {
              partnerId: ctx.partnerId,
              fieldName: "upi_id",
              keyVersion: existingKeyVersion,
            });
            upiIdEncrypted = cryptoSvc.encryptField(plainUpi, {
              partnerId: ctx.partnerId,
              fieldName: "upi_id",
              keyVersion: activeVersion,
            }).encryptedPayload;
          }

          if (!upiIdEncrypted) {
            throw new PartnerPayoutDomainError(
              "Incomplete UPI destination details.",
              400,
              PAYOUT_ERROR_CODES.VALIDATION_ERROR
            );
          }
        }

        // PAN handling + atomic sibling re-encryption on version rotation
        let panEncrypted: string | null = existing.pan_encrypted ?? null;
        let panLast4: string | null = existing.pan_last4 ?? null;
        let panHash: string | null = existing.pan_hash ?? null;
        let panChanged = false;

        if (input.panNumber !== undefined) {
          const pan = input.panNumber.trim().toUpperCase();
          panEncrypted = cryptoSvc.encryptField(pan, {
            partnerId: ctx.partnerId,
            fieldName: "pan",
            keyVersion: activeVersion,
          }).encryptedPayload;
          panLast4 = pan.slice(-4);
          panHash = cryptoSvc.computeLookupHmac(`PAN:${pan}`);
          panChanged = true;
        } else if (panEncrypted && versionChanged) {
          const plainPan = cryptoSvc.decryptField(panEncrypted, {
            partnerId: ctx.partnerId,
            fieldName: "pan",
            keyVersion: existingKeyVersion,
          });
          panEncrypted = cryptoSvc.encryptField(plainPan, {
            partnerId: ctx.partnerId,
            fieldName: "pan",
            keyVersion: activeVersion,
          }).encryptedPayload;
        }

        const nextHolderName =
          input.accountHolderName !== undefined ? input.accountHolderName.trim() : existing.account_holder_name;
        const holderChanged = nextHolderName !== existing.account_holder_name;
        const nextGstin = input.gstin !== undefined ? input.gstin : existing.gstin ?? null;
        const gstinChanged = nextGstin !== (existing.gstin ?? null);

        const sensitiveDestinationMutated = destinationChanged || holderChanged;
        const sensitiveKycMutated = panChanged || gstinChanged;

        let nextBankVerificationStatus = existing.bank_verification_status;
        let nextKycStatus = existing.kyc_status;
        let nextVerifiedAt = existing.verified_at ?? null;
        let nextVerifiedBy = existing.verified_by ?? null;
        let nextBankVerifiedAt = existing.bank_verified_at ?? null;
        let nextBankVerifiedBy = existing.bank_verified_by ?? null;
        let nextReviewedAt = existing.reviewed_at ?? null;
        let nextReviewedBy = existing.reviewed_by ?? null;
        let nextProviderRef = existing.verification_provider_ref ?? null;
        let nextRejectionReason = existing.rejection_reason ?? null;

        if (sensitiveDestinationMutated) {
          nextBankVerificationStatus = "pending";
          nextBankVerifiedAt = null;
          nextBankVerifiedBy = null;
          nextVerifiedAt = null;
          nextVerifiedBy = null;
          nextReviewedAt = null;
          nextReviewedBy = null;
          nextProviderRef = null;
          nextRejectionReason = null;
          if (existing.kyc_status === "verified") {
            nextKycStatus = "pending_review";
          }
        }

        if (panChanged) {
          nextKycStatus = "pending_review";
          nextVerifiedAt = null;
          nextVerifiedBy = null;
          nextReviewedAt = null;
          nextReviewedBy = null;
          nextRejectionReason = null;
        } else if (gstinChanged && existing.kyc_status === "verified") {
          nextKycStatus = "pending_review";
          nextVerifiedAt = null;
          nextVerifiedBy = null;
          nextReviewedAt = null;
          nextReviewedBy = null;
        }

        const beforeSnapshot = toSafeAuditSnapshot(existing);
        const now = new Date();

        const updatedRow = await tx.partner_payout_profiles.update({
          where: { id: existing.id },
          data: {
            preferred_method: targetMethod,
            account_holder_name: nextHolderName,
            bank_name: bankName,
            ifsc_code: ifscCode,
            account_number_encrypted: accountNumberEncrypted,
            account_number_last4: accountNumberLast4,
            account_fingerprint_hash: accountFingerprintHash,
            upi_id_encrypted: upiIdEncrypted,
            upi_id_masked: upiIdMasked,
            pan_encrypted: panEncrypted,
            pan_last4: panLast4,
            pan_hash: panHash,
            gstin: nextGstin,
            kyc_status: nextKycStatus,
            bank_verification_status: nextBankVerificationStatus,
            verification_provider_ref: nextProviderRef,
            verified_at: nextVerifiedAt,
            verified_by: nextVerifiedBy,
            bank_verified_at: nextBankVerifiedAt,
            bank_verified_by: nextBankVerifiedBy,
            reviewed_at: nextReviewedAt,
            reviewed_by: nextReviewedBy,
            rejection_reason: nextRejectionReason,
            encryption_key_version: activeVersion,
            updated_at: now,
          },
          select: PARTNER_PAYOUT_PROFILE_SAFE_SELECT,
        });

        // Fail-closed immutable KYC audit log within same transaction (aborts profile update on failure)
        await tx.partner_kyc_audit_logs.create({
          data: {
            payout_profile_id: existing.id,
            partner_id: ctx.partnerId,
            actor_id: ctx.actorUserId,
            actor_role: "partner",
            action: "PAYOUT_DESTINATION_UPDATED",
            scope: null,
            from_kyc_status: existing.kyc_status,
            to_kyc_status: updatedRow.kyc_status,
            from_bank_status: existing.bank_verification_status,
            to_bank_status: updatedRow.bank_verification_status,
            reason: sensitiveDestinationMutated
              ? "Partner updated payout destination"
              : sensitiveKycMutated
                ? "Partner updated KYC metadata"
                : "Partner updated payout profile",
            request_id: sanitizeRequestId(ctx.requestId),
            ip_address: sanitizeInetIp(ctx.ipAddress),
            user_agent: ctx.userAgent ? String(ctx.userAgent).slice(0, 500) : null,
            metadata: buildSafeKycAuditMetadata({
              before: beforeSnapshot,
              after: toSafeAuditSnapshot(updatedRow),
              methodSwitched,
              destinationChanged: sensitiveDestinationMutated,
              kycMetadataChanged: sensitiveKycMutated,
              keyRotated: versionChanged,
            }),
          },
        });

        return updatedRow;
      },
      { maxWait: 10000, timeout: 20000 }
    );

    return mapSafeRowToDto(updated);
  }
}
