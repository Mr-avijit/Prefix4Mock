// backend/src/services/payment-attribution.service.ts
import crypto from 'crypto';
import { getPrismaClient } from '../config/prisma';
import { logger } from '../utils/logger';
import { MathGuard } from './mathguard.service';

// =============================================================================
// ERROR HIERARCHY
// =============================================================================

export class PaymentAttributionError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(message: string, statusCode = 400, code = 'PAYMENT_ATTRIBUTION_ERROR') {
    super(message);
    this.name = 'PaymentAttributionError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class PaymentNotFoundError extends PaymentAttributionError {
  constructor(paymentId: string) {
    super(`Payment with ID '${paymentId}' was not found.`, 404, 'PAYMENT_NOT_FOUND');
    this.name = 'PaymentNotFoundError';
  }
}

export class PartnerIneligibleError extends PaymentAttributionError {
  constructor(partnerId: string, status: string) {
    super(`Partner '${partnerId}' is ineligible for commission due to status: '${status}'.`, 422, 'PARTNER_INELIGIBLE');
    this.name = 'PartnerIneligibleError';
  }
}

export class PolicyUnapprovedError extends PaymentAttributionError {
  constructor(policyVersion: string) {
    super(`Commission policy '${policyVersion}' is not approved for live financial execution.`, 403, 'POLICY_UNAPPROVED');
    this.name = 'PolicyUnapprovedError';
  }
}

// =============================================================================
// TYPES & INTERFACES
// =============================================================================

export type AttributionSource = 'partner_coupon' | 'referral_attribution' | 'direct_assignment' | 'organic';
export type AttributionPolicyStatus = 'unapproved' | 'recommended' | 'approved' | 'deferred';
export type AttributionExecutionStatus =
  | 'pending'
  | 'zero_commission'
  | 'unattributed'
  | 'policy_unapproved'
  | 'partner_ineligible'
  | 'processing_error';

export interface CommissionPolicyConfig {
  approvalStatus: AttributionPolicyStatus;
  policyVersion: string;
  holdingPeriodDays: number;
  renewalEligible: boolean;
  gstDeductionRate: bigint; // default 18n (18%)
}

export interface PaymentAttributionInput {
  paymentId: string;
  userId: string;
  subscriptionId?: string | null;
  grossAmountPaise: bigint;
  discountPaise?: bigint;
  couponCode?: string | null;
  purchaseType?: 'new' | 'renewal' | 'upgrade';
  paymentMetadata?: Record<string, any> | null;
}

export interface PaymentAttributionResult {
  attributed: boolean;
  partnerId: string | null;
  attributionSource: AttributionSource;
  commissionBasePaise: bigint;
  partnerSharePercentage: number;
  earnedAmountPaise: bigint;
  platformRetainedPaise: bigint;
  earningId: string | null;
  status: AttributionExecutionStatus;
  reason: string;
  alreadyProcessed?: boolean;
  metadata?: Record<string, any>;
}

export interface PartnerPaymentAttributionRecord {
  id: string;
  payment_id: string;
  user_id: string;
  partner_id: string | null;
  attribution_source: AttributionSource;
  attribution_reference_id: string | null;
  policy_version: string;
  policy_approval_status: AttributionPolicyStatus;
  coupon_id: string | null;
  referral_code_id: string | null;
  partner_share_percentage: number;
  gross_order_paise: bigint;
  discount_paise: bigint;
  gst_paise: bigint;
  net_revenue_paise: bigint;
  is_renewal: boolean;
  decision_reason: string;
  attributed_at: Date;
  created_at: Date;
  updated_at: Date;
}

export interface PartnerEarningRecord {
  id: string;
  partner_id: string;
  payment_id: string;
  user_id: string;
  gross_order_amount_paise: bigint;
  discount_paise: bigint;
  net_revenue_paise: bigint;
  partner_share_percentage: number;
  earned_amount_paise: bigint;
  platform_retained_paise: bigint;
  currency: string;
  attribution_source: string;
  attribution_reference: string | null;
  status: string;
  available_at: Date;
  payout_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface PartnerEarningEventRecord {
  id: string;
  earning_id: string;
  partner_id: string;
  event_type: string;
  amount_paise: bigint;
  balance_bucket: string;
  balance_after_paise: bigint;
  idempotency_key: string;
  reason: string;
  actor_id: string | null;
  metadata: Record<string, any>;
  created_at: Date;
}

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class PaymentAttributionService {
  /**
   * Default Policy Configuration
   * In strict compliance with Phase 13 boundary, policy approval status is UNAPPROVED by default.
   * Real commissions will NOT be credited to partner balances until formal business approval is granted.
   */
  private static policyConfig: CommissionPolicyConfig = {
    approvalStatus: 'unapproved',
    policyVersion: 'v1_net_rev_14d',
    holdingPeriodDays: 14,
    renewalEligible: false,
    gstDeductionRate: 18n,
  };

  /**
   * Mock Store Override for hermetic testing and unapplied migration environments
   */
  private static mockStoreOverride: {
    attributions: Map<string, PartnerPaymentAttributionRecord>;
    earnings: Map<string, PartnerEarningRecord>;
    earningEvents: Map<string, PartnerEarningEventRecord>;
    partners: Map<string, { id: string; user_id: string; partner_code: string; status: string; share_percentage: number }>;
    coupons: Map<string, { id: string; code: string; is_public: boolean; partner_id?: string | null }>;
    referralAttributions: Map<string, { id: string; referred_user_id: string; partner_id: string | null; referral_code_id: string; status: string }>;
  } | null = null;

  // ===========================================================================
  // POLICY CONFIGURATION MANAGEMENT
  // ===========================================================================

  public static getPolicyConfig(): CommissionPolicyConfig {
    return { ...PaymentAttributionService.policyConfig };
  }

  public static setPolicyConfig(config: Partial<CommissionPolicyConfig>): void {
    PaymentAttributionService.policyConfig = {
      ...PaymentAttributionService.policyConfig,
      ...config,
    };
    logger.info('[PaymentAttributionService] Commission policy updated:', PaymentAttributionService.policyConfig);
  }

  public static resetPolicyConfig(): void {
    PaymentAttributionService.policyConfig = {
      approvalStatus: 'unapproved',
      policyVersion: 'v1_net_rev_14d',
      holdingPeriodDays: 14,
      renewalEligible: false,
      gstDeductionRate: 18n,
    };
  }

  /**
   * Parses DECIMAL(5,2) share percentage strings/Decimals into integer basis points (0..10000)
   * without IEEE-754 floating-point drift (e.g. "20.00" -> 2000n, "12.5" -> 1250n).
   */
  public static parseSharePercentageToBps(raw: unknown): bigint {
    if (raw === null || raw === undefined) {
      throw new PaymentAttributionError('Partner share percentage is missing', 422, 'INVALID_SHARE_PERCENTAGE');
    }

    const str =
      typeof raw === 'number'
        ? (() => {
            if (!Number.isFinite(raw)) {
              throw new PaymentAttributionError('Partner share percentage is non-finite', 422, 'INVALID_SHARE_PERCENTAGE');
            }
            return raw.toFixed(2);
          })()
        : String(raw).trim();

    if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(str)) {
      throw new PaymentAttributionError(
        `Invalid share percentage format '${str}'; expected up to 2 decimal places`,
        422,
        'INVALID_SHARE_PERCENTAGE'
      );
    }

    const [wholePart, fracPart = ''] = str.split('.');
    const bps = BigInt(wholePart) * 100n + BigInt(fracPart.padEnd(2, '0'));
    if (bps < 0n || bps > 10000n) {
      throw new PaymentAttributionError(
        `Share percentage '${str}' out of valid range [0.00, 100.00]`,
        422,
        'INVALID_SHARE_PERCENTAGE'
      );
    }
    return bps;
  }

  private static deriveBoundedKey(prefix: string, rawKey: string, maxLen = 64): string {
    if (rawKey.length <= maxLen) return rawKey;
    const hashLen = maxLen - prefix.length - 1;
    const digest = crypto.createHash('sha256').update(rawKey).digest('hex').slice(0, hashLen);
    return `${prefix}_${digest}`;
  }

  // ===========================================================================
  // MOCK STORE OVERRIDE FOR TESTING & OFFLINE VERIFICATION
  // ===========================================================================

  public static setMockStoreOverride(enabled: boolean): void {
    if (enabled) {
      PaymentAttributionService.mockStoreOverride = {
        attributions: new Map(),
        earnings: new Map(),
        earningEvents: new Map(),
        partners: new Map(),
        coupons: new Map(),
        referralAttributions: new Map(),
      };
    } else {
      PaymentAttributionService.mockStoreOverride = null;
    }
  }

  public static getMockStore(): typeof PaymentAttributionService.mockStoreOverride {
    return PaymentAttributionService.mockStoreOverride;
  }

  // ===========================================================================
  // CORE ATTRIBUTION & CALCULATION ENGINE
  // ===========================================================================

  /**
   * Evaluates payment attribution, applies multi-promotion conflict rules,
   * performs BigInt integer paise net-revenue commission calculations,
   * enforces the strict business policy approval gate, and records
   * deterministic attribution records and append-only ledger events.
   */
  public static async processPaymentAttribution(
    input: PaymentAttributionInput
  ): Promise<PaymentAttributionResult> {
    const policy = PaymentAttributionService.getPolicyConfig();
    const grossPaise = input.grossAmountPaise;
    const discountPaise = input.discountPaise || 0n;
    const isRenewal = input.purchaseType === 'renewal';

    MathGuard.assertNonNegative(grossPaise, 'grossAmountPaise');
    MathGuard.assertNonNegative(discountPaise, 'discountPaise');

    // Net Revenue = (Gross * 100) / (100 + GST Rate)
    const netRevenuePaise = (grossPaise * 100n) / (100n + policy.gstDeductionRate);
    const gstPaise = grossPaise - netRevenuePaise;
    MathGuard.assertNonNegative(netRevenuePaise, 'netRevenuePaise');
    MathGuard.assertNonNegative(gstPaise, 'gstPaise');

    if (PaymentAttributionService.mockStoreOverride) {
      return PaymentAttributionService.processInTransaction(null, input, policy, {
        grossPaise,
        discountPaise,
        netRevenuePaise,
        gstPaise,
        isRenewal,
      });
    }

    const prisma = getPrismaClient();
    try {
      return await (prisma as any).$transaction(
        async (tx: any) =>
          PaymentAttributionService.processInTransaction(tx, input, policy, {
            grossPaise,
            discountPaise,
            netRevenuePaise,
            gstPaise,
            isRenewal,
          }),
        { maxWait: 10000, timeout: 20000 }
      );
    } catch (err: any) {
      // Handle concurrent idempotency race cleanly if another tx committed the same payment_id first
      if (err?.code === 'P2002') {
        const existing = await (prisma as any).partner_payment_attributions.findUnique({
          where: { payment_id: input.paymentId },
        });
        if (existing) {
          return PaymentAttributionService.buildAlreadyProcessedResult(existing);
        }
      }
      if (err instanceof PaymentAttributionError) throw err;
      logger.error('[PaymentAttributionService] Transaction failed:', err?.message || err);
      throw new PaymentAttributionError(
        `Failed to process payment attribution: ${err?.message || String(err)}`,
        500,
        'ATTRIBUTION_PERSISTENCE_FAILED'
      );
    }
  }

  private static buildAlreadyProcessedResult(existing: any): PaymentAttributionResult {
    return {
      attributed: existing.partner_id !== null,
      partnerId: existing.partner_id,
      attributionSource: existing.attribution_source,
      commissionBasePaise: BigInt(existing.net_revenue_paise || 0),
      partnerSharePercentage: Number(existing.partner_share_percentage || 0),
      earnedAmountPaise: 0n,
      platformRetainedPaise: BigInt(existing.net_revenue_paise || 0),
      earningId: null,
      status: existing.policy_approval_status === 'approved' ? 'pending' : 'policy_unapproved',
      reason: `Payment already processed. ${existing.decision_reason}`,
      alreadyProcessed: true,
    };
  }

  private static async processInTransaction(
    tx: any | null,
    input: PaymentAttributionInput,
    policy: CommissionPolicyConfig,
    amounts: {
      grossPaise: bigint;
      discountPaise: bigint;
      netRevenuePaise: bigint;
      gstPaise: bigint;
      isRenewal: boolean;
    }
  ): Promise<PaymentAttributionResult> {
    const { grossPaise, discountPaise, netRevenuePaise, gstPaise, isRenewal } = amounts;

    // 1. Idempotency Check inside transaction
    const existing = await PaymentAttributionService.findExistingAttribution(input.paymentId, tx);
    if (existing) {
      logger.info(`[PaymentAttributionService] Payment ${input.paymentId} already attributed. Returning existing result.`);
      return PaymentAttributionService.buildAlreadyProcessedResult(existing);
    }

    // 2. Resolve Partner Coupon Information (if coupon used)
    let partnerCoupon: { id: string; code: string; partner_id: string | null } | null = null;
    let isPublicOrAdminCoupon = false;
    if (input.couponCode) {
      const couponResolution = await PaymentAttributionService.resolveCoupon(input.couponCode, tx);
      if (couponResolution) {
        if (couponResolution.partner_id) {
          partnerCoupon = couponResolution;
        } else {
          isPublicOrAdminCoupon = true;
        }
      }
    }

    // 3. Resolve Prior Referral Attribution (if exists for student user)
    const priorReferral = await PaymentAttributionService.resolvePriorReferral(input.userId, tx);

    // 4. Evaluate Multi-Promotion Conflict Scenarios (A through H)
    let resolvedPartnerId: string | null = null;
    let resolvedSource: AttributionSource = 'organic';
    let decisionReason = '';
    let couponId: string | null = null;
    let referralCodeId: string | null = null;

    if (partnerCoupon && partnerCoupon.partner_id) {
      couponId = partnerCoupon.id;
      if (priorReferral && priorReferral.partner_id) {
        if (priorReferral.partner_id === partnerCoupon.partner_id) {
          resolvedPartnerId = partnerCoupon.partner_id;
          resolvedSource = 'partner_coupon';
          referralCodeId = priorReferral.referral_code_id;
          decisionReason = 'Scenario A: Partner coupon used and prior referral matches the same partner.';
        } else {
          resolvedPartnerId = partnerCoupon.partner_id;
          resolvedSource = 'partner_coupon';
          decisionReason = `Scenario B (Last-Touch): Partner coupon takes precedence over prior referral attribution.`;
        }
      } else {
        resolvedPartnerId = partnerCoupon.partner_id;
        resolvedSource = 'partner_coupon';
        decisionReason = 'Scenario F: Direct first-touch partner coupon applied at checkout.';
      }
    } else if (isPublicOrAdminCoupon && priorReferral && priorReferral.partner_id) {
      resolvedPartnerId = priorReferral.partner_id;
      resolvedSource = 'referral_attribution';
      referralCodeId = priorReferral.referral_code_id;
      decisionReason = 'Scenario C: Public coupon applied; revenue attributed to student’s referring partner.';
    } else if (!input.couponCode && priorReferral && priorReferral.partner_id) {
      resolvedPartnerId = priorReferral.partner_id;
      resolvedSource = 'referral_attribution';
      referralCodeId = priorReferral.referral_code_id;
      decisionReason = 'Scenario D: Organic checkout without coupon; revenue attributed to student’s referring partner.';
    } else {
      resolvedPartnerId = null;
      resolvedSource = 'organic';
      decisionReason = 'Scenario E: Organic purchase with no partner coupon or referral attribution.';
    }

    // 5. Handle Organic / Unattributed purchases
    if (!resolvedPartnerId) {
      await PaymentAttributionService.saveAttributionRecord(
        {
          payment_id: input.paymentId,
          user_id: input.userId,
          partner_id: null,
          attribution_source: 'organic',
          attribution_reference_id: null,
          policy_version: policy.policyVersion,
          policy_approval_status: policy.approvalStatus,
          coupon_id: couponId,
          referral_code_id: referralCodeId,
          partner_share_percentage: 0,
          gross_order_paise: grossPaise,
          discount_paise: discountPaise,
          gst_paise: gstPaise,
          net_revenue_paise: netRevenuePaise,
          is_renewal: isRenewal,
          decision_reason: decisionReason,
        },
        tx
      );

      return {
        attributed: false,
        partnerId: null,
        attributionSource: 'organic',
        commissionBasePaise: netRevenuePaise,
        partnerSharePercentage: 0,
        earnedAmountPaise: 0n,
        platformRetainedPaise: netRevenuePaise,
        earningId: null,
        status: 'unattributed',
        reason: decisionReason,
      };
    }

    // 6. Lock Partner (L1: partners FOR UPDATE) & verify status + exact share percentage
    const partner = await PaymentAttributionService.lockAndResolvePartner(resolvedPartnerId, tx);
    if (!partner) {
      const reason = `Resolved partner '${resolvedPartnerId}' not found in database.`;
      await PaymentAttributionService.saveAttributionRecord(
        {
          payment_id: input.paymentId,
          user_id: input.userId,
          partner_id: resolvedPartnerId,
          attribution_source: resolvedSource,
          attribution_reference_id: null,
          policy_version: policy.policyVersion,
          policy_approval_status: policy.approvalStatus,
          coupon_id: couponId,
          referral_code_id: referralCodeId,
          partner_share_percentage: 0,
          gross_order_paise: grossPaise,
          discount_paise: discountPaise,
          gst_paise: gstPaise,
          net_revenue_paise: netRevenuePaise,
          is_renewal: isRenewal,
          decision_reason: reason,
        },
        tx
      );

      return {
        attributed: false,
        partnerId: resolvedPartnerId,
        attributionSource: resolvedSource,
        commissionBasePaise: netRevenuePaise,
        partnerSharePercentage: 0,
        earnedAmountPaise: 0n,
        platformRetainedPaise: netRevenuePaise,
        earningId: null,
        status: 'partner_ineligible',
        reason,
      };
    }

    // Scenario G: Partner Status Inactive, Suspended, Paused, or Terminated
    if (partner.status !== 'active') {
      const reason = `Scenario G: Partner status is '${partner.status}'; ineligible for commission attribution.`;
      await PaymentAttributionService.saveAttributionRecord(
        {
          payment_id: input.paymentId,
          user_id: input.userId,
          partner_id: partner.id,
          attribution_source: resolvedSource,
          attribution_reference_id: null,
          policy_version: policy.policyVersion,
          policy_approval_status: policy.approvalStatus,
          coupon_id: couponId,
          referral_code_id: referralCodeId,
          partner_share_percentage: partner.share_percentage,
          gross_order_paise: grossPaise,
          discount_paise: discountPaise,
          gst_paise: gstPaise,
          net_revenue_paise: netRevenuePaise,
          is_renewal: isRenewal,
          decision_reason: reason,
        },
        tx
      );

      return {
        attributed: false,
        partnerId: partner.id,
        attributionSource: resolvedSource,
        commissionBasePaise: netRevenuePaise,
        partnerSharePercentage: partner.share_percentage,
        earnedAmountPaise: 0n,
        platformRetainedPaise: netRevenuePaise,
        earningId: null,
        status: 'partner_ineligible',
        reason,
      };
    }

    // Scenario H: Renewal Purchase with Renewal Commission Disallowed
    if (isRenewal && !policy.renewalEligible) {
      const reason = 'Scenario H: Subscription renewal purchase; partner commission excluded per policy.';
      await PaymentAttributionService.saveAttributionRecord(
        {
          payment_id: input.paymentId,
          user_id: input.userId,
          partner_id: partner.id,
          attribution_source: resolvedSource,
          attribution_reference_id: null,
          policy_version: policy.policyVersion,
          policy_approval_status: policy.approvalStatus,
          coupon_id: couponId,
          referral_code_id: referralCodeId,
          partner_share_percentage: partner.share_percentage,
          gross_order_paise: grossPaise,
          discount_paise: discountPaise,
          gst_paise: gstPaise,
          net_revenue_paise: netRevenuePaise,
          is_renewal: true,
          decision_reason: reason,
        },
        tx
      );

      return {
        attributed: true,
        partnerId: partner.id,
        attributionSource: resolvedSource,
        commissionBasePaise: netRevenuePaise,
        partnerSharePercentage: partner.share_percentage,
        earnedAmountPaise: 0n,
        platformRetainedPaise: netRevenuePaise,
        earningId: null,
        status: 'zero_commission',
        reason,
      };
    }

    // 7. Exact integer/BigInt basis-point calculation (zero float multiplication)
    const shareBasisPoints = PaymentAttributionService.parseSharePercentageToBps(partner.share_percentage_str);
    const calculatedCommissionPaise = (netRevenuePaise * shareBasisPoints) / 10000n;
    const calculatedPlatformRetainedPaise = netRevenuePaise - calculatedCommissionPaise;
    MathGuard.assertNonNegative(calculatedCommissionPaise, 'calculatedCommissionPaise');
    MathGuard.assertNonNegative(calculatedPlatformRetainedPaise, 'calculatedPlatformRetainedPaise');

    // 8. STRICT BUSINESS APPROVAL GATE (Unapproved policies do not produce partner earnings)
    if (policy.approvalStatus !== 'approved') {
      const unapprovedReason = `Business policy '${policy.policyVersion}' approval status is '${policy.approvalStatus}'. Attribution snapshot recorded for audit; zero financial balance credited.`;

      await PaymentAttributionService.saveAttributionRecord(
        {
          payment_id: input.paymentId,
          user_id: input.userId,
          partner_id: partner.id,
          attribution_source: resolvedSource,
          attribution_reference_id: null,
          policy_version: policy.policyVersion,
          policy_approval_status: policy.approvalStatus,
          coupon_id: couponId,
          referral_code_id: referralCodeId,
          partner_share_percentage: partner.share_percentage,
          gross_order_paise: grossPaise,
          discount_paise: discountPaise,
          gst_paise: gstPaise,
          net_revenue_paise: netRevenuePaise,
          is_renewal: isRenewal,
          decision_reason: `${decisionReason} | ${unapprovedReason}`,
        },
        tx
      );

      return {
        attributed: true,
        partnerId: partner.id,
        attributionSource: resolvedSource,
        commissionBasePaise: netRevenuePaise,
        partnerSharePercentage: partner.share_percentage,
        earnedAmountPaise: 0n,
        platformRetainedPaise: netRevenuePaise,
        earningId: null,
        status: 'policy_unapproved',
        reason: `${decisionReason} | ${unapprovedReason}`,
        metadata: {
          potentialCommissionPaise: calculatedCommissionPaise.toString(),
          potentialPlatformRetainedPaise: calculatedPlatformRetainedPaise.toString(),
          policyStatus: policy.approvalStatus,
        },
      };
    }

    // 9. POLICY APPROVED: Persist Attribution + Earning + Accrued Event atomically in same TX
    await PaymentAttributionService.saveAttributionRecord(
      {
        payment_id: input.paymentId,
        user_id: input.userId,
        partner_id: partner.id,
        attribution_source: resolvedSource,
        attribution_reference_id: null,
        policy_version: policy.policyVersion,
        policy_approval_status: 'approved',
        coupon_id: couponId,
        referral_code_id: referralCodeId,
        partner_share_percentage: partner.share_percentage,
        gross_order_paise: grossPaise,
        discount_paise: discountPaise,
        gst_paise: gstPaise,
        net_revenue_paise: netRevenuePaise,
        is_renewal: isRenewal,
        decision_reason: decisionReason,
      },
      tx
    );

    const earning = await PaymentAttributionService.savePartnerEarning(
      {
        partner_id: partner.id,
        payment_id: input.paymentId,
        user_id: input.userId,
        gross_order_amount_paise: grossPaise,
        discount_paise: discountPaise,
        net_revenue_paise: netRevenuePaise,
        partner_share_percentage: partner.share_percentage,
        share_percentage_str: partner.share_percentage_str,
        earned_amount_paise: calculatedCommissionPaise,
        platform_retained_paise: calculatedPlatformRetainedPaise,
        currency: 'INR',
        attribution_source: resolvedSource,
        attribution_reference: couponId || referralCodeId || null,
        status: 'pending',
        available_at: new Date(Date.now() + policy.holdingPeriodDays * 24 * 60 * 60 * 1000),
        payout_id: null,
      },
      tx
    );

    await PaymentAttributionService.appendEarningEvent(
      {
        earning_id: earning.id,
        partner_id: partner.id,
        event_type: 'accrued',
        amount_paise: calculatedCommissionPaise,
        balance_bucket: 'pending',
        balance_after_paise: calculatedCommissionPaise,
        idempotency_key: PaymentAttributionService.deriveBoundedKey(
          'acc',
          `accrue_${earning.id}_${input.paymentId}`
        ),
        reason: `Initial commission accrual for payment ${input.paymentId}`,
        actor_id: null,
        metadata: {
          source: resolvedSource,
          policyVersion: policy.policyVersion,
        },
      },
      tx
    );

    return {
      attributed: true,
      partnerId: partner.id,
      attributionSource: resolvedSource,
      commissionBasePaise: netRevenuePaise,
      partnerSharePercentage: partner.share_percentage,
      earnedAmountPaise: calculatedCommissionPaise,
      platformRetainedPaise: calculatedPlatformRetainedPaise,
      earningId: earning.id,
      status: 'pending',
      reason: decisionReason,
      metadata: {
        holdingPeriodDays: policy.holdingPeriodDays,
        availableAt: earning.available_at,
      },
    };
  }

  // ===========================================================================
  // DATA ACCESS & RESOLUTION HELPERS
  // ===========================================================================

  private static async findExistingAttribution(
    paymentId: string,
    tx: any | null = null
  ): Promise<PartnerPaymentAttributionRecord | null> {
    if (PaymentAttributionService.mockStoreOverride) {
      for (const attr of PaymentAttributionService.mockStoreOverride.attributions.values()) {
        if (attr.payment_id === paymentId) {
          return attr;
        }
      }
      return null;
    }

    const db = tx || getPrismaClient();
    return await (db as any).partner_payment_attributions.findUnique({
      where: { payment_id: paymentId },
    });
  }

  private static async resolveCoupon(
    couponCode: string,
    tx: any | null = null
  ): Promise<{ id: string; code: string; partner_id: string | null } | null> {
    const normalized = couponCode.trim().toUpperCase();

    if (PaymentAttributionService.mockStoreOverride) {
      for (const c of PaymentAttributionService.mockStoreOverride.coupons.values()) {
        if (c.code.toUpperCase() === normalized) {
          return { id: c.id, code: c.code, partner_id: c.partner_id || null };
        }
      }
      return null;
    }

    const db = tx || getPrismaClient();
    const coupon = await (db as any).coupons.findFirst({
      where: { code: normalized, is_deleted: false },
      include: { partner_coupons: true },
    });
    if (!coupon) return null;
    return {
      id: coupon.id,
      code: coupon.code,
      partner_id: coupon.partner_coupons?.partner_id || null,
    };
  }

  private static async resolvePriorReferral(
    userId: string,
    tx: any | null = null
  ): Promise<{ id: string; partner_id: string | null; referral_code_id: string } | null> {
    if (PaymentAttributionService.mockStoreOverride) {
      for (const attr of PaymentAttributionService.mockStoreOverride.referralAttributions.values()) {
        if (attr.referred_user_id === userId && attr.status === 'attributed') {
          return {
            id: attr.id,
            partner_id: attr.partner_id,
            referral_code_id: attr.referral_code_id,
          };
        }
      }
      return null;
    }

    const db = tx || getPrismaClient();
    const referral = await (db as any).referral_attributions.findFirst({
      where: {
        referred_user_id: userId,
        attribution_status: 'attributed',
      },
    });
    if (!referral) return null;
    return {
      id: referral.id,
      partner_id: referral.partner_id,
      referral_code_id: referral.referral_code_id,
    };
  }

  private static async lockAndResolvePartner(
    partnerId: string,
    tx: any | null = null
  ): Promise<{
    id: string;
    user_id: string;
    partner_code: string;
    status: string;
    share_percentage: number;
    share_percentage_str: string;
  } | null> {
    if (PaymentAttributionService.mockStoreOverride) {
      const p = PaymentAttributionService.mockStoreOverride.partners.get(partnerId);
      if (!p) return null;
      return {
        ...p,
        share_percentage_str:
          typeof (p as any).share_percentage_str === 'string'
            ? (p as any).share_percentage_str
            : String(p.share_percentage),
      };
    }

    const db = tx || getPrismaClient();
    const rows: any[] = await (db as any).$queryRaw`
      SELECT id, user_id, partner_code, status, share_percentage::text AS share_percentage_str
      FROM public.partners
      WHERE id = ${partnerId}::uuid
      FOR UPDATE
    `;
    const partner = rows[0];
    if (!partner) return null;
    return {
      id: partner.id,
      user_id: partner.user_id,
      partner_code: partner.partner_code,
      status: partner.status,
      share_percentage: Number(partner.share_percentage_str),
      share_percentage_str: String(partner.share_percentage_str),
    };
  }

  private static async saveAttributionRecord(
    data: {
      payment_id: string;
      user_id: string;
      partner_id: string | null;
      attribution_source: AttributionSource;
      attribution_reference_id: string | null;
      policy_version: string;
      policy_approval_status: AttributionPolicyStatus;
      coupon_id: string | null;
      referral_code_id: string | null;
      partner_share_percentage: number;
      gross_order_paise: bigint;
      discount_paise: bigint;
      gst_paise: bigint;
      net_revenue_paise: bigint;
      is_renewal: boolean;
      decision_reason: string;
    },
    tx: any | null = null
  ): Promise<PartnerPaymentAttributionRecord> {
    const record: PartnerPaymentAttributionRecord = {
      id: crypto.randomUUID(),
      ...data,
      attributed_at: new Date(),
      created_at: new Date(),
      updated_at: new Date(),
    };

    if (PaymentAttributionService.mockStoreOverride) {
      PaymentAttributionService.mockStoreOverride.attributions.set(record.id, record);
      return record;
    }

    const db = tx || getPrismaClient();
    return await (db as any).partner_payment_attributions.create({
      data: {
        id: record.id,
        payment_id: data.payment_id,
        user_id: data.user_id,
        partner_id: data.partner_id,
        attribution_source: data.attribution_source,
        attribution_reference_id: data.attribution_reference_id,
        policy_version: data.policy_version,
        policy_approval_status: data.policy_approval_status,
        coupon_id: data.coupon_id,
        referral_code_id: data.referral_code_id,
        partner_share_percentage: data.partner_share_percentage,
        gross_order_paise: data.gross_order_paise,
        discount_paise: data.discount_paise,
        gst_paise: data.gst_paise,
        net_revenue_paise: data.net_revenue_paise,
        is_renewal: data.is_renewal,
        decision_reason: data.decision_reason,
      },
    });
  }

  private static async savePartnerEarning(
    data: {
      partner_id: string;
      payment_id: string;
      user_id: string;
      gross_order_amount_paise: bigint;
      discount_paise: bigint;
      net_revenue_paise: bigint;
      partner_share_percentage: number;
      share_percentage_str?: string;
      earned_amount_paise: bigint;
      platform_retained_paise: bigint;
      currency: string;
      attribution_source: string;
      attribution_reference: string | null;
      status: string;
      available_at: Date;
      payout_id: string | null;
    },
    tx: any | null = null
  ): Promise<PartnerEarningRecord> {
    const earning: PartnerEarningRecord = {
      id: crypto.randomUUID(),
      ...data,
      created_at: new Date(),
      updated_at: new Date(),
    };

    if (PaymentAttributionService.mockStoreOverride) {
      PaymentAttributionService.mockStoreOverride.earnings.set(earning.id, earning);
      return earning;
    }

    // Notice exact DB column names in 0063 & schema.prisma:
    // order_amount_paise, discount_amount_paise (and NOT gross_order_amount_paise/discount_paise)
    // and valid attribution_source ENUM value mapped from attribution ('partner_coupon' -> 'coupon').
    const dbAttributionSource =
      data.attribution_source === 'partner_coupon' ? 'coupon' : data.attribution_source;

    const db = tx || getPrismaClient();
    return await (db as any).partner_earnings.create({
      data: {
        id: earning.id,
        partner_id: data.partner_id,
        payment_id: data.payment_id,
        user_id: data.user_id,
        order_amount_paise: data.gross_order_amount_paise,
        discount_amount_paise: data.discount_paise,
        net_revenue_paise: data.net_revenue_paise,
        partner_share_percentage: data.share_percentage_str ?? String(data.partner_share_percentage),
        earned_amount_paise: data.earned_amount_paise,
        platform_retained_paise: data.platform_retained_paise,
        currency: data.currency,
        attribution_source: dbAttributionSource,
        attribution_reference: data.attribution_reference,
        status: data.status,
        available_at: data.available_at,
        payout_id: data.payout_id,
      },
    });
  }

  private static async appendEarningEvent(
    data: {
      earning_id: string;
      partner_id: string;
      event_type: string;
      amount_paise: bigint;
      balance_bucket: string;
      balance_after_paise: bigint;
      idempotency_key: string;
      reason: string;
      actor_id: string | null;
      metadata: Record<string, any>;
    },
    tx: any | null = null
  ): Promise<PartnerEarningEventRecord> {
    const event: PartnerEarningEventRecord = {
      id: crypto.randomUUID(),
      ...data,
      created_at: new Date(),
    };

    if (PaymentAttributionService.mockStoreOverride) {
      PaymentAttributionService.mockStoreOverride.earningEvents.set(event.id, event);
      return event;
    }

    const db = tx || getPrismaClient();
    return await (db as any).partner_earning_events.create({
      data: {
        id: event.id,
        earning_id: data.earning_id,
        partner_id: data.partner_id,
        event_type: data.event_type,
        amount_paise: data.amount_paise,
        balance_bucket: data.balance_bucket,
        balance_after_paise: data.balance_after_paise,
        idempotency_key: data.idempotency_key,
        reason: data.reason,
        actor_id: data.actor_id,
        metadata: data.metadata,
      },
    });
  }
}
