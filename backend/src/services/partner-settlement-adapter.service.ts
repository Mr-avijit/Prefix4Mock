// backend/src/services/partner-settlement-adapter.service.ts
import crypto from "crypto";
import {
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
} from "../validators/partner-payout.schema";

export type SettlementProviderOutcome =
  | "completed"
  | "failed"
  | "reversed"
  | "pending_reconciliation";

export interface SettlementInitiateInput {
  payoutId: string;
  partnerId: string;
  amountPaise: string;
  currency: "INR";
  method: "bank_transfer" | "upi";
  idempotencyKey: string;
}

export interface SettlementAdapterResult {
  accepted: boolean;
  providerRef: string | null;
  outcome: SettlementProviderOutcome;
  rawStatus: string;
  reconcileRequired: boolean;
}

export interface SettlementCallbackVerificationInput {
  rawBody: string | Buffer;
  signatureHeader: string | undefined | null;
  webhookSecret: string;
  eventTimestampHeader?: string | number | null;
  maxReplaySkewSeconds?: number;
  expectedPayoutId: string;
  expectedPartnerId: string;
  expectedAmountPaise: bigint;
  expectedCurrency?: "INR";
  processedEventIds?: ReadonlySet<string>;
  nowEpochSeconds?: number;
}

export interface NormalizedSettlementCallback {
  duplicate: boolean;
  providerEventId: string;
  providerRef: string | null;
  payoutId: string;
  partnerId: string;
  amountPaise: bigint;
  currency: string;
  outcome: SettlementProviderOutcome;
  rawStatus: string;
}

export interface PartnerSettlementAdapter {
  readonly providerName: string;
  isOperational(): boolean;
  initiate(input: SettlementInitiateInput): Promise<SettlementAdapterResult>;
  fetchStatus(payoutId: string, providerRef: string): Promise<SettlementAdapterResult>;
  verifyCallback(
    input: SettlementCallbackVerificationInput
  ): NormalizedSettlementCallback;
  reconcile(payoutId: string, providerRef: string | null): Promise<SettlementAdapterResult>;
}

/**
 * Default non-operational settlement adapter active whenever BDR-09 / Gate 7
 * and provider credentials remain unapproved. Never calls external networks
 * and never fabricates successful settlement outcomes.
 */
export class UnapprovedSettlementAdapter implements PartnerSettlementAdapter {
  public readonly providerName = "UNAPPROVED_HOLD_ADAPTER";

  public isOperational(): boolean {
    return false;
  }

  public async initiate(_input: SettlementInitiateInput): Promise<SettlementAdapterResult> {
    throw new PartnerPayoutDomainError(
      "Settlement initiation blocked: payout provider decision (BDR-09) and financial policies remain unapproved.",
      403,
      PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
    );
  }

  public async fetchStatus(
    _payoutId: string,
    _providerRef: string
  ): Promise<SettlementAdapterResult> {
    throw new PartnerPayoutDomainError(
      "Settlement status polling blocked: settlement provider is not approved/configured.",
      403,
      PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
    );
  }

  public verifyCallback(
    _input: SettlementCallbackVerificationInput
  ): NormalizedSettlementCallback {
    throw new PartnerPayoutDomainError(
      "Settlement webhook verification blocked: settlement provider is not approved/configured.",
      403,
      PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
    );
  }

  public async reconcile(
    _payoutId: string,
    _providerRef: string | null
  ): Promise<SettlementAdapterResult> {
    throw new PartnerPayoutDomainError(
      "Settlement provider reconciliation blocked: settlement provider is not approved/configured.",
      403,
      PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
    );
  }
}

/**
 * Shared provider-agnostic callback signature, replay, ownership, amount, idempotency,
 * and timeout/unknown-status safety verifier for future BDR-09 adapters.
 */
export class SettlementCallbackGuard {
  public static mapTimeoutOrAmbiguousStatus(rawStatus: string): SettlementProviderOutcome {
    const normalized = rawStatus.trim().toLowerCase();
    if (normalized === "processed" || normalized === "settled" || normalized === "completed") {
      return "completed";
    }
    if (normalized === "failed" || normalized === "rejected" || normalized === "cancelled") {
      return "failed";
    }
    if (normalized === "reversed") {
      return "reversed";
    }
    // Timeouts, queued, initiating, or unknown statuses NEVER auto-complete or auto-fail.
    return "pending_reconciliation";
  }

  public static handleProviderTimeout(rawReason = "Provider request timed out"): SettlementAdapterResult {
    return {
      accepted: false,
      providerRef: null,
      outcome: "pending_reconciliation",
      rawStatus: `timeout:${rawReason.slice(0, 80)}`,
      reconcileRequired: true,
    };
  }

  public static verifyAndNormalizeCallback(
    input: SettlementCallbackVerificationInput
  ): NormalizedSettlementCallback {
    if (!input.webhookSecret || !input.webhookSecret.trim()) {
      throw new PartnerPayoutDomainError(
        "Webhook verification secret is unconfigured.",
        503,
        PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }

    if (!input.signatureHeader || typeof input.signatureHeader !== "string") {
      throw new PartnerPayoutDomainError(
        "Missing webhook signature header.",
        401,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const rawBuffer = Buffer.isBuffer(input.rawBody)
      ? input.rawBody
      : Buffer.from(input.rawBody, "utf8");
    const expectedHex = crypto
      .createHmac("sha256", input.webhookSecret)
      .update(rawBuffer)
      .digest("hex");

    const normalizedSig = input.signatureHeader.trim().toLowerCase().replace(/^sha256=/, "");
    const sigBuf = Buffer.from(normalizedSig, "utf8");
    const expectedBuf = Buffer.from(expectedHex, "utf8");
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      throw new PartnerPayoutDomainError(
        "Invalid settlement webhook HMAC signature.",
        401,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    // Replay window check when timestamp header is supplied
    if (input.eventTimestampHeader !== undefined && input.eventTimestampHeader !== null) {
      const ts = Number(input.eventTimestampHeader);
      const nowSec = input.nowEpochSeconds ?? Math.floor(Date.now() / 1000);
      const maxSkew = input.maxReplaySkewSeconds ?? 300;
      if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > maxSkew) {
        throw new PartnerPayoutDomainError(
          "Settlement webhook replay window expired.",
          401,
          PAYOUT_ERROR_CODES.VALIDATION_ERROR
        );
      }
    }

    let parsed: any;
    try {
      parsed = JSON.parse(rawBuffer.toString("utf8"));
    } catch {
      throw new PartnerPayoutDomainError(
        "Malformed JSON in settlement webhook payload.",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const providerEventId = String(parsed?.eventId || "").trim();
    const payoutId = String(parsed?.payoutId || "").trim();
    const partnerId = String(parsed?.partnerId || "").trim();
    const currency = String(parsed?.currency || "").trim().toUpperCase();
    const rawStatus = String(parsed?.status || "unknown").trim();

    if (!providerEventId || !payoutId || !partnerId) {
      throw new PartnerPayoutDomainError(
        "Settlement webhook missing required eventId, payoutId, or partnerId.",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    if (input.processedEventIds?.has(providerEventId)) {
      return {
        duplicate: true,
        providerEventId,
        providerRef: parsed?.providerRef ? String(parsed.providerRef) : null,
        payoutId,
        partnerId,
        amountPaise: 0n,
        currency: currency || "INR",
        outcome: this.mapTimeoutOrAmbiguousStatus(rawStatus),
        rawStatus,
      };
    }

    if (
      payoutId.toLowerCase() !== input.expectedPayoutId.toLowerCase() ||
      partnerId.toLowerCase() !== input.expectedPartnerId.toLowerCase()
    ) {
      throw new PartnerPayoutDomainError(
        "Settlement webhook payout or partner ownership mismatch.",
        409,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const expectedCurrency = input.expectedCurrency ?? "INR";
    if (currency !== expectedCurrency) {
      throw new PartnerPayoutDomainError(
        `Settlement webhook currency '${currency}' mismatches expected '${expectedCurrency}'.`,
        409,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    let amountPaise: bigint;
    try {
      amountPaise = BigInt(String(parsed?.amountPaise ?? ""));
    } catch {
      throw new PartnerPayoutDomainError(
        "Invalid settlement webhook amountPaise.",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    if (amountPaise !== input.expectedAmountPaise) {
      throw new PartnerPayoutDomainError(
        `Settlement webhook amount ${amountPaise.toString()} mismatches expected ${input.expectedAmountPaise.toString()} paise.`,
        409,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    return {
      duplicate: false,
      providerEventId,
      providerRef: parsed?.providerRef ? String(parsed.providerRef) : null,
      payoutId,
      partnerId,
      amountPaise,
      currency,
      outcome: this.mapTimeoutOrAmbiguousStatus(rawStatus),
      rawStatus,
    };
  }
}
