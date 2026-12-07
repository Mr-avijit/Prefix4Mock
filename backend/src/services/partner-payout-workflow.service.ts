// backend/src/services/partner-payout-workflow.service.ts
import crypto from "crypto";
import { getDbPool } from "../config/db";
import {
  PartnerPayoutEligibilityResult,
  PartnerPayoutEligibilityService,
  maskSnapshotDestination,
} from "./partner-payout-eligibility.service";
import { PartnerPayoutNotificationService } from "./partner-payout-notification.service";
import {
  PartnerSettlementAdapter,
  UnapprovedSettlementAdapter,
} from "./partner-settlement-adapter.service";
import { PartnerService } from "./partner.service";
import { PaymentAttributionService } from "./payment-attribution.service";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "./payout-rbac.service";
import { serializePayoutDto } from "../utils/payout-serializer";
import { redactSensitiveData } from "../utils/redactor";
import {
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  PayoutUuidSchema,
} from "../validators/partner-payout.schema";

export const DB_PAYOUT_ALLOWED_STATUSES = [
  "requested",
  "pending",
  "processing",
  "completed",
  "rejected",
  "failed",
  "reversed",
] as const;

export type DbPayoutStatus = (typeof DB_PAYOUT_ALLOWED_STATUSES)[number];

export interface PayoutSandboxStore {
  partners: Map<string, any>;
  profiles: Map<string, any>;
  earnings: Map<string, any>;
  earningEvents: Map<string, any>;
  reversals: Map<string, any>;
  payouts: Map<string, any>;
  clawbackAllocations: Map<string, any>;
  auditLogs: Map<string, any>;
}

export interface InitiatePartnerPayoutInput {
  partnerId: string;
  actorUserId: string;
  idempotencyKey: string;
  /** Authorized business rule thresholds evaluated ONLY after Gates 1-7 approve. */
  approvedRules?: {
    minThresholdPaise: bigint;
    tdsRateBps: number;
  };
}

export interface AdminPayoutListResponseDto {
  readOnly: true;
  mutationEndpointsActive: false;
  dbStatusConstraint: readonly string[];
  constraintNote: string;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: Array<{
    id: string;
    payoutNumber: string;
    partnerId: string;
    partnerCode: string | null;
    status: string;
    payoutMethod: string;
    maskedDestination: string | null;
    currency: string;
    reservedEarningsPaise: string;
    clawbackOffsetPaise: string;
    grossAmountPaise: string;
    tdsRateBps: number;
    tdsPaise: string;
    netPayablePaise: string;
    reviewedAt: string | null;
    settledAt: string | null;
    createdAt: string;
  }>;
  unavailableData: string[];
}

export class PartnerPayoutWorkflowService {
  private static sandboxStore: PayoutSandboxStore | null = null;
  private static lockObserver:
    | ((evt: { level: "L1" | "L2" | "L3" | "L4a" | "L4b" | "L5"; target: string }) => void)
    | null = null;

  public static setSandboxStore(enabled: boolean): void {
    if (enabled) {
      this.sandboxStore = {
        partners: new Map(),
        profiles: new Map(),
        earnings: new Map(),
        earningEvents: new Map(),
        reversals: new Map(),
        payouts: new Map(),
        clawbackAllocations: new Map(),
        auditLogs: new Map(),
      };
    } else {
      this.sandboxStore = null;
    }
  }

  public static getSandboxStore(): PayoutSandboxStore | null {
    return this.sandboxStore;
  }

  public static setLockObserver(
    fn: ((evt: { level: "L1" | "L2" | "L3" | "L4a" | "L4b" | "L5"; target: string }) => void) | null
  ): void {
    this.lockObserver = fn;
  }

  private static emitLock(
    level: "L1" | "L2" | "L3" | "L4a" | "L4b" | "L5",
    target: string
  ): void {
    if (this.lockObserver) {
      this.lockObserver({ level, target });
    }
  }

  /**
   * Central fail-closed Gate Checker. Guarantees ZERO live payout creation,
   * reservation, approval, or settlement can run while Gates 1-7 remain unapproved.
   */
  public static async assertPayoutActivationReady(
    partnerId: string,
    adapter: PartnerSettlementAdapter = new UnapprovedSettlementAdapter()
  ): Promise<PartnerPayoutEligibilityResult> {
    if (!adapter.isOperational() || PaymentAttributionService.getPolicyConfig().approvalStatus !== "approved") {
      throw new PartnerPayoutDomainError(
        "Partner payout workflow is blocked pending business, KYC, migration 0079, RBAC, and provider approvals.",
        403,
        PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
      );
    }
    const dbPool = PartnerService.resolveDbPool();
    const eligibility = await PartnerPayoutEligibilityService.evaluateEligibility(partnerId, { dbPool });
    if (!eligibility.eligible) {
      const reasons = eligibility.blockers.map((b) => b.code).join(", ") || "UNAPPROVED_GATES";
      throw new PartnerPayoutDomainError(
        `Partner payout workflow is blocked pending business, KYC, migration 0079, RBAC, and provider approvals (${reasons}).`,
        403,
        PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
      );
    }
    return eligibility;
  }

  /**
   * Live HTTP handler target for POST /api/partner/payouts.
   * Always enforces fail-closed gate verification before touching any transaction.
   * Derives partnerId solely from authenticated req.partner.id and ignores any client amounts/destinations.
   */
  public static async requestPartnerPayoutFromHttp(params: {
    partnerId: string;
    actorUserId: string;
    idempotencyKey: string;
    adapter?: PartnerSettlementAdapter;
  }): Promise<never | any> {
    await this.assertPayoutActivationReady(params.partnerId, params.adapter);
    throw new PartnerPayoutDomainError(
      "Payout execution remains disabled in Phase P8.",
      403,
      PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
    );
  }

  /**
   * Atomic Partner Payout Request & Earnings Reservation (for strictly gated post-approval
   * or isolated mock-store sandbox verification ONLY).
   *
   * Enforces strictly monotonic lock order:
   *   L1 partners -> L2 active payouts -> L3 available earnings -> L4a reversals -> L4b clawbacks/events -> L5 audit
   */
  public static async reserveAndCreatePayoutInSandbox(
    input: InitiatePartnerPayoutInput
  ): Promise<{ payout: any; reservedEarningIds: string[]; allocatedReversalIds: string[]; idempotentHit: boolean }> {
    const store = this.sandboxStore;
    if (!store) {
      throw new PartnerPayoutDomainError(
        "Atomic reservation is blocked: live gates (POL/BDR/0079/RBAC/KYC) remain unapproved.",
        403,
        PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
      );
    }

    if (!input.idempotencyKey || input.idempotencyKey.trim().length < 8) {
      throw new PartnerPayoutDomainError(
        "Idempotency-Key of at least 8 characters is required.",
        400,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    // Check existing idempotency key before acquiring locks or under L1
    this.emitLock("L1", input.partnerId);
    const partner = store.partners.get(input.partnerId);
    if (!partner || partner.status !== "active") {
      throw new PartnerPayoutDomainError(
        "Partner account must be active to request a payout.",
        403,
        PAYOUT_ERROR_CODES.PARTNER_INACTIVE
      );
    }

    // L2: Lock existing payouts for this partner
    this.emitLock("L2", input.partnerId);
    for (const po of store.payouts.values()) {
      if (po.idempotency_key === input.idempotencyKey) {
        if (po.partner_id !== input.partnerId) {
          throw new PartnerPayoutDomainError(
            "Idempotency key belongs to another partner.",
            409,
            PAYOUT_ERROR_CODES.IDEMPOTENCY_PAYLOAD_MISMATCH
          );
        }
        return {
          payout: po,
          reservedEarningIds: [],
          allocatedReversalIds: [],
          idempotentHit: true,
        };
      }
      if (
        po.partner_id === input.partnerId &&
        (po.status === "requested" || po.status === "pending" || po.status === "processing")
      ) {
        throw new PartnerPayoutDomainError(
          `Active payout '${po.id}' is already in flight (${po.status}).`,
          409,
          PAYOUT_ERROR_CODES.ACTIVE_PAYOUT_IN_FLIGHT
        );
      }
    }

    // Check verified KYC & bank destination inside lock
    let profile: any = null;
    for (const prof of store.profiles.values()) {
      if (prof.partner_id === input.partnerId) {
        profile = prof;
        break;
      }
    }
    if (!profile || profile.kyc_status !== "verified" || profile.bank_verification_status !== "verified") {
      throw new PartnerPayoutDomainError(
        "Partner KYC and payout destination must both be verified before payout initiation.",
        403,
        PAYOUT_ERROR_CODES.KYC_NOT_VERIFIED
      );
    }

    // L3: Lock available unreserved earnings for partner in deterministic order
    this.emitLock("L3", input.partnerId);
    const eligibleEarnings = Array.from(store.earnings.values())
      .filter((e) => e.partner_id === input.partnerId && e.status === "available" && !e.payout_id)
      .sort(
        (a, b) =>
          new Date(a.available_at || 0).getTime() - new Date(b.available_at || 0).getTime() ||
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() ||
          String(a.id).localeCompare(String(b.id))
      );

    if (eligibleEarnings.length === 0) {
      throw new PartnerPayoutDomainError(
        "No available earnings exist to reserve for payout.",
        409,
        PAYOUT_ERROR_CODES.INSUFFICIENT_WITHDRAWABLE_BALANCE
      );
    }

    let reservedEarningsPaise = 0n;
    for (const e of eligibleEarnings) {
      reservedEarningsPaise += BigInt(e.earned_amount_paise);
    }

    // L4a: Lock unresolved clawback liabilities for partner in deterministic order
    this.emitLock("L4a", input.partnerId);
    const activeReversals = Array.from(store.reversals.values())
      .filter((r) => r.partner_id === input.partnerId && r.status === "clawback_liability_created")
      .sort(
        (a, b) =>
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() ||
          String(a.id).localeCompare(String(b.id))
      );

    // L4b: Lock prior clawback allocations
    this.emitLock("L4b", input.partnerId);
    const priorAllocatedByReversal = new Map<string, bigint>();
    for (const a of store.clawbackAllocations.values()) {
      if (a.partner_id === input.partnerId && (a.status === "reserved" || a.status === "settled")) {
        priorAllocatedByReversal.set(
          a.reversal_id,
          (priorAllocatedByReversal.get(a.reversal_id) ?? 0n) + BigInt(a.allocated_amount_paise)
        );
      }
    }

    let clawbackOffsetPaise = 0n;
    const allocationsToCreate: Array<{ reversalId: string; earningId: string; amount: bigint }> = [];
    for (const rev of activeReversals) {
      const owed = BigInt(rev.reversed_commission_paise) - (priorAllocatedByReversal.get(rev.id) ?? 0n);
      if (owed > 0n) {
        const remainingHeadroom = reservedEarningsPaise - clawbackOffsetPaise;
        if (remainingHeadroom <= 0n) break;
        const applyAmt = owed <= remainingHeadroom ? owed : remainingHeadroom;
        clawbackOffsetPaise += applyAmt;
        allocationsToCreate.push({
          reversalId: rev.id,
          earningId: rev.earning_id,
          amount: applyAmt,
        });
      }
    }

    const grossAmountPaise = reservedEarningsPaise - clawbackOffsetPaise;
    const minThreshold = input.approvedRules?.minThresholdPaise ?? 1n;
    if (grossAmountPaise <= 0n || grossAmountPaise < minThreshold) {
      throw new PartnerPayoutDomainError(
        `Net eligible gross (${grossAmountPaise.toString()} paise) is below minimum threshold (${minThreshold.toString()} paise).`,
        409,
        PAYOUT_ERROR_CODES.INSUFFICIENT_WITHDRAWABLE_BALANCE
      );
    }

    const tdsRateBps = input.approvedRules?.tdsRateBps ?? 0;
    const tdsPaise = (grossAmountPaise * BigInt(tdsRateBps)) / 10000n;
    const netPayablePaise = grossAmountPaise - tdsPaise;
    if (netPayablePaise <= 0n) {
      throw new PartnerPayoutDomainError(
        "Net payable payout amount must exceed zero after clawbacks and TDS.",
        409,
        PAYOUT_ERROR_CODES.INSUFFICIENT_WITHDRAWABLE_BALANCE
      );
    }

    // Masked destination snapshot ONLY — zero plaintext PAN/account/UPI stored in snapshot
    const destinationSnapshot = redactSensitiveData({
      preferredMethod: profile.preferred_method,
      accountHolderName: profile.account_holder_name,
      bankName: profile.bank_name || null,
      accountNumberLast4: profile.account_number_last4 || null,
      upiIdMasked: profile.upi_id_masked || null,
      ifscMasked: profile.ifsc_code ? `${String(profile.ifsc_code).slice(0, 4)}XXXX${String(profile.ifsc_code).slice(-3)}` : null,
    });

    const now = new Date();
    const payoutId = crypto.randomUUID();
    const payoutNumber = `PO-${now.getUTCFullYear()}-${payoutId.slice(0, 8).toUpperCase()}`;

    const payoutRow = {
      id: payoutId,
      payout_number: payoutNumber,
      partner_id: input.partnerId,
      payout_profile_id: profile.id,
      amount_paise: netPayablePaise,
      reserved_earnings_paise: reservedEarningsPaise,
      clawback_offset_paise: clawbackOffsetPaise,
      gross_amount_paise: grossAmountPaise,
      tds_rate_bps: tdsRateBps,
      tds_paise: tdsPaise,
      net_payable_paise: netPayablePaise,
      currency: "INR",
      status: "requested" as DbPayoutStatus,
      payout_method: profile.preferred_method,
      payout_destination_snapshot: destinationSnapshot,
      idempotency_key: input.idempotencyKey,
      reviewed_by: null,
      reviewed_at: null,
      processed_by: null,
      processed_at: null,
      settled_at: null,
      created_at: now,
      updated_at: now,
    };
    store.payouts.set(payoutId, payoutRow);

    // Reserve all selected earnings & append reserved_for_payout events
    const reservedEarningIds: string[] = [];
    for (const e of eligibleEarnings) {
      e.status = "reserved";
      e.payout_id = payoutId;
      e.updated_at = now;
      reservedEarningIds.push(e.id);

      const evtId = crypto.randomUUID();
      store.earningEvents.set(evtId, {
        id: evtId,
        earning_id: e.id,
        partner_id: input.partnerId,
        event_type: "reserved_for_payout",
        amount_paise: BigInt(e.earned_amount_paise),
        balance_bucket: "locked",
        balance_after_paise: 0n,
        idempotency_key: `res_${payoutId.slice(0, 12)}_${e.id.slice(0, 12)}`,
        reason: `Reserved for payout ${payoutNumber}`,
        actor_id: input.actorUserId,
        metadata: { payoutId },
        created_at: now,
      });
    }

    const allocatedReversalIds: string[] = [];
    for (const alloc of allocationsToCreate) {
      const allocId = crypto.randomUUID();
      store.clawbackAllocations.set(allocId, {
        id: allocId,
        payout_id: payoutId,
        reversal_id: alloc.reversalId,
        earning_id: alloc.earningId,
        partner_id: input.partnerId,
        allocated_amount_paise: alloc.amount,
        status: "reserved",
        idempotency_key: `cba_${payoutId.slice(0, 12)}_${alloc.reversalId.slice(0, 12)}`,
        created_at: now,
        updated_at: now,
      });
      allocatedReversalIds.push(alloc.reversalId);
    }

    // L5: Immutable payout audit log
    this.emitLock("L5", payoutId);
    const auditId = crypto.randomUUID();
    store.auditLogs.set(auditId, {
      id: auditId,
      payout_id: payoutId,
      partner_id: input.partnerId,
      actor_id: input.actorUserId,
      actor_role: "partner",
      action: "payout_requested",
      from_status: null,
      to_status: "requested",
      reason: `Reserved ${reservedEarningIds.length} earnings`,
      metadata: { grossAmountPaise: grossAmountPaise.toString(), netPayablePaise: netPayablePaise.toString() },
      created_at: now,
    });

    // Post-commit PII-free notification
    await PartnerPayoutNotificationService.dispatchPostCommitNotification(
      {
        userId: partner.user_id,
        partnerId: input.partnerId,
        payoutId,
        payoutNumber,
        event: "payout_requested",
        amountPaise: netPayablePaise,
        maskedDestination: maskSnapshotDestination(profile.preferred_method, destinationSnapshot),
        idempotencyKey: `notif_req_${payoutId}`,
        committed: true,
      },
      { mockOnly: true }
    );

    return {
      payout: serializePayoutDto(payoutRow),
      reservedEarningIds,
      allocatedReversalIds,
      idempotentHit: false,
    };
  }

  /**
   * Stage-1 Admin Review transition: `requested -> pending` (enforces PAYOUT_REVIEW & self-action check).
   */
  public static async reviewPayoutInSandbox(params: {
    payoutId: string;
    reviewerUserId: string;
    notes?: string;
  }): Promise<any> {
    const store = this.sandboxStore;
    if (!store) {
      throw new PartnerPayoutDomainError(
        "Payout review mutations remain disabled until gates are approved.",
        403,
        PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
      );
    }

    await PayoutRbacService.assertHasCapabilities(params.reviewerUserId, [
      PAYOUT_CAPABILITIES.PAYOUT_REVIEW,
    ]);

    const prePayout = store.payouts.get(params.payoutId);
    if (!prePayout) {
      throw new PartnerPayoutDomainError("Payout not found.", 404, PAYOUT_ERROR_CODES.PAYOUT_NOT_FOUND);
    }

    this.emitLock("L1", prePayout.partner_id);
    const partner = store.partners.get(prePayout.partner_id);
    PayoutRbacService.assertNotSelfPayoutAction(
      params.reviewerUserId,
      partner?.user_id,
      "partner payout review"
    );

    this.emitLock("L2", prePayout.id);
    if (prePayout.status !== "requested") {
      throw new PartnerPayoutDomainError(
        `Cannot move payout from '${prePayout.status}' to 'pending'.`,
        409,
        PAYOUT_ERROR_CODES.INVALID_PAYOUT_TRANSITION
      );
    }

    const now = new Date();
    prePayout.status = "pending";
    prePayout.reviewed_by = params.reviewerUserId;
    prePayout.reviewed_at = now;
    prePayout.updated_at = now;

    this.emitLock("L5", prePayout.id);
    const auditId = crypto.randomUUID();
    store.auditLogs.set(auditId, {
      id: auditId,
      payout_id: prePayout.id,
      partner_id: prePayout.partner_id,
      actor_id: params.reviewerUserId,
      actor_role: "admin",
      action: "payout_under_review",
      from_status: "requested",
      to_status: "pending",
      reason: params.notes || "Stage-1 financial review completed",
      created_at: now,
    });

    return serializePayoutDto(prePayout);
  }

  /**
   * Stage-2 Two-Actor Dual-Control Approval & Dispatch (`pending -> processing`).
   * Enforces PAYOUT_APPROVE + `reviewer !== approver` + `actor !== partnerOwner`.
   * Aligned strictly to DB chk_payout_status (`requested | pending | processing | completed | rejected | failed | reversed`).
   */
  public static async approveAndDispatchPayoutInSandbox(params: {
    payoutId: string;
    approverUserId: string;
    notes?: string;
  }): Promise<any> {
    const store = this.sandboxStore;
    if (!store) {
      throw new PartnerPayoutDomainError(
        "Payout approval mutations remain disabled until gates are approved.",
        403,
        PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
      );
    }

    const prePayout = store.payouts.get(params.payoutId);
    if (!prePayout) {
      throw new PartnerPayoutDomainError("Payout not found.", 404, PAYOUT_ERROR_CODES.PAYOUT_NOT_FOUND);
    }

    this.emitLock("L1", prePayout.partner_id);
    const partner = store.partners.get(prePayout.partner_id);
    this.emitLock("L2", prePayout.id);

    await PayoutRbacService.authorizeTwoActorVerification({
      authUserId: params.approverUserId,
      requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_APPROVE,
      persistedRecord: { reviewed_by: prePayout.reviewed_by },
      persistedPartner: { user_id: partner?.user_id },
      entityDescription: `partner payout ${prePayout.payout_number}`,
    });

    if (prePayout.status !== "pending") {
      throw new PartnerPayoutDomainError(
        `Cannot approve payout in '${prePayout.status}' state (must be 'pending').`,
        409,
        PAYOUT_ERROR_CODES.INVALID_PAYOUT_TRANSITION
      );
    }

    const now = new Date();
    prePayout.status = "processing";
    prePayout.processed_by = params.approverUserId;
    prePayout.processed_at = now;
    prePayout.updated_at = now;

    this.emitLock("L5", prePayout.id);
    const auditId = crypto.randomUUID();
    store.auditLogs.set(auditId, {
      id: auditId,
      payout_id: prePayout.id,
      partner_id: prePayout.partner_id,
      actor_id: params.approverUserId,
      actor_role: "admin",
      action: "payout_approved_processing",
      from_status: "pending",
      to_status: "processing",
      reason: params.notes || "Dual-control approval passed; queued for settlement",
      created_at: now,
    });

    return serializePayoutDto(prePayout);
  }

  /**
   * Rejection & Release (`requested | pending -> rejected`).
   * Atomically releases reserved earnings back to 'available' + appends `payout_released` + releases clawback allocations.
   */
  public static async rejectPayoutInSandbox(params: {
    payoutId: string;
    actorUserId: string;
    reason: string;
  }): Promise<any> {
    const store = this.sandboxStore;
    if (!store) {
      throw new PartnerPayoutDomainError(
        "Payout rejection mutations remain disabled until gates are approved.",
        403,
        PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
      );
    }

    await PayoutRbacService.assertHasCapabilities(params.actorUserId, [
      PAYOUT_CAPABILITIES.PAYOUT_REVIEW,
    ]);

    const payout = store.payouts.get(params.payoutId);
    if (!payout) {
      throw new PartnerPayoutDomainError("Payout not found.", 404, PAYOUT_ERROR_CODES.PAYOUT_NOT_FOUND);
    }

    this.emitLock("L1", payout.partner_id);
    const partner = store.partners.get(payout.partner_id);
    PayoutRbacService.assertNotSelfPayoutAction(
      params.actorUserId,
      partner?.user_id,
      "partner payout rejection"
    );

    this.emitLock("L2", payout.id);
    if (payout.status !== "requested" && payout.status !== "pending") {
      throw new PartnerPayoutDomainError(
        `Cannot reject payout in '${payout.status}' state.`,
        409,
        PAYOUT_ERROR_CODES.INVALID_PAYOUT_TRANSITION
      );
    }

    const now = new Date();
    const priorStatus = payout.status;

    this.emitLock("L3", payout.id);
    const earnings = Array.from(store.earnings.values())
      .filter((e) => e.payout_id === payout.id && e.status === "reserved")
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));

    for (const e of earnings) {
      e.status = "available";
      e.payout_id = null;
      e.updated_at = now;
      const evtId = crypto.randomUUID();
      store.earningEvents.set(evtId, {
        id: evtId,
        earning_id: e.id,
        partner_id: payout.partner_id,
        event_type: "payout_released",
        amount_paise: BigInt(e.earned_amount_paise),
        balance_bucket: "available",
        balance_after_paise: BigInt(e.earned_amount_paise),
        idempotency_key: `rej_rel_${payout.id.slice(0, 12)}_${e.id.slice(0, 12)}`,
        reason: `Released after payout rejection: ${params.reason}`,
        actor_id: params.actorUserId,
        created_at: now,
      });
    }

    this.emitLock("L4b", payout.id);
    for (const alloc of store.clawbackAllocations.values()) {
      if (alloc.payout_id === payout.id && alloc.status === "reserved") {
        alloc.status = "released";
        alloc.released_at = now;
        alloc.updated_at = now;
      }
    }

    payout.status = "rejected";
    payout.failure_reason = params.reason;
    payout.updated_at = now;

    this.emitLock("L5", payout.id);
    const auditId = crypto.randomUUID();
    store.auditLogs.set(auditId, {
      id: auditId,
      payout_id: payout.id,
      partner_id: payout.partner_id,
      actor_id: params.actorUserId,
      actor_role: "admin",
      action: "payout_rejected",
      from_status: priorStatus,
      to_status: "rejected",
      reason: params.reason,
      created_at: now,
    });

    return serializePayoutDto(payout);
  }

  /**
   * Read-only Admin payout queue listing for `/admin/financial-operations` (`PAYOUT_READ`).
   * Never returns plaintext PII, ciphertext, or operator UUIDs.
   */
  public static async listAdminPayoutsReadOnly(
    query: { status?: string; partnerId?: string; page?: number; limit?: number } = {},
    deps?: { dbPool?: { query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> } }
  ): Promise<AdminPayoutListResponseDto> {
    const pool = deps?.dbPool ?? getDbPool();
    const page = Math.min(Math.max(Number(query.page ?? 1), 1), 250);
    const limit = Math.min(Math.max(Number(query.limit ?? 20), 1), 50);
    const offset = (page - 1) * limit;

    if (query.partnerId && !PayoutUuidSchema.safeParse(query.partnerId).success) {
      throw new PartnerPayoutDomainError("Invalid partnerId UUID.", 400, PAYOUT_ERROR_CODES.VALIDATION_ERROR);
    }

    const tablesRes = await pool.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [["partner_payouts", "partners"]]
    );
    const present = new Set((tablesRes.rows || []).map((r: any) => String(r.table_name)));

    const constraintNote =
      "PostgreSQL chk_payout_status permits requested | pending | processing | completed | rejected | failed | reversed (pending represents Stage-1 reviewed; processing represents dual-control approved).";

    if (!present.has("partner_payouts")) {
      return {
        readOnly: true,
        mutationEndpointsActive: false,
        dbStatusConstraint: DB_PAYOUT_ALLOWED_STATUSES,
        constraintNote,
        pagination: { page, limit, total: 0, totalPages: 1 },
        items: [],
        unavailableData: ["table public.partner_payouts"],
      };
    }

    const statusFilter =
      query.status && query.status !== "all" ? query.status : null;
    const [countRes, listRes] = await Promise.all([
      pool.query(
        `
        SELECT COUNT(*)::int AS total
        FROM public.partner_payouts pp
        WHERE ($1::text IS NULL OR pp.status = $1)
          AND ($2::uuid IS NULL OR pp.partner_id = $2::uuid)
        `,
        [statusFilter, query.partnerId || null]
      ),
      pool.query(
        `
        SELECT
          pp.id,
          pp.payout_number,
          pp.partner_id,
          p.partner_code,
          pp.status,
          pp.payout_method,
          pp.payout_destination_snapshot,
          pp.currency,
          pp.reserved_earnings_paise::text AS reserved_earnings_paise,
          pp.clawback_offset_paise::text AS clawback_offset_paise,
          pp.gross_amount_paise::text AS gross_amount_paise,
          pp.tds_rate_bps,
          pp.tds_paise::text AS tds_paise,
          pp.net_payable_paise::text AS net_payable_paise,
          pp.reviewed_at,
          pp.settled_at,
          pp.created_at
        FROM public.partner_payouts pp
        LEFT JOIN public.partners p ON p.id = pp.partner_id
        WHERE ($1::text IS NULL OR pp.status = $1)
          AND ($2::uuid IS NULL OR pp.partner_id = $2::uuid)
        ORDER BY pp.created_at DESC, pp.id DESC
        LIMIT $3 OFFSET $4
        `,
        [statusFilter, query.partnerId || null, limit, offset]
      ),
    ]);

    const total = Number(countRes.rows?.[0]?.total ?? 0);
    return {
      readOnly: true,
      mutationEndpointsActive: false,
      dbStatusConstraint: DB_PAYOUT_ALLOWED_STATUSES,
      constraintNote,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      items: (listRes.rows || []).map((r: any) => ({
        id: String(r.id),
        payoutNumber: String(r.payout_number),
        partnerId: String(r.partner_id),
        partnerCode: r.partner_code ? String(r.partner_code) : null,
        status: String(r.status),
        payoutMethod: String(r.payout_method),
        maskedDestination: maskSnapshotDestination(
          r.payout_method,
          r.payout_destination_snapshot
        ),
        currency: String(r.currency || "INR"),
        reservedEarningsPaise: String(r.reserved_earnings_paise ?? "0"),
        clawbackOffsetPaise: String(r.clawback_offset_paise ?? "0"),
        grossAmountPaise: String(r.gross_amount_paise ?? "0"),
        tdsRateBps: Number(r.tds_rate_bps ?? 0),
        tdsPaise: String(r.tds_paise ?? "0"),
        netPayablePaise: String(r.net_payable_paise ?? "0"),
        reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : null,
        settledAt: r.settled_at ? new Date(r.settled_at).toISOString() : null,
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date(0).toISOString(),
      })),
      unavailableData: [],
    };
  }
}
